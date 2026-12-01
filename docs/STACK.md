# Choix techniques du Vibe Hub

Réponse au cahier des charges (`info projet web/prompt.pdf`). Chaque ligne est marquée **fixé** (imposé, non remis en cause) ou **proposé** (option principale, avec son alternative). Les versions sont celles installées dans le dépôt.

## Frontend

| Rôle | Techno | Justification | Coût | Statut |
|---|---|---|---|---|
| Framework | React 19 + TypeScript | Imposé. | 0 € | fixé |
| Style | Tailwind CSS 4 | Imposé. Composants maison dans `src/components/ui.tsx`. | 0 € | fixé |
| Icônes | Lucide (`lucide-react`) | Imposé. | 0 € | fixé |
| Animations | Framer Motion | Imposé : onglets, panneaux de détail, filtres. | 0 € | fixé |
| Build | **Vite 8** · alt. Rsbuild | Démarrage instantané, proxy `/api` vers FastAPI en local, build statique déployable tel quel sur Vercel. Rsbuild est aussi rapide mais moins répandu. | 0 € | proposé |
| Routage client | **React Router 7** (mode bibliothèque) · alt. TanStack Router | URLs partageables : `/projets/:id/besoins?commit=a3f9c2e`, `…/architecture?vue=physique&version=…`. Le plus documenté. TanStack Router a un meilleur typage mais demande plus d'apprentissage. | 0 € | proposé |
| Appels API et cache | **TanStack Query 5** + `fetch` · alt. SWR | Cache par clé (projet, commit) : cliquer un point de courbe déjà vu est instantané. Gère chargement, erreurs et invalidation après archivage ou création de clé. SWR est plus léger mais n'a pas de mutations aussi complètes. | 0 € | proposé |
| Graphiques | **Recharts 3** · alt. Apache ECharts | Composants React déclaratifs : points cliquables (`dot` personnalisé), ligne d'objectif à 80 % (`ReferenceLine`), camembert. Couleurs passées en variables CSS, donc justes dans les deux thèmes. ECharts est plus puissant mais impératif et plus lourd. | 0 € | proposé |
| Diagramme d'architecture | **React Flow 13** (`@xyflow/react`) + **html-to-image** · alt. Cytoscape.js | Nœuds = composants React (briques cliquables, panneau de détail), groupes pour la vue détaillée, zoom et déplacement. Export PNG avec `toPng` + `getNodesBounds`. Disposition en couches calculée dans `src/lib/layout.ts`. Cytoscape gère de très gros graphes mais avec un style hors React. Mermaid n'est pas assez interactif. | 0 € | proposé |
| Mode clair / sombre | **Tailwind `@custom-variant dark` + jetons CSS** · alt. attribut `data-theme` | La classe `.dark` sur `<html>` bascule toutes les couleurs (`src/index.css`). Le mode clair est le mode par défaut. Le choix est gardé en `localStorage` (script inline qui évite le flash au chargement) **et** sur le compte (`PATCH /api/me`) pour suivre l'utilisateur d'un navigateur à l'autre. Graphiques et diagramme lisent les mêmes variables, ce qui garde des contrastes vérifiés dans les deux modes. | 0 € | proposé |
| Tests | **Vitest 5** + Testing Library + couverture v8 · alt. Jest | Même configuration que Vite. Produit `.vibe/coverage-js/coverage-summary.json` (format Istanbul lu par le plugin) et un rapport JUnit `.vibe/junit-frontend.xml`. | 0 € | proposé |

## Backend

