import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AccountMenu, SearchBox } from '../components/Header'
import { api } from '../lib/api'
import type { ArchitectureData } from '../lib/types'
import { ACCOUNTS, COMMIT, renderApp, USER } from '../test/render'
import { Architecture } from './Architecture'
import { BesoinsCompare } from './BesoinsCompare'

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
  m.connections!.mockResolvedValue([])
})

const node = (id: string, kind: 'plugin' | 'frontend' | 'backend', extra = {}) => ({
  id,
  label: id.toUpperCase(),
  sublabel: null,
  kind,
  parent: null,
  details: { description: `Rôle de ${id}`, technologies: ['FastAPI'], fichiers: [`${id}/main.py`], besoins: ['B-001'] },
  ...extra,
})

const ARCHI: ArchitectureData = {
  commit: COMMIT,
  precedent: { ...COMMIT, short_sha: '9d1e7b0' },
  markdown: null,
  vues: {
    haut_niveau: { nodes: [node('front', 'frontend'), node('api', 'backend')], edges: [{ id: 'e', source: 'front', target: 'api', label: 'API REST' }] },
    detaillee: { nodes: [node('brique:api', 'backend', { group: true }), node('api/x.py', 'backend', { parent: 'brique:api' })], edges: [] },
    physique: { nodes: [node('render', 'backend')], edges: [] },
  },
  changements: [{ type: 'ajout', texte: 'Lien plugin → api' }],
  cycles: [['a', 'b']],
}

describe('Architecture', () => {
  it('affiche la brique sélectionnée, les changements et change de vue', async () => {
    m.architectureVersions!.mockResolvedValue([COMMIT])
    m.architecture!.mockResolvedValue(ARCHI)
    renderApp(<Architecture />, { route: '/projets/1/architecture', path: '/projets/:projectId/architecture' })
    expect(await screen.findByText('Rôle de front')).toBeInTheDocument()
    expect(screen.getByText('Lien plugin → api')).toBeInTheDocument()
    expect(screen.getByText(/Dépendances circulaires : a ↔ b/)).toBeInTheDocument()
    expect(screen.getByRole('option', { name: /a3f9c2e .*\(actuelle\)/ })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('tab', { name: 'Vue physique' }))
    expect(await screen.findByText('Rôle de render')).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Vue physique' })).toHaveAttribute('aria-selected', 'true')
  })

  it("indique comment envoyer l'architecture si rien n'est reçu", async () => {
    const { ApiError } = await import('../lib/api')
    m.architectureVersions!.mockResolvedValue([])
    m.architecture!.mockRejectedValue(new ApiError(404, 'Aucune architecture reçue'))
    renderApp(<Architecture />, { route: '/projets/1/architecture', path: '/projets/:projectId/architecture' })
    expect(await screen.findByText('Aucune architecture reçue')).toBeInTheDocument()
  })
})

describe('Comparaison des besoins', () => {
  it('[B-009] montre les changements champ par champ et surligne les différences du YAML', async () => {
    const pt = (s: string) => ({ ...COMMIT, sha: s.padEnd(40, '0'), short_sha: s, count: 1, ajoutes: 0, modifies: 0, supprimes: 0, titres: [] })
    m.besoinsTimeline!.mockResolvedValue({ points: [pt('aaaaaaa'), pt('bbbbbbb')], kpis: {} })
    const b = { id: 'B-012', titre: 'Couverture par brique et par fichier', brique: 'front', priorite: 'moyenne', statut: 'fait', criteres: ['x'] }
    m.besoinsCompare!.mockResolvedValue({
      de: pt('aaaaaaa'),
      a: pt('bbbbbbb'),
      diff: { ajoutes: [], supprimes: [{ ...b, id: 'B-014', titre: 'Historique des tests' }], modifies: [{ ...b, changements: [{ champ: 'titre', avant: 'Couverture par brique', apres: b.titre }] }] },
      yaml_de: 'version: 3\nbesoins:\n- id: B-015\n  titre: Relier les tests aux besoins\n  statut: a_faire\n',
      yaml_a: 'version: 4\nbesoins:\n- id: B-015\n  titre: Relier les tests aux besoins\n  statut: en_cours\n',
    })
    renderApp(<BesoinsCompare />, { route: '/projets/1/besoins/comparer', path: '/projets/:projectId/besoins/comparer' })
    expect(await screen.findByText('Couverture par brique')).toBeInTheDocument()
    expect(m.besoinsCompare).toHaveBeenCalledWith(1, 'aaaaaaa', 'bbbbbbb')
    expect(screen.getByText('Historique des tests')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /Voir les fichiers YAML/ }))
    // seule la partie qui change est surlignée : à gauche l'ancienne valeur, à droite la nouvelle
    const diff = screen.getByTestId('yaml-diff')
    expect([...diff.querySelectorAll('del')].map((e) => e.textContent)).toEqual(['3', 'a_faire'])
    expect([...diff.querySelectorAll('ins')].map((e) => e.textContent)).toEqual(['4', 'en_cours'])
    expect(screen.getByText('2 lignes modifiées')).toBeInTheDocument()
  })
})

