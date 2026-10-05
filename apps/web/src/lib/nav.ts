/** Destino pós-login vindo de `?next=`: só caminhos internos (evita redirecionar para sites externos). */
export function safeNext(next: string | null, fallback = '/dashboard'): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.includes('\\')) return fallback;
  return next;
}
