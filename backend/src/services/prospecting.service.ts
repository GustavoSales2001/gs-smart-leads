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

/** Normalize a number for storage/display. WhatsApp is only identified by its explicit OSM tags. */
export function normalizeContactNumber(value: string | null): string | null {
  if (!value) return null
  let candidate = value.trim()
  const whatsappUrl = candidate.match(/(?:wa\.me\/|phone=)(\+?[\d().\s-]+)/i)
  if (whatsappUrl) candidate = whatsappUrl[1] ?? ''
  else candidate = candidate.split(/[;,]/, 1)[0] ?? ''
  candidate = candidate.replace(/\b(?:ext\.?|ramal|x)\s*\d+.*$/i, '')
  let digits = candidate.replace(/\D/g, '')
  const explicitlyInternational = candidate.trim().startsWith('+') || digits.startsWith('00')
  if (digits.startsWith('00')) digits = digits.slice(2)
  if (digits.length === 10 || digits.length === 11) digits = `55${digits}`
  if (digits.startsWith('55')) {
    if (digits.length !== 12 && digits.length !== 13) return null
    const areaCode = digits.slice(2, 4)
    const subscriber = digits.slice(4)
    const formatted = subscriber.length === 9
      ? `${subscriber.slice(0, 5)}-${subscriber.slice(5)}`
      : `${subscriber.slice(0, 4)}-${subscriber.slice(4)}`
    return `+55 (${areaCode}) ${formatted}`
  }
  return explicitlyInternational && digits.length >= 8 && digits.length <= 15 ? `+${digits}` : null
}

function taggedContactNumber(tags: Record<string, unknown>, ...keys: string[]): string | null {
  for (const key of keys) {
    const normalized = normalizeContactNumber(asText(tags[key]))
    if (normalized) return normalized
  }
  return null
}

export function identifyWhatsApp<T extends { whatsapp: string | null }>(item: T): T & { hasWhatsApp: boolean } {
  return { ...item, hasWhatsApp: Boolean(item.whatsapp) }
}

const segmentTags: Record<ProspectingSearchInput['segment'], Array<[string, string]>> = {
  restaurants: [['amenity', 'restaurant|fast_food|cafe|food_court|bar|pub']],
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
const geocodeInFlight = new Map<string, Promise<Geo>>()
const inFlight = new Map<string, Promise<PlaceData[]>>()
let nominatimNextAt = 0
let nominatimQueue: Promise<void> = Promise.resolve()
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

type GeocodeOptions = { requestId?: string; request?: typeof fetch }
type GeocodeAttempt = { geo?: Geo; empty?: boolean; rateLimited?: boolean; failed?: boolean }

async function waitForNominatimSlot(): Promise<void> {
  const previous = nominatimQueue
  let release!: () => void
  nominatimQueue = new Promise<void>((resolve) => { release = resolve })
  await previous
  const wait = Math.max(0, nominatimNextAt - Date.now())
  if (wait) await new Promise((resolve) => setTimeout(resolve, wait))
  nominatimNextAt = Date.now() + 1_100
  release()
}

function geocodeResult(first: Record<string, unknown>, city: string, state: string, provider: 'nominatim' | 'photon'): Geo | null {
  let lat: number
  let lon: number
  let box: number[]
  let address: Record<string, unknown>
  if (provider === 'nominatim') {
    box = Array.isArray(first.boundingbox) ? first.boundingbox.map(Number) : []
    lat = Number(first.lat); lon = Number(first.lon); address = record(first.address)
  } else {
    const geometry = record(first.geometry)
    const coordinates = Array.isArray(geometry.coordinates) ? geometry.coordinates.map(Number) : []
    lon = Number(coordinates[0]); lat = Number(coordinates[1])
    const properties = record(first.properties)
    const extent = Array.isArray(properties.extent) ? properties.extent.map(Number) : []
    box = extent.length === 4 ? [Number(extent[1]), Number(extent[3]), Number(extent[0]), Number(extent[2])] : []
    address = properties
    const country = asText(properties.country)
    if (country && !/^(br|brasil|brazil)$/i.test(country)) return null
  }
  if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lon) || lon < -180 || lon > 180) return null
  if (box.length !== 4 || box.some((item) => !Number.isFinite(item)) || Number(box[0]) > Number(box[1]) || Number(box[2]) > Number(box[3])) {
    // Photon sometimes returns a city point without an administrative extent; use a small search window around it.
    box = [Math.max(-90, lat - 0.05), Math.min(90, lat + 0.05), Math.max(-180, lon - 0.05), Math.min(180, lon + 0.05)]
  }
  return {
    south: Number(box[0]), north: Number(box[1]), west: Number(box[2]), east: Number(box[3]),
    city: asText(address.city) || asText(address.name) || asText(address.town) || asText(address.municipality) || city,
    state: asText(address.state) || state,
  }
}

