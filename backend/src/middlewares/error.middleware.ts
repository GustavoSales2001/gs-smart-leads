import { Prisma } from '../generated/prisma/client.js'
import type { ErrorRequestHandler } from 'express'
import { ZodError } from 'zod'
import { logger } from '../config/logger.js'
import { AppError } from '../services/app-error.js'

export const errorHandler: ErrorRequestHandler = (error: unknown, req, res, _next) => {
  if (error instanceof SyntaxError && 'status' in error && error.status === 400) {
    res.status(400).json({ error: { code: 'INVALID_JSON', message: 'O corpo da requisição não contém JSON válido.' } })
    return
  }

  if (
    typeof error === 'object'
    && error !== null
    && 'type' in error
    && error.type === 'entity.too.large'
  ) {
    res.status(413).json({ error: { code: 'PAYLOAD_TOO_LARGE', message: 'O corpo da requisição excede o limite permitido.' } })
    return
  }

  if (error instanceof ZodError) {
    res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Os dados enviados são inválidos.',
        details: error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message })),
      },
    })
    return
  }

  if (error instanceof AppError) {
    res.status(error.statusCode).json({
      error: { code: error.code, message: error.message },
    })
    return
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2002') {
      res.status(409).json({ error: { code: 'CONFLICT', message: 'Já existe um registro com esses dados.' } })
      return
    }
    if (error.code === 'P2025') {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Registro não encontrado.' } })
      return
    }
    if (error.code === 'P2003') {
      res.status(409).json({ error: { code: 'RELATION_CONFLICT', message: 'O registro relacionado não foi encontrado.' } })
      return
    }
  }

  logger.error({ err: error, method: req.method, path: req.path }, 'Erro não tratado na API')
  res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Ocorreu um erro interno.' } })
}
