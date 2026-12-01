import { Prisma, ProspectingSearchStatus } from '../generated/prisma/client.js'
import { prisma } from '../config/database.js'
import { env } from '../config/env.js'
import { logger } from '../config/logger.js'
import { AppError } from './app-error.js'
import type { ProspectingSearchInput } from '../schemas/prospecting.schema.js'

export const PROSPECTING_LIMITS = { results: 20, enrichmentsPerSearch: 5 } as const
export function canEnrichSearch(enrichmentCount: number): boolean {
  return Number.isInteger(enrichmentCount) && enrichmentCount >= 0 && enrichmentCount < PROSPECTING_LIMITS.enrichmentsPerSearch
}
export function overpassFailure(status?: number): AppError {
  return new AppError(status === 429 ? 'A busca de estabelecimentos está ocupada. Tente novamente em alguns minutos.' : 'A fonte de estabelecimentos está indisponível. Tente novamente mais tarde.', 503, 'OVERPASS_UNAVAILABLE')
}
export function openCnpjFailure(status?: number): AppError | null {
  if (status === 400) return new AppError('O openCNPJ rejeitou o formato do CNPJ.', 400, 'OPENCNPJ_INVALID_CNPJ')
  if (status === 404) return new AppError('CNPJ não localizado na base pública do openCNPJ.', 404, 'OPENCNPJ_NOT_FOUND')
  if (status === 429) return new AppError('O openCNPJ limitou as consultas. Tente mais tarde.', 503, 'OPENCNPJ_RATE_LIMITED')
  if (status === undefined || status >= 500) return new AppError('O openCNPJ está indisponível. A pesquisa de estabelecimentos continua salva.', 503, 'OPENCNPJ_UNAVAILABLE')
  return null
}

type Geo = { south: number; west: number; north: number; east: number; city: string; state: string }
type PlaceData = {
  osmId: string; osmUrl: string; name: string; category: string | null; address: string | null
  neighborhood: string | null; city: string | null; state: string | null; postalCode: string | null
  latitude: number | null; longitude: number | null; phone: string | null; whatsapp: string | null
  website: string | null; email: string | null; socialLinks: Record<string, string>; cnpj: string | null
}

const segmentTags: Record<ProspectingSearchInput['segment'], Array<[string, string]>> = {
  restaurants: [['amenity', 'restaurant|fast_food|cafe|bar|pub']],
  beauty: [['shop', 'hairdresser|beauty']],
  health: [['amenity', 'clinic|doctors|dentist|pharmacy'], ['healthcare', '.+']],
  mechanics: [['shop', 'car_repair|car_parts|tyres']],
  shops: [['shop', '.+']],
  gyms: [['leisure', 'fitness_centre|sports_centre']],
  'real-estate': [['office', 'estate_agent']],
  markets: [['shop', 'supermarket|convenience|greengrocer']],
  other: [['shop', '.+'], ['office', '.+']],
}

const overpassCache = new Map<string, { at: number; items: PlaceData[] }>()
const geocodeCache = new Map<string, { at: number; geo: Geo }>()
const inFlight = new Map<string, Promise<PlaceData[]>>()
let nominatimNextAt = 0
let overpassQueue: Promise<unknown> = Promise.resolve()

export function isValidCnpj(value: string): boolean {
  const cnpj = value.replace(/[./\s-]/g, '').toUpperCase()
  if (!/^[A-Z\d]{12}\d{2}$/.test(cnpj) || /^([A-Z\d])\1{13}$/.test(cnpj)) return false
  const digit = (base: string, weights: number[]) => {
    const remainder = base.split('').reduce((sum, char, index) => sum + (char.charCodeAt(0) - 48) * (weights[index] ?? 0), 0) % 11
    return remainder < 2 ? 0 : 11 - remainder
  }
  return digit(cnpj.slice(0, 12), [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]) === Number(cnpj[12])
    && digit(cnpj.slice(0, 13), [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]) === Number(cnpj[13])
}

function normalizeCnpj(value: string): string { return value.replace(/[./\s-]/g, '').toUpperCase() }
export function validateCnpj(value: string): string {
  const normalized = normalizeCnpj(value)
  if (!isValidCnpj(normalized)) throw new AppError('Informe um CNPJ válido com 14 caracteres.', 400, 'INVALID_CNPJ')
  return normalized
}
function record(value: unknown): Record<string, unknown> { return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {} }
function asText(value: unknown): string | null { return typeof value === 'string' && value.trim() ? value.trim() : null }

