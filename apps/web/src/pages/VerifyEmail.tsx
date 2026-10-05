import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Loader2, XCircle } from 'lucide-react';
import { api, errorMessage } from '../lib/api';
import { useAuth } from '../lib/auth/useAuth';
import { useTitle } from '../hooks/useTitle';
import { AuthLayout, linkClass } from '../components/AuthLayout';

type State = { kind: 'loading' } | { kind: 'ok' } | { kind: 'error'; message: string };

export default function VerifyEmail() {
  useTitle('Confirmar e-mail');
  const [params] = useSearchParams();
  const token = params.get('token');
  const { refresh } = useAuth();
  const [state, setState] = useState<State>(token ? { kind: 'loading' } : { kind: 'error', message: 'Este link de confirmação está incompleto.' });
  const started = useRef(false); // StrictMode roda efeitos duas vezes; o token é de uso único

  useEffect(() => {
    if (!token || started.current) return;
    started.current = true;
    api('/api/auth/verify-email', { method: 'POST', body: { token } })
      .then(() => { setState({ kind: 'ok' }); void refresh(); })
      .catch((err) => setState({ kind: 'error', message: errorMessage(err) }));
  }, [token, refresh]);

  return (
    <AuthLayout title="Confirmação de e-mail" footer={<Link to="/dashboard" className={linkClass}>Ir para o meu painel</Link>}>
      <div role="status" className="flex items-start gap-3 text-sm text-white/90">
        {state.kind === 'loading' && <><Loader2 className="mt-0.5 h-5 w-5 animate-spin" aria-hidden />Confirmando…</>}
        {state.kind === 'ok' && <><CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-green-300" aria-hidden />E-mail confirmado! Agora você receberá os avisos dos seus alertas de preço.</>}
        {state.kind === 'error' && <><XCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-300" aria-hidden />{state.message} Entre no painel para pedir um novo link.</>}
      </div>
    </AuthLayout>
  );
}
