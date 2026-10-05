import './instrument'; // deve ser o primeiro import (carrega .env e inicializa o Sentry)
import { config } from './config';
import { createApp } from './app';
import { logger } from './logger';

const cfg = config(); // valida o ambiente no boot: falha rápida, com a lista de problemas
const app = createApp();

app.listen(cfg.PORT, () => {
  logger.info(`LocFly API rodando em http://localhost:${cfg.PORT}`);
});
