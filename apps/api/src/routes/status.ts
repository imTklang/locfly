import { Router, type Request, type Response } from 'express';
import { canaryStatus } from '../canary/run';

const router = Router();

/** Saúde das locadoras segundo o canário (última verificação + taxa de sucesso em 7 dias). Público. */
router.get('/providers', async (_req: Request, res: Response) => {
  const providers = await canaryStatus();
  res.json({ allOk: providers.length > 0 && providers.every((p) => p.ok), providers });
});

export default router;
