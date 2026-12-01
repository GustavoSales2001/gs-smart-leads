import type { RequestHandler } from 'express'
import {
  campaignIdParamsSchema,
  createCampaignSchema,
  listCampaignsQuerySchema,
  updateCampaignSchema,
} from '../schemas/campaign.schema.js'
import { createCampaign, deleteCampaign, listCampaigns, updateCampaign } from '../services/campaign.service.js'
import { getAuthenticatedUser } from '../services/request-user.service.js'

export const list: RequestHandler = async (req, res) => {
  const query = listCampaignsQuerySchema.parse(req.query)
  const { id: ownerId } = getAuthenticatedUser(req)
  const result = await listCampaigns(ownerId, {
    page: query.page,
    limit: query.limit,
    ...(query.status !== undefined ? { status: query.status } : {}),
  })
  res.status(200).json(result)
}

export const create: RequestHandler = async (req, res) => {
  const input = createCampaignSchema.parse(req.body)
  const { id: ownerId } = getAuthenticatedUser(req)
  const campaign = await createCampaign(input, ownerId)
  res.status(201).json({ item: campaign })
}

export const update: RequestHandler<{ id: string }> = async (req, res) => {
  const input = updateCampaignSchema.parse(req.body)
  const { id: ownerId } = getAuthenticatedUser(req)
  const { id } = campaignIdParamsSchema.parse(req.params)
  const campaign = await updateCampaign(id, input, ownerId)
  res.status(200).json({ item: campaign })
}

export const remove: RequestHandler<{ id: string }> = async (req, res) => {
  const { id: ownerId } = getAuthenticatedUser(req)
  const { id } = campaignIdParamsSchema.parse(req.params)
  await deleteCampaign(id, ownerId)
  res.status(204).send()
}
