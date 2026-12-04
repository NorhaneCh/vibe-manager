"""Synchro automatique d'un projet avec GitHub à son ouverture."""
from datetime import UTC, datetime

import json

import pytest
import yaml

from app.services import github
from tests.conftest import besoin


@pytest.fixture
def faux_github(monkeypatch):
    """Dépôt GitHub simulé : on change `etat["head"]` et `etat["fichiers"]` pour simuler des commits poussés."""
    etat = {"head": "a" * 40, "fichiers": {}, "lectures": 0, "erreur": None}

    def head_commit(token, repo, branch):
        if etat["erreur"]:
            raise github.GitHubError(etat["erreur"])
        return github.CommitInfo(sha=etat["head"], message=f"commit {etat['head'][:3]}", author="Nadjidatie",
                                 date=datetime(2026, 12, 4, tzinfo=UTC))

    def read_file(token, repo, path, ref):
        etat["lectures"] += 1
        return etat["fichiers"].get(path)

    monkeypatch.setattr(github, "head_commit", head_commit)
    monkeypatch.setattr(github, "read_file", read_file)
    return etat


def _sync(client, auth, pid):
    return client.post(f"/api/projects/{pid}/synchro-git", headers=auth).json()


def test_synchro_lit_les_fichiers_du_dernier_commit(client, auth, project, faux_github):
    pid = project["id"]
    faux_github["fichiers"] = {
        "besoins.yml": yaml.safe_dump({"besoins": [besoin("B-001"), besoin("B-002", statut="a_faire")]}),
        ".vibe/coverage.json": json.dumps({"global": {"lignes": 10, "couvertes": 8, "taux": 80}}),
    }
    r = _sync(client, auth, pid)
    assert r == {"etat": "mis_a_jour", "commit": "aaaaaaa", "maj": ["besoins", "couverture"]}
    card = client.get(f"/api/projects/{pid}", headers=auth).json()
    assert card["last_commit"]["sha"] == "a" * 40 and card["coverage"] == 80 and card["besoins_count"] == 2

    # même commit sur GitHub que le dernier de l'appli : à jour, sans relire les fichiers
    lectures = faux_github["lectures"]
    assert _sync(client, auth, pid) == {"etat": "a_jour", "commit": "aaaaaaa", "maj": []}
    assert faux_github["lectures"] == lectures


def test_nouveau_commit_seules_les_donnees_changees_sont_enregistrees(client, auth, project, faux_github):
    pid = project["id"]
    faux_github["fichiers"] = {"besoins.yml": yaml.safe_dump({"besoins": [besoin("B-001")]}),
                               ".vibe/coverage.json": json.dumps({"global": {"taux": 50}})}
    _sync(client, auth, pid)
    # commit poussé qui ne change que la couverture
    faux_github["head"] = "b" * 40
    faux_github["fichiers"][".vibe/coverage.json"] = json.dumps({"global": {"taux": 70}})
    assert _sync(client, auth, pid)["maj"] == ["couverture"]
    assert len(client.get(f"/api/projects/{pid}/besoins/timeline", headers=auth).json()["points"]) == 1
    assert [p["taux"] for p in client.get(f"/api/projects/{pid}/coverage/timeline", headers=auth).json()] == [50, 70]
    # commit poussé qui ne touche à aucun fichier suivi : enregistré comme repère, rien d'autre
    faux_github["head"] = "c" * 40
    assert _sync(client, auth, pid) == {"etat": "mis_a_jour", "commit": "ccccccc", "maj": []}
    assert _sync(client, auth, pid)["etat"] == "a_jour"
    assert client.get(f"/api/projects/{pid}", headers=auth).json()["last_commit"]["sha"] == "c" * 40


def test_fichier_invalide_ignore_et_erreurs_github(client, auth, project, faux_github):
    pid = project["id"]
    faux_github["fichiers"] = {"besoins.yml": "besoins: [pas: valide", ".vibe/tests.json": "{}"}
    assert _sync(client, auth, pid)["maj"] == ["tests"]
    faux_github["erreur"] = "Dépôt alice/demo ou branche main introuvable sur GitHub."
    faux_github["head"] = "d" * 40
    assert _sync(client, auth, pid) == {"etat": "erreur", "message": "Dépôt alice/demo ou branche main introuvable sur GitHub."}


def test_projet_sans_depot(client, auth):
    acc = client.get("/api/accounts", headers=auth).json()[0]["id"]
    p = client.post(f"/api/accounts/{acc}/projects", json={"name": "Sans dépôt"}, headers=auth).json()
    assert _sync(client, auth, p["id"])["etat"] == "sans_depot"
