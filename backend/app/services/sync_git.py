"""Synchronisation automatique d'un projet avec son dépôt GitHub, à l'ouverture du projet dans le Hub.

Le Hub compare le dernier commit de la branche suivie sur GitHub au dernier commit enregistré pour le projet
(tous types de données confondus). S'ils diffèrent, il lit à ce commit les fichiers que le plugin aurait envoyés
(besoins.yml, ARCHITECTURE.md, .vibe/architecture.json, .vibe/coverage.json, .vibe/tests.json) et les enregistre
comme un envoi du plugin. Seules les données qui ont changé sont enregistrées, mais le commit l'est toujours :
c'est lui qui sert de repère à la synchro suivante.
"""
import json
from typing import Any

import yaml
from pydantic import ValidationError
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..models import Commit, Project, User
from ..schemas import Architecture, Coverage, FichierBesoins, InfosCommit, Tests
from . import github
from .commits import get_or_create_commit, latest_with

FICHIERS = {
    "besoins": "besoins.yml",
    "architecture_md": "ARCHITECTURE.md",
    "architecture": ".vibe/architecture.json",
    "coverage": ".vibe/coverage.json",
    "tests": ".vibe/tests.json",
}
LIBELLES = {"besoins": "besoins", "architecture": "architecture", "coverage": "couverture", "tests": "tests"}


def _lire(champ: str, texte: str) -> Any:
    """Transforme le contenu du fichier comme le ferait l'envoi du plugin. None si le fichier est invalide."""
    try:
        if champ == "besoins":
            return FichierBesoins.model_validate(yaml.safe_load(texte) or {}).model_dump(mode="json", exclude_none=True)
        if champ == "architecture_md":
            return texte
        donnees = json.loads(texte)
        if champ == "architecture":
            return Architecture.model_validate(donnees).model_dump(mode="json")
        if champ == "coverage":
            return Coverage.model_validate(donnees).model_dump(mode="json", by_alias=True)
        return Tests.model_validate(donnees).model_dump(mode="json")
    except (yaml.YAMLError, json.JSONDecodeError, ValidationError):
        return None


def synchroniser(db: Session, project: Project, user: User) -> dict:
    if project.provider != "github" or not project.repo:
        return {"etat": "sans_depot", "message": "Projet sans dépôt GitHub : rien à synchroniser."}

    # jetons de l'utilisateur, puis du créateur du projet, puis sans jeton (dépôt public)
    jetons = list(dict.fromkeys([*user.tokens("github"), *(project.created_by.tokens("github") if project.created_by else []), None]))
    head, erreur, jeton = None, None, None
    for jeton in jetons:
        try:
            head = github.head_commit(jeton, project.repo, project.default_branch)
            break
        except github.GitHubError as e:
            erreur = e
    if head is None:
        return {"etat": "erreur", "message": str(erreur)}

    dernier = db.scalar(select(Commit).where(Commit.project_id == project.id)
                        .order_by(Commit.committed_at.desc(), Commit.id.desc()).limit(1))
    if dernier is not None and (head.sha.startswith(dernier.sha) or dernier.sha.startswith(head.sha)):
        return {"etat": "a_jour", "commit": head.sha[:7], "maj": []}

    nouveaux = {}
    for champ, chemin in FICHIERS.items():
        texte = github.read_file(jeton, project.repo, chemin, head.sha)
        if texte is not None and (valeur := _lire(champ, texte)) is not None:
            nouveaux[champ] = valeur

    # on n'enregistre que ce qui diffère de la dernière version connue (pas de faux point sur les courbes)
    maj = []
    for champ, valeur in nouveaux.items():
        precedent = latest_with(db, project.id, champ)
        if precedent is None or getattr(precedent, champ) != valeur:
            maj.append(champ)
    c = get_or_create_commit(db, project, InfosCommit(commit=head.sha, message=head.message, auteur=head.author,
                                                     date=head.date, branche=project.default_branch))
    for champ in maj:
        setattr(c, champ, nouveaux[champ])
    db.commit()
    return {"etat": "mis_a_jour", "commit": head.sha[:7],
            "maj": sorted({LIBELLES.get(m, "architecture") for m in maj})}
