import { useCallback, useEffect, useMemo, useState } from 'react'
import { api, clearToken, getToken, saveToken, type ApiCampaign, type ApiConversation, type ApiLead } from './api'
import { Header } from './components/Header'
import { Sidebar } from './components/Sidebar'
import { Toast } from './components/Toast'
import { ConversationsPage } from './pages/ConversationsPage'
import { DashboardPage } from './pages/DashboardPage'
import { WorkspacePage } from './pages/WorkspacePage'
import { ProspectingPage } from './pages/ProspectingPage'
import { navItems } from './data/demoData'
import type { Contact, Lead, PageId } from './types'
import './App.css'

const statusLabels: Record<ApiLead['status'], string> = { NEW: 'Novo', CONTACTED: 'Em conversa', INTERESTED: 'Interessado', PROPOSAL_SENT: 'Proposta enviada', CONVERTED: 'Convertido', LOST: 'Perdido' }
const colors = ['rose', 'blue', 'amber', 'green', 'violet']
const initials = (name: string) => name.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase()
const mapLead = (lead: ApiLead, index: number): Lead => ({ id: lead.id, name: lead.name, company: lead.company || 'Sem empresa', segment: lead.segment || '—', status: statusLabels[lead.status], value: lead.estimatedValue == null ? '—' : new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(lead.estimatedValue)), initials: initials(lead.name), color: colors[index % colors.length] })
const mapContact = (conversation: ApiConversation, index: number): Contact => {
  const lead = conversation.lead
  const messages = (conversation.messages || []).map((message) => ({ id: message.id, body: message.body, time: new Date(message.createdAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }), direction: message.direction === 'INBOUND' ? 'incoming' as const : 'outgoing' as const, read: message.status === 'READ' || message.status === 'SENT' }))
  const name = lead?.name || conversation.subject || 'Conversa sem lead'
  return { id: conversation.id, leadId: conversation.leadId, status: conversation.status, name, company: lead?.company || 'Sem empresa', role: '', phone: lead?.phone || '—', email: lead?.email || '—', initials: initials(name), color: colors[index % colors.length], time: conversation.lastMessageAt ? new Date(conversation.lastMessageAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '', lastMessage: messages.at(-1)?.body || 'Nenhuma mensagem', unread: 0, messages }
}

