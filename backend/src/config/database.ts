import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../generated/prisma/client.js'
import { env } from './env.js'
import { logger } from './logger.js'

const adapter = new PrismaPg({
  connectionString: env.DATABASE_URL,
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
})

export const prisma = new PrismaClient({
  adapter,
  log: env.NODE_ENV === 'development'
    ? [{ emit: 'event', level: 'error' }, { emit: 'event', level: 'warn' }]
    : [{ emit: 'event', level: 'error' }],
})

prisma.$on('error', (event) => {
  logger.error({ target: event.target, message: event.message }, 'Erro do Prisma')
})

prisma.$on('warn', (event) => {
  logger.warn({ target: event.target, message: event.message }, 'Aviso do Prisma')
})
