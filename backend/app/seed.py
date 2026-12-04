"""Données de démonstration reprenant la maquette (compte Fremia, 7 projets).

    python -m app.seed            # ajoute les données si elles n'existent pas
    python -m app.seed --reset    # vide la base puis recrée tout

Les données passent par les mêmes modèles Pydantic que les envois du plugin.
"""
import argparse
import random
from datetime import UTC, datetime, timedelta

from sqlalchemy import select

from .db import Base, SessionLocal, engine
from .models import Account, ApiToken, Commit, Membership, Project, User
from .schemas import Architecture, Coverage, FichierBesoins, Tests
from .security import new_api_token

NOW = datetime.now(UTC).replace(microsecond=0)
JORAN, NORHANE = "Joran M.", "Norhane C."

# ------------------------------------------------------------------ Vibe Manager : besoins commit par commit
# (jours avant aujourd'hui, sha, auteur, message, besoins ajoutés, besoins modifiés {id: champs}, besoins supprimés)
B = lambda i, titre, brique, prio="moyenne", statut="fait", crit=None: {  # noqa: E731
    "id": i, "titre": titre, "brique": brique, "priorite": prio, "statut": statut,
    "criteres": crit or [f"{titre} : comportement vérifié par un test"],
}

HISTOIRE = [
    (49, "e1a82b4c91f04d2a8b7e6c5d4f3a2b1c0d9e8f7a", NORHANE, "Structurer les besoins et générer les fichiers", [
        B("B-001", "Structurer les besoins", "plugin", "haute"),
        B("B-002", "Générer le fichier des besoins", "plugin", "haute"),
        B("B-003", "Générer le fichier d'architecture", "plugin", "haute"),
        B("B-004", "Commit automatique en fin de session", "plugin"),
        B("B-005", "Mesurer la couverture des tests", "plugin", "haute"),
    ], {}, []),
    (35, "3c7d9e1a2b3c4d5e6f708192a3b4c5d6e7f80912", JORAN, "Comparaison des besoins et connexion GitHub", [
        B("B-006", "Comparer deux versions des besoins", "front", "haute"),
        B("B-007", "Afficher le logo dans l'en-tête", "front", "basse"),
        B("B-008", "Connexion avec GitHub", "api", "haute"),
    ], {}, []),
    (26, "7f41aa92c3d4e5f60718293a4b5c6d7e8f901a2b", NORHANE, "Tableau de bord et vues d'architecture", [
        B("B-009", "Tableau de bord des projets", "front", "haute"),
        B("B-010", "Vue haut niveau de l'architecture", "front", "haute"),
        B("B-011", "Vue physique du déploiement", "front"),
        B("B-012", "Couverture par brique", "front"),
    ], {"B-005": {"criteres": ["Le taux global est calculé", "Le rapport pytest-cov ou Vitest est lu"]}}, []),
    (17, "b28e5c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8091", JORAN, "Camembert des tests et sélecteur de date", [
        B("B-013", "Camembert des tests passés / échoués", "front"),
        B("B-014", "Historique des tests", "front", "basse"),
        B("B-015", "Sélecteur de date", "front", "basse"),
    ], {"B-009": {"titre": "Projets affichés en grille"}}, []),
    (10, "4d9f8a7b6c5d4e3f2a1b0c9d8e7f6a5b4c3d2e1f", NORHANE, "Plusieurs comptes par utilisateur", [
        B("B-016", "Plusieurs comptes par utilisateur", "api"),
        B("B-017", "Changer de compte", "front"),
    ], {"B-007": {"titre": "Changement du logo"}}, []),
    (4, "9d1e7b0f1e2d3c4b5a69788796a5b4c3d2e1f0a9", JORAN, "Vues détaillées du front et du back", [
        B("B-018", "Vue détaillée du front", "front"),
        B("B-019", "Vue détaillée du back", "api"),
    ], {"B-013": {"description": "Historique des tests fusionné dans ce besoin"}}, ["B-014"]),
    (0, "a3f9c2e8d7b6a5f4e3d2c1b0a9f8e7d6c5b4a392", JORAN, "Ajout du bouton bleu d'export", [
        B("B-020", "Vue détaillée du plugin", "front"),
        B("B-021", "Ajout du bouton bleu d'export", "front"),
        B("B-022", "Recherche globale", "front"),
        B("B-023", "Filtrer projets actifs / archivés", "front"),
        B("B-024", "Synchronisation par clé API", "api", "haute"),
    ], {"B-012": {"titre": "Couverture par brique et par fichier"}}, []),
]

# Statuts finaux (14 faits, 6 en cours, 3 à faire), appliqués au dernier commit
EN_COURS = {"B-019", "B-020", "B-021", "B-022", "B-017", "B-024"}
A_FAIRE = {"B-015", "B-018", "B-023"}

