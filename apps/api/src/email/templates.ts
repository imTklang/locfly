import type { Mail } from './sender';

export interface AlertOffer {
  provider: string;
  model: string;
  price: number;
  deepLink: string;
}

const PROVIDER_NAMES: Record<string, string> = { LOCALIZA: 'Localiza', MOVIDA: 'Movida', UNIDAS: 'Unidas', FOCO: 'Foco', HERTZ: 'Hertz' };

export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
export const brl = (n: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(n);
const brDate = (iso: string) => iso.split('-').reverse().join('/');

/** Links vêm de sites externos: só http(s) vai para o href (evita `javascript:` e similares). */
export function safeUrl(url: string): string | null {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : null;
  } catch {
    return null;
  }
}

function layout(title: string, bodyHtml: string): string {
  return `<!doctype html><html lang="pt-BR"><body style="margin:0;background:#f4f5f7;font-family:Arial,Helvetica,sans-serif;color:#1a1a1a">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border-radius:12px;padding:28px">
<tr><td><h1 style="font-size:20px;margin:0 0 16px">${esc(title)}</h1>${bodyHtml}
<p style="font-size:12px;color:#777;margin:24px 0 0">LocFly — comparador de aluguel de carros. Se você não reconhece este e-mail, pode ignorá-lo.</p></td></tr></table>
</td></tr></table></body></html>`;
}

const button = (url: string, label: string) =>
  `<p style="margin:20px 0"><a href="${esc(url)}" style="background:#0070f3;color:#fff;text-decoration:none;padding:12px 20px;border-radius:8px;display:inline-block">${esc(label)}</a></p>`;

export function renderPriceAlert(d: {
  to: string;
  userName: string | null;
  location: string;
  targetPrice: number;
  startDate: string;
  endDate: string;
  offers: AlertOffer[];
  appUrl: string;
}): Mail {
  const hello = d.userName ? `Olá, ${d.userName.split(' ')[0]}!` : 'Olá!';
  const best = d.offers[0];
  const subject = best
    ? `Preço abaixo do seu alvo em ${d.location}: ${brl(best.price)}/dia`
    : `Alerta de preço em ${d.location}`;

  const rows = d.offers.map((o) => {
    const link = safeUrl(o.deepLink);
    const name = `${PROVIDER_NAMES[o.provider] ?? o.provider} — ${o.model}`;
    return `<tr><td style="padding:8px 0;border-bottom:1px solid #eee">${link ? `<a href="${esc(link)}" style="color:#0070f3">${esc(name)}</a>` : esc(name)}</td><td align="right" style="padding:8px 0;border-bottom:1px solid #eee;white-space:nowrap"><b>${brl(o.price)}</b>/dia</td></tr>`;
  }).join('');

  const html = layout('Encontramos preço abaixo do seu alvo', `
<p>${esc(hello)} Para <b>${esc(d.location)}</b>, de ${brDate(d.startDate)} a ${brDate(d.endDate)}, há ofertas abaixo de ${brl(d.targetPrice)}/dia:</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows}</table>
<p style="font-size:12px;color:#777">Preços por diária, já com a taxa de serviço, no momento da consulta — podem mudar.</p>
${button(`${d.appUrl}/dashboard`, 'Gerenciar meus alertas')}`);

  const text = [
    `${hello} Para ${d.location}, de ${brDate(d.startDate)} a ${brDate(d.endDate)}, há ofertas abaixo de ${brl(d.targetPrice)}/dia:`,
    '',
    ...d.offers.map((o) => `- ${PROVIDER_NAMES[o.provider] ?? o.provider} ${o.model}: ${brl(o.price)}/dia${safeUrl(o.deepLink) ? ` — ${safeUrl(o.deepLink)}` : ''}`),
    '',
    `Gerenciar alertas: ${d.appUrl}/dashboard`,
  ].join('\n');

  return { to: d.to, subject, html, text };
}

export function renderVerifyEmail(d: { to: string; name: string | null; link: string }): Mail {
  const hello = d.name ? `Olá, ${d.name.split(' ')[0]}!` : 'Olá!';
  return {
    to: d.to,
    subject: 'Confirme seu e-mail no LocFly',
    html: layout('Confirme seu e-mail', `<p>${esc(hello)} Confirme seu e-mail para receber alertas de preço.</p>${button(d.link, 'Confirmar e-mail')}<p style="font-size:12px;color:#777">O link vale por 48 horas.</p>`),
    text: `${hello} Confirme seu e-mail para receber alertas de preço (o link vale por 48 horas):\n${d.link}`,
  };
}

export function renderResetPassword(d: { to: string; name: string | null; link: string }): Mail {
  const hello = d.name ? `Olá, ${d.name.split(' ')[0]}!` : 'Olá!';
  return {
    to: d.to,
    subject: 'Redefinição de senha — LocFly',
    html: layout('Redefinir sua senha', `<p>${esc(hello)} Recebemos um pedido para redefinir sua senha.</p>${button(d.link, 'Escolher nova senha')}<p style="font-size:12px;color:#777">O link vale por 1 hora e só pode ser usado uma vez. Se não foi você, ignore este e-mail: sua senha continua a mesma.</p>`),
    text: `${hello} Para redefinir sua senha (o link vale por 1 hora e só pode ser usado uma vez):\n${d.link}\n\nSe não foi você, ignore este e-mail.`,
  };
}
