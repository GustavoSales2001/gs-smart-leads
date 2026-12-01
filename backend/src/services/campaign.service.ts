import { CampaignStatus, Prisma } from '../generated/prisma/client.js'
import { prisma } from '../config/database.js'
import type { CreateCampaignInput, UpdateCampaignInput } from '../schemas/campaign.schema.js'
import { AppError } from './app-error.js'
import { logger } from '../config/logger.js'

function getScheduledAt(value: string | null | undefined) {
  if (value === undefined) return undefined
  if (value === null) return null
  const date = new Date(value)
  if (date.getTime() <= Date.now()) {
    throw new AppError('A data de agendamento deve estar no futuro.', 400, 'INVALID_SCHEDULE')
  }
  return date
}

export async function listCampaigns(
  ownerId: string,
  options: { page: number; limit: number; status?: CampaignStatus },
) {
  const where: Prisma.CampaignWhereInput = {
    ownerId,
    ...(options.status ? { status: options.status } : {}),
  }
  const skip = (options.page - 1) * options.limit
  const [items, total] = await prisma.$transaction([
    prisma.campaign.findMany({ where, skip, take: options.limit, orderBy: { createdAt: 'desc' } }),
    prisma.campaign.count({ where }),
  ])

  logger.info({ operation: 'campaign.list', count: items.length, total, page: options.page }, 'Campanhas consultadas')
  return {
    items,
    pagination: { page: options.page, limit: options.limit, total, totalPages: Math.ceil(total / options.limit) },
  }
}

export async function createCampaign(input: CreateCampaignInput, ownerId: string) {
  const scheduledAt = getScheduledAt(input.scheduledAt)
  const status = input.status ?? (scheduledAt ? CampaignStatus.SCHEDULED : CampaignStatus.DRAFT)

  const campaign = await prisma.campaign.create({
    data: {
      name: input.name,
      messageTemplate: input.messageTemplate,
      status,
      ...(scheduledAt !== undefined ? { scheduledAt } : {}),
      ownerId,
    },
  })
  logger.info({ operation: 'campaign.create', campaignId: campaign.id, status: campaign.status }, 'Campanha criada')
  return campaign
}

export async function updateCampaign(id: string, input: UpdateCampaignInput, ownerId: string) {
  const existing = await prisma.campaign.findFirst({ where: { id, ownerId } })
  if (!existing) throw new AppError('Campanha não encontrada.', 404, 'CAMPAIGN_NOT_FOUND')

  const scheduledAt = getScheduledAt(input.scheduledAt)
  const resultingStatus = input.status ?? existing.status
  const resultingScheduledAt = scheduledAt === undefined ? existing.scheduledAt : scheduledAt
  if (
    resultingStatus === CampaignStatus.SCHEDULED
    && (!resultingScheduledAt || resultingScheduledAt.getTime() <= Date.now())
  ) {
    throw new AppError('Uma campanha agendada precisa ter uma data futura.', 400, 'SCHEDULE_REQUIRED')
  }

  const campaign = await prisma.campaign.update({
    where: { id },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.messageTemplate !== undefined ? { messageTemplate: input.messageTemplate } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(scheduledAt !== undefined ? { scheduledAt } : {}),
    },
  })
  logger.info({ operation: 'campaign.update', campaignId: id, status: campaign.status }, 'Campanha atualizada')
  return campaign
}

export async function deleteCampaign(id: string, ownerId: string) {
  const campaign = await prisma.campaign.findFirst({ where: { id, ownerId }, select: { id: true } })
  if (!campaign) throw new AppError("Campanha não encontrada.", 404, "CAMPAIGN_NOT_FOUND")
  await prisma.campaign.delete({ where: { id } })
  logger.info({ operation: 'campaign.delete', campaignId: id }, 'Campanha excluída')
}
