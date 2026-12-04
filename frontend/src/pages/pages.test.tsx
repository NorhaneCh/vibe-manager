import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ThemeToggle } from '../components/Header'
import { ProjectLayout } from '../components/ProjectLayout'
import { api } from '../lib/api'
import { ACCOUNTS, COMMIT, PROJECT, renderApp, USER } from '../test/render'
import { Besoins } from './Besoins'
import { Coverage, TestsList } from './Coverage'
import { Login } from './Login'
import { Projects } from './Projects'
import { Settings } from './Settings'

vi.mock('../lib/api', async (orig) => {
  const mod = await orig<typeof import('../lib/api')>()
  const fns = Object.fromEntries(Object.keys(mod.api).map((k) => [k, vi.fn()]))
  return { ...mod, api: { ...fns, loginUrl: (p: string) => `/api/auth/${p}/login` } }
})
const m = api as unknown as Record<string, ReturnType<typeof vi.fn>>

beforeEach(() => {
  vi.clearAllMocks()
  m.me!.mockResolvedValue(USER)
  m.accounts!.mockResolvedValue(ACCOUNTS)
  m.updateMe!.mockResolvedValue(USER)
})

describe('Projets', () => {
  beforeEach(() => {
    m.projects!.mockImplementation(async (_acc: number, status: string) =>
      status === 'archived' ? [{ ...PROJECT, id: 2, name: 'Gestion de stock', status: 'archived', coverage: 45 }] : [PROJECT],
    )
  })

  it('affiche les cartes de projet comme sur la maquette', async () => {
    renderApp(<Projects />)
    expect(await screen.findByText('Vibe Manager')).toBeInTheDocument()
    expect(screen.getByText('Compte Fremia · 2 projets suivis par Vibe Manager')).toBeInTheDocument()
    expect(screen.getByText('a3f9c2e')).toBeInTheDocument()
    expect(screen.getByText('il y a 2 h', { exact: false })).toBeInTheDocument()
    expect(screen.getByText('82 %')).toHaveClass('text-primary')
    expect(screen.getByText('41/50')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Connecter un dépôt GitHub ou GitLab/ })).toHaveAttribute('href', '/projets/nouveau')
  })

  it('filtre les projets archivés', async () => {
    renderApp(<Projects />)
    await screen.findByText('Vibe Manager')
    await userEvent.click(screen.getByRole('radio', { name: 'Archivés' }))
    expect(await screen.findByText('Gestion de stock')).toBeInTheDocument()
    expect(screen.getByText('45 %')).toHaveClass('text-orange')
    expect(m.projects).toHaveBeenLastCalledWith(1, 'archived')
  })

  it('crée un projet', async () => {
    m.createProject!.mockResolvedValue({ ...PROJECT, id: 7 })
    renderApp(<Projects />)
    await screen.findByText('Vibe Manager')
    await userEvent.click(screen.getByRole('button', { name: /Nouveau projet/ }))
    const dialog = screen.getByRole('dialog', { name: 'Nouveau projet' })
    await userEvent.type(within(dialog).getByLabelText('Dépôt (facultatif)'), 'fremia/demo')
    await userEvent.type(within(dialog).getByLabelText('Nom du projet'), 'Démo')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Créer le projet' }))
    await waitFor(() => expect(m.createProject).toHaveBeenCalledWith(1, { name: 'Démo', provider: 'github', repo: 'fremia/demo', default_branch: 'main' }))
  })

  it('crée un projet et son dépôt GitHub', async () => {
    m.createProject!.mockResolvedValue({ ...PROJECT, id: 8 })
    renderApp(<Projects />)
    await screen.findByText('Vibe Manager')
    await userEvent.click(screen.getByRole('button', { name: /Nouveau projet/ }))
    const dialog = screen.getByRole('dialog', { name: 'Nouveau projet' })
    await userEvent.type(within(dialog).getByLabelText('Nom du projet'), 'Mon appli')
    await userEvent.click(within(dialog).getByLabelText('Créer aussi le dépôt sur GitHub'))
    expect(within(dialog).getByLabelText('Nom du nouveau dépôt')).toHaveAttribute('placeholder', 'Mon-appli')
    expect(within(dialog).queryByLabelText('Branche suivie')).not.toBeInTheDocument()
    await userEvent.click(within(dialog).getByLabelText('Dépôt privé'))
    await userEvent.click(within(dialog).getByRole('button', { name: 'Créer le projet et le dépôt' }))
    await waitFor(() =>
      expect(m.createProject).toHaveBeenCalledWith(1, { name: 'Mon appli', provider: 'github', creer_depot: true, nom_depot: null, prive: false }),
    )
  })
})

