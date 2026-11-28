import { CampaignStatus } from '../generated/prisma/client.js'
import { z } from 'zod'

const scheduledAtSchema = z.string().datetime({ offset: true }).nullable().optional()

export const createCampaignSchema = z.object({
  name: z.string().trim().min(1).max(160),
  messageTemplate: z.string().trim().min(1).max(10_000),
  status: z.enum(CampaignStatus).optional(),
  scheduledAt: scheduledAtSchema,
}).refine(
  (value) => value.status !== CampaignStatus.SCHEDULED || Boolean(value.scheduledAt),
  { message: 'Informe scheduledAt para campanhas agendadas.', path: ['scheduledAt'] },
)

export const updateCampaignSchema = z.object({
  name: z.string().trim().min(1).max(160).optional(),
  messageTemplate: z.string().trim().min(1).max(10_000).optional(),
  status: z.enum(CampaignStatus).optional(),
  scheduledAt: scheduledAtSchema,
}).refine(
  (value) => Object.keys(value).length > 0,
  'Informe ao menos um campo para atualizar.',
)

export const campaignIdParamsSchema = z.object({ id: z.string().uuid() })

export const listCampaignsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  status: z.enum(CampaignStatus).optional(),
})

export type CreateCampaignInput = z.infer<typeof createCampaignSchema>
export type UpdateCampaignInput = z.infer<typeof updateCampaignSchema>
