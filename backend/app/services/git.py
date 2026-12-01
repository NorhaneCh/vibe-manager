"""Interface commune aux fournisseurs de dépôts Git (GitHub, GitLab)."""
from types import ModuleType

from ..config import get_settings
from ..models import User
from . import github, gitlab

PROVIDERS: dict[str, ModuleType] = {"github": github, "gitlab": gitlab}
LABELS = {"github": "GitHub", "gitlab": "GitLab"}


def module(provider: str) -> ModuleType:
    return PROVIDERS[provider]


def configured(provider: str) -> bool:
    s = get_settings()
    return bool(s.github_client_id if provider == "github" else s.gitlab_client_id)


def user_tokens(user: User | None, provider: str) -> list[str]:
    """Jetons de tous les comptes GitHub/GitLab reliés à l'utilisateur."""
    return user.tokens(provider) if user else []


# Dépôts affichés en développement local quand l'OAuth n'est pas configuré (ALLOW_DEV_LOGIN=true),
# pour pouvoir essayer le parcours d'import. Toujours signalés comme « démo » dans l'interface.
DEMO_REPOS = {
    "github": [
        ("nadjidatie", "vibe-manager", "main", False), ("nadjidatie", "Article_roumanie", "main", False),
        ("nadjidatie", "portfolio", "main", False), ("L3-MIAGE-GRENOBLE", "projet-tutore", "main", True),
        ("M1-MIAGE-GRENOBLE", "gestion-stock", "develop", True), ("M1-MIAGE-GRENOBLE", "meteo-app", "main", True),
    ],
    "gitlab": [
        ("nadjidatie", "notes-de-cours", "main", True), ("uga/miage", "outil-planning", "main", True),
    ],
}


def demo_repos(provider: str) -> list[dict]:
    from datetime import UTC, datetime, timedelta

    now = datetime.now(UTC)
    return [{"full_name": f"{o}/{n}", "owner": o, "owner_avatar": None, "name": n, "private": p, "default_branch": b,
             "description": None, "updated_at": (now - timedelta(days=3 * i + 1)).isoformat()}
            for i, (o, n, b, p) in enumerate(DEMO_REPOS[provider])]
