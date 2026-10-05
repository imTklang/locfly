import { describe, it, expect, vi, beforeAll } from 'vitest';
import type { Request, Response } from 'express';

beforeAll(() => {
  process.env.DATABASE_URL = 'postgresql://x';
  process.env.CORS_ORIGIN = 'https://app.locfly.com';
});

async function run(method: string, headers: Record<string, string>) {
  const { originGuard } = await import('../originGuard');
  const status = vi.fn().mockReturnValue({ json: vi.fn() });
  const next = vi.fn();
  originGuard({ method, headers } as unknown as Request, { status } as unknown as Response, next);
  return { next, status };
}

describe('originGuard', () => {
  const cookie = 'locfly_session=tok';

  it('bloqueia POST com cookie vindo de origem desconhecida', async () => {
    const r = await run('POST', { cookie, origin: 'https://evil.com' });
    expect(r.next).not.toHaveBeenCalled();
    expect(r.status).toHaveBeenCalledWith(403);
  });

  it('libera origem permitida, GET, e requisições sem cookie (Bearer / sem credencial ambiente)', async () => {
    expect((await run('POST', { cookie, origin: 'https://app.locfly.com' })).next).toHaveBeenCalled();
    expect((await run('GET', { cookie, origin: 'https://evil.com' })).next).toHaveBeenCalled();
    expect((await run('DELETE', { origin: 'https://evil.com', authorization: 'Bearer x' })).next).toHaveBeenCalled();
  });

  it('sem header Origin (cliente não-navegador) passa', async () => {
    expect((await run('POST', { cookie })).next).toHaveBeenCalled();
  });
});
