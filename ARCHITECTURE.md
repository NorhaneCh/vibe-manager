# Architecture – Vibe Manager
_Généré par Vibe Manager le 2026-12-04 (commit d6bdfcb)_

Monorepo : `backend/` (FastAPI, SQLAlchemy, Alembic) et `frontend/` (React, TypeScript, Vite). Le plugin Claude Code envoie ses fichiers à l'API, qui les range par commit ; le front les affiche.

## Schéma
```mermaid
graph LR
  analyse["analyse (4 fichiers)"]
  api_auth["api-auth (2 fichiers)"]
  api_ecrans["api-ecrans (1 fichiers)"]
  api_plugin["api-plugin (1 fichiers)"]
  api_projets["api-projets (1 fichiers)"]
  demarrage["demarrage (1 fichiers)"]
  donnees["donnees (9 fichiers)"]
  front_client["front-client (7 fichiers)"]
  front_composants["front-composants (6 fichiers)"]
  front_ecrans["front-ecrans (11 fichiers)"]
  integration_git["integration-git (3 fichiers)"]
  outillage["outillage (1 fichiers)"]
  socle_api["socle-api (5 fichiers)"]
  tests["tests (14 fichiers)"]
  analyse --> donnees
  analyse --> integration_git
  analyse --> socle_api
  api_auth --> donnees
  api_auth --> integration_git
  api_auth --> socle_api
  api_ecrans --> analyse
  api_ecrans --> api_auth
  api_ecrans --> donnees
  api_ecrans --> integration_git
  api_ecrans --> socle_api
  api_plugin --> analyse
  api_plugin --> api_auth
  api_plugin --> donnees
  api_projets --> analyse
  api_projets --> api_auth
  api_projets --> donnees
  api_projets --> integration_git
  api_projets --> socle_api
  demarrage --> api_auth
  demarrage --> api_ecrans
  demarrage --> api_plugin
  demarrage --> api_projets
  demarrage --> socle_api
  donnees --> socle_api
  front_composants --> front_client
  front_ecrans --> front_client
  front_ecrans --> front_composants
  integration_git --> donnees
  integration_git --> socle_api
  tests --> analyse
  tests --> demarrage
  tests --> donnees
  tests --> front_client
  tests --> front_composants
  tests --> front_ecrans
  tests --> integration_git
  tests --> socle_api
```

## Briques
### analyse
- **Responsabilité** : Différences entre versions (besoins, architecture, tests), vues d'architecture, gestion des commits et synchro automatique avec GitHub.
- **Dossier(s)** : `backend/app/services/`
- **Appelle** : donnees, integration-git, socle-api · **Appelée par** : api-ecrans, api-plugin, api-projets, tests
- **Besoins couverts** : B-009, B-017, B-019, B-022
- **Fichiers** :

| Fichier | Rôle | Lignes | Liens | API externes |
|---|---|---|---|---|
| `backend/app/services/architecture.py` | Trois vues du schéma | 156 | — | — |
| `backend/app/services/commits.py` | Commit par SHA court ou long | 99 | __init__.py, git.py, models.py, schemas.py | sqlalchemy |
| `backend/app/services/diff.py` | Diffs besoins / archi / tests | 135 | — | — |
| `backend/app/services/sync_git.py` | Synchro d'un projet avec le dernier commit GitHub (lit besoins.yml, ARCHITECTURE.md, .vibe/*.json) | 88 | __init__.py, commits.py, github.py, models.py, schemas.py | pydantic, sqlalchemy, yaml |

### api-auth
- **Responsabilité** : Connexion GitHub/GitLab (OAuth), liaison de plusieurs comptes Git, utilisateur courant et clé API du plugin.
- **Dossier(s)** : `backend/app/`, `backend/app/routers/`
- **Appelle** : donnees, integration-git, socle-api · **Appelée par** : api-ecrans, api-plugin, api-projets, demarrage
- **Besoins couverts** : B-001, B-002
- **Fichiers** :

