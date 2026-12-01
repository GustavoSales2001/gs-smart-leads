import cors from 'cors'
import express from 'express'
import helmet from 'helmet'
import { pinoHttp } from 'pino-http'
import { randomUUID } from 'node:crypto'
import { env } from './config/env.js'
import { logger } from './config/logger.js'
import { errorHandler } from './middlewares/error.middleware.js'
import { notFoundHandler } from './middlewares/not-found.middleware.js'
import { AppError } from './services/app-error.js'
import { apiRouter } from './routes/index.js'

export const app = express()

app.set('trust proxy', 1)
app.use(pinoHttp({
  logger,
  genReqId: (request) => {
    const requestId = request.headers['x-request-id']
    return typeof requestId === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId) ? requestId : randomUUID()
  },
  // Never serialize headers, bodies, query strings, or response content.
  serializers: {
    req: (request) => {
      const routed = request as typeof request & { baseUrl?: string; route?: { path: string }; path?: string }
      return {
        id: request.id,
        method: request.method,
        route: routed.route?.path ? `${routed.baseUrl || ''}${routed.route.path}` : 'unmatched',
      }
    },
    res: (response) => ({ statusCode: response.statusCode }),
  },
  customLogLevel: () => 'info',
  customSuccessMessage: (request, response) => {
    const routed = request as typeof request & { route?: { path: string }; path?: string }
    return `${request.method} ${routed.route?.path ? `${routed.baseUrl || ''}${routed.route.path}` : 'unmatched'} completed (${response.statusCode})`
  },
}))
app.use((req, res, next) => {
  res.setHeader('X-Request-ID', String(req.id))
  next()
})
app.use(helmet())
app.use(cors({
  credentials: true,
  exposedHeaders: ['x-request-id'],
  origin: (origin, callback) => {
    if (!origin || env.CORS_ORIGIN.includes(origin)) {
      callback(null, true)
      return
    }
    callback(new AppError('Origem não permitida pelo CORS.', 403, 'CORS_ORIGIN_DENIED'))
  },
}))
app.use(express.json({ limit: '1mb' }))
app.use(express.urlencoded({ extended: false, limit: '1mb' }))
app.use('/api', apiRouter)
app.use(notFoundHandler)
app.use(errorHandler)
