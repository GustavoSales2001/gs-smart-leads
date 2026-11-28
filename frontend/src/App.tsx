import { useMemo, useState } from 'react'
import { Header } from './components/Header'
import { Sidebar } from './components/Sidebar'
import { Toast } from './components/Toast'
import { ConversationsPage } from './pages/ConversationsPage'
import { DashboardPage } from './pages/DashboardPage'
import { WorkspacePage } from './pages/WorkspacePage'
import { contacts as initialContacts, leads as initialLeads, navItems } from './data/demoData'
import type { Contact, Lead, PageId } from './types'
import './App.css'

function App() {
  const [activePage, setActivePage] = useState<PageId>('dashboard')
  const [contacts, setContacts] = useState<Contact[]>(initialContacts)
  const [leads, setLeads] = useState<Lead[]>(initialLeads)
  const [selectedContactId, setSelectedContactId] = useState(initialContacts[0].id)
  const [search, setSearch] = useState('')
  const [notificationOpen, setNotificationOpen] = useState(false)
  const [notificationRead, setNotificationRead] = useState(false)
  const [toast, setToast] = useState('')

  const selectedContact = contacts.find((contact) => contact.id === selectedContactId) ?? contacts[0]
  const filteredContacts = useMemo(
    () => contacts.filter((contact) => `${contact.name} ${contact.company}`.toLowerCase().includes(search.toLowerCase())),
    [contacts, search],
  )
  const filteredLeads = useMemo(
    () => leads.filter((lead) => `${lead.name} ${lead.company} ${lead.status}`.toLowerCase().includes(search.toLowerCase())),
    [leads, search],
  )

  const notify = (message: string) => {
    setToast(message)
    window.setTimeout(() => setToast(''), 3200)
  }

  const addLead = () => {
    const newLead: Lead = {
      id: `lead-${Date.now()}`,
      name: 'Novo contato',
      company: 'Lead adicionado manualmente',
      segment: 'A definir',
      status: 'Novo',
      value: '—',
      initials: 'NC',
      color: 'violet',
    }
    setLeads((current) => [newLead, ...current])
    notify('Lead adicionado à sua lista.')
  }

  const createCampaign = () => notify('Rascunho de campanha criado com sucesso.')

  const sendMessage = (body: string) => {
    const message = {
      id: `message-${Date.now()}`,
      body,
      time: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
      direction: 'outgoing' as const,
      read: true,
    }
    setContacts((current) => current.map((contact) => (
      contact.id === selectedContactId
        ? { ...contact, messages: [...contact.messages, message], lastMessage: body, time: 'agora', unread: 0 }
        : contact
    )))
    notify('Mensagem adicionada à conversa de demonstração.')
  }

  const currentTitle = navItems.find((item) => item.id === activePage)?.label ?? 'Dashboard'

  return (
    <div className="app-shell">
      <Sidebar activePage={activePage} onNavigate={setActivePage} />
      <div className="app-main">
        <Header
          title={currentTitle}
          search={search}
          onSearch={setSearch}
          notificationOpen={notificationOpen}
          notificationRead={notificationRead}
          onToggleNotifications={() => setNotificationOpen((open) => !open)}
          onCloseNotifications={() => setNotificationOpen(false)}
          onOpenLead={() => {
            setActivePage('leads')
            setNotificationOpen(false)
            setNotificationRead(true)
          }}
        />
        <main className="page-content">
          {activePage === 'dashboard' && (
            <DashboardPage
              leads={filteredLeads}
              onNavigate={setActivePage}
              onToast={notify}
            />
          )}
          {activePage === 'conversations' && (
            <ConversationsPage
              contacts={filteredContacts}
              selectedContact={selectedContact}
              onSelectContact={setSelectedContactId}
              onSendMessage={sendMessage}
              onToast={notify}
            />
          )}
          {activePage !== 'dashboard' && activePage !== 'conversations' && (
            <WorkspacePage
              page={activePage}
              leads={filteredLeads}
              onAddLead={addLead}
              onCreateCampaign={createCampaign}
              onNavigate={setActivePage}
              onToast={notify}
            />
          )}
        </main>
      </div>
      <Toast message={toast} />
    </div>
  )
}

export default App