COUVERTURE = [12, 30, 46, 58, 64, 71, 82]
NB_TESTS = [5, 12, 20, 28, 36, 47, 50]


def besoins_par_commit() -> list[dict]:
    courant: dict[str, dict] = {}
    versions = []
    for n, (_, _, _, _, ajoutes, modifs, supprimes) in enumerate(HISTOIRE):
        for b in ajoutes:
            i = b["id"]
            courant[i] = {**b, "statut": "en_cours" if i in EN_COURS else "a_faire" if i in A_FAIRE else "fait"}
        for i, champs in modifs.items():
            courant[i] = {**courant[i], **champs}
        for i in supprimes:
            courant.pop(i)
        versions.append({"projet": "Vibe Manager", "version": n + 1, "besoins": [dict(b) for b in courant.values()]})
    return versions


def architecture(n: int) -> dict:
    """Architecture du projet Vibe Manager au commit n (les 3 derniers commits en ont une)."""
    front = ["frontend/src/main.tsx", "frontend/src/App.tsx", "frontend/src/pages/Projets.tsx", "frontend/src/pages/Besoins.tsx",
             "frontend/src/pages/Architecture.tsx", "frontend/src/pages/Coverage.tsx", "frontend/src/lib/api.ts"]
    briques = {
        "plugin": (["plugin/skills/besoins.py", "plugin/skills/architecture.py", "plugin/skills/coverage.py", "plugin/hooks/auto_commit.sh"], ["shared"], ["yaml", "httpx"]),
        "front": (front, ["api"], ["react", "recharts", "@xyflow/react"]),
        "api": (["backend/app/main.py", "backend/app/routers/projets.py", "backend/app/routers/plugin.py", "backend/app/services/diff.py"], ["shared"], ["fastapi", "sqlalchemy"]),
        "shared": (["shared/modeles.py"], [], ["pydantic"]),
    }
    if n >= 6:  # dernier commit : export côté front, lien plugin -> api
        briques["export"] = (["frontend/src/components/ExportPng.tsx"], [], ["html-to-image"])
        briques["front"] = (front, ["api", "export"], briques["front"][2])
        briques["plugin"] = (briques["plugin"][0], ["shared", "api"], briques["plugin"][2])
    else:
        briques["historique-tests"] = (["backend/app/historique_tests.py"], ["shared"], [])
    fichiers, liens = [], []
    for nom, (fs, appelle, ext) in briques.items():
        for f in fs:
            fichiers.append({"chemin": f, "brique": nom, "lignes": random.randint(40, 320), "imports_internes": [],
                             "imports_externes": ext, "fonctions": [], "classes": []})
    for nom, (fs, appelle, _) in briques.items():
        for v in appelle:
            liens.append({"de": fs[0], "vers": briques[v][0][0]})
    appelee = {n: sorted(k for k, (_, a, _) in briques.items() if n in a) for n in briques}
    vues = {"haut_niveau": {
        "noeuds": [
            {"id": "utilisateur", "label": "Utilisateur", "sous_titre": "développeur", "type": "external",
             "description": "Exprime ses besoins dans le terminal et consulte le tableau de bord du projet.",
             "technologies": ["Humain"], "besoins": ["B-001", "B-009"]},
            {"id": "terminal", "label": "Terminal", "sous_titre": "Claude Code", "type": "external",
             "description": "Session Claude Code dans laquelle le plugin est installé.", "technologies": ["Claude Code"]},
            {"id": "plugin", "label": "Plugin Vibe Manager", "sous_titre": "8 skills + hook", "type": "plugin",
             "description": "Génère besoins.yml, ARCHITECTURE.md et la couverture, puis les envoie au Hub.",
             "technologies": ["Python", "uv"], "fichiers": briques["plugin"][0], "besoins": ["B-001", "B-002", "B-003", "B-004", "B-005"]},
            {"id": "github", "label": "GitHub", "sous_titre": "repo", "type": "external",
             "description": "Héberge le code et l'historique des fichiers générés.", "technologies": ["Git"], "besoins": ["B-008"]},
            {"id": "front", "label": "Vibe Hub – Front", "sous_titre": "React + Vite", "type": "frontend",
             "description": "Tableau de bord : projets, besoins, architecture, coverage.",
             "technologies": ["React", "TypeScript", "Tailwind"], "fichiers": front, "besoins": ["B-006", "B-009", "B-010", "B-012", "B-021"]},
            {"id": "api", "label": "Vibe Hub – API", "sous_titre": "FastAPI", "type": "backend",
             "description": "Reçoit les envois du plugin et sert les données au front.",
             "technologies": ["FastAPI", "SQLAlchemy"], "fichiers": briques["api"][0], "besoins": ["B-008", "B-016", "B-024"]},
            {"id": "base", "label": "Base de données", "sous_titre": "PostgreSQL", "type": "data",
             "description": "Données historisées par commit.", "technologies": ["PostgreSQL"]},
        ],
        "liens": [
            {"de": "utilisateur", "vers": "terminal", "label": "écrit ses besoins"},
            {"de": "utilisateur", "vers": "front", "label": "consulte"},
            {"de": "terminal", "vers": "plugin", "label": "lance les skills"},
            {"de": "plugin", "vers": "github", "label": "commit"},
            *([{"de": "plugin", "vers": "api", "label": "HTTPS + clé API"}] if n >= 6 else []),
            {"de": "front", "vers": "api", "label": "API REST"},
            {"de": "api", "vers": "github", "label": "lit le repo"},
            {"de": "api", "vers": "base", "label": "SQL"},
        ],
    }}
    return Architecture.model_validate({
        "commit": HISTOIRE[n][1][:7],
        "briques": [{"nom": k, "fichiers": fs, "appelle": a, "appelee_par": appelee[k], "api_externes": e} for k, (fs, a, e) in briques.items()],
        "fichiers": fichiers, "liens": liens, "vues": vues,
    }).model_dump(mode="json")


