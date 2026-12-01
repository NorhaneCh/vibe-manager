# Vibe Manager

> Fichier d'instructions pour Claude. Le garder court : les détails vont dans
> ARCHITECTURE.md et besoins.yml.

## Conventions
- Interface et messages en français.
- Backend : FastAPI + Pydantic + SQLAlchemy 2 + Alembic (contraintes nommées, `render_as_batch` pour SQLite).
- Frontend : React + TypeScript + Tailwind v4 + Lucide + Framer Motion, sans shadcn ni Next.
- Aucun SDK d'IA dans le Hub.

## Architecture résumée
- `backend/app/routers` : auth (OAuth GitHub/GitLab), accounts (projets, clés, dépôts), dashboard (écrans), ingest (plugin).
- `backend/app/services` : diffs, vues d'architecture, commits, intégration GitHub/GitLab.
- `frontend/src/pages` : écrans ; `components` : interface ; `lib` : client API et utilitaires.
- Détail : ARCHITECTURE.md (généré par Vibe Manager).

## Zones interdites
- .vibe/config.yml (contient la clé API)
- backend/.env (secrets OAuth)

## Commandes
- Tests backend : `cd backend && .venv/bin/pytest` (couverture et JUnit écrits dans `.vibe/`)
- Tests frontend : `cd frontend && npx vitest run --coverage`
- Lancement : `cd backend && ALLOW_DEV_LOGIN=true .venv/bin/uvicorn app.main:app --reload` et `cd frontend && npm run dev`
