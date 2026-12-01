import { LeadStatus, NotificationType, Prisma } from '../generated/prisma/client.js'
import { prisma } from '../config/database.js'
import type { CreateLeadInput, UpdateLeadInput } from '../schemas/lead.schema.js'
import { AppError } from './app-error.js'
import { logger } from '../config/logger.js'

async function notifyInterestedAdmins(
  transaction: Prisma.TransactionClient,
  lead: { id: string; name: string; company: string | null },
) {
  const admins = await transaction.user.findMany({
    where: { role: 'ADMIN' },
    select: { id: true },
  })

  if (!admins.length) return

  const companyLabel = lead.company ? ` · ${lead.company}` : ''
  const result = await transaction.notification.createMany({
    data: admins.map((admin) => ({
      userId: admin.id,
      type: NotificationType.INTERESTED_LEAD,
      title: 'Novo lead interessado',
      body: `${lead.name}${companyLabel} foi classificado como interessado.`,
      data: { leadId: lead.id },
    })),
  })
  logger.info({ operation: 'notification.create', leadId: lead.id, count: result.count }, 'Notificações de lead criadas')
}

export async function listLeads(options: { page: number; limit: number; status?: LeadStatus; search?: string }) {
  const where: Prisma.LeadWhereInput = {
    ...(options.status ? { status: options.status } : {}),
    ...(options.search
      ? {
          OR: [
            { name: { contains: options.search, mode: 'insensitive' } },
            { company: { contains: options.search, mode: 'insensitive' } },
            { email: { contains: options.search, mode: 'insensitive' } },
          ],
        }
      : {}),
  }
  const skip = (options.page - 1) * options.limit
  const [items, total] = await prisma.$transaction([
    prisma.lead.findMany({ where, skip, take: options.limit, orderBy: { createdAt: 'desc' } }),
    prisma.lead.count({ where }),
  ])

  logger.info({ operation: 'lead.list', count: items.length, total, page: options.page }, 'Leads consultados')
  return {
    items,
    pagination: { page: options.page, limit: options.limit, total, totalPages: Math.ceil(total / options.limit) },
  }
}

export async function createLead(input: CreateLeadInput, actorId: string) {
  const data: Prisma.LeadUncheckedCreateInput = {
    name: input.name,
    createdById: actorId,
    ...(input.company !== undefined ? { company: input.company } : {}),
    ...(input.email !== undefined ? { email: input.email } : {}),
    ...(input.phone !== undefined ? { phone: input.phone } : {}),
    ...(input.segment !== undefined ? { segment: input.segment } : {}),
    ...(input.status !== undefined ? { status: input.status } : {}),
    ...(input.source !== undefined ? { source: input.source } : {}),
    ...(input.estimatedValue !== undefined ? { estimatedValue: input.estimatedValue } : {}),
    ...(input.notes !== undefined ? { notes: input.notes } : {}),
  }

  return prisma.$transaction(async (transaction) => {
    const lead = await transaction.lead.create({
      data,
    })
    await transaction.leadHistory.create({
      data: {
        leadId: lead.id,
        actorId,
        action: 'LEAD_CREATED',
        nextValue: JSON.stringify({ status: lead.status, source: lead.source }),
      },
    })

    if (lead.status === LeadStatus.INTERESTED) await notifyInterestedAdmins(transaction, lead)
    logger.info({ operation: 'lead.create', leadId: lead.id, status: lead.status }, 'Lead criado')
    return lead
  })
}

export async function updateLead(id: string, input: UpdateLeadInput, actorId: string) {
  const data: Prisma.LeadUpdateInput = {
    ...(input.name !== undefined ? { name: input.name } : {}),
    ...(input.company !== undefined ? { company: input.company } : {}),
    ...(input.email !== undefined ? { email: input.email } : {}),
    ...(input.phone !== undefined ? { phone: input.phone } : {}),
    ...(input.segment !== undefined ? { segment: input.segment } : {}),
    ...(input.status !== undefined ? { status: input.status } : {}),
    ...(input.source !== undefined ? { source: input.source } : {}),
    ...(input.estimatedValue !== undefined ? { estimatedValue: input.estimatedValue } : {}),
    ...(input.notes !== undefined ? { notes: input.notes } : {}),
  }

  return prisma.$transaction(async (transaction) => {
    const previous = await transaction.lead.findUnique({ where: { id } })
    if (!previous) throw new AppError('Lead não encontrado.', 404, 'LEAD_NOT_FOUND')

    const updated = await transaction.lead.update({ where: { id }, data })
    const statusChanged = input.status !== undefined && input.status !== previous.status
    const previousValues: Record<string, unknown> = {}
    const nextValues: Record<string, unknown> = {}
    for (const field of Object.keys(input) as (keyof UpdateLeadInput)[]) {
      previousValues[field] = previous[field]
      nextValues[field] = updated[field]
    }

    await transaction.leadHistory.create({
      data: {
        leadId: id,
        actorId,
        action: statusChanged ? 'STATUS_CHANGED' : 'LEAD_UPDATED',
        previousValue: JSON.stringify(previousValues),
        nextValue: JSON.stringify(nextValues),
      },
    })

    if (statusChanged && updated.status === LeadStatus.INTERESTED) {
      await notifyInterestedAdmins(transaction, updated)
    }
    logger.info({ operation: 'lead.update', leadId: id, changedFields: Object.keys(input).length }, 'Lead atualizado')
    return updated
  })
}

export async function getLeadHistory(id: string) {
  const leadExists = await prisma.lead.findUnique({ where: { id }, select: { id: true } })
  if (!leadExists) throw new AppError('Lead não encontrado.', 404, 'LEAD_NOT_FOUND')
  const history = await prisma.leadHistory.findMany({
    where: { leadId: id },
    orderBy: { createdAt: 'desc' },
    include: { actor: { select: { id: true, name: true, email: true } } },
  })
  logger.info({ operation: 'lead.history', leadId: id, count: history.length }, 'Histórico de lead consultado')
  return history
}

export async function deleteLead(id: string) {
  const deleted = await prisma.lead.delete({ where: { id }, select: { id: true } })
  logger.info({ operation: 'lead.delete', leadId: deleted.id }, 'Lead excluído')
  return deleted
}
