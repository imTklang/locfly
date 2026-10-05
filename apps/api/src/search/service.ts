import { runScrapers, type ScraperResult } from '@locfly/scrapers';
import { prisma, type Prisma, type Search } from '../db';
import { logger } from '../logger';
import { searchQueue } from '../queue/searchQueue';
import { locationKey, offerKey, searchKey } from './keys';
import type { OfferFilters, SearchParams } from './schemas';

const MINUTE = 60_000;
/** Quanto tempo uma busca com cotação real é reaproveitada. */
export const SEARCH_TTL_MS = (Number(process.env.SEARCH_TTL_MINUTES) || 30) * MINUTE;
/** Busca sem fim após esse tempo é considerada perdida (worker caiu). Maior que o timeout por locadora (2 min). */
export const STALE_AFTER_MS = 6 * MINUTE;

export interface ProviderSummary {
  provider: string;
  status: 'ok' | 'degraded' | 'failed';
  offers: number;
  durationMs: number;
  error?: string;
}

export interface OfferDTO {
  id: string;
  offerKey: string;
  provider: string;
  groupCode: string | null;
  model: string;
  category: string;
  price: number;
  prepaidPrice: number | null;
  transmission: string | null;
  hasAC: boolean | null;
  seats: number | null;
  deepLink: string;
  imageUrl: string | null;
  source: 'LIVE' | 'ESTIMATED';
  capturedAt: string;
}

export interface SearchView {
  id: string;
  status: Search['status'];
  location: string;
  startDate: string;
  endDate: string;
  createdAt: string;
  completedAt: string | null;
  providers: ProviderSummary[];
  offers: OfferDTO[];
}

type SnapshotRow = Prisma.OfferSnapshotGetPayload<Record<string, never>>;

export function toOfferDTO(s: SnapshotRow): OfferDTO {
  return {
    id: s.id,
    offerKey: s.offerKey,
    provider: s.provider,
    groupCode: s.groupCode,
    model: s.model,
    category: s.category,
    price: Number(s.price),
    prepaidPrice: s.prepaidPrice === null ? null : Number(s.prepaidPrice),
    transmission: s.transmission,
    hasAC: s.hasAC,
    seats: s.seats,
    deepLink: s.deepLink,
    imageUrl: s.imageUrl,
    source: s.source,
    capturedAt: s.capturedAt.toISOString(),
  };
}

export function offerWhere(filters: OfferFilters): Prisma.OfferSnapshotWhereInput {
  return {
    ...(filters.includeEstimated ? {} : { source: 'LIVE' as const }),
    ...(filters.category ? { category: filters.category } : {}),
    ...(filters.provider ? { provider: filters.provider } : {}),
    ...(filters.maxPrice ? { price: { lte: filters.maxPrice } } : {}),
  };
}

const isoDay = (d: Date) => d.toISOString().slice(0, 10);

/**
 * Reaproveita uma busca equivalente (em andamento, ou concluída com cotação real dentro do TTL)
 * ou cria uma nova. O lock advisory do Postgres impede duas criações simultâneas da mesma chave (single-flight).
 */
