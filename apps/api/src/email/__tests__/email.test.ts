import { describe, it, expect, vi } from 'vitest';
import { createSender } from '../sender';
import { esc, renderPriceAlert, renderResetPassword, renderVerifyEmail, safeUrl } from '../templates';

describe('templates', () => {
  const alert = (over: Partial<Parameters<typeof renderPriceAlert>[0]> = {}) => renderPriceAlert({
    to: 'a@b.com', userName: 'Maria Silva', location: 'Guarulhos', targetPrice: 100, startDate: '2026-12-01', endDate: '2026-12-05', appUrl: 'https://locfly.com',
    offers: [{ provider: 'LOCALIZA', model: 'VW T-Cross', price: 85.04, deepLink: 'https://www.localiza.com/x' }], ...over,
  });

  it('alerta: assunto, datas em pt-BR, preço em BRL e primeiro nome', () => {
    const m = alert();
    expect(m.subject).toContain('Guarulhos');
    expect(m.subject).toMatch(/R\$\s?85,04/);
    expect(m.html).toContain('01/12/2026');
    expect(m.html).toContain('Olá, Maria!');
    expect(m.text).toContain('Localiza VW T-Cross');
  });

  it('escapa HTML vindo de dados externos (nome do modelo, cidade, usuário)', () => {
    const m = alert({ userName: '<script>x</script>', location: 'A<b>B', offers: [{ provider: 'FOCO', model: '"><img src=x onerror=1>', price: 1, deepLink: 'https://a.com' }] });
    expect(m.html).not.toContain('<script>');
    expect(m.html).not.toContain('<img src=x');
    expect(m.html).toContain('&lt;img');
  });

  it('só http(s) vira link: javascript:/data: são descartados', () => {
    expect(safeUrl('https://a.com/x?y=1')).toBe('https://a.com/x?y=1');
    expect(safeUrl('javascript:alert(1)')).toBeNull();
    expect(safeUrl('data:text/html,x')).toBeNull();
    expect(safeUrl('não é url')).toBeNull();
    const m = alert({ offers: [{ provider: 'FOCO', model: 'X', price: 1, deepLink: 'javascript:alert(1)' }] });
    expect(m.html).not.toContain('javascript:');
  });

  it('esc cobre os 5 caracteres perigosos', () => {
    expect(esc(`<>&"'`)).toBe('&lt;&gt;&amp;&quot;&#39;');
  });

  it('verificação e redefinição trazem o link nas duas versões e a validade', () => {
    const v = renderVerifyEmail({ to: 'a@b.com', name: null, link: 'https://locfly.com/verify-email?token=abc' });
    const r = renderResetPassword({ to: 'a@b.com', name: 'Zé', link: 'https://locfly.com/reset-password?token=xyz' });
    expect(v.html).toContain('token=abc');
    expect(v.text).toContain('token=abc');
    expect(r.text).toContain('1 hora');
    expect(r.html).toContain('token=xyz');
  });
});

describe('sender (Resend)', () => {
  const mail = { to: 'a@b.com', subject: 'Oi', html: '<p>oi</p>', text: 'oi' };

  it('envia com autorização, idempotency-key e corpo esperado', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response('{"id":"1"}', { status: 200 }));
    await createSender({ apiKey: 'k', from: 'LocFly <a@locfly.com>', fetchImpl }).send(mail, 'job-42');
    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(url).toBe('https://api.resend.com/emails');
    expect(init.headers).toMatchObject({ authorization: 'Bearer k', 'idempotency-key': 'job-42' });
    expect(JSON.parse(init.body)).toMatchObject({ from: 'LocFly <a@locfly.com>', to: ['a@b.com'], subject: 'Oi' });
  });

  it('erro HTTP lança (para o BullMQ repetir)', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response('rate limited', { status: 429 }));
    await expect(createSender({ apiKey: 'k', from: 'x', fetchImpl }).send(mail)).rejects.toThrow(/429/);
  });

  it('sem chave não chama a rede (só log)', async () => {
    const fetchImpl = vi.fn();
    await createSender({ from: 'x', fetchImpl }).send(mail);
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
