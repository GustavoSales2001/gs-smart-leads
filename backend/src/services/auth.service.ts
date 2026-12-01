import bcrypt from 'bcrypt'
import jwt from 'jsonwebtoken'
import { UserRole } from '../generated/prisma/client.js'
import { env } from '../config/env.js'
import { prisma } from '../config/database.js'
import { AppError } from './app-error.js'
import { logger } from '../config/logger.js'
import type { LoginInput, RegisterInput } from '../schemas/auth.schema.js'

const passwordRounds = 12

function createAccessToken(user: { id: string; role: UserRole }): string {
  return jwt.sign({ role: user.role }, env.JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: '12h',
    subject: user.id,
  })
}

export async function registerAdmin(input: RegisterInput) {
  const passwordHash = await bcrypt.hash(input.password, passwordRounds)

  const user = await prisma.$transaction(async (transaction) => {
    await transaction.$executeRaw`SELECT pg_advisory_xact_lock(681204);`
    const adminCount = await transaction.user.count({ where: { role: UserRole.ADMIN } })

    if (adminCount > 0) {
      throw new AppError('O cadastro inicial já foi concluído.', 409, 'ADMIN_ALREADY_REGISTERED')
    }

    return transaction.user.create({
      data: { name: input.name, email: input.email, passwordHash },
      select: { id: true, name: true, email: true, role: true, createdAt: true },
    })
  })

  logger.info({ userId: user.id, event: 'auth_register_success' }, 'Administrador inicial cadastrado')
  return { user, accessToken: createAccessToken(user) }
}

export async function login(input: LoginInput) {
  const user = await prisma.user.findUnique({ where: { email: input.email } })
  const passwordMatches = user ? await bcrypt.compare(input.password, user.passwordHash) : false

  if (!user || !passwordMatches || user.role !== UserRole.ADMIN) {
    logger.warn({ event: 'auth_login_failure' }, 'Falha de autenticação')
    throw new AppError('E-mail ou senha inválidos.', 401, 'INVALID_CREDENTIALS')
  }

  logger.info({ userId: user.id, event: 'auth_login_success' }, 'Autenticação concluída')
  const safeUser = { id: user.id, name: user.name, email: user.email, role: user.role }
  return { user: safeUser, accessToken: createAccessToken(user) }
}