describe('Thème', () => {
  it('est clair par défaut et mémorise le mode sombre', async () => {
    renderApp(<ThemeToggle />)
    expect(document.documentElement).not.toHaveClass('dark')
    await waitFor(() => expect(m.me).toHaveBeenCalled())
    await userEvent.click(screen.getByRole('radio', { name: /Sombre/ }))
    expect(document.documentElement).toHaveClass('dark')
    expect(localStorage.getItem('vh-theme')).toBe('dark')
    expect(m.updateMe).toHaveBeenCalledWith({ theme: 'dark' })
  })
})

const POINT = (sha: string, count: number, days: number) => ({
  ...COMMIT,
  sha: sha.padEnd(40, '0'),
  short_sha: sha,
  committed_at: new Date(Date.now() - days * 86400_000).toISOString(),
  count,
  ajoutes: 1,
  modifies: 0,
  supprimes: 0,
  titres: [`Besoin ${sha}`],
})

describe('Besoins', () => {
  it('affiche les indicateurs, le commit sélectionné et l’historique', async () => {
    m.besoinsTimeline!.mockResolvedValue({
      points: [POINT('e1a82b4', 5, 40), POINT('a3f9c2e', 23, 0)],
      kpis: { actifs: 23, fait: 14, en_cours: 6, a_faire: 3, delta_semaine: 5 },
    })
    m.besoinsCommit!.mockResolvedValue({
      commit: { ...COMMIT },
      precedent: { ...COMMIT, short_sha: 'e1a82b4' },
      besoins: [],
      count: 23,
      diff: {
        ajoutes: [{ id: 'B-021', titre: "Ajout du bouton bleu d'export", brique: 'front', priorite: 'moyenne', statut: 'en_cours', criteres: ['x'] }],
        modifies: [],
        supprimes: [],
      },
    })
    renderApp(<Besoins />, { route: '/projets/1/besoins', path: '/projets/:projectId/besoins' })
    expect(await screen.findByText('+5 cette semaine')).toBeInTheDocument()
    expect(screen.getByText('61 %')).toBeInTheDocument()
    expect(await screen.findByText("Ajout du bouton bleu d'export")).toBeInTheDocument()
    expect(screen.getByText('+ 1 ajoutés')).toBeInTheDocument()
    expect(m.besoinsCommit).toHaveBeenCalledWith(1, POINT('a3f9c2e', 0, 0).sha)
    expect(screen.getByRole('link', { name: /Voir le diff complet/ })).toHaveAttribute('href', '/projets/1/besoins/comparer?de=e1a82b4&a=a3f9c2e')

    const rows = screen.getAllByRole('row').slice(1)
    await userEvent.click(rows[1]!)
    await waitFor(() => expect(m.besoinsCommit).toHaveBeenLastCalledWith(1, POINT('e1a82b4', 0, 0).sha))
  })

  it('liste les besoins restants et filtre par statut', async () => {
    const b = (id: string, titre: string, statut: string, priorite = 'moyenne') => ({ id, titre, brique: 'front', priorite, statut, criteres: [`critère de ${id}`] })
    m.besoinsTimeline!.mockResolvedValue({ points: [POINT('a3f9c2e', 4, 0)], kpis: { actifs: 3, fait: 1, en_cours: 1, a_faire: 1, delta_semaine: 0 } })
    m.besoinsCommit!.mockResolvedValue({
      commit: { ...COMMIT }, precedent: null, count: 3, diff: { ajoutes: [], modifies: [], supprimes: [] },
      besoins: [b('B-001', 'Connexion', 'fait'), b('B-002', 'Export PDF', 'a_faire', 'haute'), b('B-003', 'Thème sombre', 'en_cours'), b('B-004', 'IA', 'abandonne')],
    })
    renderApp(<Besoins />, { route: '/projets/1/besoins', path: '/projets/:projectId/besoins' })
    const liste = await screen.findByRole('heading', { name: 'Liste des besoins' }).then((h) => h.closest('div.card') as HTMLElement)
    // par défaut : ce qui reste, en cours d'abord
    await within(liste).findByText('Thème sombre')
    const titres = within(liste).getAllByRole('button', { expanded: false }).map((x) => x.textContent)
    expect(titres[0]).toContain('B-003')
    expect(titres[1]).toContain('B-002')
    expect(within(liste).queryByText('Connexion')).not.toBeInTheDocument()

    await userEvent.click(within(liste).getByText('Export PDF'))
    expect(within(liste).getByText('critère de B-002')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Voir les besoins faits' }))
    expect(within(liste).getByText('Connexion')).toBeInTheDocument()
    expect(within(liste).queryByText('Export PDF')).not.toBeInTheDocument()
    await userEvent.click(within(liste).getByRole('radio', { name: /Tous/ }))
    expect(within(liste).getByText('IA')).toBeInTheDocument()
  })

  it("explique quoi faire quand le plugin n'a rien envoyé", async () => {
    m.besoinsTimeline!.mockResolvedValue({ points: [], kpis: { actifs: 0, fait: 0, en_cours: 0, a_faire: 0, delta_semaine: 0 } })
    renderApp(<Besoins />, { route: '/projets/1/besoins', path: '/projets/:projectId/besoins' })
    expect(await screen.findByText('Aucun fichier de besoins reçu')).toBeInTheDocument()
  })
})

describe('Coverage', () => {
  it('affiche les indicateurs, la régression et la couverture par brique', async () => {
    m.coverageTimeline!.mockResolvedValue([{ ...COMMIT, taux: 82 }])
    m.coverage!.mockResolvedValue({
      commit: COMMIT,
      global: { taux: 82, lignes: 100, couvertes: 82, delta: 11 },
      briques: [
        { nom: 'API FastAPI', taux: 84, lignes: 10, couvertes: 8 },
        { nom: 'Front React', taux: 67, lignes: 10, couvertes: 7 },
      ],
      fichiers: [],
      tests: { total: 50, passe: 41, echoue: 7, non_lance: 2 },
      tests_modifies: [
        { fichier: 't.py', nom: 'test_changer_de_compte', besoins: ['B-017'], etat: 'echoue', changement: 'modification', etat_avant: 'passe' },
        { fichier: 't.py', nom: 'test_export_bouton_bleu', besoins: ['B-021'], etat: 'passe', changement: 'ajout' },
      ],
      regressions: [{ fichier: 't.py', nom: 'test_changer_de_compte', besoins: ['B-017'], etat: 'echoue', passait_au_commit: '9d1e7b0' }],
      besoins_sans_test: ['B-019'],
    })
    renderApp(<Coverage />, { route: '/projets/1/coverage', path: '/projets/:projectId/coverage' })
    expect(await screen.findByText('+11 pts')).toBeInTheDocument()
    expect(screen.getByText('sur 50')).toBeInTheDocument()
    expect(screen.getByText('Régression')).toBeInTheDocument()
    // la régression n'apparaît pas une deuxième fois dans la liste des tests modifiés
    expect(screen.getAllByText('test_changer_de_compte')).toHaveLength(1)
    expect(screen.getByText('test_export_bouton_bleu')).toBeInTheDocument()
    expect(screen.getByText('67 %')).toHaveClass('text-violet')
    expect(screen.getByText('B-019')).toBeInTheDocument()
  })

  it('un clic sur une carte filtre la liste des tests et ouvre le détail des fichiers', async () => {
    m.coverageTimeline!.mockResolvedValue([{ ...COMMIT, taux: 82 }])
    m.coverage!.mockResolvedValue({
      commit: COMMIT,
      global: { taux: 82, lignes: 100, couvertes: 82, delta: null },
      briques: [{ nom: 'API FastAPI', taux: 84, lignes: 10, couvertes: 8 }],
      fichiers: [{ chemin: 'app/main.py', brique: 'API FastAPI', taux: 91 }],
      tests: { total: 2, passe: 1, echoue: 1, non_lance: 0 },
      tests_modifies: [],
      regressions: [],
      tests_liste: [
        { fichier: 't.py', nom: 'test_casse', besoins: ['B-002'], etat: 'echoue', regression: true },
        { fichier: 't.py', nom: 'test_ok', besoins: ['B-001'], etat: 'passe' },
      ],
      besoins_sans_test: [],
    })
    renderApp(<Coverage />, { route: '/projets/1/coverage', path: '/projets/:projectId/coverage' })
    await userEvent.click(await screen.findByRole('button', { name: 'Voir les régressions' }))
    expect(screen.getByRole('radio', { name: /Régressions/ })).toHaveAttribute('aria-checked', 'true')
    expect(screen.queryByText('test_ok')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Voir les tests qui passent' }))
    expect(screen.getByText('test_ok')).toBeInTheDocument()
    expect(screen.queryByText('test_casse')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /API FastAPI/ }))
    expect(screen.getByText('app/main.py')).toBeInTheDocument()
  })

  it('liste tous les tests et les filtre par état', async () => {
    renderApp(
      <TestsList
        tests={[
          { fichier: 'tests/t.py', nom: 'test_regresse', besoins: ['B-017'], etat: 'echoue', regression: true, passait_au_commit: '9d1e7b0aa' },
          { fichier: 'tests/t.py', nom: 'test_ok', besoins: ['B-001'], etat: 'passe' },
          { fichier: 'src/a.test.tsx', nom: 'pas encore lancé', besoins: ['B-002'], etat: 'ignore' },
        ]}
      />,
    )
    expect(screen.getByText('test_ok')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('radio', { name: /Régressions/ }))
    expect(screen.queryByText('test_ok')).not.toBeInTheDocument()
    await userEvent.click(screen.getByText('test_regresse'))
    expect(screen.getByText('9d1e7b0')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('radio', { name: /Non lancés/ }))
    expect(screen.getByText('pas encore lancé')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('radio', { name: /Passent/ }))
    expect(screen.getByText('test_ok')).toBeInTheDocument()
    expect(screen.queryByText('test_regresse')).not.toBeInTheDocument()
  })
})

