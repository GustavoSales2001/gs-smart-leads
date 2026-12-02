import { useEffect, useMemo, useState } from 'react'
import {
  ArrowLeft, CheckCheck, ChevronDown, MoreHorizontal, Paperclip, Phone, Search,
  Send, Smile, Sparkles, UserRound, Video,
} from 'lucide-react'
import { Avatar } from '../components/Avatar'
import type { Contact } from '../types'

type Props = {
  contacts: Contact[]
  selectedContact: Contact
  openSelectedOnMobile?: boolean
  onMobileChatOpened?: () => void
  onSelectContact: (id: string) => void
  onSendMessage: (body: string) => void
  onUpdateStatus: (id: string, status: string) => void
  onDeleteConversation: (id: string) => void
  onToast: (message: string) => void
}

export function ConversationsPage({ contacts, selectedContact, openSelectedOnMobile = false, onMobileChatOpened, onSelectContact, onSendMessage, onUpdateStatus, onDeleteConversation, onToast }: Props) {
  const [message, setMessage] = useState('')
  const [filter, setFilter] = useState('Todas')
  const [contactSearch, setContactSearch] = useState('')
  const [mobileChatOpen, setMobileChatOpen] = useState(false)
  const [mobileDetails, setMobileDetails] = useState(false)
  const filteredContacts = useMemo(() => contacts.filter((contact) => {
    const matchesFilter = filter !== 'Não lidas' || contact.unread > 0
    const matchesSearch = `${contact.name} ${contact.company}`.toLowerCase().includes(contactSearch.toLowerCase())
    return matchesFilter && matchesSearch
  }), [contacts, contactSearch, filter])

  useEffect(() => {
    if (!openSelectedOnMobile) return
    setMobileChatOpen(true)
    onMobileChatOpened?.()
  }, [openSelectedOnMobile, onMobileChatOpened])

  const submitMessage = () => {
    const body = message.trim()
    if (!body) return
    onSendMessage(body)
    setMessage('')
  }

  return (
    <div className="conversations-layout">
      <aside className="conversation-list">
        <div className="conversation-list-heading"><div><h1>Conversas</h1><p>Centralize seus contatos e oportunidades</p></div><button className="subtle-icon-button" type="button" aria-label="Nova conversa" onClick={() => onToast('Selecione um lead para iniciar uma conversa.')}><span className="compose-icon">＋</span></button></div>
        <label className="conversation-search"><Search size={15} /><input placeholder="Buscar conversa..." aria-label="Buscar conversa" value={contactSearch} onChange={(event) => setContactSearch(event.target.value)} /></label>
        <div className="conversation-filters">{['Todas', 'Não lidas'].map((item) => <button className={filter === item ? 'filter-active' : ''} key={item} type="button" onClick={() => setFilter(item)}>{item}{item === 'Não lidas' && <span>3</span>}</button>)}</div>
        <div className="contact-list">
          {filteredContacts.map((contact) => <button key={contact.id} type="button" className={`contact-item ${selectedContact.id === contact.id ? 'contact-selected' : ''}`} onClick={() => { onSelectContact(contact.id); setMobileChatOpen(true); setMobileDetails(false) }}>
            <Avatar initials={contact.initials} color={contact.color} size="large" /><span className="contact-summary"><span className="contact-top"><strong>{contact.name}</strong><time>{contact.time}</time></span><span className="contact-company">{contact.company}</span><span className="contact-last-message">{contact.lastMessage}</span></span>{contact.unread > 0 && <span className="unread-badge">{contact.unread}</span>}
          </button>)}
          {!filteredContacts.length && <div className="empty-contacts">Nenhuma conversa nesta lista.</div>}
        </div>
        <div className="inbox-footer"><span className="online-indicator" /> Caixa de entrada atualizada</div>
      </aside>

      <section className={`chat-panel ${!mobileChatOpen || mobileDetails ? 'chat-hidden-mobile' : ''}`}>
        <div className="chat-header">
          <button className="mobile-back" type="button" aria-label="Voltar às conversas" onClick={() => { setMobileDetails(false); setMobileChatOpen(false) }}><ArrowLeft size={18} /></button>
          <Avatar initials={selectedContact.initials} color={selectedContact.color} />
          <div className="chat-contact-heading"><strong>{selectedContact.name}</strong><span><i className="online-indicator" /> {selectedContact.company}</span></div>
          <div className="chat-actions"><button type="button" aria-label="Iniciar ligação" onClick={() => onToast(`Ligação com ${selectedContact.name} simulada.`)}><Phone size={17} /></button><button type="button" aria-label="Iniciar videochamada" onClick={() => onToast(`Videochamada com ${selectedContact.name} simulada.`)}><Video size={18} /></button><span className="action-divider" /><button type="button" aria-label="Mais opções" onClick={() => onToast('Mais opções da conversa')}><MoreHorizontal size={19} /></button><button className="lead-details-toggle" type="button" aria-label="Ver detalhes do lead" onClick={() => setMobileDetails(true)}><UserRound size={16} /></button></div>
        </div>
        <div className="chat-context"><span>{selectedContact.status === 'RESOLVED' ? 'Resolvida' : selectedContact.status === 'PENDING' ? 'Pendente' : 'Aberta'}</span><p>Mensagens registradas nesta conversa.</p></div>
        <div className="message-list" key={selectedContact.id}>
          {selectedContact.messages.map((item) => <div className={`message-row ${item.direction}`} key={item.id}><div className="message-bubble"><p>{item.body}</p><span>{item.time}{item.direction === 'outgoing' && <CheckCheck size={14} className={item.read ? 'read-check' : ''} />}</span></div></div>)}
        </div>
        <div className="composer-wrap">
          <div className="composer">
            <button type="button" aria-label="Anexar arquivo" onClick={() => onToast('Anexos ficam disponíveis na versão conectada.')}><Paperclip size={18} /></button>
            <textarea aria-label="Escreva uma mensagem" placeholder="Escreva uma mensagem..." value={message} onChange={(event) => setMessage(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); submitMessage() } }} rows={1} />
            <button type="button" aria-label="Inserir emoji" onClick={() => setMessage((current) => `${current} 😊`)}><Smile size={18} /></button>
            <button className="send-button" type="button" aria-label="Enviar mensagem" onClick={submitMessage} disabled={!message.trim()}><Send size={17} /></button>
          </div>
          <span className="composer-hint">Pressione <kbd>Enter</kbd> para enviar · <button type="button" onClick={() => onToast('Sugestão de IA: Que bom que gostou! Vou preparar uma proposta personalizada para você.') }><Sparkles size={12} /> Resposta com IA</button></span>
        </div>
      </section>

      <aside className={`lead-details ${mobileDetails ? 'details-visible-mobile' : ''}`}>
        <div className="details-heading"><strong>Detalhes do lead</strong><button className="subtle-icon-button" type="button" aria-label="Fechar detalhes" onClick={() => setMobileDetails(false)}><ChevronDown size={18} /></button></div>
        <div className="lead-profile"><Avatar initials={selectedContact.initials} color={selectedContact.color} size="large" /><h2>{selectedContact.name}</h2><span>{selectedContact.company}</span></div>
        <div className="details-actions"><button type="button" onClick={() => onToast('Perfil do lead aberto.')}>Ver perfil</button><button type="button" onClick={() => onToast('Nota adicionada ao lead.')}>＋ Nota</button></div>
        <div className="details-section"><h3>INFORMAÇÕES DE CONTATO</h3><div className="detail-field"><span>Telefone</span><strong>{selectedContact.phone}</strong></div><div className="detail-field"><span>E-mail</span><strong>{selectedContact.email}</strong></div></div><div className="details-section"><button className="text-button" type="button" onClick={() => onDeleteConversation(selectedContact.id)}>Excluir conversa</button></div>
          <div className="details-section"><h3>CONVERSA</h3><label className="detail-field"><span>Status</span><select aria-label="Status da conversa" onChange={(event) => onUpdateStatus(selectedContact.id, event.target.value)} value={selectedContact.status || 'OPEN'}><option value="OPEN">Aberta</option><option value="PENDING">Pendente</option><option value="RESOLVED">Resolvida</option></select></label><div className="detail-field"><span>Canal</span><strong>WhatsApp</strong></div></div>
        <button className="mobile-back-to-chat" type="button" onClick={() => setMobileDetails(false)}>Voltar para conversa</button>
      </aside>
    </div>
  )
}
