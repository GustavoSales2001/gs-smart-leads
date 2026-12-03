import assert from 'node:assert/strict'
import test from 'node:test'

process.env.NODE_ENV ??= 'test'
process.env.DATABASE_URL ??= 'postgresql://test:test@127.0.0.1:5432/test'
process.env.JWT_SECRET ??= 'route-integration-tests-only-secret-32-chars'

const { canEnrichSearch, deduplicatePlaces, describeExternalError, executeOverpassSearch, fetchOverpassWithFallback, geocodeLocation, identifyWhatsApp, isValidCnpj, locateAndSearch, normalizeContactNumber, normalizeOverpassElements, openCnpjFailure, overpassFailure, PROSPECTING_LIMITS, validateCnpj } = await import('./prospecting.service.js')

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

test('normaliza restaurantes node/way/relation com WhatsApp explícito e remove duplicidade OSM', () => {
  const geo = { south: -23.1, west: -47.2, north: -22.7, east: -46.9, city: 'Campinas', state: 'São Paulo' }
  const elements = [
    { type: 'node', id: 1001, lat: -22.9, lon: -47.06, tags: { amenity: 'restaurant', name: 'Restaurante Central', 'contact:whatsapp': '+55 (19) 99999-0001' } },
    { type: 'way', id: 2002, center: { lat: -22.91, lon: -47.07 }, tags: { amenity: 'fast_food', name: 'Lanchonete da Praça', whatsapp: '19999990002' } },
    { type: 'relation', id: 3003, center: { lat: -22.92, lon: -47.08 }, tags: { amenity: 'cafe', name: 'Café da Estação', 'contact:whatsapp': '19999990003' } },
    { type: 'way', id: 4004, center: { lat: -22.93, lon: -47.09 }, tags: { amenity: 'food_court', name: 'Praça de Alimentação', whatsapp: '19999990004' } },
    { type: 'node', id: 1001, lat: -22.9, lon: -47.06, tags: { amenity: 'restaurant', name: 'Restaurante Central', 'contact:whatsapp': '+55 (19) 99999-0001' } },
    { type: 'node', id: 5005, lat: -22.9, lon: -47.06, tags: { amenity: 'pharmacy', name: 'Farmácia' } },
    { type: 'node', id: 6006, lat: -22.9, lon: -47.06, tags: { amenity: 'restaurant' } },
  ]
  const result = normalizeOverpassElements(elements, { segment: 'restaurants', keyword: '' }, geo)
  assert.deepEqual(result.items.map((item) => item.osmId), ['node/1001', 'way/2002', 'relation/3003', 'way/4004'])
  assert.ok(result.items.every((item) => item.whatsapp && item.website === null && item.email === null))
  assert.equal(result.metrics.elementsReceived, 7)
  assert.equal(result.metrics.classifiedForSegment, 5)
  assert.equal(result.metrics.normalized, 6)
  assert.equal(result.metrics.droppedNotInSegment, 1)
  assert.equal(result.metrics.droppedDuringNormalization, 1)
  assert.equal(result.metrics.dropReasons.missing_name, 1)
  assert.equal(result.metrics.removedDuplicateOsmId, 1)
  assert.equal(result.metrics.droppedWithoutWhatsApp, 0)
  assert.equal(result.metrics.final, 4)
})

test('retorna somente WhatsApp explicitamente identificado e normaliza todas as tags de contato', () => {
  const geo = { south: -23.1, west: -47.2, north: -22.7, east: -46.9, city: 'Campinas', state: 'São Paulo' }
  const elements = [
    { type: 'node', id: 8101, tags: { amenity: 'restaurant', name: 'A', 'contact:whatsapp': '+55 (11) 99999-0001', 'contact:phone': '(11) 3333-0001' } },
    { type: 'node', id: 8102, tags: { amenity: 'restaurant', name: 'B', whatsapp: '11 99999-0002', phone: '(11) 3333-0002' } },
    { type: 'node', id: 8103, tags: { amenity: 'restaurant', name: 'C', 'contact:whatsapp': '11999990003', 'contact:mobile': '(11) 99999-0003' } },
    { type: 'node', id: 8104, tags: { amenity: 'restaurant', name: 'D', whatsapp: 'https://wa.me/5511999990004', mobile: '(11) 99999-0004' } },
    { type: 'node', id: 8105, tags: { amenity: 'restaurant', name: 'Só telefone', phone: '(11) 3333-0005' } },
    { type: 'node', id: 8106, tags: { amenity: 'restaurant', name: 'Sem contato' } },
  ]
  const result = normalizeOverpassElements(elements, { segment: 'restaurants', keyword: '' }, geo)
  assert.deepEqual(result.items.map((item) => item.name), ['A', 'B', 'C', 'D'])
  assert.deepEqual(result.items.map((item) => item.whatsapp), [
    '+55 (11) 99999-0001', '+55 (11) 99999-0002', '+55 (11) 99999-0003', '+55 (11) 99999-0004',
  ])
  assert.deepEqual(result.items.map((item) => item.phone), [
    '+55 (11) 3333-0001', '+55 (11) 3333-0002', '+55 (11) 99999-0003', '+55 (11) 99999-0004',
  ])
  assert.ok(result.items.every((item) => Boolean(item.whatsapp)))
  assert.equal(result.metrics.droppedWithoutWhatsApp, 2)
})

