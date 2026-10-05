import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { z } from 'zod';
import { useAuth } from '../lib/auth/useAuth';
import { errorMessage } from '../lib/api';
import { safeNext } from '../lib/nav';
import { useTitle } from '../hooks/useTitle';
import { AuthLayout, linkClass } from '../components/AuthLayout';
import { Field, FormError } from '../components/Field';

const loginSchema = z.object({
  email: z.email('Informe um e-mail válido'),
  password: z.string().min(1, 'Informe a senha'),
});

export default function Login() {
  useTitle('Entrar');
  const { login } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const next = safeNext(params.get('next'));

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    const parsed = loginSchema.safeParse({ email: email.trim(), password });
    if (!parsed.success) {
      const f = parsed.error.flatten().fieldErrors;
      setErrors({ email: f.email?.[0], password: f.password?.[0] });
      return;
    }
    setErrors({});
    setPending(true);
    try {
      await login(parsed.data.email, parsed.data.password);
      navigate(next, { replace: true });
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <AuthLayout
      title="Entrar"
      subtitle="Compare carros de 4 locadoras em segundos"
      footer={<>Não tem conta? <Link to={`/register${params.get('next') ? `?next=${encodeURIComponent(next)}` : ''}`} className={linkClass}>Criar conta</Link></>}
    >
      <FormError message={formError} />
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        <Field label="E-mail" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} error={errors.email} placeholder="seu@email.com" />
        <Field label="Senha" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} error={errors.password} placeholder="Sua senha" />
        <div className="text-right text-sm"><Link to="/forgot-password" className={linkClass}>Esqueci minha senha</Link></div>
        <button type="submit" disabled={pending} className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0060D9] py-3 text-sm font-semibold transition-all hover:bg-[#0052B8] disabled:opacity-60">
          {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}Entrar
        </button>
      </form>
    </AuthLayout>
  );
}