async function geocodeUncached(city: string, state: string, options: GeocodeOptions): Promise<Geo> {
  const request = options.request ?? fetch
  const requestId = options.requestId
  const query = `${city}, ${state}, Brasil`
  const requestNominatim = async (): Promise<GeocodeAttempt> => {
    await waitForNominatimSlot()
    const url = new URL(env.NOMINATIM_API_URL)
    url.search = new URLSearchParams({ q: query, format: 'jsonv2', limit: '1', countrycodes: 'br', addressdetails: '1' }).toString()
    const startedAt = Date.now()
    let response: Response
    try {
      response = await request(url, { headers: { 'User-Agent': env.PROSPECTING_USER_AGENT, 'Referer': 'https://gs-smart-leads-production.up.railway.app' }, signal: AbortSignal.timeout(10_000) })
    } catch (error) {
      logger.warn({ event: 'geocoding_attempt_failed', stage: 'geocoding', service: 'nominatim', durationMs: Date.now() - startedAt, requestId, ...describeExternalError(error) }, 'Falha de rede no geocodificador Nominatim')
      return { failed: true }
    }
    if (response.status === 429) {
      logger.warn({ event: 'geocoding_rate_limited', stage: 'geocoding', service: 'nominatim', httpStatus: 429, durationMs: Date.now() - startedAt, requestId }, 'Nominatim limitou as consultas de geocodificação')
      return { rateLimited: true }
    }
    if (!response.ok) {
      logger.warn({ event: 'geocoding_attempt_failed', stage: 'geocoding', service: 'nominatim', httpStatus: response.status, durationMs: Date.now() - startedAt, requestId }, 'Nominatim respondeu com erro')
      return { failed: response.status >= 500 }
    }
    let results: unknown
    try { results = await response.json() } catch (error) {
      logger.warn({ event: 'geocoding_attempt_failed', stage: 'geocoding', service: 'nominatim', httpStatus: response.status, durationMs: Date.now() - startedAt, requestId, ...describeExternalError(error) }, 'Nominatim retornou JSON inválido')
      return { failed: true }
    }
    if (Array.isArray(results) && results.length === 0) return { empty: true }
    const geo = geocodeResult(record(Array.isArray(results) ? results[0] : null), city, state, 'nominatim')
    if (!geo) {
      logger.warn({ event: 'geocoding_attempt_failed', stage: 'geocoding', service: 'nominatim', httpStatus: response.status, durationMs: Date.now() - startedAt, requestId, errorName: 'InvalidGeocodingResult', errorMessage: 'Resposta sem coordenadas/limites válidos' }, 'Nominatim retornou resultado inválido')
      return { failed: true }
    }
    logger.info({ event: 'geocoding_succeeded', stage: 'geocoding', service: 'nominatim', httpStatus: response.status, durationMs: Date.now() - startedAt, requestId }, 'Geocodificação concluída')
    return { geo }
  }

  const nominatim = await requestNominatim()
  if (nominatim.geo) return nominatim.geo
  if (nominatim.empty) throw new AppError('Cidade e estado não encontrados. Confira os dados informados.', 404, 'LOCATION_NOT_FOUND')
  if (nominatim.rateLimited) throw new AppError('O serviço de localização limitou as consultas. Aguarde e tente novamente.', 503, 'GEOCODING_RATE_LIMITED')

  const photonStartedAt = Date.now()
  let photonResponse: Response
  try {
    const url = new URL(env.PHOTON_API_URL)
    url.search = new URLSearchParams({ q: query, limit: '1', lang: 'en' }).toString()
    photonResponse = await request(url, { headers: { 'User-Agent': env.PROSPECTING_USER_AGENT, Accept: 'application/geo+json, application/json' }, signal: AbortSignal.timeout(8_000) })
  } catch (error) {
    logger.error({ event: 'geocoding_attempt_failed', stage: 'geocoding', service: 'photon', durationMs: Date.now() - photonStartedAt, requestId, ...describeExternalError(error) }, 'Falha de rede no geocodificador Photon')
    throw new AppError('Os serviços de localização estão temporariamente indisponíveis. Tente novamente.', 503, 'GEOCODING_UNAVAILABLE')
  }
  if (photonResponse.status === 429) {
    logger.warn({ event: 'geocoding_rate_limited', stage: 'geocoding', service: 'photon', httpStatus: 429, durationMs: Date.now() - photonStartedAt, requestId }, 'Photon limitou as consultas de geocodificação')
    throw new AppError('O serviço de localização limitou as consultas. Aguarde e tente novamente.', 503, 'GEOCODING_RATE_LIMITED')
  }
  if (!photonResponse.ok) {
    logger.error({ event: 'geocoding_attempt_failed', stage: 'geocoding', service: 'photon', httpStatus: photonResponse.status, durationMs: Date.now() - photonStartedAt, requestId }, 'Photon respondeu com erro')
    throw new AppError('Os serviços de localização estão temporariamente indisponíveis. Tente novamente.', 503, 'GEOCODING_UNAVAILABLE')
  }
  let photonPayload: unknown
  try { photonPayload = await photonResponse.json() } catch (error) {
    logger.error({ event: 'geocoding_attempt_failed', stage: 'geocoding', service: 'photon', httpStatus: photonResponse.status, durationMs: Date.now() - photonStartedAt, requestId, ...describeExternalError(error) }, 'Photon retornou JSON inválido')
    throw new AppError('Os serviços de localização estão temporariamente indisponíveis. Tente novamente.', 503, 'GEOCODING_UNAVAILABLE')
  }
  const features = record(photonPayload).features
  if (Array.isArray(features) && features.length === 0) throw new AppError('Cidade e estado não encontrados. Confira os dados informados.', 404, 'LOCATION_NOT_FOUND')
  const feature = record(Array.isArray(features) ? features[0] : null)
  const geo = geocodeResult(feature, city, state, 'photon')
  if (!geo) {
    logger.error({ event: 'geocoding_attempt_failed', stage: 'geocoding', service: 'photon', httpStatus: photonResponse.status, durationMs: Date.now() - photonStartedAt, requestId, errorName: 'InvalidGeocodingResult', errorMessage: 'Resposta sem coordenadas válidas' }, 'Photon retornou resultado inválido')
    throw new AppError('Os serviços de localização retornaram uma resposta inválida. Tente novamente.', 503, 'GEOCODING_INVALID_RESPONSE')
  }
  logger.info({ event: 'geocoding_succeeded', stage: 'geocoding', service: 'photon', httpStatus: photonResponse.status, durationMs: Date.now() - photonStartedAt, requestId }, 'Geocodificação concluída pelo fallback')
  return geo
}