async function geocode(city: string, state: string): Promise<Geo> {
  const cacheKey = `${city.trim().toLowerCase()}|${state.trim().toLowerCase()}`
  const cached = geocodeCache.get(cacheKey)
  if (cached && Date.now() - cached.at < 24 * 60 * 60_000) return cached.geo

  const wait = Math.max(0, nominatimNextAt - Date.now())
  if (wait) await new Promise((resolve) => setTimeout(resolve, wait))
  nominatimNextAt = Date.now() + 1_100
  const url = new URL(env.NOMINATIM_API_URL)
  url.search = new URLSearchParams({ q: `${city}, ${state}, Brasil`, format: 'jsonv2', limit: '1', countrycodes: 'br', addressdetails: '1' }).toString()
  let response: Response
  try {
    response = await fetch(url, { headers: { 'User-Agent': env.PROSPECTING_USER_AGENT, 'Referer': 'https://gs-smart-leads-production.up.railway.app' }, signal: AbortSignal.timeout(10_000) })
  } catch {
    throw new AppError('O serviço de localização está indisponível no momento. Tente novamente.', 503, 'GEOCODING_UNAVAILABLE')
  }
  if (!response.ok) throw new AppError(response.status === 429 ? 'O serviço de localização limitou as consultas. Aguarde e tente novamente.' : 'Não foi possível localizar essa cidade e estado.', 503, 'GEOCODING_UNAVAILABLE')
  const results: unknown = await response.json().catch(() => null)
  const first = Array.isArray(results) ? record(results[0]) : {}
  const box = Array.isArray(first.boundingbox) ? first.boundingbox.map(Number) : []
  const lat = Number(first.lat)
  const lon = Number(first.lon)
  if (box.length !== 4 || box.some((item) => !Number.isFinite(item)) || !Number.isFinite(lat) || !Number.isFinite(lon)) {
    throw new AppError('Cidade e estado não encontrados. Confira os dados informados.', 404, 'LOCATION_NOT_FOUND')
  }
  const address = record(first.address)
  const geo: Geo = {
    south: Number(box[0]), north: Number(box[1]), west: Number(box[2]), east: Number(box[3]),
    city: asText(address.city) || asText(address.town) || asText(address.municipality) || city,
    state: asText(address.state) || state,
  }
  if (geocodeCache.size > 500) geocodeCache.delete(geocodeCache.keys().next().value as string)
  geocodeCache.set(cacheKey, { at: Date.now(), geo })
  return geo
}

function tagValue(tags: Record<string, unknown>, ...keys: string[]): string | null {
  for (const key of keys) { const value = asText(tags[key]); if (value) return value }
  return null
}

function parsePlace(item: Record<string, unknown>, geo: Geo): PlaceData | null {
  const tags = record(item.tags)
  const name = tagValue(tags, 'name', 'brand')
  const type = asText(item.type)
  const id = asText(item.id)
  if (!name || !type || !id) return null
  const center = record(item.center)
  const lat = Number(item.lat ?? center.lat)
  const lon = Number(item.lon ?? center.lon)
  const street = tagValue(tags, 'addr:street')
  const number = tagValue(tags, 'addr:housenumber')
  const district = tagValue(tags, 'addr:suburb', 'addr:neighbourhood', 'addr:quarter')
  const address = [street, number].filter(Boolean).join(', ')
  const socialLinks = Object.fromEntries([
    ['instagram', tagValue(tags, 'contact:instagram', 'instagram')],
    ['facebook', tagValue(tags, 'contact:facebook', 'facebook')],
    ['linkedin', tagValue(tags, 'contact:linkedin', 'linkedin')],
  ].filter((entry): entry is [string, string] => Boolean(entry[1])))
  const cnpjTag = tagValue(tags, 'ref:br:cnpj', 'ref:cnpj', 'vat:br')
  const cnpj = cnpjTag && isValidCnpj(cnpjTag) ? normalizeCnpj(cnpjTag) : null
  const categoryKey = ['amenity', 'shop', 'office', 'healthcare', 'leisure'].find((key) => asText(tags[key]))
  const categoryValue = categoryKey ? asText(tags[categoryKey]) : null
  return {
    osmId: `${type}/${id}`, osmUrl: `https://www.openstreetmap.org/${encodeURIComponent(type)}/${encodeURIComponent(id)}`,
    name, category: categoryValue?.replaceAll('_', ' ') || null,
    address: address || tagValue(tags, 'addr:full'), neighborhood: district,
    city: tagValue(tags, 'addr:city') || geo.city, state: tagValue(tags, 'addr:state') || geo.state,
    postalCode: tagValue(tags, 'addr:postcode'),
    latitude: Number.isFinite(lat) ? lat : null, longitude: Number.isFinite(lon) ? lon : null,
    phone: tagValue(tags, 'contact:phone', 'phone'),
    whatsapp: tagValue(tags, 'contact:whatsapp', 'whatsapp'),
    website: tagValue(tags, 'contact:website', 'website'), email: tagValue(tags, 'contact:email', 'email'),
    socialLinks, cnpj,
  }
}

