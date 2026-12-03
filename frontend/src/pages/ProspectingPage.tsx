import { useEffect, useMemo, useState } from 'react'
import { ArrowUpRight, Check, Copy, Globe2, MapPin, MessageCircle, Search, Smartphone, Target } from 'lucide-react'
import { api, type ApiLead, type ApiProspect, type ApiProspectingUsage } from '../api'

type Props = { onLeadCreated: () => void; onToast: (message: string) => void }
type Segment = 'restaurants' | 'beauty' | 'health' | 'mechanics' | 'shops' | 'gyms' | 'real-estate' | 'markets' | 'other'
const segments: { value: Segment; label: string }[] = [
  { value: 'restaurants', label: 'Restaurantes e lanchonetes' }, { value: 'beauty', label: 'Barbearias e salões' },
  { value: 'health', label: 'Clínicas e consultórios' }, { value: 'mechanics', label: 'Oficinas mecânicas' },
  { value: 'shops', label: 'Lojas e comércios' }, { value: 'gyms', label: 'Academias' },
  { value: 'real-estate', label: 'Imobiliárias' }, { value: 'markets', label: 'Mercados' }, { value: 'other', label: 'Outros estabelecimentos' },
]
const statuses: { value: ApiLead['status']; label: string }[] = [
  { value: 'NEW', label: 'Novo' }, { value: 'CONTACTED', label: 'Contatado' }, { value: 'INTERESTED', label: 'Interessado' },
  { value: 'PROPOSAL_SENT', label: 'Proposta enviada' }, { value: 'CONVERTED', label: 'Convertido' }, { value: 'LOST', label: 'Perdido' },
]
const stringValue = (value: unknown) => typeof value === 'string' && value.trim() ? value : null

