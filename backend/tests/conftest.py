import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app import models  # noqa: F401
from app.config import get_settings
from app.db import Base, get_db
from app.main import app
from app.services import github


@pytest.fixture
def db_session():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    Session = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
    yield Session
    engine.dispose()


@pytest.fixture
def client(db_session, monkeypatch):
    def _get_db():
        db = db_session()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = _get_db
    s = get_settings()
    monkeypatch.setattr(s, "allow_dev_login", True)
    # les tests ne dépendent pas du .env local (identifiants OAuth réels)
    for k in ("github_client_id", "github_client_secret", "gitlab_client_id", "gitlab_client_secret"):
        monkeypatch.setattr(s, k, "")
    # Pas d'appel réseau vers GitHub pendant les tests
    monkeypatch.setattr(github, "commit_info", lambda *a, **k: None)
    yield TestClient(app)
    app.dependency_overrides.clear()


@pytest.fixture
def auth(client):
    token = client.post("/api/auth/dev-login", params={"login": "alice"}).json()["token"]
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture
def project(client, auth):
    acc = client.get("/api/accounts", headers=auth).json()[0]
    p = client.post(f"/api/accounts/{acc['id']}/projects", json={"name": "Démo", "repo": "alice/demo"}, headers=auth).json()
    key = client.post(f"/api/projects/{p['id']}/tokens", json={"name": "plugin"}, headers=auth).json()["token"]
    return {"id": p["id"], "account_id": acc["id"], "plugin": {"Authorization": f"Bearer {key}"}}


def besoin(i: str, titre: str = "Titre", statut: str = "fait", **kw) -> dict:
    return {"id": i, "titre": titre, "brique": "front", "priorite": "moyenne", "statut": statut, "criteres": ["ok"], **kw}
