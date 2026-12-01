"""Recherche et création des commits (une ligne par commit et par projet)."""
from datetime import UTC, datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..models import Commit, Project
from ..schemas import CommitBrief, InfosCommit
from . import git


def find_commit(db: Session, project_id: int, sha: str) -> Commit | None:
    """Trouve un commit par SHA complet ou abrégé (le plugin envoie les deux selon le fichier)."""
    sha = sha.lower()
    candidats = db.scalars(select(Commit).where(Commit.project_id == project_id, Commit.sha.startswith(sha[:7]))).all()
    for c in candidats:
        if c.sha.startswith(sha) or sha.startswith(c.sha):
            return c
    return None


def get_or_create_commit(db: Session, project: Project, infos: InfosCommit) -> Commit:
    sha = (infos.commit or f"local{int(datetime.now(UTC).timestamp())}").lower()
    c = find_commit(db, project.id, sha)
    if c is None:
        c = Commit(project_id=project.id, sha=sha, committed_at=infos.date or datetime.now(UTC))
        db.add(c)
        _enrichir_depuis_github(c, project)
    else:
        if len(sha) > len(c.sha):
            c.sha = sha  # on garde la version complète du SHA
        if not c.author and not infos.auteur:
            # commit pas encore poussé lors du premier envoi : GitHub le connaît peut-être maintenant
            _enrichir_depuis_github(c, project)
    if infos.message:
        c.message = infos.message
    if infos.auteur:
        c.author = infos.auteur
    if infos.date:
        c.committed_at = infos.date
    if infos.branche:
        c.branch = infos.branche
    c.branch = c.branch or project.default_branch
    c.received_at = datetime.now(UTC)
    project.last_sync_at = c.received_at
    return c


def _enrichir_depuis_github(c: Commit, project: Project) -> None:
    if not project.repo or c.sha.startswith("local"):
        return
    info = None
    # on essaie chaque compte relié (le dépôt peut appartenir à l'un ou l'autre), puis sans jeton (dépôt public)
    for token in [*git.user_tokens(project.created_by, project.provider), None]:
        info = git.module(project.provider).commit_info(token, project.repo, c.sha)
        if info:
            break
    if info:
        c.sha = info.sha
        c.message = info.message
        c.author = info.author
        if info.date:
            c.committed_at = info.date


def brief(c: Commit | None) -> CommitBrief | None:
    if c is None:
        return None
    return CommitBrief(sha=c.sha, short_sha=c.short_sha, message=c.message, author=c.author, branch=c.branch, committed_at=c.committed_at)


def commits_with(db: Session, project_id: int, field: str) -> list[Commit]:
    """Commits du projet ayant reçu un type de données, du plus ancien au plus récent."""
    col = getattr(Commit, field)
    return list(db.scalars(
        select(Commit).where(Commit.project_id == project_id, col.is_not(None)).order_by(Commit.committed_at, Commit.id)
    ))


def latest_with(db: Session, project_id: int, field: str) -> Commit | None:
    col = getattr(Commit, field)
    return db.scalar(
        select(Commit).where(Commit.project_id == project_id, col.is_not(None))
        .order_by(Commit.committed_at.desc(), Commit.id.desc()).limit(1)
    )


def pick(commits: list[Commit], sha: str | None) -> tuple[Commit | None, Commit | None]:
    """Renvoie (commit choisi, commit précédent dans la liste). Par défaut le dernier."""
    if not commits:
        return None, None
    idx = len(commits) - 1
    if sha:
        sha = sha.lower()
        found = [i for i, c in enumerate(commits) if c.sha.startswith(sha) or sha.startswith(c.sha)]
        if not found:
            return None, None
        idx = found[0]
    return commits[idx], commits[idx - 1] if idx > 0 else None
