import { Router, type Request, type Response } from 'express';
import { prisma } from '../db';
import { summarizeHistory } from '../search/history';
import { historyQuerySchema } from '../search/schemas';
import { locationKey } from '../search/keys';

const router = Router();

/** Série histórica de preço de uma oferta numa cidade (opcionalmente para as mesmas datas de viagem). */
router.get('/', async (req: Request, res: Response) => {
  const parsed = historyQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Parâmetros inválidos' });
    return;
  }
  const { offerKey, location, startDate, endDate, days } = parsed.data;

  const rows = await prisma.offerSnapshot.findMany({
    where: {
      offerKey,
      locationKey: locationKey(location),
      source: 'LIVE',
      capturedAt: { gt: new Date(Date.now() - days * 86_400_000) },
      ...(startDate || endDate
        ? { search: { ...(startDate ? { startDate: new Date(`${startDate}T00:00:00Z`) } : {}), ...(endDate ? { endDate: new Date(`${endDate}T00:00:00Z`) } : {}) } }
        : {}),
    },
    select: { capturedAt: true, price: true },
    orderBy: { capturedAt: 'asc' },
    take: 2_000,
  });

  res.json(summarizeHistory(rows.map(r => ({ capturedAt: r.capturedAt, price: Number(r.price) }))));
});

export default router;
