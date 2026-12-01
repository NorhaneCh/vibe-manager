from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "sqlite:///./vibehub.db"
    jwt_secret: str = "dev-secret-a-remplacer-en-production-0123456789"
    jwt_expire_hours: int = 24 * 7

    github_client_id: str = ""
    github_client_secret: str = ""

    gitlab_client_id: str = ""
    gitlab_client_secret: str = ""
    gitlab_url: str = "https://gitlab.com"

    # URL publique du front (redirection après la connexion GitHub)
    frontend_url: str = "http://localhost:5173"
    # Origines autorisées (CORS), séparées par des virgules
    cors_origins: str = "http://localhost:5173"

    # Connexion sans GitHub, pour le développement local uniquement
    allow_dev_login: bool = False

    @property
    def sqlalchemy_url(self) -> str:
        url = self.database_url
        # Render / Neon donnent souvent postgres:// : on force le pilote psycopg 3
        if url.startswith("postgres://"):
            url = "postgresql+psycopg://" + url[len("postgres://"):]
        elif url.startswith("postgresql://"):
            url = "postgresql+psycopg://" + url[len("postgresql://"):]
        return url


@lru_cache
def get_settings() -> Settings:
    return Settings()