test('normaliza números brasileiros e recusa números sem dígitos suficientes', () => {
  assert.equal(normalizeContactNumber('(11) 99999-1234'), '+55 (11) 99999-1234')
  assert.equal(normalizeContactNumber('+55 11 3333-1234'), '+55 (11) 3333-1234')
  assert.equal(normalizeContactNumber('0055 21 98888-1234'), '+55 (21) 98888-1234')
  assert.equal(normalizeContactNumber('9999-1234'), null)
})

test('hasWhatsApp é derivado apenas de um número WhatsApp explícito', () => {
  assert.equal(identifyWhatsApp(place(1, { whatsapp: '+55 (11) 99999-0001' })).hasWhatsApp, true)
  assert.equal(identifyWhatsApp(place(2, { phone: '+55 (11) 3333-0002' })).hasWhatsApp, false)
  assert.equal(identifyWhatsApp(place(3)).hasWhatsApp, false)
})

test('deduplica IDs OSM antes de limitar a 20 e não conta telefone comum como WhatsApp', () => {
  const geo = { south: -23.1, west: -47.2, north: -22.7, east: -46.9, city: 'Campinas', state: 'São Paulo' }
  const elements = [
    ...Array.from({ length: 22 }, (_, index) => ({ type: 'node', id: 8200 + index, tags: { amenity: 'restaurant', name: `Empresa ${index}`, whatsapp: `1199999${String(index).padStart(4, '0')}` } })),
    { type: 'node', id: 8200, tags: { amenity: 'restaurant', name: 'Empresa repetida', whatsapp: '11999990000' } },
    { type: 'node', id: 8300, tags: { amenity: 'restaurant', name: 'Apenas telefone', phone: '11988887777' } },
  ]
  const result = normalizeOverpassElements(elements, { segment: 'restaurants', keyword: '' }, geo)
  assert.equal(result.items.length, PROSPECTING_LIMITS.results)
  assert.equal(new Set(result.items.map((item) => item.osmId)).size, result.items.length)
  assert.ok(result.items.every((item) => item.whatsapp))
  assert.equal(result.metrics.removedDuplicateOsmId, 1)
  assert.equal(result.metrics.droppedWithoutWhatsApp, 1)
  assert.equal(result.metrics.droppedByLimit, 2)
})

