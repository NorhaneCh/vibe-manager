"""Tests de critères d'acceptation de besoins.yml qui n'étaient pas encore vérifiés.

Chaque test porte le besoin qu'il vérifie (@pytest.mark.besoin) : la compétence tests-besoins
le relie au besoin et le Hub l'affiche dans l'écran Coverage.
"""
import pytest

from app.services import github
from tests.test_git import _link, providers  # noqa: F401 (fixture partagée)


@pytest.mark.besoin("B-007")
def test_cle_api_affichee_une_seule_fois_puis_son_prefixe(client, auth, project):
    url = f"/api/projects/{project['id']}/tokens"
    creee = client.post(url, json={"name": "CI"}, headers=auth).json()
    assert creee["token"].startswith("vh_") and creee["token"].startswith(creee["prefix"])
    listees = client.get(url, headers=auth).json()
    ci = next(t for t in listees if t["name"] == "CI")
    assert ci["prefix"] == creee["prefix"]
    assert all("token" not in t for t in listees)  # la clé complète n'est plus jamais renvoyée


@pytest.mark.besoin("B-019")
def test_liste_des_tests_ignore_compte_comme_non_lance_et_regressions_en_premier(client, auth, project):
    pid, h = project["id"], project["plugin"]

    def envoi(sha, etats):
        client.post(f"/api/projects/{pid}/coverage", headers=h, json={"commit": sha, "donnees": {"global": {"taux": 50}}})
        client.post(f"/api/projects/{pid}/tests", headers=h, json={"commit": sha, "donnees": {"tests": [
            {"fichier": "t.py", "nom": n, "etat": e, "besoins": ["B-001"]} for n, e in etats.items()]}})

    envoi("1111111", {"casse": "passe", "ok": "passe", "saute": "passe"})
    envoi("2222222", {"casse": "echoue", "ok": "passe", "saute": "ignore"})
    liste = client.get(f"/api/projects/{pid}/coverage", headers=auth).json()["tests_liste"]
    assert [(t["nom"], t["etat"], t["regression"]) for t in liste] == [
        ("casse", "echoue", True), ("saute", "non_lance", False), ("ok", "passe", False)]
    assert liste[0]["passait_au_commit"] is None or liste[0]["passait_au_commit"].startswith("1111111")


@pytest.mark.besoin("B-021")
def test_nom_du_depot_repris_du_projet_et_prive_par_defaut(client, auth, project, providers, monkeypatch):
    acc = project["account_id"]
    _link(client, auth, "github")
    appels = []
    monkeypatch.setattr(github, "create_repo", lambda token, name, private, description=None: (
        appels.append((name, private)) or {"full_name": f"alice/{name}", "default_branch": "main"}))
    p = client.post(f"/api/accounts/{acc}/projects", headers=auth, json={"name": " Gestion de stock ! ", "creer_depot": True}).json()
    assert appels == [("Gestion-de-stock", True)]
    assert p["repo"] == "alice/Gestion-de-stock"
    # la création de dépôt n'est proposée que pour GitHub
    r = client.post(f"/api/accounts/{acc}/projects", headers=auth, json={"name": "X", "provider": "gitlab", "creer_depot": True})
    assert r.status_code == 400
