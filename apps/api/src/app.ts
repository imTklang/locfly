import express, { type Request, type Response, type NextFunction } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { Sentry } from './instrument';
import { config } from './config';
import { logger } from './logger';
import { apiRateLimit } from './middleware/rateLimit';
import { originGuard } from './middleware/originGuard';
import authRoutes from './routes/auth';
import searchRoutes from './routes/search';
import searchesRoutes from './routes/searches';
import historyRoutes from './routes/history';
import bookmarkRoutes from './routes/bookmarks';
import alertRoutes from './routes/alerts';
import statusRoutes from './routes/status';

export function createApp() {
  const cfg = config();
  const app = express();

  app.disable('x-powered-by');
  // atrás de proxy/load balancer o IP real vem de X-Forwarded-For; sem isso o rate limit veria sempre o IP do proxy
  app.set('trust proxy', cfg.TRUST_PROXY ? 1 : false);

  app.use(helmet());
  app.use(cors({ origin: cfg.CORS_ORIGIN, credentials: true }));
  app.use(express.json({ limit: '100kb' }));

  app.use((req: Request, res: Response, next: NextFunction) => {
    const start = Date.now();
    res.on('finish', () => {
      logger.info({ method: req.method, path: req.path, status: res.statusCode, ms: Date.now() - start });
    });
    next();
  });

  app.get('/status', (_req, res) => {
    res.json({ status: 'online', timestamp: new Date().toISOString(), version: '1.0.0' });
  });

  app.use('/api', apiRateLimit, originGuard);
  app.use('/api/auth', authRoutes);
  app.use('/api/search', searchRoutes); // legada (síncrona) — o front novo usa /api/searches
  app.use('/api/searches', searchesRoutes);
  app.use('/api/history', historyRoutes);
  app.use('/api/bookmarks', bookmarkRoutes);
  app.use('/api/alerts', alertRoutes);
  app.use('/api/status', statusRoutes);

  Sentry.setupExpressErrorHandler(app);

  // Erros não tratados (Express 5 encaminha rejeições de handlers async para cá)
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    logger.error({ err }, '[http] erro não tratado');
    if (res.headersSent) return;
    // corpo JSON malformado / grande demais: erro do cliente, não 500
    const status = typeof err === 'object' && err && 'status' in err && typeof err.status === 'number' && err.status >= 400 && err.status < 500 ? err.status : 500;
    res.status(status).json({ error: status === 500 ? 'Erro interno. Tente novamente em instantes.' : 'Requisição inválida' });
  });

  return app;
}
