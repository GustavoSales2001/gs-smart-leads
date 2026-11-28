import {
  Bot, LayoutDashboard, MessageCircle, Send, Settings2, Sparkles, Target, Users,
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

type Props = { activePage: PageId; onNavigate: (page: PageId) => void }

export function Sidebar({ activePage, onNavigate }: Props) {
  return (
    <aside className="sidebar">
      <a className="brand" href="#" onClick={(event) => { event.preventDefault(); onNavigate('dashboard') }}>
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
              title={item.label}
              key={item.id}
              onClick={() => onNavigate(item.id)}
              type="button"
            >
              <Icon size={18} strokeWidth={1.8} />
              <span>{item.label}</span>
              {item.id === 'conversations' && <span className="nav-count">3</span>}
            </button>
          )
        })}
      </nav>
      <div className="sidebar-bottom">
        <div className="plan-card">
          <div className="plan-icon"><Sparkles size={16} /></div>
          <strong>Plano Pro</strong>
          <p>Seu time está aproveitando todo o potencial da prospecção inteligente.</p>
          <div className="plan-progress"><span /></div>
          <small>1.284 de 2.000 contatos</small>
        </div>
        <button className="help-link" type="button" onClick={() => window.alert('Central de ajuda GS Smart Leads')}>?</button>
        <span className="help-text">Central de ajuda</span>
      </div>
    </aside>
  )
}
