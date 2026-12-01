import { useState } from 'react'
import {
  ArrowRight, Check, ChevronDown, Filter, Globe2, Plus, Search, Settings2,
  Sparkles, Target, Users, WandSparkles,
} from 'lucide-react'
import { Avatar } from '../components/Avatar'
import type { Lead, PageId } from '../types'
import type { ApiCampaign } from '../api'

type Props = {
  page: PageId
  leads: Lead[]
  campaigns: ApiCampaign[]
  onAddLead: () => void
  onCreateCampaign: () => void
  onStartConversation: (id: string) => void
  onUpdateLead: (id: string, status: 'NEW' | 'CONTACTED' | 'INTERESTED' | 'PROPOSAL_SENT' | 'CONVERTED' | 'LOST') => void
  onDeleteLead: (id: string) => void
  onUpdateCampaign: (id: string, status: string) => void
  onDeleteCampaign: (id: string) => void
  onNavigate: (page: PageId) => void
  onToast: (message: string) => void
}

const sectionContent: Record<Exclude<PageId, 'dashboard' | 'conversations'>, { eyebrow: string; title: string; description: string }> = {
  prospecting: { eyebrow: 'ENCONTRE NOVAS OPORTUNIDADES', title: 'Prospecção inteligente', description: 'Descubra estabelecimentos e transforme empresas em novos clientes.' },
  leads: { eyebrow: 'SEU FUNIL COMERCIAL', title: 'Gestão de leads', description: 'Acompanhe cada oportunidade e mantenha seu pipeline em movimento.' },
  campaigns: { eyebrow: 'COMUNICAÇÃO QUE CONVERTE', title: 'Campanhas', description: 'Crie e acompanhe campanhas de prospecção personalizadas.' },
  ai: { eyebrow: 'INTELIGÊNCIA ARTIFICIAL', title: 'Seu copiloto de vendas', description: 'Use IA para qualificar oportunidades e criar mensagens mais relevantes.' },
  settings: { eyebrow: 'PREFERÊNCIAS DO WORKSPACE', title: 'Configurações', description: 'Gerencie suas preferências e personalize sua experiência.' },
}

