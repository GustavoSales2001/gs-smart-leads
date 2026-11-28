import { Router } from 'express'
import { list, markAllRead, markRead } from '../controllers/notification.controller.js'
import { authenticate } from '../middlewares/auth.middleware.js'
import { validateParams } from '../middlewares/validate.middleware.js'
import { notificationIdParamsSchema } from '../schemas/notification.schema.js'

export const notificationRouter = Router()

notificationRouter.use(authenticate)
notificationRouter.get('/', list)
notificationRouter.patch('/read-all', markAllRead)
notificationRouter.patch('/:id/read', validateParams(notificationIdParamsSchema), markRead)
