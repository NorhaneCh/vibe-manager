// Types des réponses de l'API FastAPI (voir backend/app/schemas.py et routers/)

export type Theme = 'light' | 'dark'

export interface User {
  id: number
  login: string
  name: string | null
  avatar_url: string | null
  theme: Theme
  github_connected: boolean
  gitlab_connected: boolean
}

export interface Account {
  id: number
  name: string
  role: string
  projects_count: number
  git_provider?: 'github' | 'gitlab' | null
  git_login?: string | null
}

export interface CommitBrief {
  sha: string
  short_sha: string
  message: string | null
  author: string | null
  branch: string | null
  committed_at: string
}

export interface ProjectCard {
  id: number
  account_id: number
  name: string
  provider: 'github' | 'gitlab'
  repo: string | null
  status: 'active' | 'archived'
  default_branch: string
  last_commit: CommitBrief | null
  last_sync_at: string | null
  besoins_count: number | null
  coverage: number | null
  tests_passed: number | null
  tests_total: number | null
}

export type StatutBesoin = 'a_faire' | 'en_cours' | 'fait' | 'abandonne'

export interface Besoin {
  id: string
  titre: string
  description?: string | null
  brique: string
  priorite: 'haute' | 'moyenne' | 'basse'
  statut: StatutBesoin
  criteres: string[]
  origine?: string | null
  depend_de?: string[]
}

export interface ChangementChamp {
  champ: string
  avant: unknown
  apres: unknown
}

export interface DiffBesoins {
  ajoutes: Besoin[]
  modifies: (Besoin & { changements: ChangementChamp[] })[]
  supprimes: Besoin[]
}

export interface BesoinsPoint extends CommitBrief {
  count: number
  ajoutes: number
  modifies: number
  supprimes: number
  titres: string[]
}

export interface BesoinsTimeline {
  points: BesoinsPoint[]
  kpis: { actifs: number; fait: number; en_cours: number; a_faire: number; delta_semaine: number }
}

export interface BesoinsCommit {
  commit: CommitBrief
  precedent: CommitBrief | null
  besoins: Besoin[]
  count: number
  diff: DiffBesoins
}

export interface BesoinsCompare {
  de: CommitBrief
  a: CommitBrief
  diff: DiffBesoins
  yaml_de: string
  yaml_a: string
}

export type NodeKind = 'plugin' | 'frontend' | 'backend' | 'data' | 'external'

export interface ArchiNode {
  id: string
  label: string
  sublabel: string | null
  kind: NodeKind
  parent: string | null
  group?: boolean
  details: {
    description: string | null
    technologies: string[]
    fichiers: string[]
    besoins: string[]
    fonctions?: string[]
    briques?: string[]
  }
}

export interface ArchiEdge {
  id: string
  source: string
  target: string
  label: string | null
}

export interface ArchiView {
  nodes: ArchiNode[]
  edges: ArchiEdge[]
  tronque?: boolean
}

export type ViewKey = 'haut_niveau' | 'detaillee' | 'physique'

export interface ArchitectureData {
  commit: CommitBrief
  precedent: CommitBrief | null
  markdown: string | null
  vues: Record<ViewKey, ArchiView>
  changements: { type: 'ajout' | 'suppression' | 'modification'; texte: string }[]
  cycles: string[][]
}

export type EtatTest = 'passe' | 'echoue' | 'ignore' | 'non_lance'

export interface TestItem {
  fichier: string
  nom: string
  besoins: string[]
  etat: EtatTest
  commit?: string | null
  changement?: 'ajout' | 'modification' | 'suppression'
  etat_avant?: EtatTest
  passait_au_commit?: string | null
  regression?: boolean
}

export interface CoveragePoint extends CommitBrief {
  taux: number
}

export interface CoverageData {
  commit: CommitBrief
  global: { taux: number | null; lignes: number | null; couvertes: number | null; delta: number | null }
  briques: { nom: string; taux: number; lignes: number; couvertes: number }[]
  fichiers: { chemin: string; brique: string; taux: number }[]
  tests: { total: number; passe: number; echoue: number; non_lance: number } | null
  tests_modifies: TestItem[]
  regressions: TestItem[]
  tests_liste?: TestItem[]
  besoins_sans_test: string[]
}

export interface SearchResults {
  projets: { id: number; name: string; repo: string | null; status: string }[]
  besoins: { project_id: number; project: string; id: string; titre: string; statut: StatutBesoin }[]
  commits: (CommitBrief & { project_id: number; project: string })[]
}

export interface ApiToken {
  id: number
  name: string
  prefix: string
  created_at: string
  last_used_at: string | null
}

export interface GitRepo {
  full_name: string
  owner: string
  owner_avatar: string | null
  name: string
  private: boolean
  default_branch: string
  description: string | null
  updated_at: string | null
  project_id: number | null
  via?: string
  account_id?: number | null
}

export interface GitRepos {
  provider: 'github' | 'gitlab'
  configured: boolean
  connected: boolean
  demo: boolean
  accounts?: string[]
  permissions_url: string | null
  repos: GitRepo[]
}

export interface GitConnection {
  id: number
  provider: 'github' | 'gitlab'
  login: string
  name: string | null
  avatar_url: string | null
}

/** Résultat de la synchro automatique avec GitHub à l'ouverture d'un projet. */
export interface SynchroGit {
  etat: 'a_jour' | 'mis_a_jour' | 'sans_depot' | 'erreur'
  commit?: string
  maj?: string[]
  message?: string
}