export async function geocodeLocation(city: string, state: string, options: GeocodeOptions = {}): Promise<Geo> {
  const cacheKey = `${city.trim().toLowerCase()}|${state.trim().toLowerCase()}`
  const cached = geocodeCache.get(cacheKey)
  if (cached && Date.now() - cached.at < 24 * 60 * 60_000) return cached.geo
  const existing = geocodeInFlight.get(cacheKey)
  if (existing) return existing
  const task = geocodeUncached(city, state, options).then((geo) => {
    if (geocodeCache.size > 500) geocodeCache.delete(geocodeCache.keys().next().value as string)
    geocodeCache.set(cacheKey, { at: Date.now(), geo })
    return geo
  })
  geocodeInFlight.set(cacheKey, task)
  try { return await task } finally { geocodeInFlight.delete(cacheKey) }
}

function tagValue(tags: Record<string, unknown>, ...keys: string[]): string | null {
  for (const key of keys) { const value = asText(tags[key]); if (value) return value }
  return null
}

function parsePlace(item: Record<string, unknown>, geo: Geo): PlaceData | null {
  const tags = record(item.tags)
  const name = tagValue(tags, 'name', 'brand')
  const type = asText(item.type)
  const rawId = item.id
  const id = typeof rawId === 'number' && Number.isSafeInteger(rawId) && rawId > 0 ? String(rawId) : asText(rawId)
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
    phone: taggedContactNumber(tags, 'contact:phone', 'phone', 'contact:mobile', 'mobile'),
    whatsapp: taggedContactNumber(tags, 'contact:whatsapp', 'whatsapp'),
    website: tagValue(tags, 'contact:website', 'website'), email: tagValue(tags, 'contact:email', 'email'),
    socialLinks, cnpj,
  }
}

