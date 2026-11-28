import { Router } from 'express'
import { create, history, list, remove, update } from '../controllers/lead.controller.js'
import { authenticate } from '../middlewares/auth.middleware.js'
import { validateBody, validateParams } from '../middlewares/validate.middleware.js'
import { createLeadSchema, leadIdParamsSchema, updateLeadSchema } from '../schemas/lead.schema.js'

export const leadRouter = Router()

leadRouter.use(authenticate)
leadRouter.get('/', list)
leadRouter.post('/', validateBody(createLeadSchema), create)
leadRouter.get('/:id/history', validateParams(leadIdParamsSchema), history)
leadRouter.patch('/:id', validateParams(leadIdParamsSchema), validateBody(updateLeadSchema), update)
leadRouter.delete('/:id', validateParams(leadIdParamsSchema), remove)
