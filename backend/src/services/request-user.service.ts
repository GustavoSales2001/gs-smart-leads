import type { Request } from 'express'
import { AppError } from './app-error.js'

export function getAuthenticatedUser(request: Request) {
  if (!request.user) throw new AppError('Autenticação obrigatória.', 401, 'AUTH_REQUIRED')
  return request.user
}
