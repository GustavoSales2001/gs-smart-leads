import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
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

type CreateDialogKind = 'lead' | 'campaign'
type CreateDialogInput = { name: string; company?: string; messageTemplate?: string }
function CreateDialog({ kind, busy, onClose, onSubmit }: { kind: CreateDialogKind; busy: boolean; onClose: () => void; onSubmit: (input: CreateDialogInput) => void }) {
  const firstField = useRef<HTMLInputElement>(null)
  const dialogRef = useRef<HTMLFormElement>(null)
  const busyRef = useRef(busy)
  busyRef.current = busy
  const [name, setName] = useState('')
  const [company, setCompany] = useState('')
  const [messageTemplate, setMessageTemplate] = useState('')
  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null
    document.body.style.overflow = 'hidden'
    firstField.current?.focus()
    const handleDialogKeys = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busyRef.current) { event.preventDefault(); onClose(); return }
      if (event.key === 'Tab') {
        const fields = dialogRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),textarea:not(:disabled)')
        if (!fields?.length) return
        const first = fields[0]; const last = fields[fields.length - 1]
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
      }
    }
    window.addEventListener('keydown', handleDialogKeys)
    return () => { document.body.style.overflow = previousOverflow; window.removeEventListener('keydown', handleDialogKeys); previouslyFocused?.focus() }
  }, [onClose])
  return <div className="dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose() }}>
    <form ref={dialogRef} className="create-dialog" role="dialog" aria-modal="true" aria-labelledby="create-dialog-title" onSubmit={(event) => { event.preventDefault(); onSubmit({ name: name.trim(), ...(kind === 'lead' ? { company: company.trim() } : { messageTemplate: messageTemplate.trim() }) }) }}>
      <div className="dialog-heading"><div><p className="eyebrow">WORKSPACE GS</p><h2 id="create-dialog-title">{kind === 'lead' ? 'Adicionar lead' : 'Criar campanha'}</h2></div><button className="icon-button" type="button" aria-label="Fechar" disabled={busy} onClick={onClose}>×</button></div>
      <label>{kind === 'lead' ? 'Nome do contato' : 'Nome da campanha'}<input ref={firstField} required minLength={2} maxLength={120} value={name} onChange={(event) => setName(event.target.value)} placeholder={kind === 'lead' ? 'Ex.: Ana Souza' : 'Ex.: Novos clientes de dezembro'} /></label>
      {kind === 'lead' ? <label>Empresa <span className="field-optional">Opcional</span><input maxLength={160} value={company} onChange={(event) => setCompany(event.target.value)} placeholder="Nome da empresa" /></label> : <label>Mensagem da campanha<textarea required minLength={1} maxLength={5000} rows={5} value={messageTemplate} onChange={(event) => setMessageTemplate(event.target.value)} placeholder="Escreva o rascunho da mensagem" /></label>}
      <div className="dialog-actions"><button className="button button-secondary" type="button" disabled={busy} onClick={onClose}>Cancelar</button><button className="button button-primary" type="submit" disabled={busy}>{busy ? 'Salvando…' : kind === 'lead' ? 'Salvar lead' : 'Salvar campanha'}</button></div>
    </form>
  </div>
}

