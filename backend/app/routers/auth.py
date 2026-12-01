"""Connexion avec GitHub ou GitLab (OAuth), liaison d'un fournisseur à un compte existant, profil."""
import logging
import sys
from datetime import UTC, datetime, timedelta
from typing import Literal
from urllib.parse import quote

import jwt
from fastapi import APIRouter, HTTPException, Request, status
from fastapi.responses import RedirectResponse
from sqlalchemy import select

from ..config import get_settings
from ..deps import DB, CurrentUser
from ..models import Account, GitConnection, Membership, User
from ..schemas import UserOut, UserUpdate
from ..security import ALGO, create_jwt, new_state
from ..services import git

router = APIRouter(prefix="/api", tags=["auth"])
log = logging.getLogger("vibehub.auth")

STATE_COOKIE = "vh_oauth_state"
Provider = Literal["github", "gitlab"]


def user_out(u: User) -> UserOut:
    providers = {c.provider for c in u.git_connections}
    return UserOut(id=u.id, login=u.login, name=u.name, avatar_url=u.avatar_url, theme=u.theme,
                   github_connected="github" in providers, gitlab_connected="gitlab" in providers)


def ensure_personal_account(db, user: User) -> None:
    if not user.memberships:
        acc = Account(name=user.name or user.login)
        db.add(acc)
        db.flush()
        db.add(Membership(user_id=user.id, account_id=acc.id, role="owner"))


def _callback_uri(request: Request, provider: str) -> str:
    return str(request.url_for("oauth_callback", provider=provider))


def _sign(payload: dict, minutes: int = 10) -> str:
    return jwt.encode({**payload, "exp": datetime.now(UTC) + timedelta(minutes=minutes)}, get_settings().jwt_secret, algorithm=ALGO)


def _unsign(token: str | None) -> dict | None:
    try:
        return jwt.decode(token or "", get_settings().jwt_secret, algorithms=[ALGO])
    except jwt.PyJWTError:
        return None


def _require_configured(provider: str) -> None:
    if not git.configured(provider):
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, f"{git.LABELS[provider]} OAuth n'est pas configuré sur l'API")


@router.get("/auth/config")
def auth_config() -> dict:
    return {"github": git.configured("github"), "gitlab": git.configured("gitlab"), "dev_login": get_settings().allow_dev_login}


@router.get("/auth/{provider}/login")
def oauth_login(provider: Provider, request: Request, link: str | None = None) -> RedirectResponse:
    """Redirige vers GitHub/GitLab. Avec `link`, le compte Git sera relié à l'utilisateur déjà connecté."""
    _require_configured(provider)
    link_user, target = None, None
    if link:
        data = _unsign(link)
        if not data or data.get("purpose") != "link" or data.get("provider") != provider:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Lien de connexion expiré")
        link_user, target = int(data["sub"]), data.get("target", "import")
    state = new_state()
    url = git.module(provider).authorize_url(state, _callback_uri(request, provider), choose_account=bool(link_user))
    resp = RedirectResponse(url)
    resp.set_cookie(STATE_COOKIE, _sign({"state": state, "provider": provider, "link_user": link_user, "target": target}), max_age=600,
                    httponly=True, samesite="lax", secure=request.url.scheme == "https")
    return resp


@router.post("/auth/{provider}/link")
def oauth_link(provider: Provider, user: CurrentUser, cible: Literal["import", "compte"] = "import") -> dict:
    """Prépare l'ajout d'un compte GitHub/GitLab à l'utilisateur connecté (le navigateur suit ensuite `url`).

    cible=import : retour sur « Connecter un dépôt » ; cible=compte : un compte Vibe Manager est créé pour ce compte Git.
    """
    _require_configured(provider)
    token = _sign({"purpose": "link", "provider": provider, "sub": str(user.id), "target": cible})
    return {"url": f"/api/auth/{provider}/login?link={quote(token)}"}


@router.get("/auth/{provider}/callback", name="oauth_callback")
def oauth_callback(provider: Provider, request: Request, db: DB, code: str = "", state: str = "") -> RedirectResponse:
    front = get_settings().frontend_url.rstrip("/")
    cookie = _unsign(request.cookies.get(STATE_COOKIE))
    if not code or not cookie or cookie.get("state") != state or cookie.get("provider") != provider:
        return RedirectResponse(f"{front}/connexion?erreur=etat")
    mod = git.module(provider)
    try:
        token = mod.exchange_code(code, _callback_uri(request, provider))
        remote = mod.get_user(token)
    except Exception:  # noqa: BLE001 - toute erreur du fournisseur est signalée à l'utilisateur
        log.exception("Échec OAuth %s", provider)
        return _error_redirect(front, provider, cookie, sys.exc_info()[1])

    try:
        resp = _finish_oauth(db, front, provider, cookie, remote, token)
    except Exception as e:  # noqa: BLE001
        db.rollback()
        log.exception("Échec de l'enregistrement du compte %s", provider)
        return _error_redirect(front, provider, cookie, e)
    resp.delete_cookie(STATE_COOKIE)
    return resp


