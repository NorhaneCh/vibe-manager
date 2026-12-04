"""Connexion GitLab, liaison GitHub/GitLab à un compte existant et écran « Importer un dépôt »."""
from urllib.parse import parse_qs, urlparse

import httpx
import pytest

from app.config import get_settings
from app.services import github, gitlab


def _state(location: str) -> str:
    return parse_qs(urlparse(location).query)["state"][0]


@pytest.fixture
def providers(monkeypatch):
    s = get_settings()
    monkeypatch.setattr(s, "github_client_id", "gh-id")
    monkeypatch.setattr(s, "gitlab_client_id", "gl-id")
    monkeypatch.setattr(github, "exchange_code", lambda code, uri: "gho_tok")
    monkeypatch.setattr(github, "get_user", lambda t: github.GitHubUser(id=1, login="alice", name="Alice", avatar_url=None))
    monkeypatch.setattr(gitlab, "exchange_code", lambda code, uri: "glpat_tok")
    monkeypatch.setattr(gitlab, "get_user", lambda t: github.GitHubUser(id=9, login="alice", name="Alice GL", avatar_url="a.png"))


def test_config_des_fournisseurs(client, providers):
    assert client.get("/api/auth/config").json() == {"github": True, "gitlab": True, "dev_login": True}


def test_connexion_gitlab(client, providers):
    r = client.get("/api/auth/gitlab/login", follow_redirects=False)
    assert r.headers["location"].startswith("https://gitlab.com/oauth/authorize")
    ok = client.get("/api/auth/gitlab/callback", params={"code": "c", "state": _state(r.headers["location"])}, follow_redirects=False)
    token = ok.headers["location"].split("token=")[1]
    me = client.get("/api/me", headers={"Authorization": f"Bearer {token}"}).json()
    assert me["gitlab_connected"] and not me["github_connected"] and me["login"] == "alice"


def test_etat_oauth_falsifie_refuse(client, providers):
    r = client.get("/api/auth/github/login", follow_redirects=False)
    bad = client.get("/api/auth/gitlab/callback", params={"code": "c", "state": _state(r.headers["location"])}, follow_redirects=False)
    assert "erreur=etat" in bad.headers["location"]  # cookie émis pour GitHub, rappel GitLab


def test_lier_github_a_un_compte_existant(client, auth, providers):
    link = client.post("/api/auth/github/link", headers=auth).json()["url"]
    r = client.get(link, follow_redirects=False)
    ok = client.get("/api/auth/github/callback", params={"code": "c", "state": _state(r.headers["location"])}, follow_redirects=False)
    assert ok.headers["location"].endswith("/projets/nouveau?fournisseur=github")
    assert client.get("/api/me", headers=auth).json()["github_connected"] is True
    conns = client.get("/api/me/connections", headers=auth).json()
    assert [(c["provider"], c["login"]) for c in conns] == [("github", "alice")]
    assert client.delete(f"/api/me/connections/{conns[0]['id']}", headers=auth).status_code == 204
    assert client.get("/api/me", headers=auth).json()["github_connected"] is False
    assert client.delete(f"/api/me/connections/{conns[0]['id']}", headers=auth).status_code == 404


def test_lien_expire_refuse(client, providers):
    assert client.get("/api/auth/github/login", params={"link": "faux"}, follow_redirects=False).status_code == 400


def test_fournisseur_non_configure(client, auth):
    assert client.get("/api/auth/gitlab/login", follow_redirects=False).status_code == 503
    assert client.post("/api/auth/github/link", headers=auth).status_code == 503


def test_depots_de_demo_en_local(client, auth, project):
    r = client.get("/api/git/github/repos", headers=auth).json()
    assert r["demo"] is True and r["connected"] is False and len(r["repos"]) >= 3
    assert {"owner", "name", "default_branch", "updated_at", "project_id"} <= r["repos"][0].keys()


def test_depots_connectes_et_deja_importes(client, auth, project, providers, monkeypatch):
    link = client.post("/api/auth/github/link", headers=auth).json()["url"]
    r = client.get(link, follow_redirects=False)
    client.get("/api/auth/github/callback", params={"code": "c", "state": _state(r.headers["location"])}, follow_redirects=False)
    monkeypatch.setattr(github, "list_repos", lambda t: [
        {"full_name": "alice/demo", "owner": "alice", "owner_avatar": None, "name": "demo", "private": False,
         "default_branch": "main", "description": None, "updated_at": None},
        {"full_name": "org/autre", "owner": "org", "owner_avatar": None, "name": "autre", "private": True,
         "default_branch": "dev", "description": None, "updated_at": None},
    ])
    r = client.get("/api/git/github/repos", headers=auth).json()
    assert r["connected"] and not r["demo"] and "gh-id" in r["permissions_url"]
    assert {x["full_name"]: x["project_id"] for x in r["repos"]} == {"alice/demo": project["id"], "org/autre": None}