function normalizeKey(value: string | null): string { return (value || '').toLocaleLowerCase('pt-BR').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\W/g, '') }
type DeduplicationResult = { items: PlaceData[]; duplicateOsmIds: number; duplicateIdentities: number; overLimit: number }
function deduplicatePlacesWithStats(items: PlaceData[]): DeduplicationResult {
  const osmIds = new Set<string>()
  const identities = new Set<string>()
  let duplicateOsmIds = 0
  let duplicateIdentities = 0
  const unique = items.filter((item) => {
    if (osmIds.has(item.osmId)) { duplicateOsmIds += 1; return false }
    osmIds.add(item.osmId)
    const identity = item.whatsapp ? `whatsapp:${normalizeKey(item.whatsapp)}`
      : item.phone ? `phone:${normalizeKey(item.phone)}`
      : item.email ? `email:${normalizeKey(item.email)}`
        : item.address ? `name-address:${normalizeKey(item.name)}:${normalizeKey(item.address)}` : ''
    if (identity && identities.has(identity)) { duplicateIdentities += 1; return false }
    if (identity) identities.add(identity)
    return true
  })
  return {
    items: unique.slice(0, PROSPECTING_LIMITS.results), duplicateOsmIds, duplicateIdentities,
    overLimit: Math.max(0, unique.length - PROSPECTING_LIMITS.results),
  }
}
export function deduplicatePlaces(items: PlaceData[]): PlaceData[] {
  return deduplicatePlacesWithStats(items).items
}

function matchesSegment(item: Record<string, unknown>, segment: ProspectingSearchInput['segment']): boolean {
  const tags = record(item.tags)
  return segmentTags[segment].some(([key, expression]) => {
    const value = asText(tags[key])
    if (!value) return false
    try { return new RegExp(`^(?:${expression})$`, 'i').test(value) } catch { return false }
  })
}

function normalizationDropReason(item: Record<string, unknown>): 'missing_name' | 'invalid_type' | 'invalid_osm_id' | 'missing_category' {
  const tags = record(item.tags)
  if (!tagValue(tags, 'name', 'brand')) return 'missing_name'
  if (!asText(item.type)) return 'invalid_type'
  const id = item.id
  if (!(typeof id === 'number' && Number.isSafeInteger(id) && id > 0) && !asText(id)) return 'invalid_osm_id'
  if (!['amenity', 'shop', 'office', 'healthcare', 'leisure'].some((key) => asText(tags[key]))) return 'missing_category'
  return 'missing_name'
}

export function normalizeOverpassElements(elements: unknown[], input: Pick<ProspectingSearchInput, 'segment' | 'keyword'>, geo: Geo) {
  const received = elements.length
  const objects = elements.map(record)
  const normalized: Array<{ source: Record<string, unknown>; place: PlaceData }> = []
  const dropReasons = { missing_name: 0, invalid_type: 0, invalid_osm_id: 0, missing_category: 0 }
  for (const item of objects) {
    const place = parsePlace(item, geo)
    if (place) normalized.push({ source: item, place })
    else dropReasons[normalizationDropReason(item)] += 1
  }
  const classified = normalized.filter(({ source }) => matchesSegment(source, input.segment))
  const keyword = (input.keyword || '').trim().toLocaleLowerCase('pt-BR')
  const keywordMatched = classified.map(({ place }) => place).filter((place) => !keyword || `${place.name} ${place.category || ''}`.toLocaleLowerCase('pt-BR').includes(keyword))
  const withWhatsApp = keywordMatched.filter((place) => Boolean(place.whatsapp))
  const deduplicated = deduplicatePlacesWithStats(withWhatsApp)
  return {
    items: deduplicated.items,
    metrics: {
      elementsReceived: received,
      normalized: normalized.length,
      classifiedForSegment: classified.length,
      droppedNotInSegment: normalized.length - classified.length,
      droppedDuringNormalization: received - normalized.length,
      dropReasons,
      droppedByKeyword: classified.length - keywordMatched.length,
      identifiedWhatsApp: withWhatsApp.length,
      droppedWithoutWhatsApp: keywordMatched.length - withWhatsApp.length,
      removedDuplicateOsmId: deduplicated.duplicateOsmIds,
      removedDuplicateIdentity: deduplicated.duplicateIdentities,
      droppedByLimit: deduplicated.overLimit,
      final: deduplicated.items.length,
    },
  }
}