describe('Synchro GitHub à l\'ouverture du projet', () => {
  it('met le projet à jour et recharge ses données', async () => {
    m.project!.mockResolvedValue(PROJECT)
    m.projects!.mockResolvedValue([PROJECT])
    m.synchroGit!.mockResolvedValue({ etat: 'mis_a_jour', commit: 'b28e5c3', maj: ['besoins', 'couverture'] })
    renderApp(<ProjectLayout />, { route: '/projets/1/besoins', path: '/projets/:projectId/*' })
    expect(await screen.findByText('À jour avec GitHub')).toBeInTheDocument()
    expect(screen.getByText('Mis à jour : besoins, couverture')).toBeInTheDocument()
    expect(m.synchroGit).toHaveBeenCalledWith(1)
    await waitFor(() => expect(m.project!.mock.calls.length).toBeGreaterThan(1)) // données rechargées
  })

  it('explique pourquoi la synchro est impossible', async () => {
    m.project!.mockResolvedValue(PROJECT)
    m.projects!.mockResolvedValue([PROJECT])
    m.synchroGit!.mockResolvedValue({ etat: 'erreur', message: "L'accès GitHub a expiré ou a été révoqué : reconnectez votre compte." })
    renderApp(<ProjectLayout />, { route: '/projets/1/besoins', path: '/projets/:projectId/*' })
    expect(await screen.findByText('Synchro GitHub impossible')).toBeInTheDocument()
    expect(screen.getByText(/reconnectez votre compte/)).toBeInTheDocument()
  })
})

