import {
  ConversationStatus, MessageDirection, MessageStatus, Prisma,
} from '../generated/prisma/client.js'
import { prisma } from '../config/database.js'
import type {
  CreateConversationInput,
  CreateMessageInput,
  UpdateConversationInput,
} from '../schemas/conversation.schema.js'
import { AppError } from './app-error.js'
import { logger } from '../config/logger.js'

export async function listConversations(options: { page: number; limit: number; status?: ConversationStatus }) {
  const where: Prisma.ConversationWhereInput = options.status ? { status: options.status } : {}
  const skip = (options.page - 1) * options.limit
  const [items, total] = await prisma.$transaction([
    prisma.conversation.findMany({
      where,
      skip,
      take: options.limit,
      orderBy: [{ lastMessageAt: 'desc' }, { createdAt: 'desc' }],
      include: {
        lead: { select: { id: true, name: true, company: true, email: true, phone: true, status: true } },
        _count: { select: { messages: true } },
      },
    }),
    prisma.conversation.count({ where }),
  ])

  logger.info({ operation: 'conversation.list', count: items.length, total, page: options.page }, 'Conversas consultadas')
  return {
    items,
    pagination: { page: options.page, limit: options.limit, total, totalPages: Math.ceil(total / options.limit) },
  }
}

export async function createConversation(input: CreateConversationInput, assigneeId: string) {
  const conversation = await prisma.conversation.create({
    data: {
      assigneeId,
      channel: input.channel,
      status: input.status,
      ...(input.leadId !== undefined ? { leadId: input.leadId } : {}),
      ...(input.subject !== undefined ? { subject: input.subject } : {}),
    },
    include: { lead: { select: { id: true, name: true, company: true } } },
  })
  logger.info({ operation: 'conversation.create', conversationId: conversation.id, leadId: conversation.leadId }, 'Conversa criada')
  return conversation
}

export async function updateConversation(id: string, input: UpdateConversationInput) {
  const conversation = await prisma.conversation.update({ where: { id }, data: input })
  logger.info({ operation: 'conversation.update', conversationId: id, status: conversation.status }, 'Conversa atualizada')
  return conversation
}

export async function listMessages(id: string, options: { page: number; limit: number }) {
  const conversation = await prisma.conversation.findUnique({ where: { id }, select: { id: true } })
  if (!conversation) throw new AppError('Conversa não encontrada.', 404, 'CONVERSATION_NOT_FOUND')

  const skip = (options.page - 1) * options.limit
  const [items, total] = await prisma.$transaction([
    prisma.message.findMany({ where: { conversationId: id }, skip, take: options.limit, orderBy: { createdAt: 'asc' } }),
    prisma.message.count({ where: { conversationId: id } }),
  ])

  logger.info({ operation: 'message.list', conversationId: id, count: items.length, total, page: options.page }, 'Mensagens consultadas')
  return {
    items,
    pagination: { page: options.page, limit: options.limit, total, totalPages: Math.ceil(total / options.limit) },
  }
}

export async function createMessage(id: string, input: CreateMessageInput, authorId: string) {
  const conversation = await prisma.conversation.findUnique({ where: { id }, select: { id: true } })
  if (!conversation) throw new AppError('Conversa não encontrada.', 404, 'CONVERSATION_NOT_FOUND')

  const isInbound = input.direction === MessageDirection.INBOUND
  const now = new Date()
  return prisma.$transaction(async (transaction) => {
    const message = await transaction.message.create({
      data: {
        conversationId: id,
        authorId: isInbound ? null : authorId,
        direction: input.direction,
        status: isInbound ? MessageStatus.RECEIVED : MessageStatus.QUEUED,
        body: input.body,
        ...(isInbound ? { receivedAt: now } : {}),
      },
    })
    await transaction.conversation.update({
      where: { id },
      data: {
        lastMessageAt: now,
        ...(isInbound ? { status: ConversationStatus.OPEN } : {}),
      },
    })
    logger.info({ operation: 'message.create', conversationId: id, messageId: message.id, direction: message.direction, status: message.status }, 'Mensagem registrada')
    return message
  })
}

export async function deleteConversation(id: string) {
  const deleted = await prisma.conversation.delete({ where: { id }, select: { id: true } })
  logger.info({ operation: 'conversation.delete', conversationId: id }, 'Conversa excluída')
  return deleted
}