function ProspectCard({ item: initial, searchId, onToast, onLeadCreated }: { item: ApiProspect; searchId: string; onToast: Props['onToast']; onLeadCreated: Props['onLeadCreated'] }) {
  const [item, setItem] = useState(initial)
  const [cnpj, setCnpj] = useState(item.cnpj || '')
  const [notes, setNotes] = useState(item.lead?.notes || '')
  const [busy, setBusy] = useState(false)
  const enrichment = item.cnpjData || {}
  const nested = (key: string) => enrichment[key] && typeof enrichment[key] === 'object' ? enrichment[key] as Record<string, unknown> : {}
  const cnae = nested('cnaePrincipal')
  const legalAddress = nested('enderecoCadastral')
  const copy = async (value: string, label: string) => {
    try { await navigator.clipboard.writeText(value); onToast(`${label} copiado.`) }
    catch { onToast('Não foi possível copiar neste navegador.') }
  }

  const enrich = async () => {
    setBusy(true)
    try {
      const result = await api.enrichProspect(searchId, item.id, cnpj || undefined)
      setItem(result.item); setCnpj(result.item.cnpj || cnpj)
      onToast(result.cached ? 'Dados complementares já estavam salvos.' : 'CNPJ consultado no openCNPJ.')
    } catch (error) { onToast(error instanceof Error ? error.message : 'Não foi possível consultar o CNPJ.') }
    finally { setBusy(false) }
  }

  const addLead = async () => {
    setBusy(true)
    try {
      const result = await api.addProspectLead(searchId, item.id, notes)
      setItem((current) => ({ ...current, lead: result.item })); onLeadCreated()
      onToast(result.alreadyAdded ? 'Este estabelecimento já está nos leads.' : 'Estabelecimento adicionado aos leads.')
    } catch (error) { onToast(error instanceof Error ? error.message : 'Não foi possível adicionar o lead.') }
    finally { setBusy(false) }
  }

  const updateLead = async (input: Partial<ApiLead>) => {
    if (!item.lead) return
    setBusy(true)
    try { const result = await api.updateLead(item.lead.id, input); setItem((current) => ({ ...current, lead: result.item })); onLeadCreated() }
    catch (error) { onToast(error instanceof Error ? error.message : 'Não foi possível atualizar o lead.') }
    finally { setBusy(false) }
  }

  return <article className="panel prospect-result-card">
    <div className="prospect-result-head"><div><span className="prospect-category">{item.category || 'Categoria não informada'}</span>{item.hasWhatsApp && item.whatsapp && <span className="prospect-whatsapp-badge"><MessageCircle size={13} /> WhatsApp identificado</span>}<h3>{item.name}</h3><p><MapPin size={13} /> {[item.address, item.neighborhood, item.city, item.state, item.postalCode].filter(Boolean).join(' · ') || 'Endereço não disponível'}</p></div><a className="prospect-map-link" href={item.osmUrl} target="_blank" rel="noreferrer" aria-label="Abrir no OpenStreetMap"><ArrowUpRight size={16} /></a></div>
    {item.latitude !== null && item.longitude !== null && <small className="prospect-coordinates">{item.latitude.toFixed(5)}, {item.longitude.toFixed(5)}</small>}
    <div className="prospect-contact-grid">
      <div><span>Telefone</span>{item.phone ? <button type="button" className="prospect-copy" onClick={() => void copy(item.phone!, 'Telefone')}>{item.phone}<Copy size={12} /></button> : <strong>Não disponível</strong>}</div>
      <div className={item.hasWhatsApp && item.whatsapp ? 'prospect-whatsapp-contact' : undefined}><span>WhatsApp</span>{item.hasWhatsApp && item.whatsapp ? <a href={`https://wa.me/${item.whatsapp.replace(/\D/g, '')}`} target="_blank" rel="noreferrer" aria-label={`Abrir conversa no WhatsApp com ${item.name}`}>{item.whatsapp} <Smartphone size={12} /></a> : <strong>Não disponível</strong>}</div>
      <div><span>Site</span>{item.website ? <button type="button" className="prospect-copy" onClick={() => void copy(item.website!, 'Site')}>{item.website}<Copy size={12} /></button> : <strong>Não disponível</strong>}</div>
      <div><span>E-mail</span>{item.email ? <button type="button" className="prospect-copy" onClick={() => void copy(item.email!, 'E-mail')}>{item.email}<Copy size={12} /></button> : <strong>Não disponível</strong>}</div>
    </div>
    {item.socialLinks && Object.keys(item.socialLinks).length > 0 && <p className="prospect-socials">Redes cadastradas: {Object.entries(item.socialLinks).map(([network, value]) => <a key={network} href={value.startsWith('http') ? value : `https://${value}`} target="_blank" rel="noreferrer">{network}</a>)}</p>}
    <div className="prospect-result-meta"><span>OSM: {item.osmId}</span><a href={item.osmUrl} target="_blank" rel="noreferrer">OpenStreetMap <ArrowUpRight size={12} /></a></div>
    {item.cnpjData && <section className="prospect-enrichment"><strong>Dados públicos do openCNPJ</strong><p>Razão social: {stringValue(enrichment.razaoSocial) || 'Não disponível'} · Nome fantasia: {stringValue(enrichment.nomeFantasia) || 'Não disponível'}</p><p>CNPJ: {stringValue(enrichment.cnpj) || item.cnpj} · Situação: {stringValue(enrichment.situacaoCadastral) || 'Não disponível'} · Porte: {stringValue(nested('porte').descricao) || 'Não disponível'}</p><p>CNAE principal: {stringValue(cnae.codigo) || '—'} {stringValue(cnae.descricao) || 'Não disponível'}</p><p>Endereço cadastral: {[legalAddress.logradouro, legalAddress.numero, legalAddress.bairro, legalAddress.cidade, legalAddress.estado, legalAddress.cep].map(stringValue).filter(Boolean).join(', ') || 'Não disponível'}</p><small>Consultado em {item.enrichedAt ? new Date(item.enrichedAt).toLocaleString('pt-BR') : '—'} · fonte: openCNPJ</small></section>}
    <div className="prospect-actions">
      {!item.cnpjData && <div className="prospect-cnpj-action">{!item.cnpj && <input aria-label={`CNPJ confirmado de ${item.name}`} placeholder="CNPJ confirmado (opcional)" value={cnpj} onChange={(event) => setCnpj(event.target.value)} />}<button className="button button-secondary small-button" disabled={busy || (!item.cnpj && !cnpj.trim())} onClick={() => void enrich()} type="button">Consultar CNPJ</button></div>}
      {!item.lead ? <><input aria-label={`Observação para ${item.name}`} placeholder="Observação comercial opcional" value={notes} onChange={(event) => setNotes(event.target.value)} /><button className="button button-primary small-button" disabled={busy} onClick={() => void addLead()} type="button">Adicionar aos leads</button></> : <div className="prospect-lead-tools"><span><Check size={14} /> No CRM</span><select aria-label={`Status do lead ${item.name}`} value={item.lead.status} disabled={busy} onChange={(event) => void updateLead({ status: event.target.value as ApiLead['status'] })}>{statuses.map((status) => <option key={status.value} value={status.value}>{status.label}</option>)}</select><input aria-label={`Observação do lead ${item.name}`} placeholder="Observação comercial" value={notes} onChange={(event) => setNotes(event.target.value)} /><button className="button button-secondary small-button" disabled={busy} type="button" onClick={() => void updateLead({ notes })}>Salvar observação</button><button className="button button-secondary small-button" disabled={busy || item.lead.status === 'CONTACTED'} type="button" onClick={() => void updateLead({ status: 'CONTACTED' })}>Marcar contatado</button></div>}
    </div>
  </article>
}

