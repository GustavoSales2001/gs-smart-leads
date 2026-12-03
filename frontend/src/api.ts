const API_URL = (import.meta.env.VITE_API_URL || 'https://gs-smart-leads-production.up.railway.app').replace(/\/$/, '')
const TOKEN_KEY = 'gs-smart-leads-token'

export type ApiLead = { id: string; name: string; company: string | null; email: string | null; phone: string | null; segment: string | null; status: 'NEW' | 'CONTACTED' | 'INTERESTED' | 'PROPOSAL_SENT' | 'CONVERTED' | 'LOST'; estimatedValue: string | number | null; notes?: string | null }
export type ApiMessage = { id: string; body: string; direction: 'INBOUND' | 'OUTBOUND'; status: string; createdAt: string }
export type ApiConversation = { id: string; leadId: string | null; status: string; channel: string; subject: string | null; lead: ApiLead | null; messages?: ApiMessage[]; _count?: { messages: number }; lastMessageAt: string | null }
export type ApiCampaign = { id: string; name: string; messageTemplate: string; status: string; scheduledAt: string | null }
export type ApiProspect = {
  id: string; osmId: string; osmUrl: string; name: string; category: string | null; hasWhatsApp: boolean; address: string | null
  neighborhood: string | null; city: string | null; state: string | null; postalCode: string | null
  latitude: number | null; longitude: number | null; phone: string | null; whatsapp: string | null
  website: string | null; email: string | null; socialLinks: Record<string, string> | null; cnpj: string | null
  cnpjData: Record<string, unknown> | null; cnpjSource: string | null; enrichedAt: string | null
  lead: ApiLead | null
}
export type ApiProspectingUsage = { date: string; searches: number; businessesReturned: number; enrichments: number; limits: { resultsPerSearch: number; enrichmentsPerSearch: number } }
type List<T> = { items: T[]; pagination: { total: number; page: number; limit: number } }
async function listAll<T>(path: string): Promise<List<T>> {
  const first = await request<List<T>>(`${path}?page=1&limit=100`)
  const pages = await Promise.all(Array.from({ length: Math.max(0, Math.ceil(first.pagination.total / first.pagination.limit) - 1) }, (_, index) => request<List<T>>(`${path}?page=${index + 2}&limit=100`)))
  return { ...first, items: [ ...first.items, ...pages.flatMap((page) => page.items) ] }
}

export function getToken() { return localStorage.getItem(TOKEN_KEY) }
export function saveToken(token: string) { localStorage.setItem(TOKEN_KEY, token) }
export function clearToken() { localStorage.removeItem(TOKEN_KEY) }

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers)
  headers.set('Accept', 'application/json')
  if (init.body) headers.set('Content-Type', 'application/json')
  const token = getToken()
  if (token) headers.set('Authorization', `Bearer ${token}`)
  let response: Response
  try { response = await fetch(`${API_URL}/api${path}`, { ...init, headers }) }
  catch { throw new Error('Não foi possível conectar à API. Verifique VITE_API_URL e a disponibilidade do Railway.') }
  if (response.status === 204) return undefined as T
  const payload = await response.json().catch(() => ({}))
  if (!response.ok) {
    if (response.status === 401) clearToken()
    const apiError = payload?.error as { code?: string; message?: string; details?: { path?: string; message: string }[] } | undefined
    if (response.status === 400 && apiError?.details?.length) {
      throw new Error(`Confira os dados informados: ${apiError.details.map((item) => item.message).join(' ')}`)
    }
    if (response.status >= 500) {
      const action = path.includes('/auth/register') ? 'criar o administrador' : path.includes('/auth/login') ? 'entrar' : 'concluir a operação'
      const requestId = response.headers.get('x-request-id')
      const reference = requestId ? ` Referência: ${requestId}.` : ` Código: ${apiError?.code || response.status}.`
      const publicMessage = apiError?.message || `Não foi possível ${action} agora. O serviço encontrou uma falha interna.`
      throw new Error(`${publicMessage} Informe a referência ao suporte se o problema continuar.${reference}`)
    }
    throw new Error(apiError?.message || 'Falha ao comunicar com a API.')
  }
  return payload as T
}

const json = (body: unknown): RequestInit => ({ method: 'POST', body: JSON.stringify(body) })
export const api = {
  health: () => request<{ status: string }>('/health'),
  login: (email: string, password: string) => request<{ user: { name: string; email: string }; accessToken: string }>('/auth/login', json({ email, password })),
  register: (name: string, email: string, password: string) => request<{ user: { name: string; email: string }; accessToken: string }>('/auth/register', json({ name, email, password })),
  leads: () => listAll<ApiLead>('/leads'),
  createLead: (input: Partial<ApiLead> & { name: string }) => request<{ item: ApiLead }>('/leads', json(input)),
  updateLead: (id: string, input: Partial<ApiLead>) => request<{ item: ApiLead }>(`/leads/${id}`, { method: 'PATCH', body: JSON.stringify(input) }),
  deleteLead: (id: string) => request<void>(`/leads/${id}`, { method: 'DELETE' }),
  conversations: () => listAll<ApiConversation>('/conversations'),
  messages: (id: string) => listAll<ApiMessage>(`/conversations/${id}/messages`),
  createConversation: (leadId: string) => request<{ item: ApiConversation }>('/conversations', json({ leadId, channel: 'WHATSAPP' })),
  updateConversation: (id: string, status: string) => request<{ item: ApiConversation }>(`/conversations/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  deleteConversation: (id: string) => request<void>(`/conversations/${id}`, { method: 'DELETE' }),
  sendMessage: (id: string, body: string) => request<{ item: ApiMessage }>(`/conversations/${id}/messages`, json({ direction: 'OUTBOUND', body })),
  campaigns: () => listAll<ApiCampaign>('/campaigns'),
  createCampaign: (input: { name: string; messageTemplate: string }) => request<{ item: ApiCampaign }>('/campaigns', json(input)),
  updateCampaign: (id: string, input: Partial<ApiCampaign>) => request<{ item: ApiCampaign }>(`/campaigns/${id}`, { method: 'PATCH', body: JSON.stringify(input) }),
  deleteCampaign: (id: string) => request<void>(`/campaigns/${id}`, { method: 'DELETE' }),
  notifications: () => request<List<{ id: string; title: string; body: string; createdAt: string; readAt: string | null }>>('/notifications?limit=20'),
  markNotificationRead: (id: string) => request(`/notifications/${id}/read`, { method: 'PATCH' }),
  prospectingUsage: () => request<ApiProspectingUsage>('/prospecting/usage'),
  searchProspects: (input: { city: string; state: string; segment: string; keyword?: string }) => request<{ searchId: string; items: ApiProspect[]; summary: { total: number; withWhatsApp: number; withPhone: number; withWebsite: number; withCnpj: number }; limits: { results: number; enrichmentsPerSearch: number }; attribution: string }>('/prospecting/search', json(input)),
  enrichProspect: (searchId: string, businessId: string, cnpj?: string) => request<{ item: ApiProspect; enrichment: Record<string, unknown>; cached: boolean }>(`/prospecting/searches/${searchId}/businesses/${businessId}/enrich`, json(cnpj ? { cnpj } : {})),
  addProspectLead: (searchId: string, businessId: string, notes: string) => request<{ item: ApiLead; alreadyAdded: boolean }>(`/prospecting/searches/${searchId}/businesses/${businessId}/lead`, json({ notes })),
}