function sanitizeExternalMessage(message: string): string {
  return message
    .replace(/https?:\/\/[^\s'"`)]+/gi, '[UPSTREAM_URL]')
    .replace(/postgres(?:ql)?:\/\/[^\s'"`]+/gi, '[DATABASE_URL]')
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[EMAIL]')
    .replace(/\b(?:\+?\d[\d\s().-]{7,}\d)\b/g, '[PHONE]')
    .replace(/\b(password|senha|token|authorization|api[_-]?key)\s*[:=]\s*("[^"]*"|'[^']*'|[^\s,;]+)/gi, '$1=[REDACTED]')
    .replace(/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, '[TOKEN]')
    .slice(0, 240)
}

export function describeExternalError(error: unknown) {
  const outer = error instanceof Error ? error : new Error('Unknown upstream error')
  const cause = record(outer.cause)
  const causeName = cause instanceof Error ? cause.name : asText(cause.name)
  const causeMessage = cause instanceof Error ? cause.message : asText(cause.message)
  return {
    errorName: outer.name.slice(0, 80),
    errorMessage: sanitizeExternalMessage(outer.message),
    ...(causeName ? { causeName: causeName.slice(0, 80) } : {}),
    ...(typeof cause.code === 'string' ? { causeCode: cause.code.slice(0, 80) } : {}),
    ...(causeMessage ? { causeMessage: sanitizeExternalMessage(causeMessage) } : {}),
  }
}

export async function fetchOverpassWithFallback(query: string, request: typeof fetch = fetch, requestId?: string): Promise<Response | null> {
  type Attempt = { response: Response | null; error?: unknown }
  const requestEndpoint = async (url: string, timeoutMs: number): Promise<Attempt> => {
    try {
      const response = await request(url, {
        method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': env.PROSPECTING_USER_AGENT },
        body: new URLSearchParams({ data: query }), signal: AbortSignal.timeout(timeoutMs),
      })
      return { response }
    } catch (error) {
      return { response: null, error }
    }
  }

  const startedAt = Date.now()
  const primary = await requestEndpoint(env.OVERPASS_API_URL, 30_000)
  const shouldFailOver = primary.error !== undefined || Boolean(primary.response && primary.response.status >= 500 && primary.response.status !== 429)
  if (!shouldFailOver) {
    logger.info({ event: 'overpass_response_received', stage: 'overpass', provider: 'overpass_primary', httpStatus: primary.response?.status, durationMs: Date.now() - startedAt, requestId }, 'Resposta recebida do Overpass')
    return primary.response
  }

  logger.warn({
    event: 'overpass_failover',
    stage: 'overpass',
    provider: 'overpass_primary',
    ...(primary.response ? { primaryStatus: primary.response.status } : {}),
    ...(primary.error !== undefined ? { primaryError: describeExternalError(primary.error) } : {}),
    durationMs: Date.now() - startedAt,
    requestId,
  }, 'Endpoint Overpass primário falhou; tentando o regional')

  const fallback = await requestEndpoint(env.OVERPASS_FALLBACK_API_URL, 15_000)
  logger.info({
    event: 'overpass_response_received', stage: 'overpass', provider: 'overpass_fallback',
    httpStatus: fallback.response?.status, durationMs: Date.now() - startedAt, requestId,
    ...(fallback.error !== undefined ? { error: describeExternalError(fallback.error) } : {}),
  }, fallback.response?.ok ? 'Resposta recebida do Overpass regional' : 'Overpass regional não retornou sucesso')
  if (fallback.error !== undefined || (fallback.response && !fallback.response.ok)) {
    logger.error({
      event: 'overpass_sources_failed',
      stage: 'overpass',
      requestId,
      ...(primary.response ? { primaryStatus: primary.response.status } : {}),
      ...(primary.error !== undefined ? { primaryError: describeExternalError(primary.error) } : {}),
      ...(fallback.response ? { fallbackStatus: fallback.response.status } : {}),
      ...(fallback.error !== undefined ? { fallbackError: describeExternalError(fallback.error) } : {}),
    }, 'Endpoints Overpass primário e regional falharam')
  }
  return fallback.response
}

export async function executeOverpassSearch(
  input: ProspectingSearchInput,
  geo: Geo,
  options: { requestId?: string; request?: typeof fetch } = {},
) {
  const startedAt = Date.now()
  const bbox = `(${geo.south},${geo.west},${geo.north},${geo.east})`
  const keywordPattern = (input.keyword || '').trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/"/g, '\\"')
  const keywordFilter = keywordPattern ? `["name"~".*${keywordPattern}.*",i]` : ''
  const clauses = segmentTags[input.segment].flatMap(([key, value]) => ['contact:whatsapp', 'whatsapp'].map((whatsappKey) => `nwr["${key}"~"^(${value})$"]["${whatsappKey}"]${keywordFilter}${bbox};`)).join('\n')
  const query = `[out:json][timeout:25][maxsize:67108864];(${clauses});out center 80;`
  const response = await fetchOverpassWithFallback(query, options.request ?? fetch, options.requestId)
  if (!response || !response.ok) throw overpassFailure(response?.status)
  const payload: unknown = await response.json().catch(() => null)
  const elements = record(payload).elements
  if (!Array.isArray(elements)) {
    logger.error({ event: 'prospecting_invalid_overpass_payload', stage: 'overpass', provider: 'overpass', httpStatus: response.status, durationMs: Date.now() - startedAt, requestId: options.requestId, elementsReceived: 0 }, 'Resposta Overpass sem uma lista de elementos')
    throw new AppError('A fonte de estabelecimentos retornou uma resposta inválida.', 503, 'OVERPASS_INVALID_RESPONSE')
  }
  const processed = normalizeOverpassElements(elements, input, geo)
  logger.info({
    event: 'prospecting_results_processed', stage: 'overpass', provider: 'overpass', httpStatus: response.status,
    durationMs: Date.now() - startedAt, requestId: options.requestId, ...processed.metrics,
  }, 'Elementos Overpass normalizados e filtrados')
  return processed
}

async function overpassSearch(input: ProspectingSearchInput, geo: Geo, requestId?: string): Promise<PlaceData[]> {
  const cacheKey = `whatsapp-v1|${input.city.toLowerCase()}|${input.state.toLowerCase()}|${input.segment}|${(input.keyword || '').toLowerCase()}`
  const cached = overpassCache.get(cacheKey)
  if (cached && Date.now() - cached.at < 15 * 60_000) {
    logger.info({ event: 'prospecting_results_processed', stage: 'overpass', provider: 'cache', httpStatus: null, durationMs: 0, requestId, elementsReceived: 0, normalized: cached.items.length, classifiedForSegment: cached.items.length, droppedNotInSegment: 0, droppedDuringNormalization: 0, droppedByKeyword: 0, identifiedWhatsApp: cached.items.filter((item) => item.whatsapp).length, droppedWithoutWhatsApp: 0, removedDuplicateOsmId: 0, removedDuplicateIdentity: 0, droppedByLimit: 0, final: cached.items.length, cached: true }, 'Resultados de prospecção recuperados do cache')
    return cached.items
  }
  const existing = inFlight.get(cacheKey)
  if (existing) return existing
  const task = overpassQueue.then(async () => {
    const processed = await executeOverpassSearch(input, geo, requestId ? { requestId } : {})
    const places = processed.items
    if (overpassCache.size > 500) overpassCache.delete(overpassCache.keys().next().value as string)
    overpassCache.set(cacheKey, { at: Date.now(), items: places })
    return places
  })
  inFlight.set(cacheKey, task)
  overpassQueue = task.then(() => undefined, () => undefined)
  try { return await task } finally { inFlight.delete(cacheKey) }
}

export async function locateAndSearch(
  input: ProspectingSearchInput,
  requestId: string | undefined,
  geocoder: typeof geocodeLocation = geocodeLocation,
  search: typeof overpassSearch = overpassSearch,
): Promise<PlaceData[]> {
  const geo = await geocoder(input.city, input.state, requestId ? { requestId } : {})
  return search(input, geo, requestId)
}

export async function searchProspects(input: ProspectingSearchInput, userId: string, requestId?: string) {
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
    const places = await locateAndSearch(input, requestId)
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
    const results = items.map(identifyWhatsApp)
    const summary = { total: results.length, withWhatsApp: results.filter((item) => item.hasWhatsApp).length, withPhone: results.filter((item) => item.phone).length, withWebsite: results.filter((item) => item.website).length, withCnpj: results.filter((item) => item.cnpj).length }
    return { searchId: search.id, items: results, summary, limits: PROSPECTING_LIMITS, attribution: '© OpenStreetMap contributors · ODbL' }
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
  if (association.business.cnpjData) return { item: identifyWhatsApp(association.business), enrichment: association.business.cnpjData, cached: true }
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
    return { item: identifyWhatsApp(item), enrichment: data, cached: false }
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
