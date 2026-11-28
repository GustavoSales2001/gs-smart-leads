import type { RequestHandler } from 'express'
import jwt, { type JwtPayload } from 'jsonwebtoken'
import { UserRole } from '../generated/prisma/client.js'
import { env } from '../config/env.js'
import { prisma } from '../config/database.js'
import { AppError } from '../services/app-error.js'

export const authenticate: RequestHandler = async (req, _res, next) => {
  const authorization = req.header('authorization')
  const [scheme, token] = authorization?.split(' ') ?? []

  if (scheme !== 'Bearer' || !token) {
    throw new AppError('Autenticação obrigatória.', 401, 'AUTH_REQUIRED')
  }

  let payload: string | JwtPayload
  try {
    payload = jwt.verify(token, env.JWT_SECRET, { algorithms: ['HS256'] })
  } catch {
    throw new AppError('Token inválido ou expirado.', 401, 'INVALID_TOKEN')
  }

  if (typeof payload === 'string' || typeof payload.sub !== 'string') {
    throw new AppError('Token inválido.', 401, 'INVALID_TOKEN')
  }

  const user = await prisma.user.findUnique({
    where: { id: payload.sub },
    select: { id: true, email: true, role: true },
  })

  if (!user || user.role !== UserRole.ADMIN) {
    throw new AppError('Sessão inválida.', 401, 'INVALID_SESSION')
  }

  req.user = user
  next()
}
