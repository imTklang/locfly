import { useEffect, useMemo, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTitle } from '../hooks/useTitle';

/** Decodifica o formulário da Movida enviado no link; qualquer coisa fora de string→string é descartada. */
function decodeForm(raw: string | null): Record<string, string> | null {
  if (!raw) return null;
  try {
    const bin = atob(raw.replace(/-/g, '+').replace(/_/g, '/'));
    const data: unknown = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))));
    if (!data || typeof data !== 'object') return null;
    const entries = Object.entries(data).filter((e): e is [string, string] => typeof e[1] === 'string');
    return entries.length ? Object.fromEntries(entries) : null;
  } catch {
    return null;
  }
}

/**
 * A Movida só aceita o itinerário por POST (fica em sessão). Esta página envia esse POST do navegador do usuário,
 * que cai direto na escolha de veículo com loja e datas já preenchidas.
 */
export default function GoMovida() {
  useTitle('Abrindo a Movida');
  const [params] = useSearchParams();
  const form = useMemo(() => decodeForm(params.get('f')), [params]);
  const ref = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (form) ref.current?.submit();
  }, [form]);

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-5 text-center">
      {form ? (
        <>
          <p className="font-display text-2xl font-bold">Abrindo a Movida…</p>
          <p className="mt-2 text-ink-2">Levando você à escolha do veículo com as datas da sua busca.</p>
          <form ref={ref} method="POST" action="https://www.movida.com.br/reserva/info" acceptCharset="ISO-8859-1">
            {Object.entries(form).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
            <noscript><button type="submit" className="btn-primary mt-6">Continuar na Movida</button></noscript>
          </form>
        </>
      ) : (
        <>
          <p className="font-display text-2xl font-bold">Link inválido</p>
          <p className="mt-2 text-ink-2">Refaça a busca para gerar um novo link de reserva.</p>
          <a href="/" className="btn-primary mt-6">Nova busca</a>
        </>
      )}
    </main>
  );
}
