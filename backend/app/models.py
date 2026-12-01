"""Tables de la base. Les données envoyées par le plugin sont historisées par commit (table `commits`)."""
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import JSON, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.types import DateTime as _DateTime, TypeDecorator
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .db import Base


def now() -> datetime:
    return datetime.now(UTC)


class DateTime(TypeDecorator):
    """Date toujours en UTC avec fuseau, y compris sous SQLite (qui ne stocke pas le fuseau)."""

    impl = _DateTime(timezone=True)
    cache_ok = True

    def __init__(self, timezone: bool = True) -> None:
        super().__init__()

    def process_bind_param(self, value, dialect):
        if value is not None and value.tzinfo is None:
            value = value.replace(tzinfo=UTC)
        return value.astimezone(UTC) if value is not None else None

    def process_result_value(self, value, dialect):
        if value is not None and value.tzinfo is None:
            value = value.replace(tzinfo=UTC)
        return value


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    github_id: Mapped[int | None] = mapped_column(Integer, unique=True)
    login: Mapped[str] = mapped_column(String(100), unique=True)
    name: Mapped[str | None] = mapped_column(String(200))
    avatar_url: Mapped[str | None] = mapped_column(String(500))
    # Anciennes colonnes (un seul compte par fournisseur), remplacées par git_connections
    github_token: Mapped[str | None] = mapped_column(String(255))
    gitlab_id: Mapped[int | None] = mapped_column(Integer, unique=True)
    gitlab_token: Mapped[str | None] = mapped_column(String(255))
    theme: Mapped[str] = mapped_column(String(10), default="light")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)

    memberships: Mapped[list["Membership"]] = relationship(back_populates="user", cascade="all, delete-orphan")
    git_connections: Mapped[list["GitConnection"]] = relationship(
        back_populates="user", cascade="all, delete-orphan", order_by="GitConnection.created_at"
    )

    def tokens(self, provider: str) -> list[str]:
        return [c.token for c in self.git_connections if c.provider == provider]


class GitConnection(Base):
    """Un compte GitHub ou GitLab relié à un utilisateur. Un utilisateur peut en relier plusieurs."""

    __tablename__ = "git_connections"
    __table_args__ = (UniqueConstraint("provider", "remote_id", name="uq_git_connection_remote"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    provider: Mapped[str] = mapped_column(String(20))  # github | gitlab
    remote_id: Mapped[int] = mapped_column(Integer)
    login: Mapped[str] = mapped_column(String(100))
    name: Mapped[str | None] = mapped_column(String(200))
    avatar_url: Mapped[str | None] = mapped_column(String(500))
    token: Mapped[str] = mapped_column(String(255))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)

    user: Mapped[User] = relationship(back_populates="git_connections")


class Account(Base):
    """Un compte regroupe des projets (ex. « Compte Fremia »). Un utilisateur peut en avoir plusieurs."""

    __tablename__ = "accounts"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(100))
    # Compte GitHub/GitLab dont ce compte Vibe Manager reçoit les projets importés (facultatif)
    git_connection_id: Mapped[int | None] = mapped_column(ForeignKey("git_connections.id", ondelete="SET NULL"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)

    git_connection: Mapped["GitConnection | None"] = relationship()
    memberships: Mapped[list["Membership"]] = relationship(back_populates="account", cascade="all, delete-orphan")
    projects: Mapped[list["Project"]] = relationship(back_populates="account", cascade="all, delete-orphan")


class Membership(Base):
    __tablename__ = "memberships"
    __table_args__ = (UniqueConstraint("user_id", "account_id"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    account_id: Mapped[int] = mapped_column(ForeignKey("accounts.id", ondelete="CASCADE"))
    role: Mapped[str] = mapped_column(String(20), default="owner")

    user: Mapped[User] = relationship(back_populates="memberships")
    account: Mapped[Account] = relationship(back_populates="memberships")


class Project(Base):
    __tablename__ = "projects"

    id: Mapped[int] = mapped_column(primary_key=True)
    account_id: Mapped[int] = mapped_column(ForeignKey("accounts.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(200))
    provider: Mapped[str] = mapped_column(String(20), default="github", server_default="github")  # github | gitlab
    repo: Mapped[str | None] = mapped_column(String(300))  # "owner/name" (GitLab : "groupe/sous-groupe/nom")
    default_branch: Mapped[str] = mapped_column(String(100), default="main")
    status: Mapped[str] = mapped_column(String(20), default="active")  # active | archived
    created_by_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    last_sync_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    account: Mapped[Account] = relationship(back_populates="projects")
    created_by: Mapped[User | None] = relationship()
    commits: Mapped[list["Commit"]] = relationship(back_populates="project", cascade="all, delete-orphan")
    tokens: Mapped[list["ApiToken"]] = relationship(back_populates="project", cascade="all, delete-orphan")


class ApiToken(Base):
    """Clé API utilisée par le plugin. Seule l'empreinte SHA-256 est stockée."""

    __tablename__ = "api_tokens"

    id: Mapped[int] = mapped_column(primary_key=True)
    project_id: Mapped[int] = mapped_column(ForeignKey("projects.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(100), default="Plugin")
    prefix: Mapped[str] = mapped_column(String(16))
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    last_used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    project: Mapped[Project] = relationship(back_populates="tokens")


class Commit(Base):
    """Un commit du dépôt et tout ce que le plugin a envoyé pour ce commit."""

    __tablename__ = "commits"
    __table_args__ = (UniqueConstraint("project_id", "sha"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    project_id: Mapped[int] = mapped_column(ForeignKey("projects.id", ondelete="CASCADE"), index=True)
    sha: Mapped[str] = mapped_column(String(40))
    message: Mapped[str | None] = mapped_column(Text)
    author: Mapped[str | None] = mapped_column(String(200))
    branch: Mapped[str | None] = mapped_column(String(100))
    committed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now, index=True)
    received_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)

    besoins: Mapped[dict[str, Any] | None] = mapped_column(JSON)
    architecture: Mapped[dict[str, Any] | None] = mapped_column(JSON)
    architecture_md: Mapped[str | None] = mapped_column(Text)
    coverage: Mapped[dict[str, Any] | None] = mapped_column(JSON)
    tests: Mapped[dict[str, Any] | None] = mapped_column(JSON)

    project: Mapped[Project] = relationship(back_populates="commits")

    @property
    def short_sha(self) -> str:
        return self.sha[:7]