def tests_vm(n: int) -> dict:
    """Tests du projet Vibe Manager au commit n. Dernier commit : 41 passés, 7 échoués, 2 non lancés."""
    noms = [f"test_besoin_{i:02d}" for i in range(1, 46)]
    base = [{"fichier": f"tests/test_{'plugin' if i % 3 else 'api'}.py", "nom": nom, "besoins": [f"B-{(i % 19) + 1:03d}"]} for i, nom in enumerate(noms)]
    speciaux = [
        {"fichier": "tests/test_comptes.py", "nom": "test_changer_de_compte", "besoins": ["B-017"]},
        {"fichier": "plugin/tests/test_coverage.py", "nom": "test_normaliser_istanbul", "besoins": ["B-012"]},
    ]
    nouveaux = [
        {"fichier": "frontend/src/export.test.tsx", "nom": "test_export_bouton_bleu", "besoins": ["B-021"]},
        {"fichier": "frontend/src/recherche.test.tsx", "nom": "test_recherche_globale", "besoins": ["B-022"]},
        {"fichier": "tests/test_sync.py", "nom": "test_sync_cle_api", "besoins": ["B-024"]},
    ]
    tous = (speciaux + base)[: NB_TESTS[n] - (3 if n == 6 else 0)] + (nouveaux if n == 6 else [])
    sha = HISTOIRE[n][1][:7]
    rnd = random.Random(n)
    out = []
    for i, t in enumerate(tous):
        etat = "passe"
        if t["nom"] == "test_changer_de_compte" and n == 6:
            etat = "echoue"
        elif t["nom"] == "test_normaliser_istanbul":
            etat = "passe" if n == 6 else "echoue"
        elif n >= 5:
            etat = "echoue" if i in (5, 9, 14, 21, 30, 38) else "non_lance" if i in (40, 44) else "passe"
        elif rnd.random() < 0.12:
            etat = "echoue"
        out.append({**t, "etat": etat, "commit": sha, "date": (NOW - timedelta(days=HISTOIRE[n][0])).isoformat()})
    regs = [{**t, "passait_au_commit": HISTOIRE[5][1][:7]} for t in out if t["nom"] == "test_changer_de_compte" and t["etat"] == "echoue"]
    return Tests.model_validate({"commit": sha, "tests": out, "regressions": regs}).model_dump(mode="json")


def coverage(taux: float, briques: dict[str, float], precedent: float | None, sha: str) -> dict:
    total = 4000
    return Coverage.model_validate({
        "commit": sha, "sources": [".vibe/coverage-brut-python.json", ".vibe/coverage-js/coverage-summary.json"],
        "global": {"lignes": total, "couvertes": round(total * taux / 100), "taux": taux, "taux_precedent": precedent},
        "briques": [{"nom": n, "lignes": 1000, "couvertes": round(10 * t), "taux": t} for n, t in briques.items()],
        "fichiers": [],
    }).model_dump(mode="json", by_alias=True)


AUTRES = [
    # nom, repo, statut, sha, jours, message, besoins, couverture, tests ok, tests total
    ("Vibe Hub – Front", "fremia/vibe-hub-front", "active", "9d1e7b0", 1, "Changement du logo", 14, 67, 58, 63),
    ("Plugin Claude Code", "fremia/vibe-plugin", "active", "5b02f4a", 3, "Comparaison des besoins par ID", 9, 91, 34, 34),
    ("Météo (projet test)", "fremia/test-meteo", "active", "77c1d93", 5, "Prévisions sur 7 jours", 6, 54, 12, 18),
    ("Todo App (projet test)", "fremia/test-todo", "active", "c0ffee1", 21, "Filtres par étiquette", 7, 73, 20, 22),
    ("Portfolio", "fremia/portfolio", "active", "2e8aa41", 14, "Section contact", 4, 38, 5, 9),
    ("Gestion de stock", "fremia/stock", "archived", "41ab9e2", 30, "Refonte du modèle Produit", 11, 45, 15, 27),
]