export async function requestSearch(params: SearchParams): Promise<{ search: Search; reused: boolean }> {
  const key = searchKey(params.location, params.startDate, params.endDate);
  const now = Date.now();

  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${key}))`;

    const existing = await tx.search.findFirst({
      where: {
        key,
        OR: [
          { status: { in: ['PENDING', 'RUNNING'] }, createdAt: { gt: new Date(now - STALE_AFTER_MS) } },
          { status: 'DONE', hasLiveOffers: true, completedAt: { gt: new Date(now - SEARCH_TTL_MS) } },
        ],
      },
      orderBy: { createdAt: 'desc' },
    });
    if (existing) return { search: existing, reused: true };

    const search = await tx.search.create({
      data: {
        key,
        location: params.location,
        locationKey: locationKey(params.location),
        startDate: new Date(`${params.startDate}T00:00:00Z`),
        endDate: new Date(`${params.endDate}T00:00:00Z`),
      },
    });
    return { search, reused: false };
  });
}

/** requestSearch + enfileira o job (só para buscas novas). */
export async function startSearch(params: SearchParams): Promise<{ search: Search; reused: boolean }> {
  const result = await requestSearch(params);
  if (!result.reused) {
    try {
      await searchQueue.add('run', { searchId: result.search.id }, { jobId: result.search.id });
    } catch (err) {
      await prisma.search.update({ where: { id: result.search.id }, data: { status: 'FAILED', completedAt: new Date() } });
      throw err;
    }
  }
  return result;
}

/** Roda os scrapers de uma busca, gravando as ofertas de cada locadora assim que ela termina. */
export async function executeSearch(searchId: string): Promise<void> {
  const search = await prisma.search.findUnique({ where: { id: searchId } });
  if (!search) throw new Error(`busca ${searchId} não encontrada`);
  if (search.status === 'DONE' || search.status === 'FAILED') return; // job duplicado

  await prisma.search.update({ where: { id: searchId }, data: { status: 'RUNNING' } });
  const params = { location: search.location, startDate: isoDay(search.startDate), endDate: isoDay(search.endDate) };
  const summaries: ProviderSummary[] = [];
  let hasLive = false;

  // grava uma locadora por vez, na ordem em que terminam (evita sobrescrever o JSON de `providers`)
  let chain: Promise<void> = Promise.resolve();
  const persist = (r: ScraperResult) => {
    chain = chain.then(async () => {
      summaries.push({ provider: r.provider, status: r.status, offers: r.offers.length, durationMs: r.durationMs, ...(r.error ? { error: r.error } : {}) });
      hasLive ||= r.offers.some(o => o.source === 'live');
      await prisma.$transaction([
        prisma.offerSnapshot.createMany({
          data: r.offers.map(o => ({
            searchId,
            provider: o.provider,
            groupCode: o.groupCode ?? null,
            offerKey: offerKey(o),
            locationKey: search.locationKey,
            model: o.model,
            category: o.category,
            price: o.price,
            prepaidPrice: o.prepaidPrice ?? null,
            transmission: o.transmission,
            hasAC: o.hasAC,
            seats: o.seats,
            deepLink: o.deepLink,
            imageUrl: o.imageUrl ?? null,
            source: o.source === 'live' ? ('LIVE' as const) : ('ESTIMATED' as const),
          })),
        }),
        prisma.search.update({ where: { id: searchId }, data: { providers: summaries as unknown as Prisma.InputJsonValue, hasLiveOffers: hasLive } }),
      ]);
    });
    return chain;
  };

  try {
    await runScrapers(params, { onResult: persist });
    await chain;
    await prisma.search.update({ where: { id: searchId }, data: { status: 'DONE', completedAt: new Date() } });
    logger.info({ searchId, providers: summaries.map(s => `${s.provider}:${s.status}`) }, '[search] concluída');
  } catch (err) {
    logger.error({ err, searchId }, '[search] falhou');
    await prisma.search.update({ where: { id: searchId }, data: { status: 'FAILED', completedAt: new Date() } });
    throw err;
  }
}

export async function getSearchView(searchId: string, filters: OfferFilters): Promise<SearchView | null> {
  let search = await prisma.search.findUnique({ where: { id: searchId } });
  if (!search) return null;

  // busca "pendurada" (worker caiu): encerra para o cliente parar de esperar
  if ((search.status === 'PENDING' || search.status === 'RUNNING') && Date.now() - search.createdAt.getTime() > STALE_AFTER_MS) {
    search = await prisma.search.update({ where: { id: searchId }, data: { status: 'FAILED', completedAt: new Date() } });
  }

  const offers = await prisma.offerSnapshot.findMany({
    where: { searchId, ...offerWhere(filters) },
    orderBy: [{ price: 'asc' }, { provider: 'asc' }],
  });

  return {
    id: search.id,
    status: search.status,
    location: search.location,
    startDate: isoDay(search.startDate),
    endDate: isoDay(search.endDate),
    createdAt: search.createdAt.toISOString(),
    completedAt: search.completedAt?.toISOString() ?? null,
    providers: search.providers as unknown as ProviderSummary[],
    offers: offers.map(toOfferDTO),
  };
}

/** Espera a busca terminar (polling no banco). Retorna o status final, ou o atual se estourar o tempo. */
export async function waitForSearch(searchId: string, timeoutMs: number, intervalMs = 1_000): Promise<Search['status']> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const s = await prisma.search.findUnique({ where: { id: searchId }, select: { status: true } });
    if (!s) throw new Error(`busca ${searchId} não encontrada`);
    if (s.status === 'DONE' || s.status === 'FAILED' || Date.now() >= deadline) return s.status;
    await new Promise(r => setTimeout(r, intervalMs));
  }
}

/** Ofertas mais recentes conhecidas (últimas 24h), uma por oferta/cidade — substitui o antigo catálogo. */
export async function latestOffers(filters: OfferFilters, limit = 200): Promise<OfferDTO[]> {
  const rows = await prisma.offerSnapshot.findMany({
    where: { capturedAt: { gt: new Date(Date.now() - 24 * 60 * MINUTE) }, ...offerWhere(filters) },
    orderBy: { capturedAt: 'desc' },
    distinct: ['offerKey', 'locationKey'],
    take: limit,
  });
  return rows.map(toOfferDTO).sort((a, b) => a.price - b.price);
}

/** Para jobs em background (alertas): garante resultados recentes, executando a busca no próprio processo se preciso. */
export async function ensureFreshSearch(params: SearchParams): Promise<SearchView | null> {
  const { search, reused } = await requestSearch(params);
  if (!reused) await executeSearch(search.id);
  else if (search.status === 'PENDING' || search.status === 'RUNNING') await waitForSearch(search.id, STALE_AFTER_MS);
  return getSearchView(search.id, {});
}

/** Remove buscas antigas, preservando as que têm ofertas favoritadas. */
export async function cleanupOldSearches(olderThanDays = 60): Promise<number> {
  const cutoff = new Date(Date.now() - olderThanDays * 24 * 60 * MINUTE);
  const { count } = await prisma.search.deleteMany({
    where: { createdAt: { lt: cutoff }, offers: { none: { bookmarks: { some: {} } } } },
  });
  return count;
}
