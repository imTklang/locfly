import type { Job } from 'bullmq'
import { prisma } from '../../db'
import { evaluateAlert, resolveWindow } from '../../alerts/evaluate'
import { logger } from '../../logger'
import { locationKey } from '../../search/keys'
import { todayInSaoPaulo } from '../../search/schemas'
import { ensureFreshSearch } from '../../search/service'
import { emailQueue } from '../emailQueue'

const day = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null)

export async function checkAlerts(_job: Job): Promise<void> {
  logger.info('[checkAlerts] iniciando verificação de alertas')
  const today = todayInSaoPaulo()

  const alerts = await prisma.priceAlert.findMany({
    where: { isActive: true },
    include: { user: { select: { email: true, name: true, emailVerifiedAt: true } } },
  })
  if (alerts.length === 0) {
    logger.info('[checkAlerts] nenhum alerta ativo')
    return
  }

  // Agrupa por cidade + janela para não buscar duas vezes a mesma coisa
  type Item = { alert: (typeof alerts)[number]; window: ReturnType<typeof resolveWindow> }
  const groups = new Map<string, { location: string; startDate: string; endDate: string; items: Item[] }>()
  const expiredIds: string[] = []

  for (const alert of alerts) {
    const window = resolveWindow({ startDate: day(alert.startDate), endDate: day(alert.endDate) }, today)
    if (window.expired) {
      expiredIds.push(alert.id) // a retirada já passou: alerta encerrado
      continue
    }
    if (!alert.user.emailVerifiedAt) {
      logger.info({ alertId: alert.id }, '[checkAlerts] e-mail não verificado — alerta ignorado')
      continue
    }
    const key = `${locationKey(alert.location)}|${window.startDate}|${window.endDate}`
    const group = groups.get(key) ?? { location: alert.location, startDate: window.startDate, endDate: window.endDate, items: [] }
    group.items.push({ alert, window })
    groups.set(key, group)
  }

  if (expiredIds.length > 0) {
    await prisma.priceAlert.updateMany({ where: { id: { in: expiredIds } }, data: { isActive: false } })
    logger.info({ count: expiredIds.length }, '[checkAlerts] alertas expirados desativados')
  }

  for (const group of groups.values()) {
    let view
    try {
      // reaproveita busca recente (TTL) ou executa uma nova neste processo
      view = await ensureFreshSearch({ location: group.location, startDate: group.startDate, endDate: group.endDate })
    } catch (err) {
      logger.error({ err, location: group.location }, '[checkAlerts] erro ao buscar preços')
      continue
    }
    const offers = view?.offers ?? []
    if (!offers.some((o) => o.source === 'LIVE')) {
      logger.warn({ location: group.location }, '[checkAlerts] sem cotações reais para a localização')
      continue
    }

    for (const { alert } of group.items) {
      const decision = evaluateAlert(
        {
          targetPrice: Number(alert.targetPrice),
          carCategory: alert.carCategory,
          lastNotifiedAt: alert.lastNotifiedAt,
          lastNotifiedPrice: alert.lastNotifiedPrice === null ? null : Number(alert.lastNotifiedPrice),
        },
        offers,
      )
      if (!decision.notify) {
        logger.info({ alertId: alert.id, reason: decision.reason, best: decision.best }, '[checkAlerts] sem aviso')
        continue
      }

      const matching = offers.filter((o) => decision.matching.includes(o))
      await emailQueue.add('price-alert', {
        kind: 'price-alert',
        to: alert.user.email,
        userName: alert.user.name,
        location: alert.location,
        targetPrice: Number(alert.targetPrice),
        startDate: group.startDate,
        endDate: group.endDate,
        offers: matching.slice(0, 3).map((o) => ({ provider: o.provider, model: o.model, price: o.price, deepLink: o.deepLink })),
      })
      // estado durável (antes ficava no Redis, com TTL de 24h): evita reavisar o mesmo preço a cada execução
      await prisma.priceAlert.update({ where: { id: alert.id }, data: { lastNotifiedAt: new Date(), lastNotifiedPrice: decision.best } })
      logger.info({ alertId: alert.id, reason: decision.reason, best: decision.best, matches: matching.length }, '[checkAlerts] e-mail de alerta enfileirado')
    }
  }

  logger.info('[checkAlerts] verificação concluída')
}
