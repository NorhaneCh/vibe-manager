from datetime import UTC, datetime, timedelta
from urllib.parse import parse_qs, urlparse

from app.services import github

from .conftest import besoin

T0 = datetime(2026, 11, 1, tzinfo=UTC)


def envoyer_besoins(client, project, sha, besoins, jours=0):
    return client.post(f"/api/projects/{project['id']}/besoins", headers=project["plugin"], json={
        "commit": sha, "date": (T0 + timedelta(days=jours)).isoformat(), "message": f"commit {sha}", "auteur": "Alice",
        "contenu": {"projet": "Démo", "besoins": besoins},
    })


def test_sante(client):
    assert client.get("/api/health").json() == {"ok": True}


def test_authentification_requise(client):
    assert client.get("/api/me").status_code == 401
    assert client.get("/api/me", headers={"Authorization": "Bearer faux"}).status_code == 401


def test_me_et_theme(client, auth):
    assert client.get("/api/me", headers=auth).json()["theme"] == "light"
    r = client.patch("/api/me", json={"theme": "dark"}, headers=auth)
    assert r.json()["theme"] == "dark"
    assert client.patch("/api/me", json={"theme": "rose"}, headers=auth).status_code == 422


def test_plusieurs_comptes(client, auth):
    client.post("/api/accounts", json={"name": "Équipe"}, headers=auth)
    noms = [a["name"] for a in client.get("/api/accounts", headers=auth).json()]
    assert "Équipe" in noms and len(noms) == 2


def test_acces_refuse_au_compte_d_un_autre(client, auth, project):
    other = client.post("/api/auth/dev-login", params={"login": "bob"}).json()["token"]
    h = {"Authorization": f"Bearer {other}"}
    assert client.get(f"/api/projects/{project['id']}", headers=h).status_code == 404
    assert client.get(f"/api/accounts/{project['account_id']}/projects", headers=h).status_code == 404


def test_cle_api_du_plugin(client, auth, project):
    url = f"/api/projects/{project['id']}/besoins"
    body = {"commit": "abc1234", "contenu": {"besoins": [besoin("B-001")]}}
    assert client.post(url, json=body).status_code == 401
    assert client.post(url, json=body, headers={"Authorization": "Bearer vh_inconnue"}).status_code == 401
    assert client.post("/api/projects/999/besoins", json=body, headers=project["plugin"]).status_code == 403
    assert client.post(url, json=body, headers=project["plugin"]).status_code == 200
    tokens = client.get(f"/api/projects/{project['id']}/tokens", headers=auth).json()
    assert tokens[0]["last_used_at"] is not None and "token" not in tokens[0]
    client.delete(f"/api/projects/{project['id']}/tokens/{tokens[0]['id']}", headers=auth)
    assert client.post(url, json=body, headers=project["plugin"]).status_code == 401


def test_validation_des_besoins(client, project):
    r = envoyer_besoins(client, project, "abc1234", [{**besoin("B-1"), "statut": "fini"}])
    assert r.status_code == 422


def test_ecran_besoins(client, auth, project):
    envoyer_besoins(client, project, "aaaaaaa", [besoin("B-001"), besoin("B-002")], 0)
    envoyer_besoins(client, project, "bbbbbbb", [besoin("B-001"), besoin("B-002")], 1)  # aucun changement
    envoyer_besoins(client, project, "ccccccc", [besoin("B-001", "Renommé"), besoin("B-003", statut="a_faire")], 2)
    pid = project["id"]
    tl = client.get(f"/api/projects/{pid}/besoins/timeline", headers=auth).json()
    assert [p["short_sha"] for p in tl["points"]] == ["aaaaaaa", "ccccccc"]
    assert tl["points"][-1] | {} and (tl["points"][-1]["ajoutes"], tl["points"][-1]["modifies"], tl["points"][-1]["supprimes"]) == (1, 1, 1)
    assert tl["kpis"]["actifs"] == 2 and tl["kpis"]["a_faire"] == 1

    d = client.get(f"/api/projects/{pid}/besoins/commits/ccccccc", headers=auth).json()
    assert d["precedent"]["short_sha"] == "bbbbbbb" and d["count"] == 2
    assert client.get(f"/api/projects/{pid}/besoins/commits/zzzzzzz", headers=auth).status_code == 404

    cmp = client.get(f"/api/projects/{pid}/besoins/compare", params={"from": "aaaaaaa", "to": "ccccccc"}, headers=auth).json()
    assert [b["id"] for b in cmp["diff"]["supprimes"]] == ["B-002"]
    assert "B-003" in cmp["yaml_a"]