| Rôle | Techno | Justification | Coût | Statut |
|---|---|---|---|---|
| API | FastAPI | Imposé. Documentation interactive sur `/docs`. | 0 € | fixé |
| Validation | Pydantic 2 | Imposé. `app/schemas.py` reprend exactement `besoins.yml`, `architecture.json`, `coverage.json`, `tests.json` et les corps envoyés par `envoyer_hub.py`. | 0 € | fixé |
| ORM et migrations | SQLAlchemy 2 + Alembic | Imposé. Une ligne `commits` par commit et par projet : toutes les données sont historisées. | 0 € | fixé |
| GitHub | **githubkit** | Imposé (au choix avec PyGithub). Typé, synchrone et asynchrone. Sert à lister les dépôts, lire le message, l'auteur et la date d'un commit envoyé par le plugin, et à commiter `besoins.yml`. | 0 € | fixé |
| Authentification | GitHub OAuth (+ GitLab OAuth, ajouté sur demande) + JWT (PyJWT) ; clés API `vh_…` pour le plugin | Imposé. JWT transmis dans le fragment `#token=` (pas dans les journaux). Clés API stockées en empreinte SHA-256, affichées une seule fois. | 0 € | fixé |
| IA | Aucune | Imposé : pas de SDK Anthropic ni de chat. | 0 € | fixé |
| Tests | **pytest + pytest-cov** + `TestClient` · alt. aucune (standard Python) | Base SQLite en mémoire par test, GitHub simulé. Produit `.vibe/coverage-brut-python.json` et `.vibe/junit-backend.xml`, lus par le plugin. | 0 € | proposé |

## Données et hébergement

| Rôle | Techno | Justification | Coût | Statut |
|---|---|---|---|---|
| Base de données | PostgreSQL | Imposé. Colonnes JSON pour les fichiers envoyés par le plugin. | — | fixé |
| Hébergement backend | Render (Web Service, `render.yaml`) | Imposé. Migrations Alembic au démarrage. | 0 € (free) ou 7 $/mois (Starter, sans mise en veille) | fixé |
| Hébergement frontend | Vercel (`frontend/vercel.json`) | Imposé. Site statique ; la réécriture vers `index.html` gère le routage client. | 0 € (Hobby) | fixé |
| Hébergeur PostgreSQL | **Neon** (offre gratuite) · alt. Supabase (offre gratuite) | Neon : Postgres serverless, 0,5 Go, mise en veille automatique, branches de base pratiques pour tester une migration. Largement suffisant pour des JSON par commit. Supabase : 500 Mo, mais le projet est mis en pause après une semaine sans activité. | 0 € (Neon Launch ≈ 19 $/mois si besoin) | proposé |
| Développement local | SQLite (par défaut) | Aucune installation ; données de démo avec `python -m app.seed`. | 0 € | proposé |

## Points de vigilance

- **Render gratuit** : le service s'endort après 15 min d'inactivité. Le premier appel (plugin ou navigateur) peut prendre 30 à 60 s. Le script `envoyer_hub.py` a un délai de 20 s : prévoir un nouvel essai, ou passer au plan Starter.
- **Base Postgres gratuite de Render** : elle expire après 30 jours, d'où le choix de Neon. Avec Neon, la base se met aussi en veille, ce qui ajoute une courte latence au réveil. Utiliser la chaîne de connexion avec `sslmode=require` (le préfixe `postgres://` est converti automatiquement vers `postgresql+psycopg://`).
- **Vercel Hobby** est réservé à un usage non commercial. Pour un usage d'entreprise, prévoir Vercel Pro (environ 20 $/mois par membre) ou Cloudflare Pages.
- **OAuth GitHub** : l'URL de rappel déclarée dans l'application GitHub doit être celle de l'**API** (`https://<api>/api/auth/github/callback`). `FRONTEND_URL` et `CORS_ORIGINS` doivent valoir l'URL Vercel exacte.
- **GitLab** : appelé directement en REST avec httpx (pas de bibliothèque en plus). `GITLAB_URL` permet de viser une instance auto-hébergée.
- **Jetons GitHub / GitLab** : ils sont stockés en clair dans `users.github_token` / `users.gitlab_token`. Le chiffrer (par exemple Fernet) avant d'ouvrir le Hub à d'autres équipes.
- **SHA courts et longs** : le plugin envoie le SHA complet pour les besoins et l'architecture, et le SHA court pour la couverture et les tests. L'API les rapproche par préfixe (`services/commits.py`).
- **Compatibilités** : React Flow s'installe sous le nom `@xyflow/react` (l'ancien paquet `reactflow` n'est plus maintenu). Tailwind 4 se configure en CSS (`@theme`, `@custom-variant`) et non plus via `tailwind.config.js`. Il vise les navigateurs récents.
- **Couverture** : les chemins Python sont relatifs à `backend/` et ceux du front à `frontend/`. Si le plugin attribue mal les briques, ajuster ses règles de briques.
