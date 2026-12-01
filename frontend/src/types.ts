export type PageId = 'dashboard' | 'prospecting' | 'conversations' | 'leads' | 'campaigns' | 'ai' | 'settings'

export type Message = {
  id: string
  body: string
  time: string
  direction: 'incoming' | 'outgoing'
  read?: boolean
}

export type Contact = {
  id: string
  leadId?: string | null
  status?: string
  name: string
  company: string
  role: string
  phone: string
  email: string
  initials: string
  color: string
  time: string
  lastMessage: string
  unread: number
  messages: Message[]
}

export type Lead = {
  id: string
  name: string
  company: string
  segment: string
  status: string
  value: string
  initials: string
  color: string
}