def test_sha_court_et_long_designent_le_meme_commit(client, auth, project):
    long_sha = "abcdef0123456789abcdef0123456789abcdef01"
    envoyer_besoins(client, project, long_sha, [besoin("B-001")])
    client.post(f"/api/projects/{project['id']}/coverage", headers=project["plugin"], json={
        "commit": "abcdef0", "donnees": {"global": {"lignes": 10, "couvertes": 8, "taux": 80}, "briques": [{"nom": "front", "taux": 80}]}})
    card = client.get(f"/api/projects/{project['id']}", headers=auth).json()
    assert card["last_commit"]["sha"] == long_sha and card["coverage"] == 80 and card["besoins_count"] == 1


def test_ecran_coverage(client, auth, project):
    pid, h = project["id"], project["plugin"]

    def run(sha, taux, etats, jours):
        client.post(f"/api/projects/{pid}/coverage", headers=h, json={
            "commit": sha, "date": (T0 + timedelta(days=jours)).isoformat(),
            "donnees": {"global": {"lignes": 100, "couvertes": taux, "taux": taux}, "briques": [{"nom": "api", "taux": taux}]}})
        client.post(f"/api/projects/{pid}/tests", headers=h, json={"commit": sha, "donnees": {"tests": [
            {"fichier": "t.py", "nom": n, "etat": e, "besoins": ["B-001"], "commit": sha} for n, e in etats.items()]}})

    run("1111111", 50, {"a": "passe", "b": "passe"}, 0)
    run("2222222", 70, {"a": "echoue", "b": "passe", "c": "non_lance"}, 1)
    tl = client.get(f"/api/projects/{pid}/coverage/timeline", headers=auth).json()
    assert [p["taux"] for p in tl] == [50, 70]
    cv = client.get(f"/api/projects/{pid}/coverage", headers=auth).json()
    assert cv["global"]["delta"] == 20
    assert cv["tests"] == {"total": 3, "passe": 1, "echoue": 1, "non_lance": 1}
    assert [r["nom"] for r in cv["regressions"]] == ["a"]
    # liste complète : régression d'abord, puis non lancés, puis réussis
    assert [(t["nom"], t["etat"], t["regression"]) for t in cv["tests_liste"]] == [
        ("a", "echoue", True), ("c", "non_lance", False), ("b", "passe", False)]
    old = client.get(f"/api/projects/{pid}/coverage", params={"sha": "1111111"}, headers=auth).json()
    assert old["global"]["delta"] is None and old["tests"]["passe"] == 2
    card = client.get(f"/api/projects/{pid}", headers=auth).json()
    assert (card["tests_passed"], card["tests_total"]) == (1, 3)


def test_ecran_architecture(client, auth, project):
    pid, h = project["id"], project["plugin"]
    arch = lambda briques: {"briques": briques, "fichiers": [  # noqa: E731
        {"chemin": f"{b['nom']}/main.py", "brique": b["nom"], "lignes": 10} for b in briques], "liens": []}
    client.post(f"/api/projects/{pid}/architecture", headers=h, json={"commit": "1111111", "date": T0.isoformat(),
                "donnees": arch([{"nom": "front", "appelle": []}])})
    client.post(f"/api/projects/{pid}/architecture", headers=h, json={"commit": "2222222", "markdown": "# Archi",
                "date": (T0 + timedelta(days=1)).isoformat(),
                "donnees": arch([{"nom": "front", "appelle": ["api"], "api_externes": ["react"]},
                                 {"nom": "api", "appelle": [], "api_externes": ["fastapi"]}])})
    assert [v["short_sha"] for v in client.get(f"/api/projects/{pid}/architecture/versions", headers=auth).json()] == ["2222222", "1111111"]
    a = client.get(f"/api/projects/{pid}/architecture", headers=auth).json()
    assert a["markdown"] == "# Archi"
    hn = a["vues"]["haut_niveau"]
    assert {n["id"]: n["kind"] for n in hn["nodes"]} == {"front": "frontend", "api": "backend"}
    assert hn["edges"][0]["source"] == "front"
    assert {n["id"] for n in a["vues"]["physique"]["nodes"]} >= {"vercel", "render", "postgres"}
    assert any(n.get("group") for n in a["vues"]["detaillee"]["nodes"])
    assert {"type": "ajout", "texte": "Brique « api »"} in a["changements"]
    assert client.get(f"/api/projects/{pid}/architecture", params={"sha": "9999999"}, headers=auth).status_code == 404