function normalizeKey(value: string | null): string { return (value || '').toLocaleLowerCase('pt-BR').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\W/g, '') }
export function deduplicatePlaces(items: PlaceData[]): PlaceData[] {
  const osmIds = new Set<string>()
  const identities = new Set<string>()
  return items.filter((item) => {
    const identity = item.phone ? `phone:${normalizeKey(item.phone)}`
      : item.email ? `email:${normalizeKey(item.email)}`
        : item.address ? `name-address:${normalizeKey(item.name)}:${normalizeKey(item.address)}` : ''
    if (osmIds.has(item.osmId) || (identity && identities.has(identity))) return false
    osmIds.add(item.osmId); if (identity) identities.add(identity)
    return true
  }).slice(0, PROSPECTING_LIMITS.results)
}

export async function fetchOverpassWithFallback(query: string, request: typeof fetch = fetch): Promise<Response | null> {
  const requestEndpoint = (url: string) => request(url, {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': env.PROSPECTING_USER_AGENT },
    body: new URLSearchParams({ data: query }), signal: AbortSignal.timeout(30_000),
  }).catch(() => null)
  const primary = await requestEndpoint(env.OVERPASS_API_URL)
  if (!primary || ![502, 503, 504].includes(primary.status)) return primary
  logger.warn({ event: 'overpass_failover', status: primary.status }, 'Endpoint Overpass primário indisponível; tentando o regional')
  return requestEndpoint(env.OVERPASS_FALLBACK_API_URL)
}

async function overpassSearch(input: ProspectingSearchInput, geo: Geo): Promise<PlaceData[]> {
  const cacheKey = `${input.city.toLowerCase()}|${input.state.toLowerCase()}|${input.segment}|${(input.keyword || '').toLowerCase()}`
  const cached = overpassCache.get(cacheKey)
  if (cached && Date.now() - cached.at < 15 * 60_000) return cached.items
  const existing = inFlight.get(cacheKey)
  if (existing) return existing
  const task = overpassQueue.then(async () => {
    const bbox = `(${geo.south},${geo.west},${geo.north},${geo.east})`
    const keywordPattern = (input.keyword || '').trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/"/g, '\\"')
    const keywordFilter = keywordPattern ? `["name"~".*${keywordPattern}.*",i]` : ''
    const clauses = segmentTags[input.segment].map(([key, value]) => `nwr["${key}"~"^(${value})$"]${keywordFilter}${bbox};`).join('\n')
    const query = `[out:json][timeout:25][maxsize:67108864];(${clauses});out center 80;`
    const response = await fetchOverpassWithFallback(query)
    if (!response || !response.ok) throw overpassFailure(response?.status)
    const payload: unknown = await response.json().catch(() => null)
    const elements = record(payload).elements
    if (!Array.isArray(elements)) throw new AppError('A fonte de estabelecimentos retornou uma resposta inválida.', 503, 'OVERPASS_INVALID_RESPONSE')
    const keyword = (input.keyword || '').trim().toLocaleLowerCase('pt-BR')
    const places = deduplicatePlaces(elements.map((element) => parsePlace(record(element), geo)).filter((place): place is PlaceData => Boolean(place))
      .filter((place) => !keyword || `${place.name} ${place.category || ''}`.toLocaleLowerCase('pt-BR').includes(keyword)))
    if (overpassCache.size > 500) overpassCache.delete(overpassCache.keys().next().value as string)
    overpassCache.set(cacheKey, { at: Date.now(), items: places })
    return places
  })
  inFlight.set(cacheKey, task)
  overpassQueue = task.then(() => undefined, () => undefined)
  try { return await task } finally { inFlight.delete(cacheKey) }
}

