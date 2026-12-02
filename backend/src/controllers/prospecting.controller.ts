import type { RequestHandler } from 'express'
import { getAuthenticatedUser } from '../services/request-user.service.js'
import { enrichProspect, getProspectingUsage, importProspectAsLead, searchProspects } from '../services/prospecting.service.js'
import type { ProspectingSearchInput } from '../schemas/prospecting.schema.js'

export function createSearchController(service: typeof searchProspects = searchProspects): RequestHandler<Record<string, string>, unknown, ProspectingSearchInput> {
  return async (req, res) => {
    const { id } = getAuthenticatedUser(req)
    res.status(200).json(await service(req.body, id, String(req.id)))
  }
}
export const search = createSearchController()

export const usage: RequestHandler = async (req, res) => {
  const { id } = getAuthenticatedUser(req)
  res.status(200).json(await getProspectingUsage(id))
}

export const enrich: RequestHandler<{ searchId: string; businessId: string }> = async (req, res) => {
  const { id } = getAuthenticatedUser(req)
  res.status(200).json(await enrichProspect(req.params.searchId, req.params.businessId, id, req.body.cnpj))
}

export const importAsLead: RequestHandler<{ searchId: string; businessId: string }> = async (req, res) => {
  const { id } = getAuthenticatedUser(req)
  const result = await importProspectAsLead(req.params.searchId, req.params.businessId, id, req.body.notes)
  res.status(result.alreadyAdded ? 200 : 201).json(result)
}
