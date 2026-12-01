"""Routes appelées par le plugin (script envoyer_hub.py), authentifiées par clé API."""
from fastapi import APIRouter

from ..deps import DB, PluginProject
from ..schemas import EnvoiArchitecture, EnvoiBesoins, EnvoiCoverage, EnvoiResultat, EnvoiTests
from ..services.commits import get_or_create_commit

router = APIRouter(prefix="/api/projects/{project_id}", tags=["plugin"])


def _done(db, project, commit) -> EnvoiResultat:
    db.commit()
    return EnvoiResultat(commit=commit.sha, projet_id=project.id)


@router.post("/besoins", response_model=EnvoiResultat)
def recevoir_besoins(body: EnvoiBesoins, project: PluginProject, db: DB) -> EnvoiResultat:
    c = get_or_create_commit(db, project, body)
    c.besoins = body.contenu.model_dump(mode="json", exclude_none=True)
    return _done(db, project, c)


@router.post("/architecture", response_model=EnvoiResultat)
def recevoir_architecture(body: EnvoiArchitecture, project: PluginProject, db: DB) -> EnvoiResultat:
    c = get_or_create_commit(db, project, body)
    c.architecture = body.donnees.model_dump(mode="json") if body.donnees else {"briques": [], "fichiers": [], "liens": []}
    c.architecture_md = body.markdown
    return _done(db, project, c)


@router.post("/coverage", response_model=EnvoiResultat)
def recevoir_coverage(body: EnvoiCoverage, project: PluginProject, db: DB) -> EnvoiResultat:
    c = get_or_create_commit(db, project, body)
    c.coverage = body.donnees.model_dump(mode="json", by_alias=True)
    return _done(db, project, c)


@router.post("/tests", response_model=EnvoiResultat)
def recevoir_tests(body: EnvoiTests, project: PluginProject, db: DB) -> EnvoiResultat:
    c = get_or_create_commit(db, project, body)
    c.tests = body.donnees.model_dump(mode="json")
    return _done(db, project, c)
