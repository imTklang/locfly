import { Router, type Request, type Response } from 'express';
import { searchRateLimit } from '../middleware/rateLimit';
import { offerFiltersSchema, searchParamsSchema } from '../search/schemas';
import { getSearchView, latestOffers, startSearch, waitForSearch } from '../search/service';

/**
 * Rota legada (usada pelo front atual): `GET /api/search` → `{ results, cached }`.
 * Mantida como shim síncrono sobre a busca assíncrona; o front novo usa POST /api/searches + polling.
 */
const router = Router();
const LEGACY_WAIT_MS = Number(process.env.LEGACY_SEARCH_WAIT_MS) || 150_000;

router.get('/', searchRateLimit, async (req: Request, res: Response) => {
  const filters = offerFiltersSchema.safeParse(req.query);
  if (!filters.success) {
    res.status(400).json({ error: filters.error.issues[0]?.message ?? 'Filtros inválidos' });
    return;
  }

  const { location, startDate, endDate } = req.query;
  // sem parâmetros de busca: últimas ofertas conhecidas (substitui o antigo catálogo)
  if (!location && !startDate && !endDate) {
    res.json({ results: await latestOffers(filters.data), cached: true });
    return;
  }

  const params = searchParamsSchema.safeParse({ location, startDate, endDate });
  if (!params.success) {
    res.status(400).json({ error: params.error.issues[0]?.message ?? 'Parâmetros inválidos' });
    return;
  }

  const { search, reused } = await startSearch(params.data);
  const status = await waitForSearch(search.id, LEGACY_WAIT_MS);
  const view = await getSearchView(search.id, filters.data);
  res.json({
    results: view?.offers ?? [],
    cached: reused && status === 'DONE',
    partial: status !== 'DONE' && status !== 'FAILED',
    searchId: search.id,
    providers: view?.providers ?? [],
  });
});

export default router;
