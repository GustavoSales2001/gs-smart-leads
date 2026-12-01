import { Router } from 'express'
import type { RequestHandler } from 'express'
import rateLimit from 'express-rate-limit'
import { authenticate as authenticateRequest } from '../middlewares/auth.middleware.js'
import { validateBody, validateParams } from '../middlewares/validate.middleware.js'
import { enrich, importAsLead, search, usage } from '../controllers/prospecting.controller.js'
import { enrichProspectSchema, importProspectSchema, prospectingParamsSchema, prospectingSearchSchema } from '../schemas/prospecting.schema.js'

type ProspectingRouteHandlers = {
  authenticate?: RequestHandler
  search?: RequestHandler
  usage?: RequestHandler
  enrich?: RequestHandler
  importAsLead?: RequestHandler
}

export function createProspectingRouter(handlers: ProspectingRouteHandlers = {}) {
  const router = Router()
  router.use(handlers.authenticate ?? authenticateRequest)
  router.get('/usage', handlers.usage ?? usage)
  router.post('/search', rateLimit({ windowMs: 10 * 60 * 1000, limit: 5, standardHeaders: true, legacyHeaders: false, handler: (_req, res) => { res.status(429).json({ error: { code: 'SEARCH_RATE_LIMIT', message: 'Limite temporário de pesquisas atingido. Aguarde alguns minutos.' } }) } }), validateBody(prospectingSearchSchema), handlers.search ?? search)
  router.post('/searches/:searchId/businesses/:businessId/enrich', validateParams(prospectingParamsSchema), validateBody(enrichProspectSchema), handlers.enrich ?? enrich)
  router.post('/searches/:searchId/businesses/:businessId/lead', validateParams(prospectingParamsSchema), validateBody(importProspectSchema), handlers.importAsLead ?? importAsLead)
  return router
}

export const prospectingRouter = createProspectingRouter()
