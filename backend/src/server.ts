import { createServer } from 'node:http'
import { app } from './app.js'
import { env } from './config/env.js'
import { prisma } from './config/database.js'
import { logger } from './config/logger.js'

const server = createServer(app)
let isShuttingDown = false
let forceExit: NodeJS.Timeout | undefined

async function shutdown(signal: string, fatal = false) {
  if (isShuttingDown) return
  isShuttingDown = true
  if (fatal) process.exitCode = 1
  logger.info({ signal, fatal }, 'Encerramento da API iniciado')

  forceExit = setTimeout(() => {
    logger.error({ signal }, 'Tempo limite do encerramento excedido')
    process.exit(1)
  }, 10_000)
  forceExit.unref()

  const closeHttp = new Promise<void>((resolve) => {
    if (!server.listening) return resolve()
    server.close((error) => {
      if (error) {
        logger.error({ errorName: error.name, code: (error as NodeJS.ErrnoException).code }, 'Falha ao encerrar o servidor HTTP')
        process.exitCode = 1
      }
      resolve()
    })
  })

  await closeHttp
  try {
    await prisma.$disconnect()
    logger.info('Conexão Prisma encerrada')
  } catch (error) {
    logger.error({ errorName: error instanceof Error ? error.name : 'UnknownError' }, 'Falha ao desconectar o Prisma')
    process.exitCode = 1
  } finally {
    if (forceExit) clearTimeout(forceExit)
  }
}

async function start() {
  try {
    logger.info('Conectando ao PostgreSQL via Prisma')
    await prisma.$connect()
    logger.info({ database: 'postgresql' }, 'Conexão PostgreSQL estabelecida')
  } catch (error) {
    logger.fatal({ errorName: error instanceof Error ? error.name : 'UnknownError' }, 'Falha ao conectar ao PostgreSQL; API não será iniciada')
    await prisma.$disconnect().catch(() => undefined)
    process.exitCode = 1
    return
  }

  server.listen(env.PORT, '0.0.0.0', () => {
    logger.info({ port: env.PORT, environment: env.NODE_ENV }, 'GS Smart Leads API iniciada')
  })
  server.on('error', (error) => {
    logger.fatal({ errorName: error.name, code: (error as NodeJS.ErrnoException).code }, 'Erro inesperado no servidor HTTP')
    void shutdown('server-error', true)
  })
}

process.on('unhandledRejection', (reason) => {
  logger.fatal({ errorName: reason instanceof Error ? reason.name : 'UnhandledRejection' }, 'Promise rejeitada sem tratamento')
  void shutdown('unhandled-rejection', true)
})
process.on('uncaughtException', (error) => {
  logger.fatal({ errorName: error.name, code: (error as NodeJS.ErrnoException).code }, 'Exceção não tratada no processo')
  void shutdown('uncaught-exception', true)
})
process.on('SIGINT', () => void shutdown('SIGINT'))
process.on('SIGTERM', () => void shutdown('SIGTERM'))

void start().catch((error: unknown) => {
  logger.fatal({ errorName: error instanceof Error ? error.name : 'UnknownError' }, 'Falha inesperada ao iniciar a API')
  process.exitCode = 1
})
