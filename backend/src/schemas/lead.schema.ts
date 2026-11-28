import { LeadStatus } from '../generated/prisma/client.js'
import { z } from 'zod'

const optionalText = (max: number) => z.string().trim().max(max).nullable().optional()

export const createLeadSchema = z.object({
  name: z.string().trim().min(1).max(160),
  company: optionalText(180),
  email: z.string().trim().email().max(254).nullable().optional(),
  phone: optionalText(40),
  segment: optionalText(120),
  status: z.enum(LeadStatus).optional(),
  source: optionalText(120),
  estimatedValue: z.number().finite().min(0).max(9_999_999_999.99).nullable().optional(),
  notes: z.string().trim().max(10_000).nullable().optional(),
})

export const updateLeadSchema = createLeadSchema.partial().refine(
  (value) => Object.keys(value).length > 0,
  'Informe ao menos um campo para atualizar.',
)

export const leadIdParamsSchema = z.object({ id: z.string().uuid() })

export const listLeadsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  status: z.enum(LeadStatus).optional(),
  search: z.string().trim().max(120).optional(),
})

export type CreateLeadInput = z.infer<typeof createLeadSchema>
export type UpdateLeadInput = z.infer<typeof updateLeadSchema>
