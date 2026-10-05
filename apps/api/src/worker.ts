import './instrument' // primeiro: carrega .env e inicializa o Sentry
import { Worker } from 'bullmq'
import { closeBrowser, prewarmProviders } from '@locfly/scrapers'
import { prisma } from './db'
import { logger } from './logger'
import { redisConnection } from './queue/connection'
import { ALERT_QUEUE, alertQueue } from './queue/alertQueue'
import { EMAIL_QUEUE, processEmailJob, type EmailJob } from './queue/emailQueue'
import { SEARCH_QUEUE, searchQueue, type SearchJobData } from './queue/searchQueue'
import { checkAlerts } from './queue/jobs/checkAlerts'
import { deleteExpiredSessions } from './auth/sessions'
import { deleteExpiredAuthTokens } from './auth/tokens'
import { config } from './config'
import { cleanupOldSearches, executeSearch } from './search/service'
import { deleteOldCanaryRuns, runCanary } from './canary/run'

/**
 * Processo de background: roda as buscas (scrapers/browsers), os alertas, os e-mails e a limpeza.
 * A API só enfileira; manter os browsers aqui isola travamentos e permite escalar separado.
 */
config() // valida o ambiente já no boot (falha rápida, com a lista de problemas)
const connection = redisConnection
const searchConcurrency = Number(process.env.SEARCH_CONCURRENCY) || 2

const searchWorker = new Worker<SearchJobData>(SEARCH_QUEUE, (job) => executeSearch(job.data.searchId), {
  connection,
  concurrency: searchConcurrency,
  lockDuration: 3 * 60_000, // buscas podem passar de 30s (aquecimento da Localiza + timeout por locadora)
})

const alertWorker = new Worker(
  ALERT_QUEUE,
  async (job) => {
    if (job.name === 'cleanup') {
      const [searches, sessions, tokens, canary] = await Promise.all([cleanupOldSearches(), deleteExpiredSessions(), deleteExpiredAuthTokens(), deleteOldCanaryRuns()])
      logger.info({ searches, sessions, tokens, canary }, '[cleanup] registros antigos removidos')
      return
    }
    if (job.name === 'canary') {
      await runCanary()
      return
    }
    await checkAlerts(job)
  },
  { connection },
)

const emailWorker = new Worker<EmailJob>(EMAIL_QUEUE, processEmailJob, { connection, concurrency: 5 })

const workers = [searchWorker, alertWorker, emailWorker]
for (const w of workers) {
  w.on('failed', (job, err) => logger.error({ queue: w.name, jobId: job?.id, err }, '[worker] job falhou'))
  w.on('error', (err) => logger.error({ queue: w.name, err }, '[worker] erro'))
}

async function schedule() {
  await alertQueue.add('check-alerts', {}, { repeat: { pattern: '*/30 * * * *' }, jobId: 'check-alerts' })
  await alertQueue.add('cleanup', {}, { repeat: { pattern: '0 4 * * *' }, jobId: 'cleanup' })
  await alertQueue.add('canary', {}, { repeat: { pattern: '0 */6 * * *' }, jobId: 'canary' })
  logger.info('[worker] jobs agendados: alertas (30 min), canário (6 h) e limpeza (diária)')
}

async function shutdown(signal: string) {
  logger.info({ signal }, '[worker] encerrando…')
  await Promise.allSettled(workers.map((w) => w.close()))
  await Promise.allSettled([closeBrowser(), prisma.$disconnect(), searchQueue.close(), alertQueue.close()])
  process.exit(0)
}
process.on('SIGINT', () => void shutdown('SIGINT'))
process.on('SIGTERM', () => void shutdown('SIGTERM'))

// Aquecimento em segundo plano: a 1ª busca do usuário não paga os ~30 s da sessão anti-bot da Localiza.
if (process.env.PREWARM !== 'false') void prewarmProviders()

schedule()
  .then(() => logger.info({ searchConcurrency }, '[worker] pronto'))
  .catch((err) => logger.warn({ err }, '[worker] falha ao agendar jobs — Redis disponível?'))