function App() {
  const [activePage, setActivePage] = useState<PageId>('dashboard')
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [createDialog, setCreateDialog] = useState<CreateDialogKind | null>(null)
  const [createBusy, setCreateBusy] = useState(false)
  const [leads, setLeads] = useState<ApiLead[]>([])
  const [conversations, setConversations] = useState<Contact[]>([])
  const [campaigns, setCampaigns] = useState<ApiCampaign[]>([])
  const [notifications, setNotifications] = useState<{ id: string; title: string; body: string; createdAt: string; readAt: string | null }[]>([])
  const [selectedContactId, setSelectedContactId] = useState('')
  const [openConversationOnMobile, setOpenConversationOnMobile] = useState(false)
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
  const closeMobileNav = useCallback(() => setMobileNavOpen(false), [])
  const navigateTo = useCallback((page: PageId) => { setActivePage(page); closeMobileNav() }, [closeMobileNav])
  const closeCreateDialog = useCallback(() => setCreateDialog(null), [])
  const logout = () => {
    clearToken(); setToken(null); setLeads([]); setConversations([]); setCampaigns([]); setNotifications([])
    setSelectedContactId(''); setOpenConversationOnMobile(false); setNotificationOpen(false); setCreateDialog(null); closeMobileNav()
  }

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
  const saveCreatedEntity = async (input: CreateDialogInput) => {
    if (!createDialog) return
    setCreateBusy(true)
    try {
      if (createDialog === 'lead') {
        await api.createLead({ name: input.name, company: input.company || null })
        await refresh(); notify('Lead cadastrado.')
      } else {
        await api.createCampaign({ name: input.name, messageTemplate: input.messageTemplate || '' })
        await refresh(); notify('Campanha salva como rascunho.')
      }
      setCreateDialog(null)
    } catch (error) { notify(error instanceof Error ? error.message : 'Não foi possível salvar os dados.') }
    finally { setCreateBusy(false) }
  }
  const startConversation = async (leadId: string) => {
    const existing = conversations.find((conversation) => conversation.leadId === leadId)
    if (existing) { setSelectedContactId(existing.id); setOpenConversationOnMobile(true); setActivePage('conversations'); return }
    try { const result = await api.createConversation(leadId); await refresh(); setSelectedContactId(result.item.id); setOpenConversationOnMobile(true); setActivePage('conversations') }
    catch (error) { notify(error instanceof Error ? error.message : 'Não foi possível iniciar a conversa.') }
  }
  const sendMessage = async (body: string) => {
    if (!selectedContact) return
    try { await api.sendMessage(selectedContact.id, body); await refresh(); notify('Mensagem registrada como pendente de envio.') }
    catch (error) { notify(error instanceof Error ? error.message : 'Não foi possível registrar a mensagem.') }
  }

  if (!token) return <main className="login-page"><form className="login-card" onSubmit={authenticate}>
    <span className="brand-mark">GS</span><div><p className="eyebrow">GS SOLUÇÕES DIGITAIS</p><h1>GS Smart Leads</h1><p className="login-description">Acesse seu workspace pela API conectada.</p></div>
    {registerMode && <label>Nome<input autoComplete="name" required minLength={2} placeholder="Seu nome" value={userName} onChange={(event) => setUserName(event.target.value)} /></label>}
    <label>E-mail<input autoComplete="email" required type="email" placeholder="voce@empresa.com" value={userEmail} onChange={(event) => setUserEmail(event.target.value)} /></label>
    <label>Senha<input autoComplete={registerMode ? 'new-password' : 'current-password'} required minLength={registerMode ? 12 : undefined} type="password" placeholder={registerMode ? 'Mínimo de 12 caracteres' : 'Sua senha'} value={password} onChange={(event) => setPassword(event.target.value)} /></label>
    {authError && <p role="alert" className="auth-error">{authError}</p>}
    <button className="button button-primary login-submit" disabled={busy}>{busy ? 'Conectando…' : registerMode ? 'Criar administrador inicial' : 'Entrar'}</button>
    <button type="button" className="text-button" onClick={() => { setRegisterMode((current) => !current); setAuthError('') }}>{registerMode ? 'Já tenho uma conta' : 'Primeiro acesso? Criar administrador'}</button>
  </form></main>

  const currentTitle = navItems.find((item) => item.id === activePage)?.label ?? 'Dashboard'
  return <div className="app-shell">
    <Sidebar activePage={activePage} onNavigate={navigateTo} mobileOpen={mobileNavOpen} onClose={closeMobileNav} onLogout={logout} />
    <div className="app-main">
      <Header title={currentTitle} search={search} onSearch={setSearch} onToggleMenu={() => setMobileNavOpen((open) => !open)} mobileNavOpen={mobileNavOpen} notificationOpen={notificationOpen} notificationRead={notificationRead} notifications={notifications} onToggleNotifications={() => setNotificationOpen((open) => !open)} onCloseNotifications={() => setNotificationOpen(false)} onReadNotification={async (id) => { try { await api.markNotificationRead(id); await refresh() } catch (error) { notify(error instanceof Error ? error.message : 'Falha ao marcar notificação.') } }} onOpenLead={() => { navigateTo('leads'); setNotificationOpen(false); setNotificationRead(true) }} />
      <main className="page-content" key={activePage}>
        {loadError && <div role="alert" className="panel load-error">{loadError} <button className="button button-secondary" type="button" onClick={() => void refresh()}>Tentar novamente</button></div>}
        {activePage === 'dashboard' && <DashboardPage leads={filteredLeads} onNavigate={navigateTo} onToast={notify} />}
        {activePage === 'conversations' && (selectedContact ? <ConversationsPage contacts={filteredContacts} selectedContact={selectedContact} openSelectedOnMobile={openConversationOnMobile} onMobileChatOpened={() => setOpenConversationOnMobile(false)} onSelectContact={setSelectedContactId} onSendMessage={(body) => void sendMessage(body)} onUpdateStatus={async (id, status) => { try { await api.updateConversation(id, status); await refresh() } catch (error) { notify(error instanceof Error ? error.message : 'Falha ao atualizar conversa.') } }} onDeleteConversation={async (id) => { if (!window.confirm('Excluir esta conversa e as mensagens registradas?')) return; try { await api.deleteConversation(id); await refresh() } catch (error) { notify(error instanceof Error ? error.message : 'Falha ao excluir conversa.') } }} onToast={notify} /> : <div className="panel empty-workspace">Nenhuma conversa cadastrada. Crie uma conversa a partir de um lead.</div>)}
        {activePage === 'prospecting' && <ProspectingPage onLeadCreated={() => void refresh()} onToast={notify} />}
        {activePage !== 'dashboard' && activePage !== 'conversations' && activePage !== 'prospecting' && <WorkspacePage page={activePage} leads={filteredLeads} campaigns={campaigns} onAddLead={() => setCreateDialog('lead')} onCreateCampaign={() => setCreateDialog('campaign')} onStartConversation={(id) => void startConversation(id)} onUpdateLead={async (id, status) => { try { await api.updateLead(id, { status }); await refresh() } catch (error) { notify(error instanceof Error ? error.message : 'Falha ao atualizar lead.') } }} onDeleteLead={async (id) => { if (!window.confirm('Excluir este lead?')) return; try { await api.deleteLead(id); await refresh() } catch (error) { notify(error instanceof Error ? error.message : 'Falha ao excluir lead.') } }} onUpdateCampaign={async (id, status) => { try { await api.updateCampaign(id, { status }); await refresh() } catch (error) { notify(error instanceof Error ? error.message : 'Falha ao atualizar campanha.') } }} onDeleteCampaign={async (id) => { if (!window.confirm('Excluir esta campanha?')) return; try { await api.deleteCampaign(id); await refresh() } catch (error) { notify(error instanceof Error ? error.message : 'Falha ao excluir campanha.') } }} onNavigate={navigateTo} onToast={notify} />}
      </main>
    </div>
    <Toast message={toast} />
    {createDialog && <CreateDialog kind={createDialog} busy={createBusy} onClose={closeCreateDialog} onSubmit={(input) => void saveCreatedEntity(input)} />}
  </div>
}

export default App
