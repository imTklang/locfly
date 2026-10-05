import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { api, errorMessage } from '../lib/api';
import { useTitle } from '../hooks/useTitle';
import { AuthLayout, linkClass } from '../components/AuthLayout';
import { Field, FormError, FormSuccess } from '../components/Field';

export default function ForgotPassword() {
  useTitle('Recuperar senha');
  const [email, setEmail] = useState('');
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setPending(true);
    try {
      await api('/api/auth/forgot-password', { method: 'POST', body: { email: email.trim() } });
      setSent(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <AuthLayout title="Recuperar senha" subtitle="Enviaremos um link para você escolher uma nova senha" footer={<Link to="/login" className={linkClass}>Voltar para entrar</Link>}>
      <FormError message={error} />
      {sent ? (
        <>
          <FormSuccess message="Se existir uma conta com esse e-mail, enviamos o link de redefinição. Ele vale por 1 hora." />
          {import.meta.env.DEV && <p className="text-xs text-white/60">Modo demonstração: sem servidor de e-mail configurado, o link aparece no log do worker (<code>npm run dev:worker</code>).</p>}
        </>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4">
          <Field label="E-mail" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="seu@email.com" />
          <button type="submit" disabled={pending} className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0060D9] py-3 text-sm font-semibold transition-all hover:bg-[#0052B8] disabled:opacity-60">
            {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}Enviar link
          </button>
        </form>
      )}
    </AuthLayout>
  );
}
