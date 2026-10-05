import { Router, Response } from 'express';
import { z } from 'zod';
import { CATEGORIES } from '@locfly/shared';
import { prisma } from '../db';
import { requireAuth, AuthRequest } from '../middleware/auth';
import { todayInSaoPaulo } from '../search/schemas';

const router = Router();
router.use(requireAuth);

const MAX_ACTIVE_ALERTS = 20;
const MAX_RENTAL_DAYS = 90;
const dayMs = 86_400_000;
const diffDays = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / dayMs);

const emptyToUndefined = (v: unknown) => (v === '' || v === null ? undefined : v);

const alertSchema = z
  .object({
    location: z.string().trim().min(2, 'Informe a cidade ou aeroporto').max(80),
    targetPrice: z.coerce.number('Preço alvo inválido').positive('O preço alvo deve ser maior que zero').max(5_000, 'Preço alvo alto demais'),
    carCategory: z.preprocess(emptyToUndefined, z.enum(CATEGORIES).optional()),
    startDate: z.preprocess(emptyToUndefined, z.iso.date('Data de retirada inválida').optional()),
    endDate: z.preprocess(emptyToUndefined, z.iso.date('Data de devolução inválida').optional()),
  })
  .superRefine((v, ctx) => {
    if (!v.startDate && !v.endDate) return; // sem datas: janela padrão do worker
    if (!v.startDate || !v.endDate) return void ctx.addIssue({ code: 'custom', path: ['endDate'], message: 'Informe as duas datas ou nenhuma' });
    if (v.startDate < todayInSaoPaulo()) ctx.addIssue({ code: 'custom', path: ['startDate'], message: 'A retirada não pode ser no passado' });
    if (v.endDate <= v.startDate) ctx.addIssue({ code: 'custom', path: ['endDate'], message: 'A devolução deve ser depois da retirada' });
    else if (diffDays(v.startDate, v.endDate) > MAX_RENTAL_DAYS) ctx.addIssue({ code: 'custom', path: ['endDate'], message: `O período máximo é de ${MAX_RENTAL_DAYS} dias` });
  });

const day = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);
const toDTO = (a: { id: string; location: string; targetPrice: unknown; carCategory: string | null; startDate: Date | null; endDate: Date | null; isActive: boolean; createdAt: Date; lastNotifiedAt: Date | null }) => ({
  id: a.id,
  location: a.location,
  targetPrice: Number(a.targetPrice),
  carCategory: a.carCategory,
  startDate: day(a.startDate),
  endDate: day(a.endDate),
  isActive: a.isActive,
  createdAt: a.createdAt,
  lastNotifiedAt: a.lastNotifiedAt,
});

router.get('/', async (req: AuthRequest, res: Response) => {
  const alerts = await prisma.priceAlert.findMany({ where: { userId: req.userId!, isActive: true }, orderBy: { createdAt: 'desc' } });
  res.json(alerts.map(toDTO));
});

router.post('/', async (req: AuthRequest, res: Response) => {
  const parsed = alertSchema.safeParse(req.body);
  if (!parsed.success) return void res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Dados inválidos' });

  if ((await prisma.priceAlert.count({ where: { userId: req.userId!, isActive: true } })) >= MAX_ACTIVE_ALERTS) {
    return void res.status(409).json({ error: `Limite de ${MAX_ACTIVE_ALERTS} alertas ativos. Remova algum para criar outro.` });
  }
  const { startDate, endDate, ...rest } = parsed.data;
  const alert = await prisma.priceAlert.create({
    data: {
      ...rest,
      userId: req.userId!,
      startDate: startDate ? new Date(`${startDate}T00:00:00Z`) : null,
      endDate: endDate ? new Date(`${endDate}T00:00:00Z`) : null,
    },
  });
  res.status(201).json({ ...toDTO(alert), emailVerified: req.emailVerified === true });
});

router.delete('/:id', async (req: AuthRequest, res: Response) => {
  const id = z.uuid().safeParse(req.params['id']);
  if (!id.success) return void res.status(400).json({ error: 'Id inválido' });
  const { count } = await prisma.priceAlert.updateMany({ where: { id: id.data, userId: req.userId! }, data: { isActive: false } });
  if (count === 0) return void res.status(404).json({ error: 'Alerta não encontrado' });
  res.status(204).send();
});

export default router;
