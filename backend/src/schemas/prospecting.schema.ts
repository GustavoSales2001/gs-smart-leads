import { z } from 'zod'

export const prospectingSearchSchema = z.object({
  city: z.string().trim().min(2).max(120),
  state: z.string().trim().min(2).max(100),
  segment: z.enum(['restaurants', 'beauty', 'health', 'mechanics', 'shops', 'gyms', 'real-estate', 'markets', 'other']),
  keyword: z.string().trim().max(120).optional().or(z.literal('')),
})

export const prospectingParamsSchema = z.object({ searchId: z.string().uuid(), businessId: z.string().uuid() })
export const enrichProspectSchema = z.object({ cnpj: z.string().trim().min(1).max(30).optional() })
export const importProspectSchema = z.object({ notes: z.string().trim().max(10_000).optional().nullable() })

export type ProspectingSearchInput = z.infer<typeof prospectingSearchSchema>
