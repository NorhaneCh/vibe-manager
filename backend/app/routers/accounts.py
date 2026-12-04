import re
from typing import Literal

from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import func, select

from ..config import get_settings
from ..deps import DB, CurrentUser, UserProject, check_account
from ..models import Account, ApiToken, Commit, Membership, Project
from ..schemas import AccountCreate, AccountOut, ProjectCard, ProjectCreate, ProjectUpdate, TokenCreate, TokenCreated, TokenOut
from ..security import new_api_token
from ..services import git, github
from ..services.commits import brief, latest_with
from ..services.diff import compter_statuts, compter_tests
from ..services.sync_git import synchroniser

router = APIRouter(prefix="/api", tags=["comptes et projets"])


# ------------------------------------------------------------------ comptes


@router.get("/accounts", response_model=list[AccountOut])
def list_accounts(user: CurrentUser, db: DB) -> list[AccountOut]:
    rows = db.execute(
        select(Account, Membership.role, func.count(Project.id))
        .join(Membership, Membership.account_id == Account.id)
        .outerjoin(Project, Project.account_id == Account.id)
        .where(Membership.user_id == user.id)
        .group_by(Account.id, Membership.role)
        .order_by(Account.name)
    ).all()
    return [AccountOut(id=a.id, name=a.name, role=role, projects_count=n,
                       git_provider=a.git_connection.provider if a.git_connection else None,
                       git_login=a.git_connection.login if a.git_connection else None) for a, role, n in rows]


@router.post("/accounts", response_model=AccountOut, status_code=201)
def create_account(body: AccountCreate, user: CurrentUser, db: DB) -> AccountOut:
    acc = Account(name=body.name)
    db.add(acc)
    db.flush()
    db.add(Membership(user_id=user.id, account_id=acc.id, role="owner"))
    db.commit()
    return AccountOut(id=acc.id, name=acc.name, role="owner", projects_count=0)


# ------------------------------------------------------------------ projets


def project_card(db, p: Project) -> ProjectCard:
    last = db.scalar(select(Commit).where(Commit.project_id == p.id).order_by(Commit.committed_at.desc(), Commit.id.desc()).limit(1))
    b = latest_with(db, p.id, "besoins")
    cov = latest_with(db, p.id, "coverage")
    t = latest_with(db, p.id, "tests")
    tc = compter_tests(t.tests) if t else None
    return ProjectCard(
        id=p.id, account_id=p.account_id, name=p.name, provider=p.provider, repo=p.repo, status=p.status, default_branch=p.default_branch,
        last_commit=brief(last), last_sync_at=p.last_sync_at,
        besoins_count=compter_statuts(b.besoins)["actifs"] if b else None,
        coverage=cov.coverage["global"]["taux"] if cov else None,
        tests_passed=tc["passe"] if tc else None, tests_total=tc["total"] if tc else None,
    )


@router.get("/accounts/{account_id}/projects", response_model=list[ProjectCard])
def list_projects(
    account_id: int, user: CurrentUser, db: DB,
    status_: str = Query("all", alias="status", pattern="^(all|active|archived)$"),
    q: str | None = None,
) -> list[ProjectCard]:
    check_account(db, user, account_id)
    stmt = select(Project).where(Project.account_id == account_id)
    if status_ != "all":
        stmt = stmt.where(Project.status == status_)
    if q:
        like = f"%{q.lower()}%"
        stmt = stmt.where(func.lower(Project.name).like(like) | func.lower(func.coalesce(Project.repo, "")).like(like))
    projects = db.scalars(stmt).all()
    cards = [project_card(db, p) for p in projects]
    # actifs d'abord, puis par activité récente
    return sorted(cards, key=lambda c: (c.status != "active", -(c.last_commit.committed_at.timestamp() if c.last_commit else 0)))


@router.post("/accounts/{account_id}/projects", response_model=ProjectCard, status_code=201)
def create_project(account_id: int, body: ProjectCreate, user: CurrentUser, db: DB) -> ProjectCard:
    account = check_account(db, user, account_id).account
    repo, branch = body.repo, body.default_branch
    if body.creer_depot:
        repo, branch = _creer_depot_github(user, account, body)
    p = Project(account_id=account_id, name=body.name, provider=body.provider, repo=repo, default_branch=branch,
                created_by_id=user.id)
    db.add(p)
    db.commit()
    return project_card(db, p)


