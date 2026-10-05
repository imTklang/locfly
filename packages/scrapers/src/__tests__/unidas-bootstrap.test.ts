import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../browser', () => ({ newContext: vi.fn(), closeBrowser: vi.fn() }));

import { newContext } from '../browser';
import { bootstrapApiKey } from '../scrapers/unidas';

afterEach(() => vi.useRealTimers());

describe('bootstrapApiKey (chave da Unidas lida do tráfego da home)', () => {
  /** Página falsa: `goto` só termina quando o teste manda; `emitRequest` simula o tráfego da home. */
  function fakeBrowser() {
    const listeners: Array<(req: unknown) => void> = [];
    let finishGoto!: () => void;
    const page = {
      on: vi.fn((event: string, cb: (req: unknown) => void) => { if (event === 'request') listeners.push(cb); }),
      goto: vi.fn(() => new Promise<void>((resolve) => { finishGoto = resolve; })),
    };
    const context = { newPage: vi.fn(async () => page), close: vi.fn(async () => {}) };
    vi.mocked(newContext).mockResolvedValue(context as never);
    const emitRequest = (url: string, apikey?: string) =>
      listeners.forEach((cb) => cb({ url: () => url, headers: () => (apikey ? { apikey } : {}) }));
    return { context, emitRequest, finishGoto: () => finishGoto() };
  }

  it('devolve a apikey vista no tráfego e fecha o contexto', async () => {
    const b = fakeBrowser();
    const result = bootstrapApiKey();
    await vi.waitFor(() => expect(newContext).toHaveBeenCalled());
    await vi.waitFor(() => expect(b.context.newPage).toHaveBeenCalled());
    await Promise.resolve();
    b.emitRequest('https://apisiterac.unidas.com.br/api/v3/cms/navigation', 'chave-publica-123');
    b.finishGoto();
    await expect(result).resolves.toBe('chave-publica-123');
    expect(b.context.close).toHaveBeenCalled();
  });

  it('REGRESSÃO: tempo-limite da chave estourando com page.goto ainda pendente não vira unhandledRejection (derrubava o processo)', async () => {
    vi.useFakeTimers();
    const b = fakeBrowser();
    const result = bootstrapApiKey().then(() => 'ok', (e: Error) => e.message);

    await vi.advanceTimersByTimeAsync(60_000); // o tempo da chave vence enquanto a home ainda carrega
    b.finishGoto(); // só agora o goto termina
    await vi.advanceTimersByTimeAsync(10);

    expect(await result).toMatch(/apikey da Unidas não encontrada/);
    expect(b.context.close).toHaveBeenCalled();
  });
});
