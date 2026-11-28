import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { register, signIn } from '../controllers/auth.controller.js'
import { loginSchema, registerSchema } from '../schemas/auth.schema.js'
import { validateBody } from '../middlewares/validate.middleware.js'

export const authRouter = Router()

const authRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: { code: 'RATE_LIMITED', message: 'Muitas tentativas. Tente novamente em alguns minutos.' } },
})

authRouter.post('/register', authRateLimit, validateBody(registerSchema), register)
authRouter.post('/login', authRateLimit, validateBody(loginSchema), signIn)
