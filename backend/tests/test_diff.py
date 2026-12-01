from app.services.diff import compter_statuts, compter_tests, diff_architecture, diff_besoins, diff_tests, regressions

from .conftest import besoin


def test_diff_besoins_par_id():
    avant = {"besoins": [besoin("B-001"), besoin("B-002", "Ancien"), besoin("B-003")]}
    apres = {"besoins": [besoin("B-001"), besoin("B-002", "Nouveau"), besoin("B-004")]}
    d = diff_besoins(avant, apres)
    assert [b["id"] for b in d["ajoutes"]] == ["B-004"]
    assert [b["id"] for b in d["supprimes"]] == ["B-003"]
    assert d["modifies"][0]["changements"] == [{"champ": "titre", "avant": "Ancien", "apres": "Nouveau"}]


def test_diff_besoins_ignore_les_valeurs_vides():
    d = diff_besoins({"besoins": [besoin("B-001", description=None)]}, {"besoins": [besoin("B-001", description="")]})
    assert d == {"ajoutes": [], "modifies": [], "supprimes": []}


def test_diff_besoins_premiere_version():
    assert len(diff_besoins(None, {"besoins": [besoin("B-001")]})["ajoutes"]) == 1


def test_compter_statuts_exclut_les_abandonnes():
    c = compter_statuts({"besoins": [besoin("B-001"), besoin("B-002", statut="en_cours"), besoin("B-003", statut="abandonne")]})
    assert c == {"actifs": 2, "fait": 1, "en_cours": 1, "a_faire": 0}


def test_diff_architecture():
    avant = {"briques": [{"nom": "a", "fichiers": ["x"], "appelle": []}, {"nom": "vieux", "fichiers": [], "appelle": []}]}
    apres = {"briques": [{"nom": "a", "fichiers": ["x", "y"], "appelle": ["b"]}, {"nom": "b", "fichiers": [], "appelle": []}]}
    textes = [(c["type"], c["texte"]) for c in diff_architecture(avant, apres)]
    assert ("ajout", "Brique « b »") in textes
    assert ("suppression", "Brique « vieux »") in textes
    assert ("ajout", "Lien a → b") in textes
    assert ("modification", "a : +1 fichier(s)") in textes
    assert diff_architecture(avant, None) == []


def _t(nom, etat):
    return {"fichier": "t.py", "nom": nom, "etat": etat, "besoins": [], "commit": "abc1234"}


def test_diff_tests_et_regressions():
    avant = {"tests": [_t("a", "passe"), _t("b", "passe"), _t("c", "passe")]}
    apres = {"tests": [_t("a", "echoue"), _t("b", "passe"), _t("d", "non_lance")], "regressions": []}
    d = {(t["nom"], t["changement"]) for t in diff_tests(avant, apres)}
    assert d == {("a", "modification"), ("c", "suppression"), ("d", "ajout")}
    r = regressions(avant, apres)
    assert [x["nom"] for x in r] == ["a"] and r[0]["passait_au_commit"] == "abc1234"
    assert diff_tests(avant, None) == [] and regressions(avant, None) == []


def test_compter_tests_ignore_compte_comme_non_lance():
    c = compter_tests({"tests": [_t("a", "passe"), _t("b", "echoue"), _t("c", "ignore"), _t("d", "non_lance")]})
    assert c == {"total": 4, "passe": 1, "echoue": 1, "non_lance": 2}
