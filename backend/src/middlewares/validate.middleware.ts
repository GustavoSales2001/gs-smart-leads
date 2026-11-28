import type { RequestHandler } from 'express'
import type { ZodType } from 'zod'
import { z } from 'zod'

export function validateBody<Schema extends ZodType>(
  schema: Schema,
): RequestHandler<Record<string, string>, unknown, z.infer<Schema>> {
  return (req, _res, next) => {
    req.body = schema.parse(req.body)
    next()
  }
}

export function validateParams<Schema extends ZodType>(schema: Schema): RequestHandler {
  return (req, _res, next) => {
    schema.parse(req.params)
    next()
  }
}
