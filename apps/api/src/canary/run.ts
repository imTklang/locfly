import { runScrapers, type ScraperResult } from '@locfly/scrapers';
import type { Prisma } from '../db';
import { prisma } from '../db';
import { logger } from '../logger';
import { Sentry, sentryEnabled } from '../instrument';
import { todayInSaoPaulo } from '../search/schemas';
import { evaluateCanary, type CanaryVerdict } from './check';

const DAY = 86_400_000;
const isoPlus = (days: number) => new Date(Date.parse(`${todayInSaoPaulo()}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);

/** Rota fixa: aeroporto grande e retirada daqui a 21 dias (a Foco só cota com ~10+ dias de antecedência). */
export function canaryRoute() {
  return { location: process.env.CANARY_LOCATION || 'Guarulhos', startDate: isoPlus(21), endDate: isoPlus(24) };
}

export interface CanaryReport {
  route: ReturnType<typeof canaryRoute>;
  providers: Array<{ provider: string; durationMs: number } & CanaryVerdict>;
  allOk: boolean;
}

/** Roda uma busca real por locadora, julga cada uma, grava o histórico e avisa (log + Sentry) das que falharam. */
export async function runCanary(): Promise<CanaryReport> {
  const route = canaryRoute();
  const results: ScraperResult[] = await runScrapers(route);

  const providers = results.map((r) => ({ provider: r.provider, durationMs: r.durationMs, ...evaluateCanary(r), status: r.status }));

  await prisma.canaryRun.createMany({
    data: providers.map((p) => ({
      provider: p.provider as Prisma.CanaryRunCreateManyInput['provider'],
      ok: p.ok,
      status: p.status,
      offers: p.liveOffers,
      minPrice: p.minPrice,
      durationMs: p.durationMs,
      problems: p.problems,
    })),
  });

  for (const p of providers) {
    if (p.ok) continue;
    logger.error({ provider: p.provider, problems: p.problems, route }, '[canary] locadora com problema');
    if (sentryEnabled) Sentry.captureMessage(`Canário: ${p.provider} falhou — ${p.problems.join('; ')}`, { level: 'error', extra: { route, problems: p.problems } });
  }
  const allOk = providers.every((p) => p.ok);
  logger.info({ allOk, providers: providers.map((p) => `${p.provider}:${p.ok ? 'ok' : 'FALHA'}(${p.liveOffers})`) }, '[canary] concluído');
  return { route, providers, allOk };
}

/** Último resultado por locadora + taxa de sucesso dos últimos 7 dias. */
export async function canaryStatus() {
  const since = new Date(Date.now() - 7 * DAY);
  const runs = await prisma.canaryRun.findMany({ where: { ranAt: { gt: since } }, orderBy: { ranAt: 'desc' }, take: 2_000 });

  const byProvider = new Map<string, typeof runs>();
  for (const r of runs) byProvider.set(r.provider, [...(byProvider.get(r.provider) ?? []), r]);

  return [...byProvider.entries()].map(([provider, rs]) => {
    const last = rs[0]!;
    return {
      provider,
      ok: last.ok,
      lastRunAt: last.ranAt.toISOString(),
      offers: last.offers,
      minPrice: last.minPrice === null ? null : Number(last.minPrice),
      durationMs: last.durationMs,
      problems: last.problems as string[],
      successRate7d: Math.round((rs.filter((r) => r.ok).length / rs.length) * 1000) / 10,
      runs7d: rs.length,
    };
  });
}

export async function deleteOldCanaryRuns(olderThanDays = 30): Promise<number> {
  const { count } = await prisma.canaryRun.deleteMany({ where: { ranAt: { lt: new Date(Date.now() - olderThanDays * DAY) } } });
  return count;
}