function App() {
  const [activePage, setActivePage] = useState<PageId>('dashboard')
  const [leads, setLeads] = useState<ApiLead[]>([])
  const [conversations, setConversations] = useState<Contact[]>([])
  const [campaigns, setCampaigns] = useState<ApiCampaign[]>([])
  const [notifications, setNotifications] = useState<{ id: string; title: string; body: string; createdAt: string; readAt: string | null }[]>([])
  const [selectedContactId, setSelectedContactId] = useState('')
  const [search, setSearch] = useState('')
  const [notificationOpen, setNotificationOpen] = useState(false)
  const [notificationRead, setNotificationRead] = useState(true)
  const [toast, setToast] = useState('')
  const [token, setToken] = useState(getToken())
  const [busy, setBusy] = useState(false)
  const [authError, setAuthError] = useState('')
  const [registerMode, setRegisterMode] = useState(false)
  const [userName, setUserName] = useState('')
  const [userEmail, setUserEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loadError, setLoadError] = useState('')
  const notify = (message: string) => { setToast(message); window.setTimeout(() => setToast(''), 3200) }

  const refresh = useCallback(async () => {
    setLoadError('')
    try {
      const [leadResult, conversationResult, campaignResult, notificationResult] = await Promise.all([api.leads(), api.conversations(), api.campaigns(), api.notifications()])
      setLeads(leadResult.items)
      setCampaigns(campaignResult.items)
      setNotifications(notificationResult.items)
      setNotificationRead(!notificationResult.items.some((item) => !item.readAt))
      const loadedContacts = await Promise.all(conversationResult.items.map(async (conversation, index) => {
        const result = await api.messages(conversation.id)
        return mapContact({ ...conversation, messages: result.items }, index)
      }))
      setConversations(loadedContacts)
      setSelectedContactId((current) => loadedContacts.some((contact) => contact.id === current) ? current : loadedContacts[0]?.id || '')
    } catch (error) { setLoadError(error instanceof Error ? error.message : 'Falha ao carregar os dados.') }
  }, [])

  useEffect(() => { if (token) void refresh() }, [token, refresh])
  const selectedContact = conversations.find((contact) => contact.id === selectedContactId)
  const filteredContacts = useMemo(() => conversations.filter((contact) => `${contact.name} ${contact.company}`.toLowerCase().includes(search.toLowerCase())), [conversations, search])
  const filteredLeads = useMemo(() => leads.filter((lead) => `${lead.name} ${lead.company || ''} ${statusLabels[lead.status]}`.toLowerCase().includes(search.toLowerCase())).map(mapLead), [leads, search])
  const authenticate = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy(true); setAuthError('')
    try { const result = registerMode ? await api.register(userName, userEmail, password) : await api.login(userEmail, password); saveToken(result.accessToken); setToken(result.accessToken) }
    catch (error) { setAuthError(error instanceof Error ? error.message : 'Não foi possível autenticar.') }
    finally { setBusy(false) }
  }
  const addLead = async () => {
    const name = window.prompt('Nome do lead')?.trim()
    if (!name) return
    const company = window.prompt('Empresa (opcional)')?.trim()
    try { await api.createLead({ name, company: company || null }); await refresh(); notify('Lead cadastrado.') }
    catch (error) { notify(error instanceof Error ? error.message : 'Não foi possível cadastrar o lead.') }
  }
  const createCampaign = async () => {
    const name = window.prompt('Nome da campanha')?.trim()
    if (!name) return
    const messageTemplate = window.prompt('Texto da mensagem da campanha')?.trim()
    if (!messageTemplate) return
    try { await api.createCampaign({ name, messageTemplate }); await refresh(); notify('Campanha salva como rascunho.') }
    catch (error) { notify(error instanceof Error ? error.message : 'Não foi possível criar a campanha.') }
  }
  const startConversation = async (leadId: string) => {
    const existing = conversations.find((conversation) => conversation.leadId === leadId)
    if (existing) { setSelectedContactId(existing.id); setActivePage('conversations'); return }
    try { const result = await api.createConversation(leadId); await refresh(); setSelectedContactId(result.item.id); setActivePage('conversations') }
    catch (error) { notify(error instanceof Error ? error.message : 'Não foi possível iniciar a conversa.') }
  }
  const sendMessage = async (body: string) => {
    if (!selectedContact) return
    try { await api.sendMessage(selectedContact.id, body); await refresh(); notify('Mensagem registrada como pendente de envio.') }
    catch (error) { notify(error instanceof Error ? error.message : 'Não foi possível registrar a mensagem.') }
  }

  if (!token) return <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: '#10161c', color: '#e8edf2', padding: 24 }}><form onSubmit={authenticate} style={{ width: 'min(420px, 100%)', display: 'grid', gap: 14, padding: 32, border: '1px solid #29323b', borderRadius: 16, background: '#171f26' }}><span className="brand-mark">GS</span><h1 style={{ margin: 0 }}>GS Smart Leads</h1><p>Acesse seu workspace pela API conectada.</p>{registerMode && <input required minLength={2} placeholder="Nome" value={userName} onChange={(event) => setUserName(event.target.value)} />}{!registerMode && <><input required type="email" placeholder="E-mail" value={userEmail} onChange={(event) => setUserEmail(event.target.value)} /><input required type="password" placeholder="Senha" value={password} onChange={(event) => setPassword(event.target.value)} /></>}{registerMode && <><input required type="email" placeholder="E-mail" value={userEmail} onChange={(event) => setUserEmail(event.target.value)} /><input required minLength={12} type="password" placeholder="Senha (mínimo 12 caracteres)" value={password} onChange={(event) => setPassword(event.target.value)} /></>}{authError && <p role="alert">{authError}</p>}<button className="button button-primary" disabled={busy}>{busy ? 'Conectando…' : registerMode ? 'Criar administrador inicial' : 'Entrar'}</button><button type="button" className="text-button" onClick={() => { setRegisterMode((current) => !current); setAuthError('') }}>{registerMode ? 'Já tenho uma conta' : 'Primeiro acesso? Criar administrador'}</button></form></main>

  const currentTitle = navItems.find((item) => item.id === activePage)?.label ?? 'Dashboard'
  return <div className="app-shell"><Sidebar activePage={activePage} onNavigate={setActivePage} /><div className="app-main"><Header title={currentTitle} search={search} onSearch={setSearch} notificationOpen={notificationOpen} notificationRead={notificationRead} notifications={notifications} onToggleNotifications={() => setNotificationOpen((open) => !open)} onCloseNotifications={() => setNotificationOpen(false)} onReadNotification={async (id) => { try { await api.markNotificationRead(id); await refresh() } catch (error) { notify(error instanceof Error ? error.message : 'Falha ao marcar notificação.') } }} onOpenLead={() => { setActivePage('leads'); setNotificationOpen(false); setNotificationRead(true) }} /><main className="page-content">{loadError && <div role="alert" className="panel" style={{ padding: 16, marginBottom: 16 }}>{loadError} <button type="button" onClick={() => void refresh()}>Tentar novamente</button></div>}{activePage === 'dashboard' && <DashboardPage leads={filteredLeads} onNavigate={setActivePage} onToast={notify} />}{activePage === 'conversations' && (selectedContact ? <ConversationsPage contacts={filteredContacts} selectedContact={selectedContact} onSelectContact={setSelectedContactId} onSendMessage={(body) => void sendMessage(body)} onUpdateStatus={async (id, status) => { try { await api.updateConversation(id, status); await refresh() } catch (error) { notify(error instanceof Error ? error.message : 'Falha ao atualizar conversa.') } }} onDeleteConversation={async (id) => { if (!window.confirm('Excluir esta conversa e as mensagens registradas?')) return; try { await api.deleteConversation(id); await refresh() } catch (error) { notify(error instanceof Error ? error.message : 'Falha ao excluir conversa.') } }} onToast={notify} /> : <div className="panel" style={{ padding: 24 }}>Nenhuma conversa cadastrada. Crie uma conversa a partir de um lead.</div>)}{activePage === 'prospecting' && <ProspectingPage onLeadCreated={() => void refresh()} onToast={notify} />}{activePage !== 'dashboard' && activePage !== 'conversations' && activePage !== 'prospecting' && <WorkspacePage page={activePage} leads={filteredLeads} campaigns={campaigns} onAddLead={() => void addLead()} onCreateCampaign={() => void createCampaign()} onStartConversation={(id) => void startConversation(id)} onUpdateLead={async (id, status) => { try { await api.updateLead(id, { status }); await refresh() } catch (error) { notify(error instanceof Error ? error.message : 'Falha ao atualizar lead.') } }} onDeleteLead={async (id) => { if (!window.confirm('Excluir este lead?')) return; try { await api.deleteLead(id); await refresh() } catch (error) { notify(error instanceof Error ? error.message : 'Falha ao excluir lead.') } }} onUpdateCampaign={async (id, status) => { try { await api.updateCampaign(id, { status }); await refresh() } catch (error) { notify(error instanceof Error ? error.message : 'Falha ao atualizar campanha.') } }} onDeleteCampaign={async (id) => { if (!window.confirm('Excluir esta campanha?')) return; try { await api.deleteCampaign(id); await refresh() } catch (error) { notify(error instanceof Error ? error.message : 'Falha ao excluir campanha.') } }} onNavigate={setActivePage} onToast={notify} />}</main></div><Toast message={toast} /><button type="button" className="button button-secondary" style={{ position: 'fixed', right: 20, bottom: 20, zIndex: 20 }} onClick={() => { clearToken(); setToken(null); setLeads([]); setConversations([]) }}>Sair</button></div>
}

export default App
