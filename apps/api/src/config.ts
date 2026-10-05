import { z } from 'zod';

/** "true"/"1" → true; vazio/ausente → false. */
const flag = z.preprocess((v) => (typeof v === 'string' ? ['true', '1', 'yes'].includes(v.toLowerCase()) : v), z.boolean());
const csv = z.string().transform((s) => s.split(',').map((x) => x.trim()).filter(Boolean));

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(4000),

    DATABASE_URL: z.string().min(1, 'DATABASE_URL é obrigatória'),
    REDIS_URL: z.string().default('redis://localhost:6379'),

    /** origens permitidas (CORS e checagem de Origin em requisições com cookie) */
    CORS_ORIGIN: csv.default(['http://localhost:5173']),
    /** URL pública do front, usada nos links dos e-mails */
    APP_URL: z.string().url().default('http://localhost:5173'),
    /** confia em X-Forwarded-For (necessário atrás de proxy/load balancer para o rate limit enxergar o IP real) */
    TRUST_PROXY: flag.default(false),

    SESSION_TTL_DAYS: z.coerce.number().int().min(1).max(365).default(30),
    /** força cookie Secure (padrão: ligado em produção) */
    COOKIE_SECURE: flag.optional(),

    EMAIL_FROM: z.string().default('LocFly <alertas@locfly.local>'),
    RESEND_API_KEY: z.string().optional(),

    SENTRY_DSN: z.string().optional(),
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV === 'production') {
      if (!env.RESEND_API_KEY) ctx.addIssue({ code: 'custom', path: ['RESEND_API_KEY'], message: 'obrigatória em produção (sem ela, os e-mails só vão para o log)' });
      if (env.APP_URL.startsWith('http://')) ctx.addIssue({ code: 'custom', path: ['APP_URL'], message: 'use https em produção' });
      if (env.CORS_ORIGIN.some((o) => o.startsWith('http://'))) ctx.addIssue({ code: 'custom', path: ['CORS_ORIGIN'], message: 'use origens https em produção' });
    }
  });

export type Config = z.infer<typeof schema> & { cookieSecure: boolean };

/** Valida o ambiente e devolve a configuração tipada; lança com a lista de problemas (falha rápida no boot). */
export function parseConfig(env: NodeJS.ProcessEnv): Config {
  const parsed = schema.safeParse(env);
  if (!parsed.success) {
    const lines = parsed.error.issues.map((i) => `  - ${i.path.join('.') || '(env)'}: ${i.message}`);
    throw new Error(`Configuração inválida:\n${lines.join('\n')}`);
  }
  const cfg = parsed.data;
  return { ...cfg, cookieSecure: cfg.COOKIE_SECURE ?? cfg.NODE_ENV === 'production' };
}

let cached: Config | undefined;

/** Configuração do processo atual (carregada uma vez; `.env` já deve ter sido lido — ver instrument.ts). */
export function config(): Config {
  return (cached ??= parseConfig(process.env));
}
