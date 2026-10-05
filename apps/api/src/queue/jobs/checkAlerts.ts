import type { Job } from 'bullmq'
import { prisma } from '../../db'
import { redisConnection } from '../connection'
import { emailQueue } from '../emailQueue'
import { logger } from '../../logger'
import { todayInSaoPaulo } from '../../search/schemas'
import { ensureFreshSearch } from '../../search/service'

/** Janela monitorada: começa daqui a 14 dias (algumas locadoras só cotam retiradas com antecedência) e dura 7 dias. */
const ALERT_LEAD_DAYS = 14
const CHECK_DATE_RANGE_DAYS = 7
const ALERT_COOLDOWN_S = 86_400

function dayString(offsetDays: number): string {
  const base = Date.parse(`${todayInSaoPaulo()}T00:00:00Z`)
  return new Date(base + offsetDays * 86_400_000).toISOString().slice(0, 10)
}

export async function checkAlerts(_job: Job): Promise<void> {
  logger.info('[checkAlerts] iniciando verificação de alertas')

  const alerts = await prisma.priceAlert.findMany({
    where: { isActive: true },
    include: { user: { select: { email: true, name: true } } },
  })

  if (alerts.length === 0) {
    logger.info('[checkAlerts] nenhum alerta ativo')
    return
  }

  logger.info({ count: alerts.length }, '[checkAlerts] alertas ativos encontrados')

  // Agrupa por localização para não buscar duas vezes a mesma cidade
  const byLocation = new Map<string, typeof alerts>()
  for (const alert of alerts) {
    if (!byLocation.has(alert.location)) byLocation.set(alert.location, [])
    byLocation.get(alert.location)!.push(alert)
  }

  const startDate = dayString(ALERT_LEAD_DAYS)
  const endDate = dayString(ALERT_LEAD_DAYS + CHECK_DATE_RANGE_DAYS)

  for (const [location, locationAlerts] of byLocation) {
    let view
    try {
      // reaproveita busca recente (TTL) ou executa uma nova neste processo
      view = await ensureFreshSearch({ location, startDate, endDate })
    } catch (err) {
      logger.error({ err, location }, '[checkAlerts] erro ao buscar preços para localização')
      continue
    }

    // só cotações reais: preço estimado nunca dispara alerta
    const offers = (view?.offers ?? []).filter((o) => o.source === 'LIVE')
    if (offers.length === 0) {
      logger.warn({ location }, '[checkAlerts] sem cotações reais para a localização')
      continue
    }

    for (const alert of locationAlerts) {
      const idempotencyKey = `alert:sent:${alert.id}`
      if (await redisConnection.exists(idempotencyKey)) {
        logger.info({ alertId: alert.id }, '[checkAlerts] alerta já notificado nas últimas 24h')
        continue
      }

      const matching = offers.filter((o) => {
        if (o.price > Number(alert.targetPrice)) return false
        if (alert.carCategory && o.category !== alert.carCategory) return false
        return true
      })

      if (matching.length === 0) {
        logger.info({ alertId: alert.id, targetPrice: alert.targetPrice }, '[checkAlerts] nenhuma oferta abaixo do preço alvo')
        continue
      }

      await emailQueue.add('send-price-alert', {
        to: alert.user.email,
        userName: alert.user.name,
        location: alert.location,
        targetPrice: Number(alert.targetPrice),
        offers: matching.slice(0, 3).map((o) => ({
          provider: o.provider,
          model: o.model,
          price: o.price,
          deepLink: o.deepLink,
        })),
      })

      await redisConnection.set(idempotencyKey, '1', 'EX', ALERT_COOLDOWN_S)
      logger.info({ alertId: alert.id, matches: matching.length, to: alert.user.email }, '[checkAlerts] e-mail de alerta enfileirado')
    }
  }

  logger.info('[checkAlerts] verificação concluída')
}
