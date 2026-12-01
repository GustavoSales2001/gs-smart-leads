import type { RequestHandler } from 'express'
import { prisma } from '../config/database.js'
import { logger } from '../config/logger.js'

export const healthCheck: RequestHandler = async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`
    res.status(200).json({
      status: 'ok',
      database: 'connected',
      service: 'gs-smart-leads-api',
      timestamp: new Date().toISOString(),
    })
  } catch (error) {
    logger.error({ errorName: error instanceof Error ? error.name : 'UnknownError' }, 'Health check do banco de dados falhou')
    res.status(503).json({
      status: 'unavailable',
      database: 'disconnected',
      service: 'gs-smart-leads-api',
      timestamp: new Date().toISOString(),
    })
  }
}
