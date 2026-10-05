import { z } from 'zod';

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const MAX_RENTAL_DAYS = 90;

/** Hoje (YYYY-MM-DD) no calendário do usuário — calculado a cada validação, não uma vez ao carregar o módulo. */
export const todayLocal = () => new Date().toLocaleDateString('en-CA');

const diffDays = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

export const searchSchema = z
  .object({
    location: z.string().trim().min(2, 'Informe a cidade ou aeroporto'),
    startDate: z.string().regex(ISO, 'Data de retirada inválida'),
    endDate: z.string().regex(ISO, 'Data de devolução inválida'),
  })
  .superRefine((v, ctx) => {
    if (!ISO.test(v.startDate) || !ISO.test(v.endDate)) return;
    if (v.startDate < todayLocal()) ctx.addIssue({ code: 'custom', path: ['startDate'], message: 'A data de retirada deve ser hoje ou futura' });
    if (v.endDate <= v.startDate) ctx.addIssue({ code: 'custom', path: ['endDate'], message: 'A data de devolução deve ser após a retirada' });
    else if (diffDays(v.startDate, v.endDate) > MAX_RENTAL_DAYS) ctx.addIssue({ code: 'custom', path: ['endDate'], message: `O período máximo é de ${MAX_RENTAL_DAYS} dias` });
  });

export type SearchFormValues = z.infer<typeof searchSchema>;