def test_depots_non_connectes_sans_mode_dev(client, auth, providers, monkeypatch):
    monkeypatch.setattr(get_settings(), "allow_dev_login", False)
    r = client.get("/api/git/gitlab/repos", headers=auth).json()
    assert r["connected"] is False and r["repos"] == []


def test_import_d_un_projet_gitlab(client, auth, project):
    acc = project["account_id"]
    p = client.post(f"/api/accounts/{acc}/projects", headers=auth,
                    json={"name": "Planning", "provider": "gitlab", "repo": "uga/miage/outil-planning", "default_branch": "main"}).json()
    assert p["provider"] == "gitlab" and p["repo"] == "uga/miage/outil-planning"


def test_service_gitlab(monkeypatch):
    calls = []

    def fake_get(url, headers=None, params=None, timeout=None):
        calls.append(url)
        if url.endswith("/user"):
            return httpx.Response(200, json={"id": 3, "username": "bob", "name": "Bob", "avatar_url": None})
        if url.endswith("/projects"):
            return httpx.Response(200, json=[{"path_with_namespace": "g/s/p", "path": "p", "namespace": {"full_path": "g/s"},
                                              "visibility": "private", "default_branch": "main", "last_activity_at": "2026-11-01T10:00:00Z"}])
        return httpx.Response(200, json={"id": "f" * 40, "message": "fix", "author_name": "Bob", "committed_date": "2026-11-01T10:00:00+00:00"})

    monkeypatch.setattr(httpx, "get", fake_get)
    assert gitlab.get_user("t").login == "bob"
    assert gitlab.list_repos("t")[0] | {} == {"full_name": "g/s/p", "owner": "g/s", "owner_avatar": None, "name": "p", "private": True,
                                              "default_branch": "main", "description": None, "updated_at": "2026-11-01T10:00:00Z"}
    c = gitlab.commit_info("t", "g/s/p", "fff")
    assert c.author == "Bob" and c.date.year == 2026
    assert "g%2Fs%2Fp" in calls[-1]
    monkeypatch.setattr(httpx, "post", lambda *a, **k: httpx.Response(200, json={"access_token": "x"}))
    assert gitlab.exchange_code("c", "uri") == "x"
    assert "oauth/authorize" in gitlab.authorize_url("s", "uri") and "applications" in gitlab.permissions_url()


def _link(client, auth, provider, cible="import"):
    url = client.post(f"/api/auth/{provider}/link", params={"cible": cible}, headers=auth).json()["url"]
    r = client.get(url, follow_redirects=False)
    return r, client.get(f"/api/auth/{provider}/callback", params={"code": "c", "state": _state(r.headers["location"])},
                         follow_redirects=False)


def test_ajouter_plusieurs_comptes_github(client, auth, providers, monkeypatch):
    r, ok = _link(client, auth, "github", cible="compte")
    assert "prompt=select_account" in r.headers["location"]
    assert "/?compte=" in ok.headers["location"] and "connecte=github" in ok.headers["location"]
    # deuxième compte GitHub (une organisation de travail, par exemple)
    monkeypatch.setattr(github, "get_user", lambda t: github.GitHubUser(id=2, login="alice-pro", name="Alice Pro", avatar_url=None))
    _link(client, auth, "github", cible="compte")
    conns = client.get("/api/me/connections", headers=auth).json()
    assert [c["login"] for c in conns] == ["alice", "alice-pro"]
    noms = [a["name"] for a in client.get("/api/accounts", headers=auth).json()]
    assert {"Alice", "Alice Pro"} <= set(noms)
    # le même compte relié deux fois ne crée ni doublon ni nouvel espace
    _link(client, auth, "github", cible="compte")
    assert len(client.get("/api/me/connections", headers=auth).json()) == 2
    assert len(client.get("/api/accounts", headers=auth).json()) == len(noms)

    # les dépôts des deux comptes sont réunis
    monkeypatch.setattr(github, "list_repos", lambda t: [
        {"full_name": "alice/a" if t == "gho_tok" else "acme/b", "owner": "x", "owner_avatar": None, "name": "n",
         "private": False, "default_branch": "main", "description": None, "updated_at": None}])
    r = client.get("/api/git/github/repos", headers=auth).json()
    assert r["accounts"] == ["alice", "alice-pro"] and len(r["repos"]) == 1  # même jeton factice pour les deux


