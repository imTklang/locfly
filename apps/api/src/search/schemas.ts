import { z } from 'zod';
import { CATEGORIES, PROVIDERS } from '@locfly/shared';

const MAX_RENTAL_DAYS = 90;
const MAX_DAYS_AHEAD = 365;

/** Data de hoje (YYYY-MM-DD) no fuso de São Paulo. */
export function todayInSaoPaulo(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(now);
}

const dayMs = 86_400_000;
const diffDays = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / dayMs);

export const searchParamsSchema = z
  .object({
    location: z.string().trim().min(2, 'Informe a cidade ou aeroporto').max(80),
    startDate: z.iso.date('Data de retirada inválida (use AAAA-MM-DD)'),
    endDate: z.iso.date('Data de devolução inválida (use AAAA-MM-DD)'),
  })
  .superRefine((v, ctx) => {
    const today = todayInSaoPaulo();
    if (v.startDate < today) ctx.addIssue({ code: 'custom', path: ['startDate'], message: 'A retirada não pode ser no passado' });
    if (diffDays(today, v.startDate) > MAX_DAYS_AHEAD) ctx.addIssue({ code: 'custom', path: ['startDate'], message: `A retirada deve ser em até ${MAX_DAYS_AHEAD} dias` });
    if (v.endDate <= v.startDate) ctx.addIssue({ code: 'custom', path: ['endDate'], message: 'A devolução deve ser depois da retirada' });
    else if (diffDays(v.startDate, v.endDate) > MAX_RENTAL_DAYS) ctx.addIssue({ code: 'custom', path: ['endDate'], message: `O período máximo é de ${MAX_RENTAL_DAYS} dias` });
  });

export type SearchParams = z.infer<typeof searchParamsSchema>;

/** Query string é sempre texto: 'true'/'false' vira boolean; valores vazios são ignorados. */
const queryBool = z.preprocess((v) => (v === 'true' ? true : v === 'false' ? false : v), z.boolean().optional());
const emptyToUndefined = (v: unknown) => (v === '' ? undefined : v);

export const offerFiltersSchema = z.object({
  category: z.preprocess(emptyToUndefined, z.enum(CATEGORIES).optional()),
  provider: z.preprocess(emptyToUndefined, z.enum(PROVIDERS).optional()),
  maxPrice: z.preprocess(emptyToUndefined, z.coerce.number().positive().optional()),
  /** por padrão, ofertas estimadas (frota de referência) ficam de fora */
  includeEstimated: queryBool,
});

export type OfferFilters = z.infer<typeof offerFiltersSchema>;

export const historyQuerySchema = z.object({
  offerKey: z.string().min(3),
  location: z.string().trim().min(2).max(80),
  startDate: z.preprocess(emptyToUndefined, z.iso.date().optional()),
  endDate: z.preprocess(emptyToUndefined, z.iso.date().optional()),
  days: z.preprocess(emptyToUndefined, z.coerce.number().int().min(1).max(365).default(30)),
});

export type HistoryQuery = z.infer<typeof historyQuerySchema>;
