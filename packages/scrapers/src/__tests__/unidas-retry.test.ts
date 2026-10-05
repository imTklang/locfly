import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../browser', () => ({ newContext: vi.fn(), closeBrowser: vi.fn() }));

import { apiFetch } from '../scrapers/unidas';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('apiFetch (Unidas): nova tentativa em erro 5xx', () => {
  beforeEach(() => { process.env.UNIDAS_API_KEY = 'chave-de-teste'; vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); delete process.env.UNIDAS_API_KEY; });

  it('503 passageiro: repete e devolve a resposta boa', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(json({}, 503)).mockResolvedValueOnce(json({}, 502)).mockResolvedValueOnce(json({ ok: true }));
    vi.stubGlobal('fetch', fetchMock);
    const result = apiFetch('/stores/details?keyWord=a');
    await vi.advanceTimersByTimeAsync(2_000);
    await expect(result).resolves.toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('5xx persistente: desiste depois de 3 chamadas e lança com o status', async () => {
    const fetchMock = vi.fn().mockImplementation(async () => json({}, 503));
    vi.stubGlobal('fetch', fetchMock);
    const result = apiFetch('/stores/details?keyWord=a').then(() => 'ok', (e: Error) => e.message);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(await result).toMatch(/HTTP 503/);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('erro de cliente (404) não é repetido', async () => {
    const fetchMock = vi.fn().mockImplementation(async () => json({}, 404));
    vi.stubGlobal('fetch', fetchMock);
    await expect(apiFetch('/x')).rejects.toThrow(/HTTP 404/);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('envia a apikey configurada', async () => {
    const fetchMock = vi.fn().mockResolvedValue(json({}));
    vi.stubGlobal('fetch', fetchMock);
    await apiFetch('/x');
    expect(fetchMock.mock.calls[0]![1].headers).toMatchObject({ apikey: 'chave-de-teste' });
  });
});
