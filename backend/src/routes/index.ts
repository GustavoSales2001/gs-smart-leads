import { Router } from 'express'
import { healthCheck } from '../controllers/health.controller.js'
import { authRouter } from './auth.routes.js'
import { campaignRouter } from './campaign.routes.js'
import { conversationRouter } from './conversation.routes.js'
import { leadRouter } from './lead.routes.js'
import { notificationRouter } from './notification.routes.js'
import { prospectingRouter } from './prospecting.routes.js'

export const apiRouter = Router()

apiRouter.get('/health', healthCheck)
apiRouter.use('/auth', authRouter)
apiRouter.use('/leads', leadRouter)
apiRouter.use('/conversations', conversationRouter)
apiRouter.use('/notifications', notificationRouter)
apiRouter.use('/campaigns', campaignRouter)
apiRouter.use('/prospecting', prospectingRouter)
