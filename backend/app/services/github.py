"""Accès à GitHub : OAuth, dépôts de l'utilisateur, infos d'un commit, commit de besoins.yml."""
import base64
from dataclasses import dataclass
from datetime import datetime
from urllib.parse import urlencode

import httpx
from githubkit import GitHub
from githubkit.exception import RequestFailed

from ..config import get_settings

AUTHORIZE_URL = "https://github.com/login/oauth/authorize"
TOKEN_URL = "https://github.com/login/oauth/access_token"
SCOPES = "read:user repo"


class GitHubError(Exception):
    pass


@dataclass
class GitHubUser:
    id: int
    login: str
    name: str | None
    avatar_url: str | None


@dataclass
class CommitInfo:
    sha: str
    message: str | None
    author: str | None
    date: datetime | None


def authorize_url(state: str, redirect_uri: str, choose_account: bool = False) -> str:
    q = {"client_id": get_settings().github_client_id, "redirect_uri": redirect_uri, "scope": SCOPES, "state": state}
    if choose_account:
        q["prompt"] = "select_account"  # GitHub propose de choisir (ou d'ajouter) le compte à utiliser
    return f"{AUTHORIZE_URL}?{urlencode(q)}"


def exchange_code(code: str, redirect_uri: str) -> str:
    s = get_settings()
    r = httpx.post(
        TOKEN_URL,
        data={"client_id": s.github_client_id, "client_secret": s.github_client_secret, "code": code, "redirect_uri": redirect_uri},
        headers={"Accept": "application/json"},
        timeout=15,
    )
    token = r.json().get("access_token") if r.status_code == 200 else None
    if not token:
        raise GitHubError("Échange du code GitHub refusé")
    return token


def get_user(token: str) -> GitHubUser:
    gh = GitHub(token)  # garder une référence : githubkit libère le client s'il n'est pas conservé
    u = gh.rest.users.get_authenticated().parsed_data
    return GitHubUser(id=u.id, login=u.login, name=getattr(u, "name", None), avatar_url=u.avatar_url)


def list_repos(token: str) -> list[dict]:
    gh = GitHub(token)
    # tous les dépôts accessibles : les siens, ceux où l'on est collaborateur et ceux des organisations
    repos = []
    for page in range(1, 11):  # 1 000 dépôts au plus
        lot = gh.rest.repos.list_for_authenticated_user(
            per_page=100, page=page, sort="pushed", affiliation="owner,collaborator,organization_member").parsed_data
        repos.extend(lot)
        if len(lot) < 100:
            break
    return [{"full_name": r.full_name, "owner": r.owner.login, "owner_avatar": r.owner.avatar_url, "name": r.name,
             "private": r.private, "default_branch": r.default_branch, "description": r.description,
             "updated_at": r.pushed_at.isoformat() if r.pushed_at else None} for r in repos]


def permissions_url() -> str:
    """Page GitHub où l'utilisateur ajuste l'accès de l'application OAuth (organisations, dépôts privés)."""
    return f"https://github.com/settings/connections/applications/{get_settings().github_client_id}"


def commit_info(token: str | None, repo: str, sha: str) -> CommitInfo | None:
    """Lit le message, l'auteur et la date d'un commit. Renvoie None si GitHub ne répond pas."""
    owner, name = repo.split("/", 1)
    try:
        gh = GitHub(token)
        c = gh.rest.repos.get_commit(owner, name, sha).parsed_data
    except (RequestFailed, httpx.HTTPError):
        return None
    author = c.commit.author
    return CommitInfo(sha=c.sha, message=c.commit.message, author=author.name if author else None,
                      date=author.date if author else None)


def create_repo(token: str, name: str, private: bool, description: str | None = None) -> dict:
    """Crée un dépôt sur le compte GitHub de l'utilisateur, avec un premier commit (README) pour que la branche existe."""
    gh = GitHub(token)
    try:
        r = gh.rest.repos.create_for_authenticated_user(name=name, private=private, auto_init=True, description=description).parsed_data
    except RequestFailed as e:
        code = e.response.status_code
        if code == 422:
            raise GitHubError(f"Un dépôt « {name} » existe déjà sur votre compte GitHub.") from e
        if code == 401:
            raise GitHubError("L'accès GitHub a expiré ou a été révoqué : reconnectez votre compte.") from e
        raise GitHubError(f"GitHub a refusé la création du dépôt ({code}).") from e
    return {"full_name": r.full_name, "default_branch": r.default_branch or "main"}


def commit_file(token: str, repo: str, path: str, content: str, message: str, branch: str) -> str:
    """Crée ou met à jour un fichier dans le dépôt et renvoie le SHA du commit créé."""
    owner, name = repo.split("/", 1)
    gh = GitHub(token)
    sha = None
    try:
        existing = gh.rest.repos.get_content(owner, name, path, ref=branch).parsed_data
        sha = getattr(existing, "sha", None)
    except RequestFailed as e:
        if e.response.status_code != 404:
            raise GitHubError(f"Lecture de {path} impossible") from e
    try:
        r = gh.rest.repos.create_or_update_file_contents(
            owner, name, path, message=message, branch=branch, sha=sha,
            content=base64.b64encode(content.encode()).decode(),
        ).parsed_data
    except RequestFailed as e:
        raise GitHubError(f"Commit de {path} refusé ({e.response.status_code})") from e
    return r.commit.sha
