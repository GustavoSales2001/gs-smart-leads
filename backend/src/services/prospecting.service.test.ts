import assert from 'node:assert/strict'
import test from 'node:test'

process.env.NODE_ENV ??= 'test'
process.env.DATABASE_URL ??= 'postgresql://test:test@127.0.0.1:5432/test'
process.env.JWT_SECRET ??= 'route-integration-tests-only-secret-32-chars'

const { canEnrichSearch, deduplicatePlaces, fetchOverpassWithFallback, isValidCnpj, openCnpjFailure, overpassFailure, PROSPECTING_LIMITS, validateCnpj } = await import('./prospecting.service.js')

const place = (number: number, extras: Record<string, unknown> = {}) => ({
  osmId: `node/${number}`, osmUrl: `https://www.openstreetmap.org/node/${number}`, name: `Empresa ${number}`,
  category: 'restaurant', address: null, neighborhood: null, city: 'Campinas', state: 'São Paulo', postalCode: null,
  latitude: null, longitude: null, phone: null, whatsapp: null, website: null, email: null, socialLinks: {}, cnpj: null,
  ...extras,
})

test('limita os resultados a 20 e remove IDs OSM repetidos', () => {
  const result = deduplicatePlaces([...Array.from({ length: 23 }, (_, index) => place(index + 1)), place(1)])
  assert.equal(result.length, PROSPECTING_LIMITS.results)
  assert.equal(new Set(result.map((item) => item.osmId)).size, result.length)
})

test('deduplica contatos confirmados, mas não elimina nomes sem identificadores', () => {
  const result = deduplicatePlaces([
    place(1, { phone: '+55 (19) 99999-0000' }), place(2, { phone: '5519999990000' }),
    place(3, { name: 'Sem telefone', address: null }), place(4, { name: 'Sem telefone', address: null }),
  ])
  assert.deepEqual(result.map((item) => item.osmId), ['node/1', 'node/3', 'node/4'])
})

test('valida CNPJ numérico e rejeita CNPJ inválido sem inferir número', () => {
  assert.equal(isValidCnpj('06.990.590/0001-23'), true)
  assert.equal(isValidCnpj('06990590000122'), false)
  assert.equal(isValidCnpj(''), false)
  assert.throws(() => validateCnpj('cnpj inválido'), { code: 'INVALID_CNPJ', statusCode: 400 })
  assert.equal(validateCnpj('06.990.590/0001-23'), '06990590000123')
})

test('permite até cinco tentativas de enriquecimento por pesquisa', () => {
  assert.equal(canEnrichSearch(0), true)
  assert.equal(canEnrichSearch(4), true)
  assert.equal(canEnrichSearch(5), false)
  assert.equal(canEnrichSearch(6), false)
})

test('converte indisponibilidade das fontes em erros recuperáveis', () => {
  assert.equal(overpassFailure(429).statusCode, 503)
  assert.equal(openCnpjFailure(400)?.statusCode, 400)
  assert.equal(openCnpjFailure(404)?.statusCode, 404)
  assert.equal(openCnpjFailure(429)?.statusCode, 503)
  assert.equal(openCnpjFailure(500)?.statusCode, 503)
  assert.equal(openCnpjFailure(undefined)?.statusCode, 503)
})

test('usa endpoint regional só quando o Overpass primário retorna erro de gateway', async () => {
  const urls: string[] = []
  const request = (async (input: RequestInfo | URL) => {
    urls.push(String(input))
    return new Response('{}', { status: urls.length === 1 ? 502 : 200 })
  }) as typeof fetch
  const response = await fetchOverpassWithFallback('query', request)
  assert.equal(response?.status, 200)
  assert.equal(urls.length, 2)

  const rateLimitedUrls: string[] = []
  const rateLimited = (async (input: RequestInfo | URL) => { rateLimitedUrls.push(String(input)); return new Response('{}', { status: 429 }) }) as typeof fetch
  await fetchOverpassWithFallback('query', rateLimited)
  assert.equal(rateLimitedUrls.length, 1)
})