def test_liste_projets_filtres(client, auth, project):
    acc = project["account_id"]
    client.post(f"/api/accounts/{acc}/projects", json={"name": "Vieux"}, headers=auth)
    vieux = [p for p in client.get(f"/api/accounts/{acc}/projects", headers=auth).json() if p["name"] == "Vieux"][0]
    client.patch(f"/api/projects/{vieux['id']}", json={"status": "archived"}, headers=auth)
    assert [p["name"] for p in client.get(f"/api/accounts/{acc}/projects", params={"status": "archived"}, headers=auth).json()] == ["Vieux"]
    assert [p["name"] for p in client.get(f"/api/accounts/{acc}/projects", params={"status": "active"}, headers=auth).json()] == ["Démo"]
    assert [p["name"] for p in client.get(f"/api/accounts/{acc}/projects", params={"q": "dém"}, headers=auth).json()] == ["Démo"]
    assert client.delete(f"/api/projects/{vieux['id']}", headers=auth).status_code == 204


def test_recherche_globale(client, auth, project):
    envoyer_besoins(client, project, "abc1234", [besoin("B-001", "Export PNG du diagramme")])
    r = client.get("/api/search", params={"q": "export"}, headers=auth).json()
    assert r["besoins"][0]["id"] == "B-001"
    assert client.get("/api/search", params={"q": "abc12"}, headers=auth).json()["commits"][0]["short_sha"] == "abc1234"
    assert client.get("/api/search", params={"q": "dém"}, headers=auth).json()["projets"][0]["name"] == "Démo"


def test_infos_du_commit_lues_sur_github(client, auth, project, monkeypatch):
    monkeypatch.setattr(github, "commit_info", lambda token, repo, sha: github.CommitInfo(
        sha="f" * 40, message="feat: depuis GitHub", author="Alice Martin", date=T0))
    client.post(f"/api/projects/{project['id']}/besoins", headers=project["plugin"],
                json={"commit": "fffffff", "contenu": {"besoins": [besoin("B-001")]}})
    c = client.get(f"/api/projects/{project['id']}/commits/fffffff", headers=auth).json()
    assert c["message"] == "feat: depuis GitHub" and c["sha"] == "f" * 40 and c["a_besoins"]


def test_auteur_relu_quand_le_commit_est_pousse_apres_le_premier_envoi(client, auth, project, monkeypatch):
    envoi = {"commit": "e" * 40, "contenu": {"besoins": [besoin("B-001")]}}
    client.post(f"/api/projects/{project['id']}/besoins", headers=project["plugin"], json=envoi)  # pas encore sur GitHub
    assert client.get(f"/api/projects/{project['id']}/commits/eeeeeee", headers=auth).json()["author"] is None
    monkeypatch.setattr(github, "commit_info", lambda token, repo, sha: github.CommitInfo(
        sha="e" * 40, message="feat: mon travail", author="Nadjidatie", date=T0))
    client.post(f"/api/projects/{project['id']}/coverage", headers=project["plugin"],
                json={"commit": "eeeeeee", "donnees": {"global": {"lignes": 10, "couvertes": 8, "taux": 80}}})
    c = client.get(f"/api/projects/{project['id']}/commits/eeeeeee", headers=auth).json()
    assert c["author"] == "Nadjidatie" and c["message"] == "feat: mon travail"


def test_dev_login_desactive(client, monkeypatch):
    from app.config import get_settings

    monkeypatch.setattr(get_settings(), "allow_dev_login", False)
    assert client.post("/api/auth/dev-login").status_code == 404
    assert client.get("/api/auth/config").json()["dev_login"] is False


def test_github_oauth_callback(client, monkeypatch):
    from app.config import get_settings

    monkeypatch.setattr(get_settings(), "github_client_id", "id")
    r = client.get("/api/auth/github/login", follow_redirects=False)
    assert r.status_code == 307 and "github.com/login/oauth/authorize" in r.headers["location"]
    state = parse_qs(urlparse(r.headers["location"]).query)["state"][0]

    monkeypatch.setattr(github, "exchange_code", lambda code, uri: "gho_x")
    monkeypatch.setattr(github, "get_user", lambda token: github.GitHubUser(id=7, login="octo", name="Octo Cat", avatar_url=None))
    bad = client.get("/api/auth/github/callback", params={"code": "c", "state": "autre"}, follow_redirects=False)
    assert "erreur=etat" in bad.headers["location"]
    ok = client.get("/api/auth/github/callback", params={"code": "c", "state": state}, follow_redirects=False)
    assert "/auth/callback#token=" in ok.headers["location"]
    token = ok.headers["location"].split("token=")[1]
    me = client.get("/api/me", headers={"Authorization": f"Bearer {token}"}).json()
    assert me["login"] == "octo" and me["github_connected"] is True
    assert client.get("/api/accounts", headers={"Authorization": f"Bearer {token}"}).json()[0]["name"] == "Octo Cat"


def test_commit_besoins_vers_github(client, auth, project, monkeypatch):
    envoyer_besoins(client, project, "abc1234", [besoin("B-001")])
    r = client.post(f"/api/projects/{project['id']}/besoins/github-commit", headers=auth)
    assert r.status_code == 400  # compte GitHub non connecté