test('consulta Overpass usa node/way/relation, tags alimentares e bounding box com resposta simulada', async () => {
  const geo = { south: -23.1, west: -47.2, north: -22.7, east: -46.9, city: 'Campinas', state: 'São Paulo' }
  const input = { city: 'Campinas', state: 'São Paulo', segment: 'restaurants' as const, keyword: '' }
  const payload = { elements: [
    { type: 'node', id: 701, lat: -22.9, lon: -47.06, tags: { amenity: 'restaurant', name: 'Cantina Teste', whatsapp: '19999990001' } },
    { type: 'way', id: 702, center: { lat: -22.9, lon: -47.06 }, tags: { amenity: 'fast_food', name: 'Lanchonete Teste', whatsapp: '19999990002' } },
    { type: 'relation', id: 703, center: { lat: -22.9, lon: -47.06 }, tags: { amenity: 'cafe', name: 'Cafeteria Teste', whatsapp: '19999990003' } },
    { type: 'node', id: 704, lat: -22.9, lon: -47.06, tags: { amenity: 'food_court', name: 'Alimentação Teste', whatsapp: '19999990004' } },
  ] }
  let capturedUrl = ''
  let capturedQuery = ''
  const request = (async (url: RequestInfo | URL, init?: RequestInit) => {
    capturedUrl = String(url)
    capturedQuery = new URLSearchParams(String(init?.body || '')).get('data') || ''
    return new Response(JSON.stringify(payload), { status: 200, headers: { 'Content-Type': 'application/json' } })
  }) as typeof fetch
  const result = await executeOverpassSearch(input, geo, { request, requestId: 'mock-overpass-request' })
  assert.equal(new URL(capturedUrl).hostname, 'overpass-api.de')
  assert.match(capturedQuery, /nwr\["amenity"~"\^\(restaurant\|fast_food\|cafe\|food_court\|bar\|pub\)\$"\]/)
  assert.match(capturedQuery, /\["contact:whatsapp"\]/)
  assert.match(capturedQuery, /\["whatsapp"\]/)
  assert.match(capturedQuery, /\(-23\.1,-47\.2,-22\.7,-46\.9\)/)
  assert.match(capturedQuery, /out center 80/)
  assert.equal(result.metrics.elementsReceived, 4)
  assert.equal(result.metrics.final, 4)
  assert.deepEqual(result.items.map((item) => item.osmId), ['node/701', 'way/702', 'relation/703', 'node/704'])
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

test('usa o endpoint regional quando o fetch primário falha por timeout/rede', async () => {
  const urls: string[] = []
  const request = (async (input: RequestInfo | URL) => {
    urls.push(String(input))
    if (urls.length === 1) throw new TypeError('fetch failed', { cause: Object.assign(new Error('Connect timed out https://overpass.example/api?data=private'), { code: 'UND_ERR_CONNECT_TIMEOUT' }) })
    return new Response('{}', { status: 200 })
  }) as typeof fetch

  const response = await fetchOverpassWithFallback('query', request)
  assert.equal(response?.status, 200)
  assert.equal(urls.length, 2)
})

test('registra detalhes técnicos da falha externa sem URL, credenciais ou dados pessoais', () => {
  const error = new TypeError('fetch failed', {
    cause: Object.assign(new Error('request https://overpass.example/api?token=secret for person@example.com +55 (19) 99999-0000'), { code: 'UND_ERR_CONNECT_TIMEOUT' }),
  })
  const details = describeExternalError(error)
  const serialized = JSON.stringify(details)
  assert.equal(details.errorName, 'TypeError')
  assert.equal(details.causeCode, 'UND_ERR_CONNECT_TIMEOUT')
  assert.doesNotMatch(serialized, /https?:|secret|person@example\.com|99999-0000/)
})

const nominatimResult = () => new Response(JSON.stringify([{
  lat: '-22.9', lon: '-47.06', boundingbox: ['-23.1', '-22.7', '-47.2', '-46.9'],
  address: { city: 'Campinas', state: 'São Paulo' },
}]), { status: 200 })
const photonResult = () => new Response(JSON.stringify({ features: [{
  geometry: { type: 'Point', coordinates: [-47.06, -22.9] },
  properties: { name: 'Campinas', city: 'Campinas', state: 'São Paulo', country: 'Brazil', extent: [-47.2, -23.1, -46.9, -22.7] },
}] }), { status: 200 })

test('geocodifica via Nominatim e aceita somente coordenadas válidas', async () => {
  let calls = 0
  const request = (async () => { calls += 1; return nominatimResult() }) as typeof fetch
  const geo = await geocodeLocation('Campinas', 'São Paulo', { request })
  assert.equal(geo.city, 'Campinas')
  assert.equal(geo.south, -23.1)
  assert.equal(calls, 1)
})

test('usa Photon após timeout ou HTTP 503 do Nominatim', async () => {
  for (const failure of ['timeout', '503'] as const) {
    const calls: string[] = []
    const city = failure === 'timeout' ? 'Timeout City' : 'Unavailable City'
    const request = (async (input: RequestInfo | URL) => {
      calls.push(new URL(String(input)).hostname)
      if (calls.length === 1) {
        if (failure === 'timeout') throw new DOMException('The operation was aborted due to timeout', 'TimeoutError')
        return new Response('unavailable', { status: 503 })
      }
      return photonResult()
    }) as typeof fetch
    const geo = await geocodeLocation(city, 'São Paulo', { request, requestId: `request-${failure}` })
    assert.equal(geo.city, 'Campinas')
    assert.equal(calls.length, 2)
    assert.equal(calls[1], 'photon.komoot.io')
  }
})

test('passa a localização recuperada ao estágio de busca Overpass', async () => {
  let calls = 0
  let overpassGeo: unknown
  const request = (async () => {
    calls += 1
    return calls === 1 ? new Response('unavailable', { status: 503 }) : photonResult()
  }) as typeof fetch
  const input = { city: 'Pipeline City', state: 'São Paulo', segment: 'restaurants' as const }
  const results = await locateAndSearch(input, 'pipeline-request',
    (city, state, options) => geocodeLocation(city, state, { ...options, request }),
    async (_searchInput, geo) => { overpassGeo = geo; return [] },
  )
  assert.deepEqual(results, [])
  assert.equal(calls, 2)
  assert.equal((overpassGeo as { city: string }).city, 'Campinas')
})

test('diferencia falha simultânea das fontes de localização', async () => {
  let calls = 0
  const request = (async () => { calls += 1; return new Response('unavailable', { status: 503 }) }) as typeof fetch
  await assert.rejects(geocodeLocation('Both Down City', 'São Paulo', { request }), { code: 'GEOCODING_UNAVAILABLE', statusCode: 503 })
  assert.equal(calls, 2)
})

test('reutiliza coordenadas em cache e não repete requisições externas', async () => {
  let calls = 0
  const request = (async () => { calls += 1; return nominatimResult() }) as typeof fetch
  const first = await geocodeLocation('Cached City', 'São Paulo', { request })
  const second = await geocodeLocation('Cached City', 'São Paulo', { request })
  assert.deepEqual(second, first)
  assert.equal(calls, 1)
})

test('retorna endereço não encontrado sem classificar como indisponibilidade', async () => {
  let calls = 0
  const request = (async () => { calls += 1; return new Response('[]', { status: 200 }) }) as typeof fetch
  await assert.rejects(geocodeLocation('Unknown City', 'São Paulo', { request }), { code: 'LOCATION_NOT_FOUND', statusCode: 404 })
  assert.equal(calls, 1)
})