def _error_redirect(front: str, provider: str, cookie: dict, exc: BaseException | None) -> RedirectResponse:
    """Renvoie vers le front avec l'erreur. En développement local, la cause exacte est ajoutée (?detail=)."""
    detail = ""
    if get_settings().allow_dev_login and exc is not None:
        detail = "&detail=" + quote(f"{type(exc).__name__}: {exc}"[:200])
    if cookie.get("link_user"):  # déjà connecté : on affiche l'erreur là où il était
        if cookie.get("target") == "compte":
            return RedirectResponse(f"{front}/?erreur={provider}{detail}")
        return RedirectResponse(f"{front}/projets/nouveau?fournisseur={provider}&erreur={provider}{detail}")
    return RedirectResponse(f"{front}/connexion?erreur={provider}{detail}")


def _finish_oauth(db, front: str, provider: str, cookie: dict, remote, token: str) -> RedirectResponse:
    conn = db.scalar(select(GitConnection).where(GitConnection.provider == provider, GitConnection.remote_id == remote.id))

    if cookie.get("link_user"):  # ajout d'un compte Git à un utilisateur déjà connecté
        user = db.get(User, cookie["link_user"])
        if user is None or (conn is not None and conn.user_id != user.id):
            return RedirectResponse(f"{front}/projets/nouveau?fournisseur={provider}&erreur=deja_lie")
        conn = _upsert_connection(db, user, conn, provider, remote, token)
        if cookie.get("target") == "compte":
            acc = _account_for(db, user, conn)
            db.commit()
            resp = RedirectResponse(f"{front}/?compte={acc.id}&connecte={provider}")
        else:
            db.commit()
            resp = RedirectResponse(f"{front}/projets/nouveau?fournisseur={provider}")
    else:  # connexion
        user = conn.user if conn else None
        if user is None:
            login = remote.login
            if db.scalar(select(User).where(User.login == login)):
                login = f"{remote.login}-{provider}"
            user = User(login=login, name=remote.name, avatar_url=remote.avatar_url)
            db.add(user)
            db.flush()
        _upsert_connection(db, user, conn, provider, remote, token)
        user.avatar_url = user.avatar_url or remote.avatar_url
        db.flush()
        ensure_personal_account(db, user)
        db.commit()
        # Le JWT passe dans le fragment (#) : il n'est jamais envoyé aux serveurs ni écrit dans les journaux
        resp = RedirectResponse(f"{front}/auth/callback#token={quote(create_jwt(user.id))}")
    return resp


def _upsert_connection(db, user: User, conn: GitConnection | None, provider: str, remote, token: str) -> GitConnection:
    if conn is None:
        conn = GitConnection(user_id=user.id, provider=provider, remote_id=remote.id, login=remote.login, token=token)
        db.add(conn)
        user.git_connections.append(conn)
    conn.login, conn.name, conn.avatar_url, conn.token = remote.login, remote.name, remote.avatar_url, token
    return conn


def _account_for(db, user: User, conn: GitConnection) -> Account:
    """Compte Vibe Manager associé à un compte Git ajouté (réutilisé s'il existe déjà)."""
    db.flush()
    for m in user.memberships:
        if m.account.git_connection_id == conn.id:
            return m.account
    acc = Account(name=conn.name or conn.login, git_connection_id=conn.id)
    db.add(acc)
    db.flush()
    db.add(Membership(user_id=user.id, account_id=acc.id, role="owner"))
    return acc


@router.get("/me/connections")
def list_connections(user: CurrentUser) -> list[dict]:
    """Comptes GitHub / GitLab reliés à l'utilisateur."""
    return [{"id": c.id, "provider": c.provider, "login": c.login, "name": c.name, "avatar_url": c.avatar_url}
            for c in user.git_connections]


@router.delete("/me/connections/{connection_id}", status_code=204)
def delete_connection(connection_id: int, user: CurrentUser, db: DB) -> None:
    """Retire un compte GitHub / GitLab (son jeton est oublié)."""
    c = db.get(GitConnection, connection_id)
    if not c or c.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Compte introuvable")
    db.delete(c)
    db.commit()


@router.post("/auth/dev-login")
def dev_login(db: DB, login: str = "demo") -> dict:
    """Connexion sans GitHub, uniquement si ALLOW_DEV_LOGIN=true (développement local)."""
    if not get_settings().allow_dev_login:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Not Found")
    user = db.scalar(select(User).where(User.login == login))
    if user is None:
        user = User(login=login, name=login.capitalize())
        db.add(user)
        db.flush()
        ensure_personal_account(db, user)
        db.commit()
    return {"token": create_jwt(user.id), "expires_at": datetime.now(UTC) + timedelta(hours=get_settings().jwt_expire_hours)}


@router.get("/me", response_model=UserOut)
def me(user: CurrentUser) -> UserOut:
    return user_out(user)


@router.patch("/me", response_model=UserOut)
def update_me(body: UserUpdate, user: CurrentUser, db: DB) -> UserOut:
    if body.theme:
        user.theme = body.theme
    if body.name is not None:
        user.name = body.name
    db.commit()
    return user_out(user)
