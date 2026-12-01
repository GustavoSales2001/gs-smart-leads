import { prisma } from '../config/database.js'
import { logger } from '../config/logger.js'
import { AppError } from './app-error.js'

export async function listNotifications(userId: string, options: { page: number; limit: number; unreadOnly: boolean }) {
  const where = { userId, ...(options.unreadOnly ? { readAt: null } : {}) }
  const skip = (options.page - 1) * options.limit
  const [items, total, unreadCount] = await prisma.$transaction([
    prisma.notification.findMany({ where, skip, take: options.limit, orderBy: { createdAt: 'desc' } }),
    prisma.notification.count({ where }),
    prisma.notification.count({ where: { userId, readAt: null } }),
  ])

  logger.info({ operation: 'notification.list', userId, count: items.length, unreadCount }, 'Notificações consultadas')
  return {
    items,
    unreadCount,
    pagination: { page: options.page, limit: options.limit, total, totalPages: Math.ceil(total / options.limit) },
  }
}

export async function markNotificationRead(id: string, userId: string) {
  const result = await prisma.notification.updateMany({
    where: { id, userId },
    data: { readAt: new Date() },
  })
  if (result.count === 0) throw new AppError('Notificação não encontrada.', 404, 'NOTIFICATION_NOT_FOUND')

  const notification = await prisma.notification.findFirst({ where: { id, userId } })
  logger.info({ operation: 'notification.read', notificationId: id, userId, found: Boolean(notification) }, 'Notificação marcada como lida')
  return notification
}

export async function markAllNotificationsRead(userId: string) {
  const result = await prisma.notification.updateMany({
    where: { userId, readAt: null },
    data: { readAt: new Date() },
  })
  logger.info({ operation: 'notification.read_all', userId, count: result.count }, 'Notificações marcadas como lidas')
  return { updatedCount: result.count }
}
