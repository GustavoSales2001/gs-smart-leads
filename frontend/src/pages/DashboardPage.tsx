import { ArrowDownRight, ArrowRight, Users, UserPlus, Heart, FileText, CheckCircle2 } from 'lucide-react'
import { Avatar } from '../components/Avatar'
import type { Lead, PageId } from '../types'

type Props = { leads: Lead[]; onNavigate: (page: PageId) => void; onToast: (message: string) => void }

export function DashboardPage({ leads, onNavigate, onToast }: Props) {
  const byStatus = (status: string) => leads.filter((lead) => lead.status === status).length
  const stats = [
    { title: 'Leads carregados', value: leads.length, Icon: Users, tone: 'green' },
    { title: 'Novos', value: byStatus('Novo'), Icon: UserPlus, tone: 'blue' },
    { title: 'Interessados', value: byStatus('Interessado'), Icon: Heart, tone: 'orange' },
    { title: 'Propostas enviadas', value: byStatus('Proposta enviada'), Icon: FileText, tone: 'violet' },
    { title: 'Convertidos', value: byStatus('Convertido'), Icon: CheckCircle2, tone: 'cyan' },
  ]
  const exportReport = () => {
    const rows = [['Indicador', 'Valor'], ...stats.map(({ title, value }) => [title, String(value)])]
    const csv = rows.map((row) => row.map((cell) => `"${cell.replaceAll('"', '""')}"`).join(',')).join('\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const link = document.createElement('a'); link.href = url; link.download = 'gs-smart-leads-relatorio.csv'; link.click(); URL.revokeObjectURL(url)
    onToast('Relatório dos leads carregados exportado.')
  }
  return <div className="dashboard-page">
    <div className="page-heading"><div><p className="eyebrow">DADOS DO WORKSPACE</p><h1>Visão geral <span>✦</span></h1><p className="page-subtitle">Indicadores calculados a partir dos leads retornados pela API.</p></div><div className="heading-actions"><button className="button button-primary" type="button" onClick={exportReport}><ArrowDownRight size={16} /> Exportar relatório</button></div></div>
    <section className="metrics-grid" aria-label="Indicadores de leads">{stats.map(({ title, value, Icon, tone }) => <article className="metric-card" key={title}><div className="metric-top"><span className={`metric-icon tone-${tone}`}><Icon size={17} /></span></div><div className="metric-value">{value}</div><div className="metric-label">{title}</div><div className="metric-change"><small>Registros disponíveis nesta página</small></div></article>)}</section>
    <section className="panel leads-panel"><div className="panel-heading leads-heading"><div><h2>Leads</h2><p>Registros carregados da API, sem estimativas de atividade.</p></div><button className="text-button" type="button" onClick={() => onNavigate('leads')}>Gerenciar leads <ArrowRight size={15} /></button></div><div className="table-scroll"><table className="leads-table"><thead><tr><th>CONTATO</th><th>SEGMENTO</th><th>STATUS</th><th>VALOR ESTIMADO</th><th /></tr></thead><tbody>{leads.length ? leads.slice(0, 5).map((lead) => <tr key={lead.id}><td data-label="Contato"><div className="lead-person"><Avatar initials={lead.initials} color={lead.color} /><span><strong>{lead.name}</strong><small>{lead.company}</small></span></div></td><td data-label="Segmento">{lead.segment}</td><td data-label="Status"><span className={`lead-status status-${lead.status.toLowerCase().replaceAll(' ', '-')}`}><i />{lead.status}</span></td><td data-label="Valor estimado" className="value-cell">{lead.value}</td><td data-label="Ações"><button className="subtle-icon-button row-action" type="button" aria-label={`Abrir ${lead.name}`} onClick={() => onNavigate('leads')}><ArrowRight size={16} /></button></td></tr>) : <tr><td className="empty-row" colSpan={5}>Nenhum lead encontrado.</td></tr>}</tbody></table></div><div className="table-footer"><span>Mostrando {Math.min(leads.length, 5)} de {leads.length} leads carregados</span><button className="text-button" type="button" onClick={() => onNavigate('conversations')}><Users size={15} /> Abrir central de conversas</button></div></section>
  </div>
}