export async function searchProspects(input: ProspectingSearchInput, userId: string) {
  const staleBefore = new Date(Date.now() - 3 * 60_000)
  const stale = await prisma.prospectingSearch.updateMany({ where: { runningUserId: userId, createdAt: { lt: staleBefore } }, data: { runningUserId: null, status: ProspectingSearchStatus.FAILED, completedAt: new Date() } })
  if (stale.count) logger.warn({ operation: 'prospecting.recover_stale', userId, count: stale.count }, 'Pesquisa interrompida anterior liberada')
  let search
  try {
    search = await prisma.prospectingSearch.create({ data: { userId, runningUserId: userId, city: input.city, state: input.state, segment: input.segment, keyword: input.keyword || null } })
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') throw new AppError('Você já tem uma pesquisa em andamento. Aguarde a conclusão.', 409, 'SEARCH_IN_PROGRESS')
    throw error
  }
  try {
    const geo = await geocode(input.city, input.state)
    const places = await overpassSearch(input, geo)
    await prisma.$transaction(async (tx) => {
      const result = []
      for (const [position, place] of places.entries()) {
        const business = await tx.prospectingBusiness.upsert({
          where: { osmId: place.osmId },
          create: { ...place, socialLinks: place.socialLinks as Prisma.InputJsonValue },
          update: { ...place, socialLinks: place.socialLinks as Prisma.InputJsonValue },
        })
        await tx.prospectingSearchItem.create({ data: { searchId: search.id, businessId: business.id, position } })
        result.push(business.id)
      }
      await tx.prospectingSearch.update({ where: { id: search.id }, data: { status: ProspectingSearchStatus.COMPLETED, runningUserId: null, resultCount: result.length, completedAt: new Date() } })
    })
    const items = await prisma.prospectingSearchItem.findMany({ where: { searchId: search.id }, orderBy: { position: 'asc' }, include: { business: { include: { lead: true } } } }).then((rows) => rows.map((row) => row.business))
    logger.info({ operation: 'prospecting.search', searchId: search.id, userId, resultCount: items.length, segment: input.segment }, 'Pesquisa de prospecção concluída')
    const summary = { total: items.length, withPhone: items.filter((item) => item.phone).length, withWebsite: items.filter((item) => item.website).length, withCnpj: items.filter((item) => item.cnpj).length }
    return { searchId: search.id, items, summary, limits: PROSPECTING_LIMITS, attribution: '© OpenStreetMap contributors · ODbL' }
  } catch (error) {
    await prisma.prospectingSearch.update({ where: { id: search.id }, data: { status: ProspectingSearchStatus.FAILED, runningUserId: null, completedAt: new Date() } }).catch(() => undefined)
    throw error
  }
}

export async function getProspectingUsage(userId: string) {
  const since = new Date(); since.setHours(0, 0, 0, 0)
  const usage = await prisma.prospectingSearch.aggregate({ where: { userId, createdAt: { gte: since } }, _count: { _all: true }, _sum: { resultCount: true, enrichmentCount: true } })
  return { date: since.toISOString().slice(0, 10), searches: usage._count._all, businessesReturned: usage._sum.resultCount || 0, enrichments: usage._sum.enrichmentCount || 0, limits: { resultsPerSearch: 20, enrichmentsPerSearch: 5 } }
}

function cnpjSummary(payload: unknown) {
  const root = record(payload); const establishment = record(root.estabelecimento)
  const activity = record(establishment.atividade_principal); const porte = record(root.porte)
  const secondary = Array.isArray(establishment.atividades_secundarias) ? establishment.atividades_secundarias : []
  return {
    razaoSocial: asText(root.razao_social), nomeFantasia: asText(establishment.nome_fantasia), cnpj: asText(establishment.cnpj),
    situacaoCadastral: asText(establishment.situacao_cadastral), cnaePrincipal: { codigo: asText(activity.id), descricao: asText(activity.descricao) },
    cnaesSecundarios: secondary.map((item) => record(item)).map((item) => ({ codigo: asText(item.id), descricao: asText(item.descricao) })),
    porte: { codigo: asText(porte.id), descricao: asText(porte.descricao) },
    enderecoCadastral: {
      logradouro: [asText(establishment.tipo_logradouro), asText(establishment.logradouro)].filter(Boolean).join(' ') || null,
      numero: asText(establishment.numero), complemento: asText(establishment.complemento), bairro: asText(establishment.bairro),
      cep: asText(establishment.cep), cidade: asText(record(establishment.cidade).nome), estado: asText(record(establishment.estado).sigla),
    },
    source: 'openCNPJ', queriedAt: new Date().toISOString(),
  }
}

