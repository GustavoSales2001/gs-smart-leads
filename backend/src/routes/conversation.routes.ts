import { Router } from 'express'
import {
  addMessage, create, list, messages, remove, update,
} from '../controllers/conversation.controller.js'
import { authenticate } from '../middlewares/auth.middleware.js'
import { validateBody, validateParams } from '../middlewares/validate.middleware.js'
import {
  conversationIdParamsSchema, createConversationSchema, createMessageSchema, updateConversationSchema,
} from '../schemas/conversation.schema.js'

export const conversationRouter = Router()

conversationRouter.use(authenticate)
conversationRouter.get('/', list)
conversationRouter.post('/', validateBody(createConversationSchema), create)
conversationRouter.get('/:id/messages', validateParams(conversationIdParamsSchema), messages)
conversationRouter.post('/:id/messages', validateParams(conversationIdParamsSchema), validateBody(createMessageSchema), addMessage)
conversationRouter.patch('/:id', validateParams(conversationIdParamsSchema), validateBody(updateConversationSchema), update)
conversationRouter.delete('/:id', validateParams(conversationIdParamsSchema), remove)
