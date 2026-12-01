import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { AccountProvider } from '../lib/account'
import { AuthProvider } from '../lib/auth'
import { ThemeProvider } from '../lib/theme'
import type { Account, ProjectCard, User } from '../lib/types'

export const USER: User = { id: 1, login: 'joran', name: 'Joran Monneron', avatar_url: null, theme: 'light', github_connected: false, gitlab_connected: false }
export const ACCOUNTS: Account[] = [
  { id: 1, name: 'Compte Fremia', role: 'owner', projects_count: 2 },
  { id: 2, name: 'Personnel', role: 'owner', projects_count: 0 },
]
export const COMMIT = {
  sha: 'a3f9c2e8d7b6a5f4e3d2c1b0a9f8e7d6c5b4a392',
  short_sha: 'a3f9c2e',
  message: "Ajout du bouton bleu d'export",
  author: 'Joran M.',
  branch: 'main',
  committed_at: new Date(Date.now() - 2 * 3600_000).toISOString(),
}
export const PROJECT: ProjectCard = {
  id: 1,
  account_id: 1,
  name: 'Vibe Manager',
  provider: 'github',
  repo: 'fremia/vibe-manager',
  status: 'active',
  default_branch: 'main',
  last_commit: COMMIT,
  last_sync_at: COMMIT.committed_at,
  besoins_count: 23,
  coverage: 82,
  tests_passed: 41,
  tests_total: 50,
}

/** Rend une page avec tous les fournisseurs de l'application, connecté par défaut. */
export function renderApp(ui: ReactNode, { route = '/', path = '*', loggedIn = true } = {}) {
  if (loggedIn) localStorage.setItem('vh-token', 'jwt-test')
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return {
    qc,
    ...render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={[route]}>
          <AuthProvider>
            <ThemeProvider>
              <AccountProvider>
                <Routes>
                  <Route path={path} element={ui} />
                </Routes>
              </AccountProvider>
            </ThemeProvider>
          </AuthProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    ),
  }
}