export async function enrichProspect(searchId: string, businessId: string, userId: string, suppliedCnpj?: string) {
  const association = await prisma.prospectingSearchItem.findFirst({ where: { searchId, businessId, search: { userId, status: ProspectingSearchStatus.COMPLETED } }, include: { business: true, search: true } })
  if (!association) throw new AppError('Estabelecimento não encontrado nesta pesquisa.', 404, 'PROSPECT_NOT_FOUND')
  const rawCnpj = suppliedCnpj || association.business.cnpj
  if (!rawCnpj) throw new AppError('Informe o CNPJ confirmado para consultar. O sistema não estima CNPJs.', 400, 'CNPJ_REQUIRED')
  const cnpj = validateCnpj(rawCnpj)
  if (association.business.cnpj && association.business.cnpj !== cnpj) throw new AppError('O CNPJ informado difere do CNPJ identificado na fonte. Confira antes de associar.', 409, 'CNPJ_MISMATCH')
  if (association.business.cnpjData) return { item: association.business, enrichment: association.business.cnpjData, cached: true }
  if (!canEnrichSearch(association.search.enrichmentCount)) throw new AppError('Esta pesquisa atingiu o limite de 5 consultas de CNPJ.', 429, 'ENRICHMENT_LIMIT_REACHED')

  const claimed = await prisma.prospectingSearch.updateMany({ where: { id: searchId, userId, status: ProspectingSearchStatus.COMPLETED, enrichmentCount: { lt: PROSPECTING_LIMITS.enrichmentsPerSearch } }, data: { enrichmentCount: { increment: 1 } } })
  if (!claimed.count) throw new AppError('Esta pesquisa atingiu o limite de 5 consultas de CNPJ.', 429, 'ENRICHMENT_LIMIT_REACHED')
  const controller = new AbortController(); const timer = setTimeout(() => controller.abort(), 10_000)
  try {
    const response = await fetch(`https://api.opencnpj.com.br/cnpj/${encodeURIComponent(cnpj)}`, { headers: { Accept: 'application/json' }, signal: controller.signal })
    if (!response.ok) throw openCnpjFailure(response.status) || new AppError('Resposta inesperada do openCNPJ.', 503, 'OPENCNPJ_UNAVAILABLE')
    const data = cnpjSummary(await response.json())
    const item = await prisma.prospectingBusiness.update({ where: { id: businessId }, data: { cnpj, cnpjData: data as Prisma.InputJsonValue, cnpjSource: 'openCNPJ', enrichedAt: new Date() } })
    logger.info({ operation: 'prospecting.enrich', searchId, businessId, status: 200 }, 'Estabelecimento enriquecido pelo openCNPJ')
    return { item, enrichment: data, cached: false }
  } catch (error) {
    logger.warn({ operation: 'prospecting.enrich', searchId, businessId, errorCode: error instanceof AppError ? error.code : 'UPSTREAM_ERROR' }, 'Consulta openCNPJ não concluída')
    if (error instanceof AppError) throw error
    throw new AppError('Não foi possível consultar o openCNPJ agora. Os resultados da pesquisa permanecem disponíveis.', 503, 'OPENCNPJ_UNAVAILABLE')
  } finally { clearTimeout(timer) }
}

export async function importProspectAsLead(searchId: string, businessId: string, userId: string, notes?: string | null) {
  const association = await prisma.prospectingSearchItem.findFirst({ where: { searchId, businessId, search: { userId, status: ProspectingSearchStatus.COMPLETED } }, include: { business: true } })
  if (!association) throw new AppError('Estabelecimento não encontrado nesta pesquisa.', 404, 'PROSPECT_NOT_FOUND')
  const place = association.business
  const existing = await prisma.lead.findFirst({ where: { OR: [{ prospectingBusinessId: businessId }, ...(place.cnpj ? [{ cnpj: place.cnpj }] : []), ...(place.email ? [{ email: { equals: place.email, mode: 'insensitive' as const } }] : []), ...(place.phone ? [{ phone: place.phone }] : [])] } })
  if (existing) {
    if (existing.prospectingBusinessId === businessId) return { item: existing, alreadyAdded: true }
    throw new AppError('Já existe um lead com o telefone, e-mail ou CNPJ deste estabelecimento.', 409, 'DUPLICATE_LEAD')
  }
  const lead = await prisma.$transaction(async (tx) => {
    const created = await tx.lead.create({ data: {
      name: place.name.slice(0, 160), company: place.name, email: place.email, phone: place.phone?.slice(0, 40) ?? null, segment: place.category,
      source: 'OpenStreetMap', notes: notes || null, createdById: userId, cnpj: place.cnpj, prospectingBusinessId: businessId,
    } })
    await tx.leadHistory.create({ data: { leadId: created.id, actorId: userId, action: 'LEAD_IMPORTED_FROM_OSM', nextValue: JSON.stringify({ osmId: place.osmId, source: 'OpenStreetMap' }), note: notes || 'Importado da prospecção OpenStreetMap' } })
    return created
  })
  logger.info({ operation: 'prospecting.import_lead', userId, businessId, leadId: lead.id }, 'Estabelecimento importado como lead')
  return { item: lead, alreadyAdded: false }
}
