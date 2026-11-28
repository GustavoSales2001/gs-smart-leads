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
    return typeof requestId === 'string' && requestId.length <= 100 ? requestId : randomUUID()
  },
}))
app.use(helmet())
app.use(cors({
  credentials: true,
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
