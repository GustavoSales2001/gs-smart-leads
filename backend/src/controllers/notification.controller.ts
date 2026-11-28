import type { RequestHandler } from 'express'
import {
  listNotificationsQuerySchema,
  notificationIdParamsSchema,
} from '../schemas/notification.schema.js'
import {
  listNotifications, markAllNotificationsRead, markNotificationRead,
} from '../services/notification.service.js'
import { getAuthenticatedUser } from '../services/request-user.service.js'

export const list: RequestHandler = async (req, res) => {
  const options = listNotificationsQuerySchema.parse(req.query)
  const { id } = getAuthenticatedUser(req)
  const result = await listNotifications(id, options)
  res.status(200).json(result)
}

export const markRead: RequestHandler<{ id: string }> = async (req, res) => {
  const { id: userId } = getAuthenticatedUser(req)
  const { id } = notificationIdParamsSchema.parse(req.params)
  const item = await markNotificationRead(id, userId)
  res.status(200).json({ item })
}

export const markAllRead: RequestHandler = async (req, res) => {
  const { id } = getAuthenticatedUser(req)
  const result = await markAllNotificationsRead(id)
  res.status(200).json(result)
}