def test_compte_git_deja_relie_a_un_autre_utilisateur(client, auth, providers):
    _link(client, auth, "github")
    other = client.post("/api/auth/dev-login", params={"login": "bob"}).json()["token"]
    _, ko = _link(client, {"Authorization": f"Bearer {other}"}, "github")
    assert "erreur=deja_lie" in ko.headers["location"]


def test_connexion_par_un_compte_relie(client, auth, providers):
    _link(client, auth, "gitlab")
    r = client.get("/api/auth/gitlab/login", follow_redirects=False)
    ok = client.get("/api/auth/gitlab/callback", params={"code": "c", "state": _state(r.headers["location"])}, follow_redirects=False)
    token = ok.headers["location"].split("token=")[1]
    assert client.get("/api/me", headers={"Authorization": f"Bearer {token}"}).json()["login"] == "alice"  # même utilisateur


def test_compte_cree_pour_un_compte_git_et_projets_ranges_dedans(client, auth, project, providers, monkeypatch):
    _, ok = _link(client, auth, "github", cible="compte")
    acc_id = int(ok.headers["location"].split("compte=")[1].split("&")[0])
    acc = next(a for a in client.get("/api/accounts", headers=auth).json() if a["id"] == acc_id)
    assert (acc["name"], acc["git_provider"], acc["git_login"]) == ("Alice", "github", "alice")
    monkeypatch.setattr(github, "list_repos", lambda t: [{"full_name": "alice/x", "owner": "alice", "owner_avatar": None,
                        "name": "x", "private": False, "default_branch": "main", "description": None, "updated_at": None}])
    repo = client.get("/api/git/github/repos", headers=auth).json()["repos"][0]
    assert repo["account_id"] == acc_id  # le dépôt sera rangé dans le compte associé à ce compte GitHub


def test_deplacer_un_projet_dans_un_autre_compte(client, auth, project):
    autre = client.post("/api/accounts", json={"name": "Perso"}, headers=auth).json()
    r = client.patch(f"/api/projects/{project['id']}", json={"account_id": autre["id"]}, headers=auth)
    assert r.json()["account_id"] == autre["id"]
    assert client.get(f"/api/accounts/{project['account_id']}/projects", headers=auth).json() == []
    bob = client.post("/api/auth/dev-login", params={"login": "bob"}).json()["token"]
    compte_bob = client.get("/api/accounts", headers={"Authorization": f"Bearer {bob}"}).json()[0]["id"]
    assert client.patch(f"/api/projects/{project['id']}", json={"account_id": compte_bob}, headers=auth).status_code == 404


def test_erreur_github_visible_pendant_l_ajout(client, auth, providers, monkeypatch):
    def boom(t):
        raise RuntimeError("GitHub client has already been collected")
    monkeypatch.setattr(github, "get_user", boom)
    _, ko = _link(client, auth, "github", cible="compte")
    assert "/?erreur=github&detail=RuntimeError" in ko.headers["location"]  # la cause est affichée en local
    _, ko = _link(client, auth, "github")
    assert "/projets/nouveau?fournisseur=github&erreur=github" in ko.headers["location"]


def test_nouveau_projet_cree_aussi_le_depot_github(client, auth, project, providers, monkeypatch):
    acc = client.get("/api/accounts", headers=auth).json()[0]["id"]
    # sans compte GitHub relié : refus clair
    r = client.post(f"/api/accounts/{acc}/projects", headers=auth, json={"name": "Mon appli", "creer_depot": True})
    assert r.status_code == 400 and "Reliez d'abord un compte GitHub" in r.json()["detail"]

    _link(client, auth, "github")
    appels = []

    def faux_create_repo(token, name, private, description=None):
        appels.append((token, name, private))
        if name == "deja-la":
            raise github.GitHubError("Un dépôt « deja-la » existe déjà sur votre compte GitHub.")
        return {"full_name": f"alice/{name}", "default_branch": "main"}

    monkeypatch.setattr(github, "create_repo", faux_create_repo)
    p = client.post(f"/api/accounts/{acc}/projects", headers=auth, json={"name": "Mon appli", "creer_depot": True, "prive": False}).json()
    assert (p["repo"], p["default_branch"]) == ("alice/Mon-appli", "main")
    assert appels == [("gho_tok", "Mon-appli", False)]

    r = client.post(f"/api/accounts/{acc}/projects", headers=auth, json={"name": "X", "creer_depot": True, "nom_depot": "deja-la"})
    assert r.status_code == 502 and "existe déjà" in r.json()["detail"]