export function ProspectingPage({ onLeadCreated, onToast }: Props) {
  const [city, setCity] = useState('')
  const [state, setState] = useState('')
  const [segment, setSegment] = useState<Segment>('restaurants')
  const [keyword, setKeyword] = useState('')
  const [filter, setFilter] = useState('all')
  const [items, setItems] = useState<ApiProspect[]>([])
  const [searchId, setSearchId] = useState('')
  const [summary, setSummary] = useState<{ total: number; withWhatsApp: number; withPhone: number; withWebsite: number; withCnpj: number } | null>(null)
  const [usage, setUsage] = useState<ApiProspectingUsage | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => { void api.prospectingUsage().then(setUsage).catch(() => undefined) }, [])
  const filtered = useMemo(() => items.filter((item) => filter === 'all' || (filter === 'phone' ? Boolean(item.phone) : filter === 'no-phone' ? !item.phone : filter === 'website' ? Boolean(item.website) : filter === 'no-website' ? !item.website : filter === 'cnpj' ? Boolean(item.cnpj) : !item.cnpj)), [items, filter])

  const runSearch = async (event: React.FormEvent) => {
    event.preventDefault(); setLoading(true); setError(''); setItems([]); setSummary(null)
    try {
      const result = await api.searchProspects({ city, state, segment, keyword })
      setItems(result.items); setSearchId(result.searchId); setSummary(result.summary)
      setUsage(await api.prospectingUsage())
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : 'Não foi possível concluir a pesquisa.'
      setError(message)
      try { setUsage(await api.prospectingUsage()) } catch { /* Preserve the search error. */ }
    } finally { setLoading(false) }
  }

  return <div className="workspace-page">
    <div className="page-heading workspace-heading"><div><p className="eyebrow">ENCONTRE NOVAS OPORTUNIDADES</p><h1>Prospecção inteligente</h1><p className="page-subtitle">Estabelecimentos encontrados em fontes públicas, sem estimar dados ausentes.</p></div><div className="prospect-limit-chip"><Target size={15} /> Até 20 estabelecimentos por pesquisa</div></div>
    <div className="prospecting-grid prospecting-real-grid">
      <form className="panel prospect-search-panel" onSubmit={(event) => void runSearch(event)}><div className="prospect-icon"><Search size={19} /></div><h2>Pesquisar estabelecimentos</h2><p>Informe a cidade e o estado. A busca usa fontes públicas do OpenStreetMap e retorna até 20 empresas com WhatsApp identificado.</p>
        <div className="prospect-fields prospect-fields-wide"><label><span>Cidade</span><input required minLength={2} maxLength={120} value={city} onChange={(event) => setCity(event.target.value)} placeholder="Ex.: Campinas" /></label><label><span>Estado</span><input required minLength={2} maxLength={100} value={state} onChange={(event) => setState(event.target.value)} placeholder="Ex.: São Paulo ou SP" /></label><label><span>Segmento</span><select value={segment} onChange={(event) => setSegment(event.target.value as Segment)}>{segments.map((option) => <option value={option.value} key={option.value}>{option.label}</option>)}</select></label><label><span>Palavra-chave opcional</span><input maxLength={120} value={keyword} onChange={(event) => setKeyword(event.target.value)} placeholder="Nome ou termo" /></label></div>
        <button className="button button-primary prospect-submit" type="submit" disabled={loading || !city.trim() || !state.trim()}>{loading ? <><span className="button-spinner" aria-hidden="true" /> Pesquisando empresas…</> : <><Search size={17} /> Buscar empresas</>}</button>
        {loading && <div className="prospect-loading" role="status" aria-live="polite"><span className="loading-pulse" /> Consultando a localização e os dados públicos do OpenStreetMap. Isso pode levar alguns segundos.</div>}
        {error && <p role="alert" className="prospect-error">{error}</p>}
      </form>
      <aside className="panel prospect-usage-panel"><span className="tip-icon"><Globe2 size={17} /></span><h2>Fontes e limites</h2><p>OSM e geocodificação pública. CNPJ só é consultado quando informado ou cadastrado explicitamente pela fonte.</p><div className="prospect-usage-stats"><div><strong>{usage?.searches ?? '—'}</strong><span>pesquisas hoje</span></div><div><strong>{usage?.businessesReturned ?? '—'}</strong><span>resultados</span></div><div><strong>{usage?.enrichments ?? '—'}</strong><span>consultas CNPJ</span></div></div><p className="prospect-attribution"><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a> · ODbL. CNPJ: openCNPJ, dados públicos sujeitos a defasagem; não substituem certidões oficiais.</p><small className="prospect-daily-limit">Máximo de 5 consultas de CNPJ por pesquisa. Sem envio automático de mensagens.</small></aside>
    </div>
    {summary && <section className="prospect-results-section" aria-live="polite"><div className="prospect-results-heading"><div><p className="eyebrow">RESULTADOS DA PESQUISA</p><h2>{summary.total} {summary.total === 1 ? 'estabelecimento encontrado' : 'estabelecimentos encontrados'}</h2></div><select aria-label="Filtrar estabelecimentos" value={filter} onChange={(event) => setFilter(event.target.value)}><option value="all">Todos os resultados</option><option value="phone">Com telefone</option><option value="no-phone">Sem telefone</option><option value="website">Com site</option><option value="no-website">Sem site</option><option value="cnpj">Com CNPJ</option><option value="no-cnpj">Sem CNPJ</option></select></div><div className="prospect-result-stats"><span>WhatsApp identificado <strong>{summary.withWhatsApp}</strong></span><span>Telefone <strong>{summary.withPhone}</strong></span><span>Site <strong>{summary.withWebsite}</strong></span><span>CNPJ identificado <strong>{summary.withCnpj}</strong></span><span>Limite <strong>20</strong></span></div>{filtered.length ? <div className="prospect-results-list">{filtered.map((item) => <ProspectCard key={item.id} item={item} searchId={searchId} onToast={onToast} onLeadCreated={onLeadCreated} />)}</div> : <div className="panel prospect-empty">{summary.total === 0 ? 'A busca foi concluída, mas o OpenStreetMap não retornou estabelecimentos com WhatsApp identificado para esta área e categoria. Confira a cidade ou tente novamente mais tarde.' : 'Nenhum estabelecimento corresponde a este filtro. Ajuste o filtro para ver os demais resultados.'}</div>}</section>}
  </div>
}
