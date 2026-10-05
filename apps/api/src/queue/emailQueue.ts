import { Queue, type Job } from 'bullmq'
import { redisConnection } from './connection'
import { config } from '../config'
import { createSender } from '../email/sender'
import { renderPriceAlert, renderResetPassword, renderVerifyEmail, type AlertOffer } from '../email/templates'

export const EMAIL_QUEUE = 'email-dispatch'

export type EmailJob =
  | { kind: 'price-alert'; to: string; userName: string | null; location: string; targetPrice: number; startDate: string; endDate: string; offers: AlertOffer[] }
  | { kind: 'verify-email'; to: string; userName: string | null; token: string }
  | { kind: 'reset-password'; to: string; userName: string | null; token: string }

export const emailQueue = new Queue<EmailJob>(EMAIL_QUEUE, {
  connection: redisConnection,
  defaultJobOptions: {
    attempts: 5,
    backoff: { type: 'exponential', delay: 10_000 },
    removeOnComplete: true, // jobs de auth carregam token: não deixa no Redis depois de enviado
    removeOnFail: { age: 7 * 86_400 },
  },
})

/** Fábrica preguiçosa: lê a configuração só quando o worker processa o primeiro e-mail. */
let sender: ReturnType<typeof createSender> | undefined
function getSender() {
  const cfg = config()
  return (sender ??= createSender({ apiKey: cfg.RESEND_API_KEY, from: cfg.EMAIL_FROM, logBody: cfg.NODE_ENV !== 'production' }))
}

export async function processEmailJob(job: Job<EmailJob>): Promise<void> {
  const data = job.data
  const { APP_URL } = config()
  const mail =
    data.kind === 'price-alert'
      ? renderPriceAlert({ to: data.to, userName: data.userName, location: data.location, targetPrice: data.targetPrice, startDate: data.startDate, endDate: data.endDate, offers: data.offers, appUrl: APP_URL })
      : data.kind === 'verify-email'
        ? renderVerifyEmail({ to: data.to, name: data.userName, link: `${APP_URL}/verify-email?token=${encodeURIComponent(data.token)}` })
        : renderResetPassword({ to: data.to, name: data.userName, link: `${APP_URL}/reset-password?token=${encodeURIComponent(data.token)}` })
  await getSender().send(mail, job.id)
}
