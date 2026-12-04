"""Comparaisons entre deux versions (besoins, architecture, tests). Fonctions pures, sans base de données."""
from typing import Any

CHAMPS_BESOIN = ("titre", "description", "brique", "priorite", "statut", "criteres", "origine", "depend_de")


def besoins_list(contenu: dict[str, Any] | None) -> list[dict[str, Any]]:
    return list((contenu or {}).get("besoins") or [])


def diff_besoins(avant: dict[str, Any] | None, apres: dict[str, Any] | None) -> dict[str, list[dict[str, Any]]]:
    """Compare deux versions de besoins.yml par ID stable."""
    a = {b["id"]: b for b in besoins_list(avant)}
    b = {x["id"]: x for x in besoins_list(apres)}
    ajoutes = [b[i] for i in b if i not in a]
    supprimes = [a[i] for i in a if i not in b]
    modifies = []
    for i in b:
        if i in a:
            champs = [
                {"champ": c, "avant": a[i].get(c), "apres": b[i].get(c)}
                for c in CHAMPS_BESOIN
                if _norm(a[i].get(c)) != _norm(b[i].get(c))
            ]
            if champs:
                modifies.append({**b[i], "changements": champs})
    key = lambda x: x["id"]  # noqa: E731
    return {"ajoutes": sorted(ajoutes, key=key), "modifies": sorted(modifies, key=key), "supprimes": sorted(supprimes, key=key)}


def _norm(v: Any) -> Any:
    if v in (None, "", []):
        return None
    if isinstance(v, str):
        return v.strip()
    return v


def compter_statuts(contenu: dict[str, Any] | None) -> dict[str, int]:
    """Besoins actifs = tous sauf abandonnés."""
    liste = [b for b in besoins_list(contenu) if b.get("statut") != "abandonne"]
    c = {"actifs": len(liste), "fait": 0, "en_cours": 0, "a_faire": 0}
    for x in liste:
        if x.get("statut") in c:
            c[x["statut"]] += 1
    return c


def diff_architecture(avant: dict[str, Any] | None, apres: dict[str, Any] | None) -> list[dict[str, str]]:
    """Liste lisible des changements : briques et liens entre briques ajoutés / supprimés, fichiers déplacés."""
    if not apres:
        return []
    av_b = {x["nom"]: x for x in (avant or {}).get("briques", [])}
    ap_b = {x["nom"]: x for x in apres.get("briques", [])}
    out: list[dict[str, str]] = []
    for n in sorted(ap_b.keys() - av_b.keys()):
        out.append({"type": "ajout", "texte": f"Brique « {n} »"})
    for n in sorted(av_b.keys() - ap_b.keys()):
        out.append({"type": "suppression", "texte": f"Brique « {n} »"})

    def liens(briques: dict[str, Any]) -> set[tuple[str, str]]:
        return {(n, v) for n, b in briques.items() for v in b.get("appelle", [])}

    la, lb = liens(av_b), liens(ap_b)
    for de, vers in sorted(lb - la):
        out.append({"type": "ajout", "texte": f"Lien {de} → {vers}"})
    for de, vers in sorted(la - lb):
        out.append({"type": "suppression", "texte": f"Lien {de} → {vers}"})
    for n in sorted(ap_b.keys() & av_b.keys()):
        fa, fb = set(av_b[n].get("fichiers", [])), set(ap_b[n].get("fichiers", []))
        if fa != fb:
            plus, moins = len(fb - fa), len(fa - fb)
            detail = ", ".join(p for p in (f"+{plus} fichier(s)" if plus else "", f"−{moins} fichier(s)" if moins else "") if p)
            out.append({"type": "modification", "texte": f"{n} : {detail}"})
    return out


def _cle(t: dict[str, Any]) -> tuple[str, str]:
    return (t.get("fichier", ""), t.get("nom", ""))


def diff_tests(avant: dict[str, Any] | None, apres: dict[str, Any] | None) -> list[dict[str, Any]]:
    """Tests ajoutés, supprimés, ou dont l'état a changé entre deux exécutions."""
    if not apres:
        return []
    a = {_cle(t): t for t in (avant or {}).get("tests", [])}
    b = {_cle(t): t for t in apres.get("tests", [])}
    out = []
    for k, t in b.items():
        if k not in a:
            out.append({**t, "changement": "ajout"})
        elif a[k].get("etat") != t.get("etat"):
            out.append({**t, "changement": "modification", "etat_avant": a[k].get("etat")})
    for k, t in a.items():
        if k not in b:
            out.append({**t, "changement": "suppression"})
    ordre = {"modification": 0, "ajout": 1, "suppression": 2}
    return sorted(out, key=lambda t: (ordre[t["changement"]], t.get("nom", "")))


def regressions(avant: dict[str, Any] | None, apres: dict[str, Any] | None) -> list[dict[str, Any]]:
    """Régressions envoyées par le plugin, complétées par celles déduites de l'exécution précédente."""
    if not apres:
        return []
    found = {_cle(r): dict(r) for r in apres.get("regressions", [])}
    a = {_cle(t): t for t in (avant or {}).get("tests", [])}
    for t in apres.get("tests", []):
        prev = a.get(_cle(t))
        if prev and prev.get("etat") == "passe" and t.get("etat") == "echoue" and _cle(t) not in found:
            found[_cle(t)] = {**t, "passait_au_commit": prev.get("commit")}
    return list(found.values())


def compter_tests(tests: dict[str, Any] | None) -> dict[str, int]:
    c = {"total": 0, "passe": 0, "echoue": 0, "non_lance": 0}
    for t in (tests or {}).get("tests", []):
        c["total"] += 1
        etat = t.get("etat", "non_lance")
        # un test ignoré compte comme non lancé dans les écrans
        c["non_lance" if etat == "ignore" else etat] = c.get("non_lance" if etat == "ignore" else etat, 0) + 1
    return c


def liste_tests(tests: dict[str, Any] | None, regs: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Tous les tests d'une exécution, régressions marquées : régressions, échecs, non lancés puis réussis."""
    reg = {_cle(r): r for r in regs}
    out = []
    for t in (tests or {}).get("tests", []):
        etat = t.get("etat", "non_lance")
        out.append({"fichier": t.get("fichier", ""), "nom": t.get("nom", ""), "besoins": t.get("besoins", []),
                    # un test ignoré compte comme non lancé dans les écrans
                    "etat": "non_lance" if etat == "ignore" else etat, "regression": _cle(t) in reg,
                    "passait_au_commit": reg[_cle(t)].get("passait_au_commit") if _cle(t) in reg else None})
    ordre = {"echoue": 1, "non_lance": 2, "passe": 3}
    return sorted(out, key=lambda t: (0 if t["regression"] else ordre.get(t["etat"], 2), t["fichier"], t["nom"]))
