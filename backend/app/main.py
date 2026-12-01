from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import get_settings
from .routers import accounts, auth, dashboard, ingest


def create_app() -> FastAPI:
    app = FastAPI(title="Vibe Hub API", version="1.0.0", description="Reçoit les données du plugin Vibe Manager et alimente le Vibe Hub.")
    s = get_settings()
    app.add_middleware(
        CORSMiddleware,
        allow_origins=[o.strip() for o in s.cors_origins.split(",") if o.strip()],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    for r in (auth.router, accounts.router, ingest.router, dashboard.router):
        app.include_router(r)

    @app.get("/api/health", tags=["santé"])
    def health() -> dict:
        return {"ok": True}

    return app


app = create_app()
