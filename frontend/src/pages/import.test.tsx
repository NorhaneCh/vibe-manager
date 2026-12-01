import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes, useLocation } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '../lib/api'
import type { GitRepos } from '../lib/types'
import { ACCOUNTS, PROJECT, renderApp, USER } from '../test/render'
import { ConfigureImport } from './ConfigureImport'
import { ImportRepo } from './ImportRepo'

vi.mock('../lib/api', async (orig) => {
  const mod = await orig<typeof import('../lib/api')>()
  const fns = Object.fromEntries(Object.keys(mod.api).map((k) => [k, vi.fn()]))
  return { ...mod, api: fns }
})
const m = api as unknown as Record<string, ReturnType<typeof vi.fn>>

beforeEach(() => {
  vi.clearAllMocks()
  m.me!.mockResolvedValue(USER)
  m.accounts!.mockResolvedValue(ACCOUNTS)
})

const repo = (owner: string, name: string, project_id: number | null = null) => ({
  full_name: `${owner}/${name}`, owner, owner_avatar: null, name, private: false, default_branch: 'main',
  description: null, updated_at: new Date(Date.now() - 3 * 86400_000).toISOString(), project_id,
})

const CONNECTED: GitRepos = {
  provider: 'github', configured: true, connected: true, demo: false, accounts: ['Nadjidatie'],
  permissions_url: 'https://github.com/settings/connections/applications/x',
  repos: [repo('Nadjidatie', 'Article_roumanie'), repo('Nadjidatie', 'vibe-manager', 1), repo('L3-MIAGE-GRENOBLE', 'projet-tutore')],
}

function Where() {
  const l = useLocation()
  return <div data-testid="where">{l.pathname + l.search}</div>
}

function renderImport(route = '/projets/nouveau') {
  return renderApp(
    <Routes>
      <Route path="/projets/nouveau" element={<ImportRepo />} />
      <Route path="*" element={<Where />} />
    </Routes>,
    { route },
  )
}

describe('Importer un dépôt', () => {
  it('liste tous les dépôts, y compris les collaborations, filtre et ouvre la configuration', async () => {
    m.gitRepos!.mockResolvedValue(CONNECTED)
    renderImport()
    expect(await screen.findByText('Article_roumanie')).toBeInTheDocument()
    expect(screen.getAllByText('il y a 3 j', { exact: false })).toHaveLength(3)
    expect(screen.getByText('Déjà importé')).toBeInTheDocument()
    // dépôt d'un autre propriétaire : visible d'emblée et signalé comme collaboration
    expect(screen.getByText('projet-tutore')).toBeInTheDocument()
    expect(screen.getAllByText('Collaboration')).toHaveLength(1)

    await userEvent.selectOptions(screen.getByLabelText('Propriétaire'), 'Nadjidatie')
    expect(screen.queryByText('projet-tutore')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Ajuster les permissions GitHub/ })).toHaveAttribute('href', CONNECTED.permissions_url)

    await userEvent.type(screen.getByPlaceholderText('Rechercher…'), 'roum')
    expect(screen.queryByText('vibe-manager')).not.toBeInTheDocument()

    await userEvent.selectOptions(screen.getByLabelText('Propriétaire'), 'L3-MIAGE-GRENOBLE')
    await userEvent.clear(screen.getByPlaceholderText('Rechercher…'))
    await userEvent.click(screen.getByRole('button', { name: 'Importer' }))
    expect(screen.getByTestId('where')).toHaveTextContent(
      '/projets/nouveau/configurer?fournisseur=github&depot=L3-MIAGE-GRENOBLE%2Fprojet-tutore&branche=main',
    )
  })

  it('propose de connecter GitLab quand le compte ne l’est pas', async () => {
    m.gitRepos!.mockResolvedValue({ ...CONNECTED, provider: 'gitlab', connected: false, repos: [] })
    m.linkProvider!.mockResolvedValue('http://api/api/auth/gitlab/login?link=x')
    const assign = vi.fn()
    vi.stubGlobal('location', { ...window.location, assign })
    renderImport('/projets/nouveau?fournisseur=gitlab')
    await userEvent.click(await screen.findByRole('button', { name: /Continuer avec GitLab/ }))
    await waitFor(() => expect(assign).toHaveBeenCalledWith('http://api/api/auth/gitlab/login?link=x'))
    expect(m.gitRepos).toHaveBeenCalledWith('gitlab')
    vi.unstubAllGlobals()
  })

  it('signale les dépôts de démonstration et change de fournisseur', async () => {
    m.gitRepos!.mockResolvedValue({ ...CONNECTED, connected: false, demo: true, permissions_url: null })
    renderImport()
    expect(await screen.findByText(/Dépôts de démonstration/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('tab', { name: /GitLab/ }))
    await waitFor(() => expect(m.gitRepos).toHaveBeenLastCalledWith('gitlab'))
  })
})

describe('Nouveau projet', () => {
  it('crée le projet dans le compte choisi puis ouvre ses réglages', async () => {
    m.createProject!.mockResolvedValue({ ...PROJECT, id: 9, account_id: 2 })
    renderApp(
      <Routes>
        <Route path="/projets/nouveau/configurer" element={<ConfigureImport />} />
        <Route path="*" element={<Where />} />
      </Routes>,
      { route: '/projets/nouveau/configurer?fournisseur=gitlab&depot=uga/miage/outil-planning&branche=develop' },
    )
    expect(await screen.findByText('Import depuis GitLab')).toBeInTheDocument()
    expect(screen.getByText('uga/miage/outil-planning')).toBeInTheDocument()
    expect(screen.getByLabelText('Nom du projet')).toHaveValue('outil-planning')
    await waitFor(() => expect(screen.getByLabelText('Compte Vibe Manager')).toHaveValue('1'))
    await userEvent.selectOptions(screen.getByLabelText('Compte Vibe Manager'), '2')
    await userEvent.click(screen.getByRole('button', { name: 'Créer le projet' }))
    await waitFor(() =>
      expect(m.createProject).toHaveBeenCalledWith(2, { name: 'outil-planning', provider: 'gitlab', repo: 'uga/miage/outil-planning', default_branch: 'develop' }),
    )
    expect(await screen.findByTestId('where')).toHaveTextContent('/projets/9/reglages')
  })
})

describe('Compte associé au dépôt', () => {
  it("passe le compte lié au compte GitHub du dépôt et le présélectionne", async () => {
    m.gitRepos!.mockResolvedValue({ ...CONNECTED, repos: [{ ...repo('Nadjidatie', 'Article_roumanie'), account_id: 2 }] })
    renderImport()
    await userEvent.click(await screen.findByRole('button', { name: 'Importer' }))
    expect(screen.getByTestId('where')).toHaveTextContent('compte=2')
  })

  it('présélectionne le compte reçu dans l’URL', async () => {
    renderApp(<ConfigureImport />, { route: '/projets/nouveau/configurer?fournisseur=github&depot=Nadjidatie/a&branche=main&compte=2' })
    await waitFor(() => expect(screen.getByLabelText('Compte Vibe Manager')).toHaveValue('2'))
  })
})