describe('Réglages', () => {
  it('génère une clé API et la montre une seule fois dans la config du plugin', async () => {
    m.project!.mockResolvedValue(PROJECT)
    m.tokens!.mockResolvedValue([])
    m.createToken!.mockResolvedValue({ id: 1, name: 'Plugin', prefix: 'vh_abcde', created_at: COMMIT.committed_at, last_used_at: null, token: 'vh_secret' })
    renderApp(<Settings />, { route: '/projets/1/reglages', path: '/projets/:projectId/reglages' })
    expect(await screen.findByText(/Aucune clé/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /Générer une clé/ }))
    expect(await screen.findByText('Nouvelle clé créée : copiez-la maintenant.')).toBeInTheDocument()
    expect(screen.getByText(/cle_api: vh_secret/)).toBeInTheDocument()
    expect(screen.getByText(/projet_id: 1/)).toBeInTheDocument()
  })

  it('déplace le projet dans un autre compte', async () => {
    m.project!.mockResolvedValue(PROJECT)
    m.tokens!.mockResolvedValue([])
    m.updateProject!.mockResolvedValue({ ...PROJECT, account_id: 2 })
    renderApp(<Settings />, { route: '/projets/1/reglages', path: '/projets/:projectId/reglages' })
    const select = await screen.findByRole('combobox')
    await waitFor(() => expect(within(select).getAllByRole('option')).toHaveLength(2))
    await userEvent.selectOptions(select, '2')
    await waitFor(() => expect(m.updateProject).toHaveBeenCalledWith(1, { account_id: 2 }))
    await waitFor(() => expect(localStorage.getItem('vh-account')).toBe('2'))
  })
})

describe('Connexion', () => {
  it('propose GitHub ou GitLab et la connexion de développement', async () => {
    m.authConfig!.mockResolvedValue({ github: true, gitlab: true, dev_login: true })
    m.devLogin!.mockResolvedValue({ token: 'jwt' })
    renderApp(<Login />, { loggedIn: false })
    expect(screen.getByRole('link', { name: /Continuer avec GitHub/ })).toHaveAttribute('href', '/api/auth/github/login')
    await userEvent.click(screen.getByRole('tab', { name: /GitLab/ }))
    expect(screen.getByRole('link', { name: /Continuer avec GitLab/ })).toHaveAttribute('href', '/api/auth/gitlab/login')
    await userEvent.click(await screen.findByRole('button', { name: 'Connexion de développement' }))
    await waitFor(() => expect(localStorage.getItem('vh-token')).toBe('jwt'))
    expect(m.devLogin).toHaveBeenCalledWith('joran')
  })
})
