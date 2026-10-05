import { z } from 'zod';

/** Contratos das respostas da API (validados no cliente: se o backend mudar, o erro aparece na hora). */

export const searchStatus = z.enum(['PENDING', 'RUNNING', 'DONE', 'FAILED']);
export type SearchStatus = z.infer<typeof searchStatus>;

export const providerSummary = z.object({
  provider: z.string(),
  status: z.enum(['ok', 'degraded', 'failed']),
  offers: z.number(),
  durationMs: z.number(),
  error: z.string().optional(),
});
export type ProviderSummary = z.infer<typeof providerSummary>;

export const offerSchema = z.object({
  id: z.string(),
  offerKey: z.string(),
  provider: z.string(),
  groupCode: z.string().nullable(),
  model: z.string(),
  category: z.string(),
  price: z.number(),
  prepaidPrice: z.number().nullable(),
  transmission: z.string().nullable(),
  hasAC: z.boolean().nullable(),
  seats: z.number().nullable(),
  deepLink: z.string(),
  imageUrl: z.string().nullable(),
  source: z.enum(['LIVE', 'ESTIMATED']),
  capturedAt: z.string(),
});
export type Offer = z.infer<typeof offerSchema>;

export const searchViewSchema = z.object({
  id: z.string(),
  status: searchStatus,
  location: z.string(),
  startDate: z.string(),
  endDate: z.string(),
  createdAt: z.string(),
  completedAt: z.string().nullable(),
  providers: z.array(providerSummary),
  offers: z.array(offerSchema),
});
export type SearchView = z.infer<typeof searchViewSchema>;

export const startSearchSchema = z.object({ id: z.string(), status: searchStatus, reused: z.boolean() });

export const userSchema = z.object({
  id: z.string(),
  name: z.string().nullable(),
  email: z.string(),
  emailVerified: z.boolean(),
});
export type User = z.infer<typeof userSchema>;

export const alertSchema = z.object({
  id: z.string(),
  location: z.string(),
  targetPrice: z.number(),
  carCategory: z.string().nullable(),
  startDate: z.string().nullable(),
  endDate: z.string().nullable(),
  isActive: z.boolean(),
  createdAt: z.string(),
  lastNotifiedAt: z.string().nullable(),
});
export type PriceAlert = z.infer<typeof alertSchema>;

export const historySchema = z.object({
  points: z.array(z.object({ capturedAt: z.string(), price: z.number() })),
  min: z.number().nullable(),
  max: z.number().nullable(),
  latest: z.number().nullable(),
  changePct: z.number().nullable(),
});
export type PriceHistory = z.infer<typeof historySchema>;

export const providerStatusSchema = z.object({
  allOk: z.boolean(),
  providers: z.array(
    z.object({
      provider: z.string(),
      ok: z.boolean(),
      lastRunAt: z.string(),
      offers: z.number(),
      minPrice: z.number().nullable(),
      durationMs: z.number(),
      problems: z.array(z.string()),
      successRate7d: z.number(),
      runs7d: z.number(),
    }),
  ),
});
export type ProviderStatusReport = z.infer<typeof providerStatusSchema>;
