"""Données des écrans Besoins, Architecture et Coverage, et recherche globale."""
from datetime import UTC, datetime, timedelta

import yaml
from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import func, or_, select

from ..deps import DB, CurrentUser, UserProject, check_account
from ..models import Commit, Membership, Project
from ..services import github
from ..services.architecture import toutes_les_vues
from ..services.commits import brief, commits_with, find_commit, latest_with, pick
from ..services.diff import (
    besoins_list,
    compter_statuts,
    compter_tests,
    diff_architecture,
    diff_besoins,
    diff_tests,
    liste_tests,
    regressions,
)

router = APIRouter(prefix="/api", tags=["écrans"])


def _not_found(msg: str = "Aucune donnée pour ce commit"):
    raise HTTPException(status.HTTP_404_NOT_FOUND, msg)


# ------------------------------------------------------------------ Besoins


@router.get("/projects/{project_id}/besoins/timeline")
def besoins_timeline(project: UserProject, db: DB) -> dict:
    commits = commits_with(db, project.id, "besoins")
    points, prev = [], None
    for c in commits:
        d = diff_besoins(prev.besoins if prev else None, c.besoins)
        changed = any(d.values()) or prev is None
        if changed:
            points.append({**brief(c).model_dump(mode="json"), "count": compter_statuts(c.besoins)["actifs"],
                           "ajoutes": len(d["ajoutes"]), "modifies": len(d["modifies"]), "supprimes": len(d["supprimes"]),
                           "titres": [b["titre"] for b in d["ajoutes"] + d["modifies"]]})
        prev = c
    last = commits[-1] if commits else None
    kpis = compter_statuts(last.besoins) if last else {"actifs": 0, "fait": 0, "en_cours": 0, "a_faire": 0}
    week_ago = datetime.now(UTC) - timedelta(days=7)
    before = [c for c in commits if _aware(c.committed_at) < week_ago]
    kpis["delta_semaine"] = kpis["actifs"] - (compter_statuts(before[-1].besoins)["actifs"] if before else 0) if commits else 0
    return {"points": points, "kpis": kpis}


def _aware(d: datetime) -> datetime:
    return d if d.tzinfo else d.replace(tzinfo=UTC)


@router.get("/projects/{project_id}/besoins/commits/{sha}")
def besoins_commit(sha: str, project: UserProject, db: DB) -> dict:
    c, prev = pick(commits_with(db, project.id, "besoins"), sha)
    if not c:
        _not_found()
    return {"commit": brief(c), "precedent": brief(prev), "besoins": besoins_list(c.besoins),
            "count": compter_statuts(c.besoins)["actifs"], "diff": diff_besoins(prev.besoins if prev else None, c.besoins)}


@router.get("/projects/{project_id}/besoins/compare")
def besoins_compare(project: UserProject, db: DB, de: str = Query(alias="from"), a: str = Query(alias="to")) -> dict:
    commits = commits_with(db, project.id, "besoins")
    c1, _ = pick(commits, de)
    c2, _ = pick(commits, a)
    if not c1 or not c2:
        _not_found("Version introuvable")
    return {"de": brief(c1), "a": brief(c2), "diff": diff_besoins(c1.besoins, c2.besoins),
            "yaml_de": yaml.safe_dump(c1.besoins, allow_unicode=True, sort_keys=False),
            "yaml_a": yaml.safe_dump(c2.besoins, allow_unicode=True, sort_keys=False)}


@router.post("/projects/{project_id}/besoins/github-commit")
def besoins_vers_github(project: UserProject, user: CurrentUser, db: DB) -> dict:
    """Recommit la dernière version connue de besoins.yml dans le dépôt GitHub (ex. après restauration)."""
    c = latest_with(db, project.id, "besoins")
    if not c:
        _not_found("Aucun fichier de besoins reçu")
    tokens = user.tokens("github")
    if project.provider != "github" or not project.repo or not tokens:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Dépôt ou compte GitHub non connecté")
    contenu = yaml.safe_dump(c.besoins, allow_unicode=True, sort_keys=False)
    try:
        sha = github.commit_file(tokens[0], project.repo, "besoins.yml", contenu,
                                 "chore(besoins): mise à jour depuis le Vibe Hub", project.default_branch)
    except github.GitHubError as e:
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, str(e)) from e
    return {"commit": sha}


# ------------------------------------------------------------------ Architecture


@router.get("/projects/{project_id}/architecture/versions")
def architecture_versions(project: UserProject, db: DB) -> list[dict]:
    return [brief(c).model_dump(mode="json") for c in reversed(commits_with(db, project.id, "architecture"))]


