import 'dotenv/config'
import { z } from 'zod'

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65_535).default(3000),
  DATABASE_URL: z.string().url().refine(
    (value) => ['postgres:', 'postgresql:'].includes(new URL(value).protocol),
    'DATABASE_URL deve usar o protocolo PostgreSQL.',
  ),
  JWT_SECRET: z.string().min(32),
  CORS_ORIGIN: z.string().default('http://localhost:5173').transform((value) => (
    value.split(',').map((origin) => origin.trim()).filter(Boolean)
  )),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  OVERPASS_API_URL: z.string().url().default('https://overpass-api.de/api/interpreter'),
  OVERPASS_FALLBACK_API_URL: z.string().url().default('https://ovp.dresel.systems/api-sa/interpreter'),
  NOMINATIM_API_URL: z.string().url().default('https://nominatim.openstreetmap.org/search'),
  PHOTON_API_URL: z.string().url().default('https://photon.komoot.io/api/'),
  PROSPECTING_USER_AGENT: z.string().min(8).default('GS Smart Leads/1.0 (https://gs-smart-leads-production.up.railway.app)'),
})

const parsedEnv = envSchema.safeParse(process.env)

if (!parsedEnv.success) {
  console.error('Configuração de ambiente inválida:', parsedEnv.error.flatten().fieldErrors)
  throw new Error('Verifique as variáveis de ambiente obrigatórias.')
}

export const env = parsedEnv.data
