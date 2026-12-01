import { Prisma } from '../generated/prisma/client.js'
import type { ErrorRequestHandler } from 'express'
import { ZodError } from 'zod'
import { logger } from '../config/logger.js'
import { AppError } from '../services/app-error.js'

function sanitizePrismaMessage(message: string): string {
  return message
    .replace(/postgres(?:ql)?:\/\/[^\s'"`]+/gi, '[DATABASE_URL]')
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[EMAIL]')
    .replace(/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, '[TOKEN]')
    .replace(/\b(?:\+?\d[\d\s().-]{7,}\d)\b/g, '[PHONE]')
    .replace(/\b(password|senha|token|authorization)\s*[:=]\s*("[^"]*"|'[^']*'|[^\s,;]+)/gi, '$1=[REDACTED]')
    .replace(/'(?:(?:'')|[^'])*'/g, (quoted) => {
      const term = quoted.slice(1, -1).toLowerCase()
      return ['void', 'text', 'record', 'uuid', 'integer', 'bigint', 'json', 'jsonb', 'unsupported'].includes(term)
        ? quoted
        : "'[VALUE]'"
    })
    .slice(0, 1_000)
}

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
    if (error.code !== 'INVALID_CREDENTIALS') {
      logger.warn({ code: error.code, statusCode: error.statusCode, requestId: req.id }, 'Requisição rejeitada pela aplicação')
    }
    res.status(error.statusCode).json({
      error: { code: error.code, message: error.message },
    })
    return
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    // Keep Prisma's diagnostic message while removing credentials and common PII patterns.
    const nativeCode = typeof error.meta?.code === 'string' ? error.meta.code : undefined
    logger.error({
      prismaCode: error.code,
      ...(nativeCode ? { nativeCode } : {}),
      model: error.meta?.modelName,
      prismaMessage: sanitizePrismaMessage(error.message),
      requestId: req.id,
    }, 'Falha em operação do Prisma')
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
    res.status(500).json({ error: { code: 'DATABASE_ERROR', message: 'Ocorreu um erro interno.' } })
    return
  }

  logger.error({
    errorName: error instanceof Error ? error.name : 'UnknownError',
    event: error instanceof Error && error.name.startsWith('Prisma') ? 'prisma_error' : 'api_error',
    method: req.method,
    route: req.route?.path ? `${req.baseUrl}${req.route.path}` : 'unmatched',
    requestId: req.id,
  }, 'Erro inesperado na API')
  res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Ocorreu um erro interno.' } })
}
