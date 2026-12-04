"""Modèles Pydantic.

La première partie reprend exactement les fichiers produits par le plugin Vibe Manager
(besoins.yml, .vibe/architecture.json, .vibe/coverage.json, .vibe/tests.json) et
les corps envoyés par son script `envoyer_hub.py`.
"""
from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field

# ---------------------------------------------------------------- plugin : besoins.yml

Priorite = Literal["haute", "moyenne", "basse"]
StatutBesoin = Literal["a_faire", "en_cours", "fait", "abandonne"]


class Besoin(BaseModel):
    model_config = ConfigDict(extra="allow")

    id: str = Field(pattern=r"^B-\d{3,}$")
    titre: str
    description: str | None = None
    brique: str
    priorite: Priorite
    statut: StatutBesoin
    criteres: list[str] = Field(min_length=1)
    origine: str | None = None
    depend_de: list[str] = []


class FichierBesoins(BaseModel):
    model_config = ConfigDict(extra="allow")

    projet: str | None = None
    version: int | None = None
    mis_a_jour: str | None = None
    besoins: list[Besoin] = []


# ---------------------------------------------------------------- plugin : architecture.json


class BriqueArchi(BaseModel):
    model_config = ConfigDict(extra="allow")

    nom: str
    fichiers: list[str] = []
    appelle: list[str] = []
    appelee_par: list[str] = []
    api_externes: list[str] = []


class FichierArchi(BaseModel):
    model_config = ConfigDict(extra="allow")

    chemin: str
    brique: str
    lignes: int = 0
    imports_internes: list[str] = []
    imports_externes: list[str] = []
    fonctions: list[Any] = []
    classes: list[Any] = []


class LienArchi(BaseModel):
    de: str
    vers: str


class Architecture(BaseModel):
    model_config = ConfigDict(extra="allow")

    genere_le: str | None = None
    commit: str | None = None
    briques: list[BriqueArchi] = []
    fichiers: list[FichierArchi] = []
    liens: list[LienArchi] = []
    mermaid: str | None = None
    cycles_entre_briques: list[list[str]] = []


# ---------------------------------------------------------------- plugin : coverage.json


class TauxCouverture(BaseModel):
    model_config = ConfigDict(extra="allow")

    lignes: int = 0
    couvertes: int = 0
    taux: float = 0
    taux_precedent: float | None = None


class CouvertureBrique(BaseModel):
    nom: str
    lignes: int = 0
    couvertes: int = 0
    taux: float = 0


class CouvertureFichier(BaseModel):
    chemin: str
    brique: str
    lignes: int = 0
    couvertes: int = 0
    taux: float = 0


class Coverage(BaseModel):
    model_config = ConfigDict(extra="allow")

    genere_le: str | None = None
    commit: str | None = None
    sources: list[str] = []
    global_: TauxCouverture = Field(alias="global")
    briques: list[CouvertureBrique] = []
    fichiers: list[CouvertureFichier] = []


# ---------------------------------------------------------------- plugin : tests.json

EtatTest = Literal["passe", "echoue", "ignore", "non_lance"]


class Test(BaseModel):
    model_config = ConfigDict(extra="allow")

    fichier: str
    nom: str
    besoins: list[str] = []
    etat: EtatTest = "non_lance"
    date: str | None = None
    commit: str | None = None


class Regression(Test):
    passait_au_commit: str | None = None


class Tests(BaseModel):
    model_config = ConfigDict(extra="allow")

    genere_le: str | None = None
    commit: str | None = None
    besoins: list[dict[str, Any]] = []
    tests: list[Test] = []
    regressions: list[Regression] = []
    besoins_sans_test: list[str] = []
    ids_inconnus: list[str] = []


# ---------------------------------------------------------------- plugin : corps des envois


class InfosCommit(BaseModel):
    """Champs facultatifs : si absents, le Hub les lit sur GitHub quand c'est possible."""

    commit: str | None = Field(default=None, min_length=4, max_length=40)
    message: str | None = None
    auteur: str | None = None
    date: datetime | None = None
    branche: str | None = None


class EnvoiBesoins(InfosCommit):
    contenu: FichierBesoins


class EnvoiArchitecture(InfosCommit):
    markdown: str | None = None
    donnees: Architecture | None = None


class EnvoiCoverage(InfosCommit):
    donnees: Coverage


class EnvoiTests(InfosCommit):
    donnees: Tests


class EnvoiResultat(BaseModel):
    ok: bool = True
    commit: str
    projet_id: int


# ---------------------------------------------------------------- application


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    login: str
    name: str | None
    avatar_url: str | None
    theme: str
    github_connected: bool = False
    gitlab_connected: bool = False


class UserUpdate(BaseModel):
    theme: Literal["light", "dark"] | None = None
    name: str | None = None


class AccountOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    role: str = "owner"
    projects_count: int = 0
    git_provider: str | None = None  # compte GitHub/GitLab associé
    git_login: str | None = None


class AccountCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)


REPO_PATTERN = r"^[\w.-]+(/[\w.-]+)+$"  # owner/name, ou groupe/sous-groupe/nom sur GitLab


class ProjectCreate(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    provider: Literal["github", "gitlab"] = "github"
    repo: str | None = Field(default=None, pattern=REPO_PATTERN)
    default_branch: str = "main"
    # crée aussi le dépôt sur GitHub, sur le compte GitHub relié (repo est alors ignoré)
    creer_depot: bool = False
    nom_depot: str | None = Field(default=None, pattern=r"^[A-Za-z0-9._-]{1,100}$")
    prive: bool = True


class ProjectUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    status: Literal["active", "archived"] | None = None
    repo: str | None = Field(default=None, pattern=REPO_PATTERN)
    account_id: int | None = None  # déplacer le projet dans un autre compte


class CommitBrief(BaseModel):
    sha: str
    short_sha: str
    message: str | None
    author: str | None
    branch: str | None
    committed_at: datetime


class ProjectCard(BaseModel):
    id: int
    account_id: int
    name: str
    provider: str
    repo: str | None
    status: str
    default_branch: str
    last_commit: CommitBrief | None
    last_sync_at: datetime | None
    besoins_count: int | None
    coverage: float | None
    tests_passed: int | None
    tests_total: int | None


class TokenCreate(BaseModel):
    name: str = Field(default="Plugin", max_length=100)


class TokenOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    prefix: str
    created_at: datetime
    last_used_at: datetime | None


class TokenCreated(TokenOut):
    token: str  # affiché une seule fois