| Fichier | Rôle | Lignes | Liens | API externes |
|---|---|---|---|---|
| `backend/app/deps.py` | Utilisateur courant, projet du plugin | 61 | db.py, models.py, security.py | fastapi, sqlalchemy |
| `backend/app/routers/auth.py` | OAuth GitHub/GitLab, connexions Git, /api/me | 231 | __init__.py, config.py, deps.py, git.py, models.py, schemas.py, security.py | fastapi, jwt, sqlalchemy |

### api-ecrans
- **Responsabilité** : Données des écrans Besoins, Architecture et Coverage, comparaison de commits et recherche.
- **Dossier(s)** : `backend/app/routers/`
- **Appelle** : analyse, api-auth, donnees, integration-git, socle-api · **Appelée par** : demarrage
- **Besoins couverts** : B-013
- **Fichiers** :

| Fichier | Rôle | Lignes | Liens | API externes |
|---|---|---|---|---|
| `backend/app/routers/dashboard.py` | Écrans et recherche | 196 | __init__.py, architecture.py, commits.py, deps.py, diff.py, github.py, models.py | fastapi, sqlalchemy, yaml |

### api-plugin
- **Responsabilité** : Routes appelées par le plugin : besoins, architecture, couverture et tests rangés par commit.
- **Dossier(s)** : `backend/app/routers/`
- **Appelle** : analyse, api-auth, donnees · **Appelée par** : demarrage
- **Besoins couverts** : B-006
- **Fichiers** :

| Fichier | Rôle | Lignes | Liens | API externes |
|---|---|---|---|---|
| `backend/app/routers/ingest.py` | Réception des envois du plugin | 42 | commits.py, deps.py, schemas.py | fastapi |

### api-projets
- **Responsabilité** : Comptes, projets (création, filtre, déplacement, archivage), clés API et liste des dépôts à importer.
- **Dossier(s)** : `backend/app/routers/`
- **Appelle** : analyse, api-auth, donnees, integration-git, socle-api · **Appelée par** : demarrage
- **Besoins couverts** : B-003, B-007, B-021, B-022
- **Fichiers** :

