"""Construit les trois vues du diagramme (haut niveau, détaillée, physique) à partir de .vibe/architecture.json.

Si le plugin fournit déjà une vue (clé facultative `vues.haut_niveau`, `vues.detaillee`, `vues.physique`
au format {noeuds, liens}), elle est reprise telle quelle. Sinon elle est déduite des briques et des fichiers.
Les positions sont calculées par le front.
"""
from typing import Any

KINDS = ("plugin", "frontend", "backend", "data", "external")

INDICES = {
    "frontend": ("react", "vite", "front", "ui", "web", "next", "vue", "svelte", "tailwind"),
    "backend": ("fastapi", "api", "back", "server", "serveur", "flask", "django", "express"),
    "data": ("sqlalchemy", "alembic", "psycopg", "model", "modele", "db", "base", "donnees", "data", "shared", "schema"),
    "plugin": ("plugin", "skill", "hook", "script", "cli", "claude"),
}

TECHNOS = {
    "react": "React", "vite": "Vite", "fastapi": "FastAPI", "sqlalchemy": "SQLAlchemy",
    "pydantic": "Pydantic", "httpx": "httpx", "yaml": "PyYAML", "recharts": "Recharts",
    "@xyflow/react": "React Flow", "alembic": "Alembic", "githubkit": "githubkit", "pytest": "pytest",
}


def kind_of(nom: str, externes: list[str] | None = None) -> str:
    texte = " ".join([nom.lower(), *[e.lower() for e in externes or []]])
    for kind in ("frontend", "backend", "plugin", "data"):
        if any(mot in nom.lower() for mot in INDICES[kind]):
            return kind
    for kind in ("frontend", "backend", "plugin", "data"):
        if any(mot in texte for mot in INDICES[kind]):
            return kind
    return "external"


def _paquet(e: str) -> str:
    """'@xyflow/react/dist' -> '@xyflow/react' ; 'sqlalchemy.orm' -> 'sqlalchemy'."""
    return "/".join(e.split("/")[:2]) if e.startswith("@") else e.split("/")[0].split(".")[0]


def technos(externes: list[str]) -> list[str]:
    return sorted({TECHNOS[_paquet(e)] for e in externes if _paquet(e) in TECHNOS})


def besoins_par_brique(besoins: dict[str, Any] | None) -> dict[str, list[str]]:
    out: dict[str, list[str]] = {}
    for b in (besoins or {}).get("besoins", []):
        out.setdefault(b.get("brique", ""), []).append(b["id"])
    return out


def _vue_fournie(arch: dict[str, Any], cle: str) -> dict[str, Any] | None:
    vue = (arch.get("vues") or {}).get(cle)
    if not vue:
        return None
    nodes = [
        {"id": n["id"], "label": n.get("label", n["id"]), "sublabel": n.get("sous_titre"),
         "kind": n.get("type", "external") if n.get("type") in KINDS else "external",
         "details": {"description": n.get("description"), "technologies": n.get("technologies", []),
                     "fichiers": n.get("fichiers", []), "besoins": n.get("besoins", [])},
         "parent": n.get("parent")}
        for n in vue.get("noeuds", [])
    ]
    edges = [{"id": f"{l['de']}->{l['vers']}", "source": l["de"], "target": l["vers"], "label": l.get("label")}
             for l in vue.get("liens", [])]
    return {"nodes": nodes, "edges": edges}


def vue_haut_niveau(arch: dict[str, Any], besoins: dict[str, Any] | None) -> dict[str, Any]:
    if fournie := _vue_fournie(arch, "haut_niveau"):
        return fournie
    par_brique = besoins_par_brique(besoins)
    nodes, edges = [], []
    for b in arch.get("briques", []):
        ext = b.get("api_externes", [])
        nodes.append({
            "id": b["nom"], "label": b["nom"], "sublabel": f"{len(b.get('fichiers', []))} fichiers",
            "kind": kind_of(b["nom"], ext),
            "details": {"description": None, "technologies": technos(ext), "fichiers": b.get("fichiers", [])[:30],
                        "besoins": par_brique.get(b["nom"], [])},
            "parent": None,
        })
        for v in b.get("appelle", []):
            edges.append({"id": f"{b['nom']}->{v}", "source": b["nom"], "target": v, "label": "appelle"})
    return {"nodes": nodes, "edges": edges}


