import type { RequestHandler } from 'express'
import {
  createConversationSchema,
  createMessageSchema,
  listConversationsQuerySchema,
  listMessagesQuerySchema,
  updateConversationSchema,
} from '../schemas/conversation.schema.js'
import {
  createConversation, createMessage, deleteConversation, listConversations, listMessages, updateConversation,
} from '../services/conversation.service.js'
import { getAuthenticatedUser } from '../services/request-user.service.js'

export const list: RequestHandler = async (req, res) => {
  const query = listConversationsQuerySchema.parse(req.query)
  const result = await listConversations({
    page: query.page,
    limit: query.limit,
    ...(query.status !== undefined ? { status: query.status } : {}),
  })
  res.status(200).json(result)
}

export const create: RequestHandler = async (req, res) => {
  const input = createConversationSchema.parse(req.body)
  const { id } = getAuthenticatedUser(req)
  const conversation = await createConversation(input, id)
  res.status(201).json({ item: conversation })
}

export const update: RequestHandler<{ id: string }> = async (req, res) => {
  const input = updateConversationSchema.parse(req.body)
  const conversation = await updateConversation(req.params.id, input)
  res.status(200).json({ item: conversation })
}

export const messages: RequestHandler<{ id: string }> = async (req, res) => {
  const query = listMessagesQuerySchema.parse(req.query)
  const result = await listMessages(req.params.id, query)
  res.status(200).json(result)
}

export const addMessage: RequestHandler<{ id: string }> = async (req, res) => {
  const input = createMessageSchema.parse(req.body)
  const { id: authorId } = getAuthenticatedUser(req)
  const message = await createMessage(req.params.id, input, authorId)
  res.status(201).json({ item: message })
}

export const remove: RequestHandler<{ id: string }> = async (req, res) => {
  await deleteConversation(req.params.id)
  res.status(204).send()
}
