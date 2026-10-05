import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { searchRateLimit } from '../middleware/rateLimit';
import { offerFiltersSchema, searchParamsSchema } from '../search/schemas';
import { getSearchView, startSearch } from '../search/service';

const router = Router();

const firstIssue = (err: z.ZodError) => err.issues[0]?.message ?? 'Parâmetros inválidos';

/** Cria (ou reaproveita) uma busca. Responde na hora; o cliente acompanha em GET /:id. */
router.post('/', searchRateLimit, async (req: Request, res: Response) => {
  const parsed = searchParamsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: firstIssue(parsed.error) });
    return;
  }
  const { search, reused } = await startSearch(parsed.data);
  res.status(202).json({ id: search.id, status: search.status, reused });
});

/** Estado da busca + ofertas já disponíveis (preenche à medida que cada locadora termina). */
router.get('/:id', async (req: Request, res: Response) => {
  const id = z.uuid().safeParse(req.params['id']);
  if (!id.success) {
    res.status(400).json({ error: 'Id inválido' });
    return;
  }
  const filters = offerFiltersSchema.safeParse(req.query);
  if (!filters.success) {
    res.status(400).json({ error: firstIssue(filters.error) });
    return;
  }
  const view = await getSearchView(id.data, filters.data);
  if (!view) {
    res.status(404).json({ error: 'Busca não encontrada' });
    return;
  }
  res.json(view);
});

export default router;
