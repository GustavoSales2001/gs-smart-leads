import { Router } from 'express'
import { create, list, remove, update } from '../controllers/campaign.controller.js'
import { authenticate } from '../middlewares/auth.middleware.js'
import { validateBody, validateParams } from '../middlewares/validate.middleware.js'
import {
  campaignIdParamsSchema, createCampaignSchema, updateCampaignSchema,
} from '../schemas/campaign.schema.js'

export const campaignRouter = Router()

campaignRouter.use(authenticate)
campaignRouter.get('/', list)
campaignRouter.post('/', validateBody(createCampaignSchema), create)
campaignRouter.patch('/:id', validateParams(campaignIdParamsSchema), validateBody(updateCampaignSchema), update)

campaignRouter.delete("/:id", validateParams(campaignIdParamsSchema), remove)
