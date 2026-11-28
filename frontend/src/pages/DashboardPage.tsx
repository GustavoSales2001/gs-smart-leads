import { useState } from 'react'
import {
  ArrowDownRight, ArrowRight, ArrowUpRight, Building2, ChartNoAxesCombined, FileText,
  Heart, MessageCircle, MoreHorizontal, Send, Users,
} from 'lucide-react'
import { Avatar } from '../components/Avatar'
import { metrics } from '../data/demoData'
import type { Lead, PageId } from '../types'

const metricIcons = { building: Building2, send: Send, message: MessageCircle, heart: Heart, file: FileText, chart: ChartNoAxesCombined }
const chartPoints = '0,91 42,75 84,82 126,53 168,64 210,41 252,49 294,25 336,34 378,12 420,23'
const responsePoints = '0,114 42,96 84,103 126,78 168,87 210,63 252,70 294,48 336,55 378,35 420,42'

type Props = { leads: Lead[]; onNavigate: (page: PageId) => void; onToast: (message: string) => void }

export function DashboardPage({ leads, onNavigate, onToast }: Props) {
  const [period, setPeriod] = useState('Últimos 30 dias')
  const [rangeOpen, setRangeOpen] = useState(false)

  const exportReport = () => {
    const csv = ['Métrica,Valor', ...metrics.map((metric) => `${metric.label},${metric.value}`)].join('\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'gs-smart-leads-relatorio.csv'
    link.click()
    URL.revokeObjectURL(url)
    onToast('Relatório exportado em CSV.')
  }

  return (
    <div className="dashboard-page">
      <div className="page-heading">
        <div><p className="eyebrow">SÁBADO, 28 DE NOVEMBRO DE 2026</p><h1>Bom dia, Gustavo <span>✦</span></h1><p className="page-subtitle">Acompanhe o desempenho da sua prospecção em um só lugar.</p></div>
        <div className="heading-actions">
          <div className="range-wrap">
            <button className="button button-secondary" type="button" onClick={() => setRangeOpen((open) => !open)}>{period}<span className="chevron-down">⌄</span></button>
            {rangeOpen && <div className="range-menu">{['Últimos 7 dias', 'Últimos 30 dias', 'Últimos 90 dias'].map((option) => <button key={option} type="button" onClick={() => { setPeriod(option); setRangeOpen(false) }}>{option}</button>)}</div>}
          </div>
          <button className="button button-primary" type="button" onClick={exportReport}><ArrowDownRight size={16} /> Exportar relatório</button>
        </div>
      </div>

      <section className="metrics-grid" aria-label="Indicadores">
        {metrics.map((metric) => {
          const Icon = metricIcons[metric.icon as keyof typeof metricIcons]
          return <article className="metric-card" key={metric.label}>
            <div className="metric-top"><span className={`metric-icon tone-${metric.tone}`}><Icon size={17} /></span><button aria-label={`Mais opções: ${metric.label}`} className="subtle-icon-button" type="button" onClick={() => onToast(`Indicador: ${metric.label}`)}><MoreHorizontal size={19} /></button></div>
            <div className="metric-value">{metric.value}</div><div className="metric-label">{metric.label}</div>
            <div className="metric-change"><span><ArrowUpRight size={13} />{metric.change}</span><small>{metric.detail}</small></div>
          </article>
        })}
      </section>

      <section className="analytics-grid">
        <article className="panel performance-panel">
          <div className="panel-heading"><div><h2>Desempenho da prospecção</h2><p>Volume de atividade e engajamento ao longo do tempo</p></div><button className="subtle-icon-button" type="button" aria-label="Mais opções do gráfico" onClick={() => onToast('Desempenho atualizado em tempo real.') }><MoreHorizontal size={20} /></button></div>
          <div className="chart-legend"><span><i className="legend-green" />Mensagens enviadas</span><span><i className="legend-blue" />Respostas recebidas</span></div>
          <div className="line-chart">
            <div className="chart-y-labels"><span>1.000</span><span>750</span><span>500</span><span>250</span><span>0</span></div>
            <div className="chart-plot">
              <div className="chart-grid-lines"><i /><i /><i /><i /><i /></div>
              <svg viewBox="0 0 420 140" preserveAspectRatio="none" role="img" aria-label="Gráfico de mensagens enviadas e respostas recebidas">
                <defs><linearGradient id="greenArea" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#10b981" stopOpacity=".18" /><stop offset="100%" stopColor="#10b981" stopOpacity="0" /></linearGradient></defs>
                <polygon points={`0,140 ${chartPoints} 420,140`} fill="url(#greenArea)" />
                <polyline points={responsePoints} fill="none" stroke="#64748b" strokeWidth="2" strokeDasharray="4 5" vectorEffect="non-scaling-stroke" />
                <polyline points={chartPoints} fill="none" stroke="#10b981" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
                <circle cx="378" cy="12" r="4" fill="#10b981" stroke="#141a20" strokeWidth="2" vectorEffect="non-scaling-stroke" />
              </svg>
              <div className="chart-x-labels"><span>01 Nov</span><span>07 Nov</span><span>14 Nov</span><span>21 Nov</span><span>28 Nov</span></div>
            </div>
          </div>
        </article>
        <article className="panel lead-status-panel">
          <div className="panel-heading"><div><h2>Status dos leads</h2><p>Distribuição atual do funil</p></div><button className="subtle-icon-button" type="button" aria-label="Mais opções de status" onClick={() => onNavigate('leads')}><MoreHorizontal size={20} /></button></div>
          <div className="donut-area"><div className="donut-chart"><div className="donut-center"><strong>1.284</strong><span>Total de leads</span></div></div></div>
          <div className="status-legend">
            <div><span className="status-label"><i className="status-dot dot-interested" />Interessados</span><strong>384 <small>30%</small></strong></div>
            <div><span className="status-label"><i className="status-dot dot-proposal" />Proposta enviada</span><strong>126 <small>10%</small></strong></div>
            <div><span className="status-label"><i className="status-dot dot-conversation" />Em conversa</span><strong>308 <small>24%</small></strong></div>
            <div><span className="status-label"><i className="status-dot dot-new" />Novos leads</span><strong>466 <small>36%</small></strong></div>
          </div>
        </article>
      </section>

      <section className="panel leads-panel">
        <div className="panel-heading leads-heading"><div><h2>Leads recentes</h2><p>Os contatos mais recentes do seu funil</p></div><button className="text-button" type="button" onClick={() => onNavigate('leads')}>Ver todos <ArrowRight size={15} /></button></div>
        <div className="table-scroll"><table className="leads-table"><thead><tr><th>CONTATO</th><th>SEGMENTO</th><th>STATUS</th><th>VALOR ESTIMADO</th><th /></tr></thead><tbody>
          {leads.length ? leads.slice(0, 5).map((lead) => <tr key={lead.id}><td><div className="lead-person"><Avatar initials={lead.initials} color={lead.color} /><span><strong>{lead.name}</strong><small>{lead.company}</small></span></div></td><td>{lead.segment}</td><td><span className={`lead-status status-${lead.status.toLowerCase().replaceAll(' ', '-')}`}><i />{lead.status}</span></td><td className="value-cell">{lead.value}</td><td><button className="subtle-icon-button row-action" type="button" aria-label={`Abrir ${lead.name}`} onClick={() => onNavigate('leads')}><ArrowRight size={16} /></button></td></tr>) : <tr><td className="empty-row" colSpan={5}>Nenhum lead encontrado para esta pesquisa.</td></tr>}
        </tbody></table></div>
        <div className="table-footer"><span>Mostrando {Math.min(leads.length, 5)} de 1.284 leads</span><button className="text-button" type="button" onClick={() => onNavigate('conversations')}><Users size={15} /> Abrir central de conversas</button></div>
      </section>
    </div>
  )
}
