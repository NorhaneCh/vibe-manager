"""Accès à GitLab (gitlab.com ou instance auto-hébergée) : OAuth, projets de l'utilisateur, infos d'un commit."""
from datetime import datetime
from urllib.parse import quote, urlencode

import httpx

from ..config import get_settings
from .github import CommitInfo, GitHubError as GitError, GitHubUser as GitUser

SCOPES = "read_user read_api"


def _base() -> str:
    return get_settings().gitlab_url.rstrip("/")


def authorize_url(state: str, redirect_uri: str, choose_account: bool = False) -> str:  # noqa: ARG001
    q = {"client_id": get_settings().gitlab_client_id, "redirect_uri": redirect_uri, "response_type": "code",
         "scope": SCOPES, "state": state}
    return f"{_base()}/oauth/authorize?{urlencode(q)}"


def exchange_code(code: str, redirect_uri: str) -> str:
    s = get_settings()
    r = httpx.post(f"{_base()}/oauth/token", timeout=15, data={
        "client_id": s.gitlab_client_id, "client_secret": s.gitlab_client_secret, "code": code,
        "grant_type": "authorization_code", "redirect_uri": redirect_uri,
    })
    token = r.json().get("access_token") if r.status_code == 200 else None
    if not token:
        raise GitError("Échange du code GitLab refusé")
    return token


def _get(token: str | None, path: str, **params) -> httpx.Response:
    headers = {"Authorization": f"Bearer {token}"} if token else {}
    return httpx.get(f"{_base()}/api/v4{path}", headers=headers, params=params, timeout=15)


def get_user(token: str) -> GitUser:
    r = _get(token, "/user")
    if r.status_code != 200:
        raise GitError("Profil GitLab illisible")
    u = r.json()
    return GitUser(id=u["id"], login=u["username"], name=u.get("name"), avatar_url=u.get("avatar_url"))


def list_repos(token: str) -> list[dict]:
    r = _get(token, "/projects", membership="true", order_by="last_activity_at", per_page=100, simple="true")
    if r.status_code != 200:
        raise GitError("Liste des projets GitLab illisible")
    return [{
        "full_name": p["path_with_namespace"], "owner": p["namespace"]["full_path"],
        "owner_avatar": p["namespace"].get("avatar_url"), "name": p["path"],
        "private": p.get("visibility", "private") != "public", "default_branch": p.get("default_branch") or "main",
        "description": p.get("description"), "updated_at": p.get("last_activity_at"),
    } for p in r.json()]


def commit_info(token: str | None, repo: str, sha: str) -> CommitInfo | None:
    try:
        r = _get(token, f"/projects/{quote(repo, safe='')}/repository/commits/{sha}")
    except httpx.HTTPError:
        return None
    if r.status_code != 200:
        return None
    c = r.json()
    date = c.get("committed_date")
    return CommitInfo(sha=c["id"], message=c.get("message"), author=c.get("author_name"),
                      date=datetime.fromisoformat(date) if date else None)


def permissions_url() -> str:
    return f"{_base()}/-/user_settings/applications"
