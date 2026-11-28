import type { Contact, Lead, PageId } from '../types'

export const navItems: { id: PageId; label: string; icon: string }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: 'layout' },
  { id: 'prospecting', label: 'Prospecção', icon: 'target' },
  { id: 'conversations', label: 'Conversas', icon: 'message' },
  { id: 'leads', label: 'Leads', icon: 'users' },
  { id: 'campaigns', label: 'Campanhas', icon: 'send' },
  { id: 'ai', label: 'IA', icon: 'sparkles' },
  { id: 'settings', label: 'Configurações', icon: 'settings' },
]

export const leads: Lead[] = [
  { id: 'l1', name: 'Mariana Costa', company: 'Studio Forma', segment: 'Arquitetura', status: 'Interessado', value: 'R$ 8.400', initials: 'MC', color: 'rose' },
  { id: 'l2', name: 'Rafael Mendes', company: 'Mendes & Co.', segment: 'Consultoria', status: 'Proposta enviada', value: 'R$ 12.000', initials: 'RM', color: 'blue' },
  { id: 'l3', name: 'Camila Rocha', company: 'Ateliê Rocha', segment: 'Design', status: 'Em conversa', value: 'R$ 5.200', initials: 'CR', color: 'amber' },
  { id: 'l4', name: 'Pedro Almeida', company: 'Almeida Imóveis', segment: 'Imobiliário', status: 'Novo', value: 'R$ 3.800', initials: 'PA', color: 'green' },
]

export const contacts: Contact[] = [
  {
    id: 'c1', name: 'Mariana Costa', company: 'Studio Forma', role: 'Diretora de criação', phone: '+55 11 98765-4321', email: 'mariana@studioforma.com.br', initials: 'MC', color: 'rose', time: '10:42', lastMessage: 'Pode me mandar uma proposta?', unread: 2,
    messages: [
      { id: 'm1', body: 'Olá, Mariana! Tudo bem? Vi o trabalho incrível do Studio Forma e queria apresentar uma ideia para vocês.', time: '10:18', direction: 'outgoing', read: true },
      { id: 'm2', body: 'Oi! Tudo ótimo, obrigada por entrar em contato 😊', time: '10:31', direction: 'incoming' },
      { id: 'm3', body: 'Estamos ajudando estúdios como o seu a atrair mais clientes com uma presença digital estratégica.', time: '10:35', direction: 'outgoing', read: true },
      { id: 'm4', body: 'Que interessante! Pode me mandar uma proposta?', time: '10:42', direction: 'incoming' },
    ],
  },
  {
    id: 'c2', name: 'Rafael Mendes', company: 'Mendes & Co.', role: 'Sócio fundador', phone: '+55 11 97654-3210', email: 'rafael@mendes.co', initials: 'RM', color: 'blue', time: '09:56', lastMessage: 'Vou analisar e te retorno amanhã.', unread: 0,
    messages: [
      { id: 'm5', body: 'Rafael, preparei uma proposta pensando no momento atual da Mendes & Co.', time: '09:40', direction: 'outgoing', read: true },
      { id: 'm6', body: 'Vou analisar e te retorno amanhã.', time: '09:56', direction: 'incoming' },
    ],
  },
  {
    id: 'c3', name: 'Camila Rocha', company: 'Ateliê Rocha', role: 'Proprietária', phone: '+55 21 99876-5432', email: 'camila@atelierocha.com.br', initials: 'CR', color: 'amber', time: 'Ontem', lastMessage: 'Adorei a ideia, vamos conversar!', unread: 1,
    messages: [
      { id: 'm7', body: 'Adorei a ideia, vamos conversar!', time: '16:20', direction: 'incoming' },
    ],
  },
  {
    id: 'c4', name: 'Pedro Almeida', company: 'Almeida Imóveis', role: 'Gerente comercial', phone: '+55 31 98765-1122', email: 'pedro@almeidaimoveis.com.br', initials: 'PA', color: 'green', time: 'Ontem', lastMessage: 'Obrigado pelo contato!', unread: 0,
    messages: [
      { id: 'm8', body: 'Obrigado pelo contato!', time: '14:08', direction: 'incoming' },
    ],
  },
]

export const metrics = [
  { label: 'Estabelecimentos', value: '1.284', change: '+12,8%', icon: 'building', tone: 'green', detail: 'vs. mês anterior' },
  { label: 'Mensagens enviadas', value: '8.492', change: '+8,2%', icon: 'send', tone: 'blue', detail: 'vs. mês anterior' },
  { label: 'Respostas recebidas', value: '2.106', change: '+18,4%', icon: 'message', tone: 'violet', detail: 'vs. mês anterior' },
  { label: 'Clientes interessados', value: '384', change: '+6,1%', icon: 'heart', tone: 'orange', detail: 'vs. mês anterior' },
  { label: 'Propostas enviadas', value: '126', change: '+14,3%', icon: 'file', tone: 'cyan', detail: 'vs. mês anterior' },
  { label: 'Conversões', value: '48', change: '+22,5%', icon: 'chart', tone: 'pink', detail: 'vs. mês anterior' },
]