export function WorkspacePage({ page, leads, campaigns, onAddLead, onCreateCampaign, onStartConversation, onUpdateLead, onDeleteLead, onUpdateCampaign, onDeleteCampaign, onNavigate, onToast }: Props) {
  const [settings, setSettings] = useState({ notifications: true, dailySummary: false, aiSuggestions: true })
  const [aiGenerated, setAiGenerated] = useState(false)
  const content = sectionContent[page as keyof typeof sectionContent]

  return <div className="workspace-page">
    <div className="page-heading workspace-heading"><div><p className="eyebrow">{content.eyebrow}</p><h1>{content.title}</h1><p className="page-subtitle">{content.description}</p></div>
      {page === 'leads' && <button className="button button-primary" type="button" onClick={onAddLead}><Plus size={16} /> Adicionar lead</button>}
      {page === 'campaigns' && <button className="button button-primary" type="button" onClick={onCreateCampaign}><Plus size={16} /> Nova campanha</button>}
      {page === 'prospecting' && <button className="button button-primary" type="button" onClick={() => onToast('Busca de estabelecimentos iniciada. Você verá os resultados aqui em breve.')}><Search size={16} /> Buscar empresas</button>}
    </div>
    {page === 'leads' && <section className="panel workspace-panel">
      <div className="list-toolbar"><label className="local-search"><Search size={15} /><span>Leads filtrados pela pesquisa do cabeçalho</span></label><button className="button button-secondary small-button" type="button" onClick={() => onToast('Filtros de leads: status, origem e período.')}><Filter size={15} /> Filtros <ChevronDown size={14} /></button></div>
      <div className="table-scroll"><table className="leads-table"><thead><tr><th>CONTATO</th><th>SEGMENTO</th><th>STATUS</th><th>VALOR ESTIMADO</th><th>AÇÕES</th></tr></thead><tbody>{leads.map((lead) => <tr key={lead.id}><td><div className="lead-person"><Avatar initials={lead.initials} color={lead.color} /><span><strong>{lead.name}</strong><small>{lead.company}</small></span></div></td><td>{lead.segment}</td><td><select aria-label={`Status de ${lead.name}`} value={({ 'Novo': 'NEW', 'Em conversa': 'CONTACTED', 'Interessado': 'INTERESTED', 'Proposta enviada': 'PROPOSAL_SENT', 'Convertido': 'CONVERTED', 'Perdido': 'LOST' } as Record<string, string>)[lead.status] || 'NEW'} onChange={(event) => onUpdateLead(lead.id, event.target.value as 'NEW' | 'CONTACTED' | 'INTERESTED' | 'PROPOSAL_SENT' | 'CONVERTED' | 'LOST')}><option value="NEW">Novo</option><option value="CONTACTED">Em conversa</option><option value="INTERESTED">Interessado</option><option value="PROPOSAL_SENT">Proposta enviada</option><option value="CONVERTED">Convertido</option><option value="LOST">Perdido</option></select></td><td className="value-cell">{lead.value}</td><td><button className="subtle-icon-button row-action" type="button" aria-label={`Iniciar conversa com ${lead.name}`} onClick={() => onStartConversation(lead.id)}><ArrowRight size={16} /></button><button className="subtle-icon-button row-action" type="button" aria-label={`Excluir ${lead.name}`} onClick={() => onDeleteLead(lead.id)}>×</button></td></tr>)}</tbody></table></div>
    </section>}
    {page === 'prospecting' && <div className="prospecting-grid">
      <section className="panel prospect-search-panel"><div className="prospect-icon"><Target size={20} /></div><h2>Encontre seu próximo cliente</h2><p>Pesquise empresas por segmento, localização e tamanho para criar uma lista de prospecção qualificada.</p><div className="prospect-fields"><label><span>Segmento</span><select defaultValue=""><option value="" disabled>Selecione um segmento</option><option>Arquitetura e design</option><option>Imobiliário</option><option>Consultoria</option><option>Saúde e bem-estar</option></select></label><label><span>Localização</span><div className="input-with-icon"><Globe2 size={15} /><input placeholder="Cidade ou estado" /></div></label></div><button className="button button-primary" type="button" onClick={() => onToast('Busca de demonstração pronta. Conecte sua fonte de dados para ver empresas.')}><Search size={16} /> Encontrar empresas</button></section>
      <section className="panel prospect-tip"><span className="tip-icon"><Sparkles size={17} /></span><h2>Prospecção que faz sentido</h2><p>Use filtros específicos para encontrar negócios que realmente precisam da sua solução.</p><div className="tip-stat"><strong>1.284</strong><span>estabelecimentos já cadastrados</span></div><button className="text-button" type="button" onClick={() => onNavigate('leads')}>Ver meus leads <ArrowRight size={15} /></button></section>
    </div>}
    {page === 'campaigns' && <div className="campaign-grid">
      {campaigns.map((campaign) => <article className="panel campaign-card" key={campaign.id}><div className="campaign-card-head"><span className="campaign-type-icon"><WandSparkles size={17} /></span><span className="campaign-status draft"><i /> {campaign.status}</span></div><h2>{campaign.name}</h2><p>{campaign.messageTemplate}</p><div className="campaign-metrics"><span>{campaign.scheduledAt ? new Date(campaign.scheduledAt).toLocaleString('pt-BR') : 'Sem agendamento'}</span><span>Dados de envio indisponíveis</span></div><div className="campaign-card-footer"><select aria-label={`Status de ${campaign.name}`} value={campaign.status} onChange={(event) => onUpdateCampaign(campaign.id, event.target.value)}><option value="DRAFT">Rascunho</option><option value="SCHEDULED">Agendada</option><option value="ACTIVE">Ativa</option><option value="PAUSED">Pausada</option><option value="COMPLETED">Concluída</option><option value="CANCELLED">Cancelada</option></select><button type="button" className="text-button" onClick={() => onDeleteCampaign(campaign.id)}>Excluir</button></div></article>)}
      <button className="new-campaign-card" type="button" onClick={onCreateCampaign}><span><Plus size={21} /></span><strong>Criar nova campanha</strong><small>Comece uma nova conversa com seus leads</small></button>
    </div>}
    {page === 'ai' && <div className="ai-grid">
      <section className="panel ai-assistant"><div className="ai-title"><span className="ai-spark"><Sparkles size={20} /></span><div><h2>Assistente de vendas</h2><p>Pronto para ajudar seu time a fechar mais negócios.</p></div><span className="ai-online"><i /> Online</span></div><div className="ai-prompt"><span>O que você gostaria de fazer?</span><div className="ai-prompt-options"><button type="button" onClick={() => setAiGenerated(true)}><WandSparkles size={16} /><span><strong>Criar uma mensagem</strong><small>Personalize sua abordagem</small></span><ArrowRight size={15} /></button><button type="button" onClick={() => onToast('A IA analisou 384 leads interessados. 42 têm alta chance de conversão.')}><Users size={16} /><span><strong>Encontrar oportunidades</strong><small>Priorize leads quentes</small></span><ArrowRight size={15} /></button><button type="button" onClick={() => onToast('Resumo: sua taxa de resposta cresceu 18,4% neste mês.')}><Settings2 size={16} /><span><strong>Analisar desempenho</strong><small>Insights do seu funil</small></span><ArrowRight size={15} /></button></div>{aiGenerated && <div className="generated-response"><strong>Sugestão de abordagem</strong><p>Olá, {leads[0]?.name.split(' ')[0] ?? 'tudo bem'}! Vi o trabalho da {leads[0]?.company ?? 'sua empresa'} e acredito que podemos ajudar a atrair mais clientes com uma estratégia digital personalizada. Podemos conversar?</p><button className="text-button" type="button" onClick={() => onNavigate('conversations')}>Usar na conversa <ArrowRight size={14} /></button></div>}</div><div className="ai-disclaimer">A IA pode cometer erros. Revise as sugestões antes de enviar.</div></section>
      <section className="panel ai-insight"><span className="insight-icon"><Sparkles size={17} /></span><h2>Insight da semana</h2><p>Leads do segmento de arquitetura respondem <strong>2,4× mais</strong> quando abordados entre 9h e 11h.</p><button className="text-button" type="button" onClick={() => onToast('Dica salva para sua próxima campanha.')}>Aplicar recomendação <ArrowRight size={14} /></button></section>
    </div>}
    {page === 'settings' && <section className="panel settings-panel"><div className="settings-section-head"><div className="settings-icon"><Settings2 size={18} /></div><div><h2>Preferências gerais</h2><p>Controle como você recebe atualizações e sugestões.</p></div></div>
      {[{ key: 'notifications', title: 'Notificações no aplicativo', description: 'Receba alertas sobre novos leads e respostas.' }, { key: 'dailySummary', title: 'Resumo diário por e-mail', description: 'Receba um resumo do desempenho da sua equipe.' }, { key: 'aiSuggestions', title: 'Sugestões de IA', description: 'Exiba recomendações inteligentes para o seu time.' }].map((item) => <div className="setting-row" key={item.key}><span><strong>{item.title}</strong><small>{item.description}</small></span><button type="button" role="switch" aria-checked={settings[item.key as keyof typeof settings]} className={`toggle-switch ${settings[item.key as keyof typeof settings] ? 'toggle-on' : ''}`} onClick={() => setSettings((current) => ({ ...current, [item.key]: !current[item.key as keyof typeof current] }))}><i /></button></div>)}
      <div className="settings-section-head team-head"><div className="settings-icon"><Users size={18} /></div><div><h2>Seu workspace</h2><p>GS Soluções Digitais · Plano Pro</p></div><button className="button button-secondary small-button" type="button" onClick={() => onToast('Configurações do workspace abertas.')}>Gerenciar workspace <ArrowRight size={14} /></button></div>
      <div className="workspace-members"><span className="member-avatar">GS</span><span><strong>Gustavo Silva</strong><small>Administrador · admin@gssolucoes.com.br</small></span><span className="member-role"><Check size={13} /> Administrador</span></div>
    </section>}
  </div>
}
