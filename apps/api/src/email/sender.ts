import { logger } from '../logger';

export interface Mail {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export interface Sender {
  send(mail: Mail, idempotencyKey?: string): Promise<void>;
}

export interface SenderOptions {
  apiKey?: string | undefined;
  from: string;
  /** em desenvolvimento sem chave: mostra o corpo (com links/tokens) no log */
  logBody?: boolean;
  fetchImpl?: typeof fetch;
}

const RESEND_URL = 'https://api.resend.com/emails';

/**
 * Envia via Resend (REST). Sem `apiKey`, só registra no log (desenvolvimento).
 * Erros lançam para o BullMQ repetir; a `Idempotency-Key` evita e-mail duplicado entre tentativas.
 */
export function createSender(opts: SenderOptions): Sender {
  const doFetch = opts.fetchImpl ?? fetch;
  return {
    async send(mail, idempotencyKey) {
      if (!opts.apiKey) {
        logger.info({ to: mail.to, subject: mail.subject, ...(opts.logBody ? { text: mail.text } : {}) }, '[email] RESEND_API_KEY ausente — e-mail apenas registrado no log');
        return;
      }
      const res = await doFetch(RESEND_URL, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${opts.apiKey}`,
          'content-type': 'application/json',
          ...(idempotencyKey ? { 'idempotency-key': idempotencyKey } : {}),
        },
        body: JSON.stringify({ from: opts.from, to: [mail.to], subject: mail.subject, html: mail.html, text: mail.text }),
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) throw new Error(`Resend respondeu HTTP ${res.status}: ${(await res.text().catch(() => '')).slice(0, 300)}`);
      logger.info({ to: mail.to, subject: mail.subject }, '[email] enviado');
    },
  };
}
