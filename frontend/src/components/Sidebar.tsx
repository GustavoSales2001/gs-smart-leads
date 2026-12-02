import { useEffect, useState } from 'react'
import {
  Bot, LayoutDashboard, LogOut, MessageCircle, Send, Settings2, Sparkles, Target, Users, X,
} from 'lucide-react'
import { navItems } from '../data/demoData'
import type { PageId } from '../types'

const iconMap = {
  layout: LayoutDashboard,
  target: Target,
  message: MessageCircle,
  users: Users,
  send: Send,
  sparkles: Sparkles,
  settings: Settings2,
}

type Props = { activePage: PageId; onNavigate: (page: PageId) => void; mobileOpen: boolean; onClose: () => void; onLogout: () => void }

export function Sidebar({ activePage, onNavigate, mobileOpen, onClose, onLogout }: Props) {
  const [isMobileViewport, setIsMobileViewport] = useState(() => typeof window !== 'undefined' && window.matchMedia('(max-width: 640px)').matches)
  useEffect(() => {
    const updateViewport = () => {
      const isMobile = window.matchMedia('(max-width: 640px)').matches
      setIsMobileViewport(isMobile)
      if (!isMobile) onClose()
    }
    window.addEventListener('resize', updateViewport)
    return () => window.removeEventListener('resize', updateViewport)
  }, [onClose])
  useEffect(() => {
    if (!mobileOpen) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', closeOnEscape)
    return () => { document.body.style.overflow = previousOverflow; window.removeEventListener('keydown', closeOnEscape) }
  }, [mobileOpen, onClose])

  return (
    <>
    {mobileOpen && <button className="sidebar-backdrop" aria-label="Fechar menu de navegação" type="button" onClick={onClose} />}
    <aside className={`sidebar ${mobileOpen ? 'sidebar-open' : ''}`} id="primary-navigation" aria-label="Navegação do workspace" aria-hidden={!mobileOpen && isMobileViewport} inert={!mobileOpen && isMobileViewport}>
      <div className="sidebar-mobile-heading"><a className="brand" href="#dashboard" onClick={(event) => { event.preventDefault(); onNavigate('dashboard'); onClose() }}><span className="brand-mark"><Bot size={22} /></span><span className="brand-copy"><strong>GS Smart Leads</strong><small>Workspace comercial</small></span></a><button type="button" className="icon-button sidebar-close" aria-label="Fechar menu" onClick={onClose}><X size={20} /></button></div>
      <a className="brand" href="#" onClick={(event) => { event.preventDefault(); onNavigate('dashboard'); onClose() }}>
        <span className="brand-mark"><Bot size={23} strokeWidth={2.2} /></span>
        <span className="brand-copy"><strong>GS Smart Leads</strong><small>GS Soluções Digitais</small></span>
      </a>
      <div className="workspace-label">WORKSPACE</div>
      <nav className="side-nav" aria-label="Navegação principal">
        {navItems.map((item) => {
          const Icon = iconMap[item.icon as keyof typeof iconMap]
          return (
            <button
              className={`nav-item ${activePage === item.id ? 'active' : ''}`}
              aria-label={item.label}
              aria-current={activePage === item.id ? 'page' : undefined}
              title={item.label}
              key={item.id}
              onClick={() => { onNavigate(item.id); onClose() }}
              type="button"
            >
              <Icon size={18} strokeWidth={1.8} />
              <span>{item.label}</span>
            </button>
          )
        })}
      </nav>
      <div className="sidebar-bottom">
        <div className="plan-card">
          <div className="plan-icon"><Sparkles size={16} /></div>
          <strong>API conectada</strong>
          <p>Leads, conversas e campanhas carregados do seu workspace.</p>
        </div>
        <button className="help-link" type="button" onClick={() => window.alert('Central de ajuda GS Smart Leads')}>?</button>
        <span className="help-text">Central de ajuda</span>
        <button className="logout-link" type="button" onClick={onLogout}><LogOut size={17} /><span>Sair da conta</span></button>
      </div>
    </aside>
    </>
  )
}
