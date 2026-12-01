import { afterEach, describe, expect, it, vi } from 'vitest'
import { api, ApiError, request, setUnauthorizedHandler, tokenStore } from './api'

function mockFetch(status: number, body: unknown) {
  const fn = vi.fn().mockImplementation(
    async () => new Response(status === 204 ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }),
  )
  vi.stubGlobal('fetch', fn)
  return fn
}

afterEach(() => vi.unstubAllGlobals())

describe('request', () => {
  it("ajoute le jeton, le corps JSON et les paramètres d'URL", async () => {
    tokenStore.set('abc')
    const fetch = mockFetch(200, { ok: true })
    await request('/api/x', { method: 'POST', body: '{}', query: { a: 1, b: undefined, c: '' } })
    const [url, init] = fetch.mock.calls[0]!
    expect(url).toBe('/api/x?a=1')
    expect((init.headers as Headers).get('Authorization')).toBe('Bearer abc')
    expect((init.headers as Headers).get('Content-Type')).toBe('application/json')
  })

  it("lève une ApiError avec le message de l'API", async () => {
    mockFetch(404, { detail: 'Projet introuvable' })
    await expect(api.project(9)).rejects.toEqual(new ApiError(404, 'Projet introuvable'))
  })

  it('appelle le gestionnaire de session expirée sur 401', async () => {
    const onUnauth = vi.fn()
    setUnauthorizedHandler(onUnauth)
    mockFetch(401, { detail: 'Session invalide' })
    await expect(api.me()).rejects.toBeInstanceOf(ApiError)
    expect(onUnauth).toHaveBeenCalled()
  })

  it('gère les réponses sans contenu', async () => {
    mockFetch(204, null)
    await expect(api.deleteProject(1)).resolves.toBeUndefined()
  })

  it('construit les routes des écrans', async () => {
    const fetch = mockFetch(200, {})
    await api.besoinsCompare(3, 'aaa', 'bbb')
    await api.coverage(3, 'ccc')
    await api.search('export', 1)
    const urls = fetch.mock.calls.map((c) => c[0])
    expect(urls).toEqual(['/api/projects/3/besoins/compare?from=aaa&to=bbb', '/api/projects/3/coverage?sha=ccc', '/api/search?q=export&account_id=1'])
  })
})

describe('tokenStore', () => {
  it('mémorise et efface le jeton', () => {
    tokenStore.set('t')
    expect(tokenStore.get()).toBe('t')
    tokenStore.clear()
    expect(tokenStore.get()).toBeNull()
  })
})
