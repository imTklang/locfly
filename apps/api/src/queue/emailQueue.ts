import { Queue, type Job } from 'bullmq'
import { redisConnection } from './connection'
import { logger } from '../logger'

export interface PriceAlertEmailJob {
  to: string
  userName: string | null
  location: string
  targetPrice: number
  offers: Array<{ provider: string; model: string; price: number; deepLink: string }>
}

export async function sendPriceAlertEmail(job: Job<PriceAlertEmailJob>): Promise<void> {
  const { to, userName, location, targetPrice, offers } = job.data
  // TODO: integrar serviço de e-mail (Resend / Nodemailer)
  logger.info(
    { to, location, targetPrice, offerCount: offers.length, userName },
    '[email] alerta de preço — e-mail seria enviado aqui',
  )
}

export const EMAIL_QUEUE = 'email-dispatch'

export const emailQueue = new Queue<PriceAlertEmailJob>(EMAIL_QUEUE, {
  connection: redisConnection,
})
