# Vibe Manager — Vibe Hub

Application web qui affiche ce que le plugin Claude Code **Vibe Manager** envoie à chaque session : besoins (`besoins.yml`), architecture (`ARCHITECTURE.md`, `.vibe/architecture.json`), couverture et tests. Toutes les données sont historisées par commit.

| Écran | Contenu |
|---|---|
| **Projets** | Cartes (dernier commit, besoins, couverture, tests OK), filtres Tous / Actifs / Archivés, recherche globale |
| **Connecter un dépôt** | Choix GitHub / GitLab, liste des dépôts par propriétaire avec recherche et « Importer », puis « Nouveau projet » (compte, nom, branche) |
| **Besoins** | Indicateurs, courbe du nombre de besoins par commit (points cliquables), détail du commit, historique, comparaison de deux versions |
| **Architecture** | Diagramme interactif (vue haut niveau, détaillée, physique), panneau de détail, choix de version, changements depuis la version précédente, export PNG |
| **Coverage** | Courbe avec objectif à 80 %, camembert des tests, couverture par brique, tests modifiés et régressions |
| **Réglages** | Projet, clés API du plugin, contenu de `.vibe/config.yml` |

Également disponibles : mode clair / sombre (clair par défaut, choix mémorisé), plusieurs comptes par utilisateur, connexion avec GitHub ou GitLab.

En local, si GitHub/GitLab OAuth n'est pas configuré, l'écran « Connecter un dépôt » affiche des dépôts de démonstration (signalés comme tels) pour tester le parcours.

Choix techniques détaillés : [`docs/STACK.md`](docs/STACK.md).

```
backend/    API FastAPI · SQLAlchemy 2 · Alembic · githubkit · pytest
frontend/   React 19 · TypeScript · Vite · Tailwind 4 · TanStack Query · Recharts · React Flow · Vitest
render.yaml déploiement de l'API sur Render
```

## Démarrer en local

Prérequis : Python 3.12 ou plus et Node 20 ou plus.

```bash
# API (http://localhost:8000, documentation sur /docs)
cd backend
python3 -m venv .venv && .venv/bin/pip install -r requirements-dev.txt
cp .env.example .env                 # ALLOW_DEV_LOGIN=true : connexion sans GitHub
.venv/bin/alembic upgrade head
.venv/bin/python -m app.seed         # données de démo de la maquette (compte Fremia, 7 projets)
.venv/bin/uvicorn app.main:app --reload

# Front (http://localhost:5173), dans un autre terminal
cd frontend
npm install
npm run dev
```

Sur l'écran de connexion, utilisez la **connexion de développement** avec l'identifiant `joran` pour voir les données de démo. `app.seed` affiche aussi une clé API de test pour le projet Vibe Manager.

## Tests et couverture

```bash
cd backend && .venv/bin/python -m pytest      # pytest-cov -> ../.vibe/coverage-brut-python.json
cd frontend && npm run coverage               # Vitest v8 -> ../.vibe/coverage-js/coverage-summary.json
```

Les deux commandes écrivent aussi un rapport JUnit dans `.vibe/`. Ce sont les fichiers que lisent les compétences `coverage` et `tests-besoins` du plugin.

## Connecter le plugin

1. Dans le Hub, créez le projet puis ouvrez **Réglages → Générer une clé**.
2. Copiez le bloc `hub_url` / `projet_id` / `cle_api` dans `.vibe/config.yml` (compétence `init`).
3. La compétence `sync-hub` envoie les données :

| Données | Route | Authentification |
|---|---|---|
| `besoins.yml` | `POST /api/projects/{id}/besoins` | `Authorization: Bearer vh_…` |
| architecture | `POST /api/projects/{id}/architecture` | idem |
| couverture | `POST /api/projects/{id}/coverage` | idem |
| tests | `POST /api/projects/{id}/tests` | idem |

Le message, l'auteur et la date du commit sont lus sur GitHub si le projet est relié à un dépôt. Le plugin peut aussi les envoyer (`message`, `auteur`, `date`, `branche`).

## Déployer

1. **Base** : créez une base sur [Neon](https://neon.tech) et récupérez la chaîne de connexion.
2. **OAuth** : créez une OAuth App GitHub (rappel `https://<api>.onrender.com/api/auth/github/callback`) et/ou une application GitLab (rappel `…/api/auth/gitlab/callback`, portées `read_user read_api`).
3. **API** : sur Render, choisissez *New → Blueprint* (fichier `render.yaml`), puis renseignez `DATABASE_URL`, `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `GITLAB_CLIENT_ID`, `GITLAB_CLIENT_SECRET`, `FRONTEND_URL` et `CORS_ORIGINS`.
4. **Front** : sur Vercel, importez le dépôt avec `frontend/` comme dossier racine et définissez `VITE_API_URL=https://<api>.onrender.com`.

Les points de vigilance (mise en veille, limites des offres gratuites) sont listés à la fin de [`docs/STACK.md`](docs/STACK.md).
