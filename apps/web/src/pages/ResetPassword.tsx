import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { api, errorMessage } from '../lib/api';
import { useTitle } from '../hooks/useTitle';
import { AuthLayout, linkClass } from '../components/AuthLayout';
import { Field, FormError, FormSuccess } from '../components/Field';

export default function ResetPassword() {
  useTitle('Nova senha');
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mismatch, setMismatch] = useState<string | undefined>();

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (password !== confirm) return setMismatch('As senhas não coincidem');
    setMismatch(undefined);
    setPending(true);
    try {
      await api('/api/auth/reset-password', { method: 'POST', body: { token, password } });
      setDone(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setPending(false);
    }
  }

  if (!token) {
    return (
      <AuthLayout title="Link inválido" footer={<Link to="/forgot-password" className={linkClass}>Pedir um novo link</Link>}>
        <p className="text-sm text-white/80">Este link de redefinição está incompleto. Peça um novo.</p>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Escolha uma nova senha" footer={<Link to="/login" className={linkClass}>Voltar para entrar</Link>}>
      {done ? (
        <FormSuccess message="Senha alterada! Você já pode entrar com a nova senha. Por segurança, as outras sessões foram encerradas." />
      ) : (
        <>
          <FormError message={error} />
          <form onSubmit={onSubmit} className="space-y-4">
            <Field label="Nova senha" type="password" autoComplete="new-password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} hint="Mínimo de 8 caracteres." />
            <Field label="Confirmar nova senha" type="password" autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} error={mismatch} />
            <button type="submit" disabled={pending} className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0060D9] py-3 text-sm font-semibold transition-all hover:bg-[#0052B8] disabled:opacity-60">
              {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}Salvar nova senha
            </button>
          </form>
          {error && <p className="mt-4 text-center text-sm"><Link to="/forgot-password" className={linkClass}>Pedir um novo link</Link></p>}
        </>
      )}
    </AuthLayout>
  );
}
