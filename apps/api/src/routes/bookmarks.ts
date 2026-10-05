import { Router, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../db';
import { requireAuth, AuthRequest } from '../middleware/auth';
import { toOfferDTO } from '../search/service';

const router = Router();
router.use(requireAuth);

const idParam = z.uuid();

/** Favoritos = ofertas (snapshots) que o usuário salvou, com o preço da captura. */
router.get('/', async (req: AuthRequest, res: Response) => {
  const bookmarks = await prisma.bookmark.findMany({
    where: { userId: req.userId! },
    include: { offerSnapshot: true },
    orderBy: { createdAt: 'desc' },
  });
  res.json(bookmarks.map((b) => toOfferDTO(b.offerSnapshot)));
});

router.post('/:offerId', async (req: AuthRequest, res: Response) => {
  const offerId = idParam.safeParse(req.params['offerId']);
  if (!offerId.success) {
    res.status(400).json({ error: 'Id de oferta inválido' });
    return;
  }
  const snapshot = await prisma.offerSnapshot.findUnique({ where: { id: offerId.data }, select: { id: true } });
  if (!snapshot) {
    res.status(404).json({ error: 'Oferta não encontrada' });
    return;
  }
  const existing = await prisma.bookmark.findUnique({
    where: { userId_offerSnapshotId: { userId: req.userId!, offerSnapshotId: snapshot.id } },
  });
  if (existing) {
    res.status(409).json({ error: 'Já favoritado' });
    return;
  }
  const bookmark = await prisma.bookmark.create({ data: { userId: req.userId!, offerSnapshotId: snapshot.id } });
  res.status(201).json(bookmark);
});

router.delete('/:offerId', async (req: AuthRequest, res: Response) => {
  const offerId = idParam.safeParse(req.params['offerId']);
  if (!offerId.success) {
    res.status(400).json({ error: 'Id de oferta inválido' });
    return;
  }
  await prisma.bookmark.deleteMany({ where: { userId: req.userId!, offerSnapshotId: offerId.data } });
  res.status(204).send();
});

export default router;