| Fichier | Rôle | Lignes | Liens | API externes |
|---|---|---|---|---|
| `backend/app/routers/accounts.py` | Comptes, projets (création du dépôt GitHub, synchro à l'ouverture), clés, dépôts | 201 | __init__.py, commits.py, config.py, deps.py, diff.py, git.py, github.py, models.py, schemas.py, security.py, sync_git.py | fastapi, sqlalchemy |

### demarrage
- **Responsabilité** : Crée l'application FastAPI, branche le CORS et les routeurs.
- **Dossier(s)** : `backend/app/`
- **Appelle** : api-auth, api-ecrans, api-plugin, api-projets, socle-api · **Appelée par** : tests
- **Besoins couverts** : B-009
- **Fichiers** :

| Fichier | Rôle | Lignes | Liens | API externes |
|---|---|---|---|---|
| `backend/app/main.py` | Application FastAPI | 28 | __init__.py, accounts.py, auth.py, config.py, dashboard.py, ingest.py | fastapi |

### donnees
- **Responsabilité** : Modèles SQLAlchemy, schémas Pydantic (format du plugin), session de base, migrations Alembic et jeu de démo.
- **Dossier(s)** : `backend/alembic/`, `backend/alembic/versions/`, `backend/app/`
- **Appelle** : socle-api · **Appelée par** : analyse, api-auth, api-ecrans, api-plugin, api-projets, integration-git, tests
- **Besoins couverts** : —
- **Fichiers** :

| Fichier | Rôle | Lignes | Liens | API externes |
|---|---|---|---|---|
| `backend/alembic/env.py` | — | 36 | __init__.py, config.py, db.py, models.py | alembic, app, sqlalchemy |
| `backend/alembic/versions/65b742317095_connexions_git_multiples.py` | — | 58 | — | alembic, sqlalchemy |
| `backend/alembic/versions/a5e14985a908_gitlab_et_fournisseur_de_depot.py` | — | 49 | — | alembic, sqlalchemy |
| `backend/alembic/versions/b269c00203bc_schema_initial.py` | — | 129 | — | alembic, sqlalchemy |
| `backend/alembic/versions/d14937558a2f_compte_relie_a_un_compte_git.py` | — | 41 | — | alembic, sqlalchemy |
| `backend/app/db.py` | Moteur et session | 29 | config.py | sqlalchemy |
| `backend/app/models.py` | Tables SQLAlchemy | 169 | db.py | sqlalchemy |
| `backend/app/schemas.py` | Formats Pydantic | 285 | — | pydantic |
| `backend/app/seed.py` | Données de la maquette | 287 | db.py, models.py, schemas.py, security.py | sqlalchemy |

### front-client
- **Responsabilité** : Client de l'API, session, compte courant, thème, mise en forme et placement du schéma d'architecture.
- **Dossier(s)** : `frontend/src/lib/`
- **Appelle** : — · **Appelée par** : front-composants, front-ecrans, tests
- **Besoins couverts** : B-009
- **Fichiers** :

| Fichier | Rôle | Lignes | Liens | API externes |
|---|---|---|---|---|
| `frontend/src/lib/account.tsx` | — | 54 | api.ts, auth.tsx, types.ts | @tanstack/react-query, react |
| `frontend/src/lib/api.ts` | Client HTTP | 142 | types.ts | — |
| `frontend/src/lib/auth.tsx` | — | 52 | api.ts, types.ts | @tanstack/react-query, react |
| `frontend/src/lib/diffLignes.ts` | Comparaison ligne par ligne de deux fichiers (YAML des besoins) | 75 | — | — |
| `frontend/src/lib/format.ts` | — | 78 | — | — |
| `frontend/src/lib/layout.ts` | Placement en couches du schéma | 87 | types.ts | — |
| `frontend/src/lib/theme.tsx` | — | 64 | api.ts, auth.tsx, types.ts | @tanstack/react-query, react |
| `frontend/src/lib/types.ts` | — | 229 | — | — |

### front-composants
- **Responsabilité** : En-tête (comptes, recherche, thème), mise en page projet, graphiques, logo et composants d'interface.
- **Dossier(s)** : `frontend/src/components/`
- **Appelle** : front-client · **Appelée par** : front-ecrans, tests
- **Besoins couverts** : B-012
- **Fichiers** :

| Fichier | Rôle | Lignes | Liens | API externes |
|---|---|---|---|---|
| `frontend/src/components/BrandIcons.tsx` | — | 56 | ui.tsx | — |
| `frontend/src/components/Header.tsx` | En-tête, menu des comptes | 402 | BrandIcons.tsx, Logo.tsx, account.tsx, api.ts, auth.tsx, format.ts, theme.tsx, ui.tsx | @tanstack/react-query, framer-motion, lucide-react, react, react-router-dom |
| `frontend/src/components/Logo.tsx` | — | 59 | — | react |
| `frontend/src/components/ProjectLayout.tsx` | — | 164 | Header.tsx, account.tsx, api.ts, format.ts, ui.tsx | @tanstack/react-query, lucide-react, react-router-dom |
| `frontend/src/components/charts.tsx` | — | 34 | — | react |
| `frontend/src/components/ui.tsx` | — | 243 | — | framer-motion, lucide-react, react, react-dom |

### front-ecrans
- **Responsabilité** : Pages React : connexion, projets, import de dépôt, besoins, comparaison, architecture, coverage, réglages.
- **Dossier(s)** : `frontend/src/`, `frontend/src/pages/`
- **Appelle** : front-client, front-composants · **Appelée par** : tests
- **Besoins couverts** : B-004, B-005, B-008, B-010, B-011, B-018, B-019, B-020, B-021, B-023
- **Fichiers** :

| Fichier | Rôle | Lignes | Liens | API externes |
|---|---|---|---|---|
| `frontend/src/App.tsx` | — | 61 | Architecture.tsx, Besoins.tsx, BesoinsCompare.tsx, ConfigureImport.tsx, Coverage.tsx, ImportRepo.tsx, Login.tsx, Logo.tsx, ProjectLayout.tsx, Projects.tsx, Settings.tsx, auth.tsx | react-router-dom |
| `frontend/src/main.tsx` | — | 36 | App.tsx, account.tsx, api.ts, auth.tsx, theme.tsx | @tanstack/react-query, react, react-dom, react-router-dom |
| `frontend/src/pages/Architecture.tsx` | Écran Architecture | 391 | ProjectLayout.tsx, api.ts, format.ts, layout.ts, types.ts, ui.tsx | @tanstack/react-query, @xyflow/react, framer-motion, html-to-image, lucide-react, react, react-router-dom |
| `frontend/src/pages/Besoins.tsx` | Écran Besoins | 371 | ProjectLayout.tsx, api.ts, charts.tsx, format.ts, types.ts, ui.tsx | @tanstack/react-query, framer-motion, lucide-react, react, react-router-dom, recharts |
| `frontend/src/pages/BesoinsCompare.tsx` | — | 148 | ProjectLayout.tsx, api.ts, format.ts, types.ts, ui.tsx | @tanstack/react-query, lucide-react, react, react-router-dom |
| `frontend/src/pages/ConfigureImport.tsx` | Nouveau projet | 139 | BrandIcons.tsx, Header.tsx, account.tsx, api.ts, ui.tsx | @tanstack/react-query, framer-motion, lucide-react, react, react-router-dom |
| `frontend/src/pages/Coverage.tsx` | Écran Coverage | 431 | ProjectLayout.tsx, api.ts, charts.tsx, format.ts, types.ts, ui.tsx | @tanstack/react-query, framer-motion, lucide-react, react-router-dom, recharts |
| `frontend/src/pages/ImportRepo.tsx` | Importer un dépôt Git | 225 | BrandIcons.tsx, Header.tsx, api.ts, format.ts, types.ts, ui.tsx | @tanstack/react-query, framer-motion, lucide-react, react, react-router-dom |
| `frontend/src/pages/Login.tsx` | — | 106 | BrandIcons.tsx, Header.tsx, Logo.tsx, api.ts, auth.tsx | @tanstack/react-query, framer-motion, lucide-react, react, react-router-dom |
| `frontend/src/pages/Projects.tsx` | Liste des projets | 322 | BrandIcons.tsx, Header.tsx, account.tsx, api.ts, format.ts, types.ts, ui.tsx | @tanstack/react-query, framer-motion, lucide-react, react, react-router-dom |
| `frontend/src/pages/Settings.tsx` | — | 207 | ProjectLayout.tsx, account.tsx, api.ts, format.ts, ui.tsx | @tanstack/react-query, lucide-react, react, react-router-dom |

### integration-git
- **Responsabilité** : Appels aux API GitHub (githubkit) et GitLab (httpx) : OAuth, dépôts (liste, création), commits, lecture de fichiers.
- **Dossier(s)** : `backend/app/services/`
- **Appelle** : donnees, socle-api · **Appelée par** : analyse, api-auth, api-ecrans, api-projets, tests
- **Besoins couverts** : B-014, B-021, B-022
- **Fichiers** :

| Fichier | Rôle | Lignes | Liens | API externes |
|---|---|---|---|---|
| `backend/app/services/git.py` | Choix du fournisseur, dépôts de démo | 46 | __init__.py, config.py, github.py, gitlab.py, models.py | — |
| `backend/app/services/github.py` | API GitHub | 167 | config.py | githubkit, httpx |
| `backend/app/services/gitlab.py` | API GitLab | 74 | config.py, github.py | httpx |

### outillage
- **Responsabilité** : Configuration Vite, Tailwind et Vitest ; hook Git qui met à jour les fichiers .vibe/ à chaque commit.
- **Dossier(s)** : `frontend/`
- **Appelle** : — · **Appelée par** : —
- **Besoins couverts** : B-016, B-024
- **Fichiers** :

| Fichier | Rôle | Lignes | Liens | API externes |
|---|---|---|---|---|
| `frontend/vite.config.ts` | — | 29 | — | @tailwindcss/vite, @vitejs/plugin-react, vite |
| `.githooks/pre-commit` | Relance les tests, met à jour .vibe/coverage.json, tests.json, architecture.json et les ajoute au commit | 35 | scripts du plugin (coverage, architecture, tests-besoins) | — |

### socle-api
- **Responsabilité** : Configuration (variables d'environnement), JWT de session et hachage des clés API.
- **Dossier(s)** : `backend/app/`, `backend/app/routers/`, `backend/app/services/`
- **Appelle** : — · **Appelée par** : analyse, api-auth, api-ecrans, api-projets, demarrage, donnees, integration-git, tests
- **Besoins couverts** : —
- **Fichiers** :

| Fichier | Rôle | Lignes | Liens | API externes |
|---|---|---|---|---|
| `backend/app/__init__.py` | — | 0 | — | — |
| `backend/app/config.py` | Réglages (pydantic-settings) | 41 | — | pydantic_settings |
| `backend/app/routers/__init__.py` | — | 0 | — | — |
| `backend/app/security.py` | JWT et clés API | 38 | config.py | jwt |
| `backend/app/services/__init__.py` | — | 0 | — | — |

### tests
- **Responsabilité** : Tests pytest de l'API et tests Vitest des écrans et de la bibliothèque.
- **Dossier(s)** : `backend/tests/`, `frontend/src/lib/`, `frontend/src/pages/`, `frontend/src/test/`
- **Appelle** : analyse, demarrage, donnees, front-client, front-composants, front-ecrans, integration-git, socle-api · **Appelée par** : —
- **Besoins couverts** : B-007, B-015, B-019, B-021
- **Fichiers** :

| Fichier | Rôle | Lignes | Liens | API externes |
|---|---|---|---|---|
| `backend/tests/__init__.py` | — | 0 | — | — |
| `backend/tests/conftest.py` | — | 59 | __init__.py, config.py, db.py, github.py, main.py, models.py | app, fastapi, pytest, sqlalchemy |
| `backend/tests/test_api.py` | — | 213 | __init__.py, config.py, conftest.py, github.py | app |
| `backend/tests/test_diff.py` | — | 56 | conftest.py, diff.py | app |
| `backend/tests/test_criteres_besoins.py` | Tests reliés aux besoins B-007, B-019, B-021 (@pytest.mark.besoin) | 52 | __init__.py, conftest.py, github.py, test_git.py | app, pytest |
| `backend/tests/test_git.py` | — | 223 | __init__.py, config.py, github.py, gitlab.py | app, httpx, pytest |
| `backend/tests/test_sync_git.py` | — | 84 | __init__.py, conftest.py, github.py | app, pytest, yaml |
| `frontend/src/lib/api.test.ts` | — | 60 | api.ts | vitest |
| `frontend/src/lib/format.test.ts` | — | 58 | format.ts | vitest |
| `frontend/src/lib/layout.test.ts` | — | 49 | layout.ts, types.ts | vitest |
| `frontend/src/pages/import.test.tsx` | — | 132 | ConfigureImport.tsx, ImportRepo.tsx, api.ts, render.tsx, types.ts | @testing-library/react, @testing-library/user-event, react-router-dom, vitest |
| `frontend/src/pages/more.test.tsx` | — | 151 | Architecture.tsx, BesoinsCompare.tsx, Header.tsx, api.ts, render.tsx, types.ts | @testing-library/react, @testing-library/user-event, vitest |
| `frontend/src/pages/pages.test.tsx` | — | 312 | Besoins.tsx, Coverage.tsx, Header.tsx, Login.tsx, Projects.tsx, Settings.tsx, api.ts, render.tsx | @testing-library/react, @testing-library/user-event, vitest |
| `frontend/src/test/render.tsx` | — | 61 | account.tsx, auth.tsx, theme.tsx, types.ts | @tanstack/react-query, @testing-library/react, react, react-router-dom |
| `frontend/src/test/setup.ts` | — | 17 | — | @testing-library/jest-dom, @testing-library/react, vitest |