describe('En-tête', () => {
  it('cherche dans les projets, besoins et commits', async () => {
    m.search!.mockResolvedValue({
      projets: [{ id: 1, name: 'Vibe Manager', repo: 'fremia/vibe-manager', status: 'active' }],
      besoins: [{ project_id: 1, project: 'Vibe Manager', id: 'B-021', titre: "Ajout du bouton bleu d'export", statut: 'en_cours' }],
      commits: [{ ...COMMIT, project_id: 1, project: 'Vibe Manager' }],
    })
    renderApp(<SearchBox />)
    await userEvent.type(screen.getByRole('searchbox', { name: 'Recherche globale' }), 'export')
    expect(await screen.findByText('B-021')).toBeInTheDocument()
    expect(screen.getByText('Projets')).toBeInTheDocument()
    expect(screen.getByText('a3f9c2e')).toBeInTheDocument()
    await waitFor(() => expect(m.search).toHaveBeenCalledWith('export', 1))
  })

  it('ajoute un compte GitHub ou GitLab comme sur la page de connexion', async () => {
    m.authConfig!.mockResolvedValue({ github: true, gitlab: true, dev_login: false })
    m.connections!.mockResolvedValue([{ id: 3, provider: 'github', login: 'nadjidatie', name: null, avatar_url: null }])
    m.linkProvider!.mockResolvedValue('http://api/api/auth/gitlab/login?link=x')
    m.deleteConnection!.mockResolvedValue(undefined)
    const assign = vi.fn()
    vi.stubGlobal('location', { ...window.location, assign })
    renderApp(<AccountMenu />)
    await userEvent.click(await screen.findByRole('button', { name: /Joran Monneron/ }))
    expect(await screen.findByText('nadjidatie')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Retirer GitHub nadjidatie' }))
    expect(m.deleteConnection).toHaveBeenCalledWith(3)

    await userEvent.click(screen.getByRole('menuitem', { name: /Ajouter un compte/ }))
    const dialog = await screen.findByRole('dialog', { name: 'Ajouter un compte' })
    expect(dialog.parentElement?.parentElement).toBe(document.body) // au premier plan, hors de l'en-tête
    await userEvent.click(screen.getByRole('tab', { name: /GitLab/ }))
    await userEvent.click(screen.getByRole('button', { name: /Continuer avec GitLab/ }))
    await waitFor(() => expect(assign).toHaveBeenCalledWith('http://api/api/auth/gitlab/login?link=x'))
    expect(m.linkProvider).toHaveBeenCalledWith('gitlab', 'compte')
    vi.unstubAllGlobals()
  })

  it('crée un compte sans Git', async () => {
    m.authConfig!.mockResolvedValue({ github: false, gitlab: false, dev_login: true })
    m.createAccount!.mockResolvedValue({ id: 5, name: 'Équipe', role: 'owner', projects_count: 0 })
    renderApp(<AccountMenu />)
    await userEvent.click(await screen.findByRole('button', { name: /Joran Monneron/ }))
    await userEvent.click(screen.getByRole('menuitem', { name: /Ajouter un compte/ }))
    expect(await screen.findByText("GitHub OAuth n'est pas configuré sur l'API.")).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Nom du compte'), 'Équipe')
    await userEvent.click(screen.getByRole('button', { name: 'Créer' }))
    await waitFor(() => expect(m.createAccount).toHaveBeenCalledWith('Équipe'))
    expect(localStorage.getItem('vh-account')).toBe('5')
  })

  it('change de compte', async () => {
    renderApp(<AccountMenu />)
    await userEvent.click(await screen.findByRole('button', { name: /Joran Monneron/ }))
    await userEvent.click(screen.getByRole('menuitemradio', { name: /Personnel/ }))
    expect(localStorage.getItem('vh-account')).toBe('2')
    await userEvent.click(screen.getByRole('button', { name: /Joran Monneron/ }))
    expect(screen.getByRole('menuitemradio', { name: /Personnel/ })).toHaveAttribute('aria-checked', 'true')
  })
})