def _creer_depot_github(user, account, body: ProjectCreate) -> tuple[str, str]:
    """Crée le dépôt sur le compte GitHub associé au compte Vibe Manager, sinon sur le premier compte GitHub relié."""
    if body.provider != "github":
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "La création de dépôt n'est possible que sur GitHub.")
    conns = [c for c in user.git_connections if c.provider == "github"]
    if not conns:
        raise HTTPException(status.HTTP_400_BAD_REQUEST,
                            "Reliez d'abord un compte GitHub (Nouveau projet → Importer de GitHub) pour créer le dépôt.")
    conn = next((c for c in conns if account is not None and c.id == account.git_connection_id), conns[0])
    nom = body.nom_depot or re.sub(r"[^A-Za-z0-9._-]+", "-", body.name.strip()).strip("-.") or "projet"
    try:
        r = github.create_repo(conn.token, nom, body.prive)
    except github.GitHubError as e:
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, str(e)) from e
    return r["full_name"], r["default_branch"]


@router.get("/projects/{project_id}", response_model=ProjectCard)
def get_project(project: UserProject, db: DB) -> ProjectCard:
    return project_card(db, project)


@router.post("/projects/{project_id}/synchro-git")
def synchro_git(project: UserProject, user: CurrentUser, db: DB) -> dict:
    """Appelée à l'ouverture d'un projet : met le Hub à jour avec le dernier commit GitHub de la branche suivie."""
    return synchroniser(db, project, user)


@router.patch("/projects/{project_id}", response_model=ProjectCard)
def update_project(body: ProjectUpdate, project: UserProject, user: CurrentUser, db: DB) -> ProjectCard:
    if body.account_id is not None:
        check_account(db, user, body.account_id)  # l'utilisateur doit être membre du compte de destination
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(project, k, v)
    db.commit()
    return project_card(db, project)


@router.delete("/projects/{project_id}", status_code=204)
def delete_project(project: UserProject, db: DB) -> None:
    db.delete(project)
    db.commit()


# ------------------------------------------------------------------ clés API du plugin


@router.get("/projects/{project_id}/tokens", response_model=list[TokenOut])
def list_tokens(project: UserProject) -> list[ApiToken]:
    return sorted(project.tokens, key=lambda t: t.created_at, reverse=True)


@router.post("/projects/{project_id}/tokens", response_model=TokenCreated, status_code=201)
def create_token(body: TokenCreate, project: UserProject, db: DB) -> TokenCreated:
    token, prefix, h = new_api_token()
    t = ApiToken(project_id=project.id, name=body.name, prefix=prefix, token_hash=h)
    db.add(t)
    db.commit()
    return TokenCreated(id=t.id, name=t.name, prefix=t.prefix, created_at=t.created_at, last_used_at=None, token=token)


@router.delete("/projects/{project_id}/tokens/{token_id}", status_code=204)
def delete_token(token_id: int, project: UserProject, db: DB) -> None:
    t = db.get(ApiToken, token_id)
    if not t or t.project_id != project.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Clé introuvable")
    db.delete(t)
    db.commit()


# ------------------------------------------------------------------ dépôts GitHub / GitLab


@router.get("/git/{provider}/repos")
def git_repos(provider: Literal["github", "gitlab"], user: CurrentUser, db: DB) -> dict:
    """Dépôts de l'utilisateur pour l'écran « Importer un dépôt », avec les projets déjà importés."""
    imported = {(p.repo or "").lower(): p.id for p in db.scalars(
        select(Project).join(Membership, Membership.account_id == Project.account_id)
        .where(Membership.user_id == user.id, Project.provider == provider))}
    conns = [c for c in user.git_connections if c.provider == provider]
    out = {"provider": provider, "configured": git.configured(provider), "connected": bool(conns), "demo": False,
           "accounts": [c.login for c in conns],
           "permissions_url": git.module(provider).permissions_url() if git.configured(provider) else None, "repos": []}
    if conns:
        # compte Vibe Manager associé à chaque compte Git : c'est là que le projet sera rangé par défaut
        linked = {m.account.git_connection_id: m.account_id for m in user.memberships if m.account.git_connection_id}
        repos, seen = [], set()
        for c in conns:  # dépôts de tous les comptes reliés, sans doublon
            try:
                for r in git.module(provider).list_repos(c.token):
                    if r["full_name"] not in seen:
                        seen.add(r["full_name"])
                        repos.append({**r, "via": c.login, "account_id": linked.get(c.id)})
            except Exception as e:  # noqa: BLE001
                if getattr(getattr(e, "response", None), "status_code", None) == 401:
                    raise HTTPException(status.HTTP_502_BAD_GATEWAY, f"L'accès {git.LABELS[provider]} de {c.login} a expiré "
                                        "ou a été révoqué : reconnectez ce compte.") from e
                raise HTTPException(status.HTTP_502_BAD_GATEWAY, f"{git.LABELS[provider]} ne répond pas ({c.login})") from e
    elif not git.configured(provider) and get_settings().allow_dev_login:
        repos, out["demo"] = git.demo_repos(provider), True
    else:
        return out
    out["repos"] = [{**r, "project_id": imported.get(r["full_name"].lower())} for r in repos]
    return out
