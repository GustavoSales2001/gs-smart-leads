import { useEffect, useRef } from 'react'
import { Bell, Menu, Search } from 'lucide-react'
import type { ChangeEvent } from 'react'

type Props = {
  title: string
  search: string
  onSearch: (value: string) => void
  notificationOpen: boolean
  notificationRead: boolean
  notifications: { id: string; title: string; body: string; createdAt: string; readAt: string | null }[]
  onToggleNotifications: () => void
  onCloseNotifications: () => void
  onReadNotification: (id: string) => void
  onOpenLead: () => void
  onToggleMenu: () => void
  mobileNavOpen: boolean
}

export function Header({ title, search, onSearch, onToggleMenu, mobileNavOpen, notificationOpen, notificationRead, notifications, onToggleNotifications, onCloseNotifications, onReadNotification, onOpenLead }: Props) {
  const searchInput = useRef<HTMLInputElement>(null)
  const handleSearch = (event: ChangeEvent<HTMLInputElement>) => onSearch(event.target.value)

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        searchInput.current?.focus()
      }
    }
    window.addEventListener('keydown', handleShortcut)
    return () => window.removeEventListener('keydown', handleShortcut)
  }, [])

  return (
    <header className="topbar">
      <button className="icon-button mobile-menu-button" type="button" aria-label={mobileNavOpen ? 'Fechar menu de navegação' : 'Abrir menu de navegação'} aria-controls="primary-navigation" aria-expanded={mobileNavOpen} onClick={onToggleMenu}><Menu size={21} /></button>
      <div className="mobile-brand"><span className="brand-mark">GS</span><strong>Smart Leads</strong></div>
      <div className="breadcrumb"><span>Workspace</span><span className="breadcrumb-slash">/</span><strong>{title}</strong></div>
      <div className="topbar-actions">
        <label className="search-field">
          <Search size={16} />
          <input ref={searchInput} aria-label="Pesquisar" placeholder="Pesquisar..." value={search} onChange={handleSearch} />
          <kbd>⌘ K</kbd>
        </label>
        <div className="notification-wrap">
          <button className={`icon-button notification-button ${notificationOpen ? 'selected' : ''}`} type="button" aria-label="Notificações" onClick={onToggleNotifications}>
            <Bell size={18} />
            {!notificationRead && <span className="notification-dot" />}
          </button>
          {notificationOpen && (
            <>
              <button className="popover-dismiss" aria-label="Fechar notificações" type="button" onClick={onCloseNotifications} />
              <section className="notification-popover">
                <div className="popover-heading"><div><strong>Notificações</strong><span>{notifications.length} atualizações da API</span></div><span className="live-dot" /></div>
                {notifications.map((item) => <button className="notification-entry" type="button" key={item.id} onClick={() => { if (!item.readAt) onReadNotification(item.id); onOpenLead() }}><span className="notification-avatar">GS</span><span className="notification-copy"><strong>{item.title}</strong><span>{item.body}</span><small>{new Date(item.createdAt).toLocaleString('pt-BR')}</small></span>{!item.readAt && <i />}</button>)}
                {!notifications.length && <div className="popover-footer">Nenhuma notificação registrada.</div>}
              </section>
            </>
          )}
        </div>
        <span className="topbar-divider" />
        <div className="profile-button" role="group" aria-label="Conta conectada">
          <span className="profile-avatar">GS</span>
          <span className="profile-copy"><strong>Conta conectada</strong><small>Administrador</small></span>
        </div>
      </div>
    </header>
  )
}