@router.get("/projects/{project_id}/architecture")
def architecture(project: UserProject, db: DB, sha: str | None = None) -> dict:
    c, prev = pick(commits_with(db, project.id, "architecture"), sha)
    if not c:
        _not_found("Aucune architecture reçue")
    besoins = latest_before(db, project.id, "besoins", c)
    return {"commit": brief(c), "precedent": brief(prev), "markdown": c.architecture_md,
            "vues": toutes_les_vues(c.architecture, besoins.besoins if besoins else None),
            "changements": diff_architecture(prev.architecture if prev else None, c.architecture),
            "cycles": (c.architecture or {}).get("cycles_entre_briques", [])}


def latest_before(db, project_id: int, field: str, ref: Commit) -> Commit | None:
    commits = [c for c in commits_with(db, project_id, field) if _aware(c.committed_at) <= _aware(ref.committed_at)]
    return commits[-1] if commits else None


# ------------------------------------------------------------------ Coverage


@router.get("/projects/{project_id}/coverage/timeline")
def coverage_timeline(project: UserProject, db: DB) -> list[dict]:
    return [{**brief(c).model_dump(mode="json"), "taux": c.coverage["global"]["taux"]} for c in commits_with(db, project.id, "coverage")]


@router.get("/projects/{project_id}/coverage")
def coverage(project: UserProject, db: DB, sha: str | None = None) -> dict:
    commits = commits_with(db, project.id, "coverage")
    c, prev = pick(commits, sha)
    tests_commits = commits_with(db, project.id, "tests")
    if c is None and not sha:
        c, _ = pick(tests_commits, None)  # tests reçus sans couverture
    if c is None:
        _not_found("Aucune couverture reçue")
    # tests de la même exécution (même commit) et exécution précédente
    t, t_prev = pick(tests_commits, c.sha)
    cov = c.coverage or {}
    regs = regressions(t_prev.tests if t_prev else None, t.tests) if t else []
    glob = cov.get("global", {})
    taux_prec = glob.get("taux_precedent")
    if taux_prec is None and prev and prev.coverage:
        taux_prec = prev.coverage["global"]["taux"]
    return {
        "commit": brief(c),
        "global": {"taux": glob.get("taux"), "lignes": glob.get("lignes"), "couvertes": glob.get("couvertes"),
                   "delta": round(glob["taux"] - taux_prec, 1) if taux_prec is not None and glob.get("taux") is not None else None},
        "briques": sorted(cov.get("briques", []), key=lambda b: -b["taux"]),
        "fichiers": cov.get("fichiers", []),
        "tests": compter_tests(t.tests) if t else None,
        "tests_modifies": diff_tests(t_prev.tests if t_prev else None, t.tests) if t else [],
        "regressions": regs,
        "tests_liste": liste_tests(t.tests, regs) if t else [],
        "besoins_sans_test": (t.tests or {}).get("besoins_sans_test", []) if t else [],
    }


# ------------------------------------------------------------------ Recherche globale


@router.get("/search")
def search(user: CurrentUser, db: DB, q: str = Query(min_length=2), account_id: int | None = None) -> dict:
    if account_id is not None:
        check_account(db, user, account_id)
        acc_ids = [account_id]
    else:
        acc_ids = list(db.scalars(select(Membership.account_id).where(Membership.user_id == user.id)))
    projects = db.scalars(select(Project).where(Project.account_id.in_(acc_ids))).all()
    ql = q.lower()
    out_p = [{"id": p.id, "name": p.name, "repo": p.repo, "status": p.status}
             for p in projects if ql in p.name.lower() or ql in (p.repo or "").lower()]
    out_b, ids = [], [p.id for p in projects]
    names = {p.id: p.name for p in projects}
    for p in projects:
        c = latest_with(db, p.id, "besoins")
        for b in besoins_list(c.besoins if c else None):
            if ql in b["id"].lower() or ql in b.get("titre", "").lower() or ql in (b.get("description") or "").lower():
                out_b.append({"project_id": p.id, "project": p.name, "id": b["id"], "titre": b["titre"], "statut": b.get("statut")})
    commits = db.scalars(
        select(Commit).where(Commit.project_id.in_(ids), or_(Commit.sha.startswith(ql), func.lower(func.coalesce(Commit.message, "")).like(f"%{ql}%")))
        .order_by(Commit.committed_at.desc()).limit(10)
    ).all() if ids else []
    out_c = [{"project_id": c.project_id, "project": names[c.project_id], **brief(c).model_dump(mode="json")} for c in commits]
    return {"projets": out_p[:10], "besoins": out_b[:15], "commits": out_c}


@router.get("/projects/{project_id}/commits/{sha}")
def commit_detail(sha: str, project: UserProject, db: DB) -> dict:
    c = find_commit(db, project.id, sha)
    if not c:
        _not_found("Commit introuvable")
    return {**brief(c).model_dump(mode="json"), "a_besoins": c.besoins is not None, "a_architecture": c.architecture is not None,
            "a_coverage": c.coverage is not None, "a_tests": c.tests is not None}
