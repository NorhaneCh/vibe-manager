from datetime import UTC, datetime
from typing import Annotated

from fastapi import Depends, Header, HTTPException, Path, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from .db import get_db
from .models import ApiToken, Membership, Project, User
from .security import decode_jwt, hash_token

DB = Annotated[Session, Depends(get_db)]


def _bearer(authorization: str | None) -> str:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Authentification requise")
    return authorization[7:].strip()


def current_user(db: DB, authorization: Annotated[str | None, Header()] = None) -> User:
    user_id = decode_jwt(_bearer(authorization))
    user = db.get(User, user_id) if user_id else None
    if not user:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Session invalide ou expirée")
    return user


CurrentUser = Annotated[User, Depends(current_user)]


def check_account(db: Session, user: User, account_id: int) -> Membership:
    m = db.scalar(select(Membership).where(Membership.user_id == user.id, Membership.account_id == account_id))
    if not m:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Compte introuvable")
    return m


def user_project(db: DB, user: CurrentUser, project_id: Annotated[int, Path()]) -> Project:
    project = db.get(Project, project_id)
    if not project:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Projet introuvable")
    check_account(db, user, project.account_id)
    return project


UserProject = Annotated[Project, Depends(user_project)]


def plugin_project(db: DB, project_id: Annotated[int, Path()], authorization: Annotated[str | None, Header()] = None) -> Project:
    """Projet authentifié par la clé API du plugin (en-tête Authorization: Bearer vh_…)."""
    token = db.scalar(select(ApiToken).where(ApiToken.token_hash == hash_token(_bearer(authorization))))
    if not token:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Clé API invalide")
    if token.project_id != project_id:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Cette clé API ne correspond pas à ce projet")
    token.last_used_at = datetime.now(UTC)
    return token.project


PluginProject = Annotated[Project, Depends(plugin_project)]
