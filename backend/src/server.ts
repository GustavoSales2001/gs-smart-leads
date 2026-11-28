import { createServer } from 'node:http'
import { app } from './app.js'
import { env } from './config/env.js'
import { prisma } from './config/database.js'
import { logger } from './config/logger.js'

const server = createServer(app)

server.listen(env.PORT, '0.0.0.0', () => {
  logger.info({ port: env.PORT, environment: env.NODE_ENV }, 'GS Smart Leads API iniciada')
})

let isShuttingDown = false

async function shutdown(signal: string) {
  if (isShuttingDown) return
  isShuttingDown = true
  logger.info({ signal }, 'Encerrando API')

  server.close(async (error) => {
    if (error) {
      logger.error({ err: error }, 'Falha ao encerrar o servidor HTTP')
      process.exitCode = 1
    }
    await prisma.$disconnect()
  })

  const forceExit = setTimeout(() => {
    logger.error('Tempo limite de encerramento excedido')
    process.exit(1)
  }, 10_000)
  forceExit.unref()
}

process.on('SIGINT', () => void shutdown('SIGINT'))
process.on('SIGTERM', () => void shutdown('SIGTERM'))