def seed_autre(db, acc: Account, user: User, spec) -> None:
    nom, repo, statut, sha, jours, msg, nb, cov, ok, total = spec
    p = Project(account_id=acc.id, name=nom, repo=repo, status=statut, created_by_id=user.id, last_sync_at=NOW - timedelta(days=jours))
    db.add(p)
    db.flush()
    rnd = random.Random(nom)
    etapes = 4
    for k in range(etapes):
        dernier = k == etapes - 1
        s = sha if dernier else "%07x" % rnd.getrandbits(28)
        n_b = nb if dernier else max(1, round(nb * (k + 1) / etapes))
        besoins = FichierBesoins.model_validate({"projet": nom, "besoins": [
            B(f"B-{i:03d}", f"Besoin {i} de {nom}", "app", statut=rnd.choice(["fait", "fait", "en_cours", "a_faire"])) for i in range(1, n_b + 1)
        ]}).model_dump(mode="json", exclude_none=True)
        taux = cov if dernier else max(5, round(cov * (k + 1) / etapes - rnd.randint(0, 8)))
        t_total = total if dernier else max(2, round(total * (k + 1) / etapes))
        t_ok = ok if dernier else max(1, round(t_total * 0.8))
        tests = Tests.model_validate({"commit": s, "tests": [
            {"fichier": "tests/test_app.py", "nom": f"test_{i}", "besoins": [f"B-{(i % n_b) + 1:03d}"],
             "etat": "passe" if i < t_ok else "echoue"} for i in range(t_total)
        ]}).model_dump(mode="json")
        db.add(Commit(project_id=p.id, sha=s, message=msg if dernier else f"Itération {k + 1}", author=rnd.choice([JORAN, NORHANE]),
                      branch="main", committed_at=NOW - timedelta(days=jours + (etapes - 1 - k) * 7, hours=3),
                      besoins=besoins, coverage=coverage(taux, {"app": taux}, None, s), tests=tests))


def seed(reset: bool = False) -> str | None:
    if reset:
        Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    random.seed(42)
    with SessionLocal() as db:
        user = db.scalar(select(User).where(User.login == "joran"))
        if user and not reset:
            print("Données de démo déjà présentes (utiliser --reset pour tout recréer).")
            return None
        user = User(login="joran", name="Joran Monneron", theme="light")
        db.add(user)
        db.flush()
        fremia = Account(name="Joran (test statique)")
        perso = Account(name="Personnel")
        db.add_all([fremia, perso])
        db.flush()
        db.add_all([Membership(user_id=user.id, account_id=fremia.id), Membership(user_id=user.id, account_id=perso.id)])

        vm = Project(account_id=fremia.id, name="Vibe Manager", repo="fremia/vibe-manager", created_by_id=user.id, last_sync_at=NOW - timedelta(hours=2))
        db.add(vm)
        db.flush()
        versions = besoins_par_commit()
        prec = None
        for n, (jours, sha, auteur, message, *_ ) in enumerate(HISTOIRE):
            when = NOW - timedelta(days=jours, hours=2)
            taux = COUVERTURE[n]
            briques = {"Plugin (scripts)": min(99, taux + 9), "shared (modèles)": min(99, taux + 13), "API FastAPI": min(99, taux + 2), "Front React": max(5, taux - 15)}
            db.add(Commit(
                project_id=vm.id, sha=sha, message=message, author=auteur, branch="main", committed_at=when,
                besoins=FichierBesoins.model_validate(versions[n]).model_dump(mode="json", exclude_none=True),
                architecture=architecture(n) if n >= 4 else None,
                architecture_md="# Architecture\n\nGénérée par le plugin Vibe Manager." if n >= 4 else None,
                coverage=coverage(taux, briques, prec, sha[:7]),
                tests=tests_vm(n),
            ))
            prec = taux
        for spec in AUTRES:
            seed_autre(db, fremia, user, spec)

        token, prefix, h = new_api_token()
        db.add(ApiToken(project_id=vm.id, name="Plugin (démo)", prefix=prefix, token_hash=h))
        db.commit()
        print(f"Données de démo créées : utilisateur « joran », projet Vibe Manager n°{vm.id}.")
        print(f"Clé API du projet (pour tester le plugin) : {token}")
        return token


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--reset", action="store_true")
    seed(ap.parse_args().reset)
