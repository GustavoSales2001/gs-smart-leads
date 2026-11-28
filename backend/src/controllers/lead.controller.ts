import type { RequestHandler } from 'express'
import type { CreateLeadInput, UpdateLeadInput } from '../schemas/lead.schema.js'
import {
  createLead, deleteLead, getLeadHistory, listLeads, updateLead,
} from '../services/lead.service.js'
import { getAuthenticatedUser } from '../services/request-user.service.js'
import { listLeadsQuerySchema } from '../schemas/lead.schema.js'

export const list: RequestHandler = async (req, res) => {
  const query = listLeadsQuerySchema.parse(req.query)
  const result = await listLeads({
    page: query.page,
    limit: query.limit,
    ...(query.status !== undefined ? { status: query.status } : {}),
    ...(query.search !== undefined ? { search: query.search } : {}),
  })
  res.status(200).json(result)
}

export const create: RequestHandler<Record<string, string>, unknown, CreateLeadInput> = async (req, res) => {
  const { id } = getAuthenticatedUser(req)
  const lead = await createLead(req.body, id)
  res.status(201).json({ item: lead })
}

export const update: RequestHandler<{ id: string }, unknown, UpdateLeadInput> = async (req, res) => {
  const { id: actorId } = getAuthenticatedUser(req)
  const lead = await updateLead(req.params.id, req.body, actorId)
  res.status(200).json({ item: lead })
}

export const history: RequestHandler<{ id: string }> = async (req, res) => {
  const items = await getLeadHistory(req.params.id)
  res.status(200).json({ items })
}

export const remove: RequestHandler<{ id: string }> = async (req, res) => {
  await deleteLead(req.params.id)
  res.status(204).send()
}
