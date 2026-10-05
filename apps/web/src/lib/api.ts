import type { z } from 'zod';

// `VITE_API_URL=` (vazio) usa caminhos relativos (/api/...): é o modo de túnel, em que o Vite repassa /api para a API.
export const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:4000';

/** Erro de API com o status HTTP e a mensagem (pt-BR) enviada pelo servidor. */
export class ApiError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

interface Options<T> {
  method?: 'GET' | 'POST' | 'DELETE' | 'PUT' | 'PATCH';
  body?: unknown;
  /** valida (e tipa) a resposta */
  schema?: z.ZodType<T>;
  signal?: AbortSignal;
}

/**
 * Cliente da API. A autenticação é por cookie httpOnly (`credentials: 'include'`): o front nunca vê o token.
 * Respostas 204 devolvem `undefined`.
 */
export async function api<T = void>(path: string, { method = 'GET', body, schema, signal }: Options<T> = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      credentials: 'include',
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err;
    throw new ApiError(0, 'Não foi possível conectar ao servidor. Verifique se a API está no ar.');
  }

  if (res.status === 204) return undefined as T;
  const data: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const message = typeof data === 'object' && data && 'error' in data && typeof data.error === 'string' ? data.error : 'Algo deu errado. Tente novamente.';
    throw new ApiError(res.status, message);
  }
  return schema ? schema.parse(data) : (data as T);
}

/** Mensagem amigável de qualquer erro. */
export function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : 'Algo deu errado. Tente novamente.';
}
