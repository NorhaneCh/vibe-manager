import type {
  Account,
  ApiToken,
  ArchitectureData,
  BesoinsCommit,
  BesoinsCompare,
  BesoinsTimeline,
  CommitBrief,
  CoverageData,
  CoveragePoint,
  GitConnection,
  GitRepos,
  ProjectCard,
  SearchResults,
  SynchroGit,
  Theme,
  User,
} from './types'

export const API_URL = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '')
const TOKEN_KEY = 'vh-token'

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export const tokenStore = {
  get: (): string | null => {
    try {
      return localStorage.getItem(TOKEN_KEY)
    } catch {
      return null
    }
  },
  set: (t: string) => {
    try {
      localStorage.setItem(TOKEN_KEY, t)
    } catch {
      /* stockage indisponible : la session ne survivra pas au rechargement */
    }
  },
  clear: () => {
    try {
      localStorage.removeItem(TOKEN_KEY)
    } catch {
      /* rien */
    }
  },
}

let onUnauthorized: () => void = () => {}
export function setUnauthorizedHandler(fn: () => void) {
  onUnauthorized = fn
}

export async function request<T>(path: string, init: RequestInit & { query?: Record<string, string | number | undefined> } = {}): Promise<T> {
  const { query, ...rest } = init
  const qs = query
    ? '?' +
      new URLSearchParams(Object.entries(query).filter(([, v]) => v !== undefined && v !== '') as [string, string][]).toString()
    : ''
  const headers = new Headers(rest.headers)
  const token = tokenStore.get()
  if (token) headers.set('Authorization', `Bearer ${token}`)
  if (rest.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json')
  const res = await fetch(`${API_URL}${path}${qs}`, { ...rest, headers })
  if (res.status === 401) {
    onUnauthorized()
  }
  if (!res.ok) {
    let msg = res.statusText
    try {
      const body = await res.json()
      msg = typeof body.detail === 'string' ? body.detail : msg
    } catch {
      /* corps non JSON */
    }
    throw new ApiError(res.status, msg || `Erreur ${res.status}`)
  }
  return res.status === 204 ? (undefined as T) : ((await res.json()) as T)
}

const json = (body: unknown) => JSON.stringify(body)

export const api = {
  authConfig: () => request<{ github: boolean; gitlab: boolean; dev_login: boolean }>('/api/auth/config'),
  devLogin: (login: string) => request<{ token: string }>('/api/auth/dev-login', { method: 'POST', query: { login } }),
  loginUrl: (provider: 'github' | 'gitlab') => `${API_URL}/api/auth/${provider}/login`,
  /** Lie GitHub/GitLab au compte connecté : renvoie l'URL vers laquelle envoyer le navigateur. */
  linkProvider: async (provider: 'github' | 'gitlab', cible: 'import' | 'compte' = 'import') =>
    API_URL + (await request<{ url: string }>(`/api/auth/${provider}/link`, { method: 'POST', query: { cible } })).url,
  connections: () => request<GitConnection[]>('/api/me/connections'),
  deleteConnection: (id: number) => request<void>(`/api/me/connections/${id}`, { method: 'DELETE' }),
  me: () => request<User>('/api/me'),
  updateMe: (body: { theme?: Theme; name?: string }) => request<User>('/api/me', { method: 'PATCH', body: json(body) }),

  accounts: () => request<Account[]>('/api/accounts'),
  createAccount: (name: string) => request<Account>('/api/accounts', { method: 'POST', body: json({ name }) }),

  projects: (accountId: number, status = 'all', q?: string) =>
    request<ProjectCard[]>(`/api/accounts/${accountId}/projects`, { query: { status, q } }),
  project: (id: number) => request<ProjectCard>(`/api/projects/${id}`),
  createProject: (
    accountId: number,
    body: {
      name: string
      provider?: 'github' | 'gitlab'
      repo?: string | null
      default_branch?: string
      creer_depot?: boolean
      nom_depot?: string | null
      prive?: boolean
    },
  ) =>
    request<ProjectCard>(`/api/accounts/${accountId}/projects`, { method: 'POST', body: json(body) }),
  synchroGit: (id: number) => request<SynchroGit>(`/api/projects/${id}/synchro-git`, { method: 'POST' }),
  updateProject: (id: number, body: Partial<Pick<ProjectCard, 'name' | 'status' | 'repo' | 'account_id'>>) =>
    request<ProjectCard>(`/api/projects/${id}`, { method: 'PATCH', body: json(body) }),
  deleteProject: (id: number) => request<void>(`/api/projects/${id}`, { method: 'DELETE' }),

  tokens: (id: number) => request<ApiToken[]>(`/api/projects/${id}/tokens`),
  createToken: (id: number, name: string) =>
    request<ApiToken & { token: string }>(`/api/projects/${id}/tokens`, { method: 'POST', body: json({ name }) }),
  deleteToken: (id: number, tokenId: number) => request<void>(`/api/projects/${id}/tokens/${tokenId}`, { method: 'DELETE' }),
  gitRepos: (provider: 'github' | 'gitlab') => request<GitRepos>(`/api/git/${provider}/repos`),

  besoinsTimeline: (id: number) => request<BesoinsTimeline>(`/api/projects/${id}/besoins/timeline`),
  besoinsCommit: (id: number, sha: string) => request<BesoinsCommit>(`/api/projects/${id}/besoins/commits/${sha}`),
  besoinsCompare: (id: number, from: string, to: string) =>
    request<BesoinsCompare>(`/api/projects/${id}/besoins/compare`, { query: { from, to } }),

  architectureVersions: (id: number) => request<CommitBrief[]>(`/api/projects/${id}/architecture/versions`),
  architecture: (id: number, sha?: string) => request<ArchitectureData>(`/api/projects/${id}/architecture`, { query: { sha } }),

  coverageTimeline: (id: number) => request<CoveragePoint[]>(`/api/projects/${id}/coverage/timeline`),
  coverage: (id: number, sha?: string) => request<CoverageData>(`/api/projects/${id}/coverage`, { query: { sha } }),

  search: (q: string, accountId?: number) => request<SearchResults>('/api/search', { query: { q, account_id: accountId } }),
}
