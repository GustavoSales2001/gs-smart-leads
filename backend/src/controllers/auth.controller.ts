import type { RequestHandler } from 'express'
import type { LoginInput, RegisterInput } from '../schemas/auth.schema.js'
import { login, registerAdmin } from '../services/auth.service.js'

export const register: RequestHandler<Record<string, string>, unknown, RegisterInput> = async (req, res) => {
  const result = await registerAdmin(req.body)
  res.status(201).json(result)
}

export const signIn: RequestHandler<Record<string, string>, unknown, LoginInput> = async (req, res) => {
  const result = await login(req.body)
  res.status(200).json(result)
}