def vue_detaillee(arch: dict[str, Any], besoins: dict[str, Any] | None, limite: int = 120) -> dict[str, Any]:
    if fournie := _vue_fournie(arch, "detaillee"):
        return fournie
    fichiers = arch.get("fichiers", [])[:limite]
    gardes = {f["chemin"] for f in fichiers}
    par_brique = besoins_par_brique(besoins)
    nodes = []
    for b in arch.get("briques", []):
        if any(f["brique"] == b["nom"] for f in fichiers):
            nodes.append({"id": f"brique:{b['nom']}", "label": b["nom"], "sublabel": None, "kind": kind_of(b["nom"], b.get("api_externes")),
                          "details": {"description": None, "technologies": technos(b.get("api_externes", [])),
                                      "fichiers": b.get("fichiers", [])[:30], "besoins": par_brique.get(b["nom"], [])},
                          "parent": None, "group": True})
    kinds = {b["nom"]: kind_of(b["nom"], b.get("api_externes")) for b in arch.get("briques", [])}
    for f in fichiers:
        nodes.append({
            "id": f["chemin"], "label": f["chemin"].rsplit("/", 1)[-1], "sublabel": f"{f.get('lignes', 0)} lignes",
            "kind": kinds.get(f["brique"], "external"),
            "details": {"description": f["chemin"], "technologies": technos(f.get("imports_externes", [])),
                        "fichiers": [f["chemin"]], "besoins": [], "fonctions": [_nom(x) for x in f.get("fonctions", [])][:20]},
            "parent": f"brique:{f['brique']}",
        })
    edges = [{"id": f"{l['de']}->{l['vers']}", "source": l["de"], "target": l["vers"], "label": None}
             for l in arch.get("liens", []) if l["de"] in gardes and l["vers"] in gardes]
    return {"nodes": nodes, "edges": edges, "tronque": len(arch.get("fichiers", [])) > limite}


def _nom(x: Any) -> str:
    return x if isinstance(x, str) else str(x.get("nom", x)) if isinstance(x, dict) else str(x)


def vue_physique(arch: dict[str, Any]) -> dict[str, Any]:
    if fournie := _vue_fournie(arch, "physique"):
        return fournie
    presents: dict[str, list[str]] = {}
    for b in arch.get("briques", []):
        presents.setdefault(kind_of(b["nom"], b.get("api_externes")), []).append(b["nom"])

    def noeud(i: str, label: str, sub: str, kind: str, desc: str, briques: list[str] | None = None) -> dict[str, Any]:
        return {"id": i, "label": label, "sublabel": sub, "kind": kind, "parent": None,
                "details": {"description": desc, "technologies": [sub], "fichiers": [], "besoins": [], "briques": briques or []}}

    nodes = [noeud("navigateur", "Navigateur", "utilisateur", "external", "Le poste de l'utilisateur qui consulte le Hub.")]
    edges = []
    if "plugin" in presents:
        nodes.append(noeud("poste", "Poste développeur", "Claude Code + plugin", "plugin",
                           "Le plugin s'exécute dans Claude Code, sur le poste du développeur.", presents["plugin"]))
        nodes.append(noeud("github", "GitHub", "dépôt Git", "external", "Héberge le code et besoins.yml."))
        edges.append({"id": "poste->github", "source": "poste", "target": "github", "label": "git push"})
    if "frontend" in presents:
        nodes.append(noeud("vercel", "Vercel", "front statique", "frontend", "Sert l'application React (build Vite).", presents["frontend"]))
        edges.append({"id": "navigateur->vercel", "source": "navigateur", "target": "vercel", "label": "HTTPS"})
    if "backend" in presents:
        nodes.append(noeud("render", "Render", "service web FastAPI", "backend", "Héberge l'API FastAPI (uvicorn).", presents["backend"]))
        edges.append({"id": f"{'vercel' if 'frontend' in presents else 'navigateur'}->render",
                      "source": "vercel" if "frontend" in presents else "navigateur", "target": "render", "label": "API REST"})
        if "plugin" in presents:
            edges.append({"id": "poste->render", "source": "poste", "target": "render", "label": "HTTPS + clé API"})
            edges.append({"id": "render->github", "source": "render", "target": "github", "label": "API GitHub"})
    if "data" in presents or "backend" in presents:
        nodes.append(noeud("postgres", "PostgreSQL", "base managée", "data", "Stocke les données historisées par commit.", presents.get("data", [])))
        if "backend" in presents:
            edges.append({"id": "render->postgres", "source": "render", "target": "postgres", "label": "SQL"})
    return {"nodes": nodes, "edges": edges}


def toutes_les_vues(arch: dict[str, Any] | None, besoins: dict[str, Any] | None) -> dict[str, Any]:
    arch = arch or {}
    return {"haut_niveau": vue_haut_niveau(arch, besoins), "detaillee": vue_detaillee(arch, besoins), "physique": vue_physique(arch)}
