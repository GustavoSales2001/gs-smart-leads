import {
  ConversationChannel, ConversationStatus, MessageDirection,
} from '../generated/prisma/client.js'
import { z } from 'zod'

export const createConversationSchema = z.object({
  leadId: z.string().uuid().nullable().optional(),
  channel: z.enum(ConversationChannel).default(ConversationChannel.WHATSAPP),
  subject: z.string().trim().max(180).nullable().optional(),
  status: z.enum(ConversationStatus).default(ConversationStatus.OPEN),
})

export const updateConversationSchema = z.object({
  status: z.enum(ConversationStatus),
})

export const createMessageSchema = z.object({
  direction: z.enum(MessageDirection),
  body: z.string().trim().min(1).max(10_000),
})

export const conversationIdParamsSchema = z.object({ id: z.string().uuid() })

export const listConversationsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  status: z.enum(ConversationStatus).optional(),
})

export const listMessagesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
})

export type CreateConversationInput = z.infer<typeof createConversationSchema>
export type UpdateConversationInput = z.infer<typeof updateConversationSchema>
export type CreateMessageInput = z.infer<typeof createMessageSchema>
