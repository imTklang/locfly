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

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Informe seu nome (mínimo 2 letras)'),
  email: z.email('Informe um e-mail válido'),
  password: z.string().min(8, 'A senha deve ter pelo menos 8 caracteres'),
});

type Errors = Partial<Record<'name' | 'email' | 'password', string>>;

export default function Register() {
  useTitle('Criar conta');
  const { register } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const next = safeNext(params.get('next'));
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    const parsed = registerSchema.safeParse({ ...form, email: form.email.trim() });
    if (!parsed.success) {
      const f = parsed.error.flatten().fieldErrors;
      setErrors({ name: f.name?.[0], email: f.email?.[0], password: f.password?.[0] });
      return;
    }
    setErrors({});
    setPending(true);
    try {
      await register(parsed.data.name, parsed.data.email, parsed.data.password);
      navigate(next, { replace: true });
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <AuthLayout
      title="Criar conta"
      subtitle="Salve favoritos e receba alertas quando o preço cair"
      footer={<>Já tem conta? <Link to={`/login${params.get('next') ? `?next=${encodeURIComponent(next)}` : ''}`} className={linkClass}>Entrar</Link></>}
    >
      <FormError message={formError} />
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        <Field label="Nome" autoComplete="name" value={form.name} onChange={set('name')} error={errors.name} placeholder="Seu nome" />
        <Field label="E-mail" type="email" autoComplete="email" value={form.email} onChange={set('email')} error={errors.email} placeholder="seu@email.com" />
        <Field label="Senha" type="password" autoComplete="new-password" value={form.password} onChange={set('password')} error={errors.password} hint="Mínimo de 8 caracteres. Evite senhas comuns." placeholder="Crie uma senha" />
        <button type="submit" disabled={pending} className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0060D9] py-3 text-sm font-semibold transition-all hover:bg-[#0052B8] disabled:opacity-60">
          {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}Criar conta
        </button>
      </form>
    </AuthLayout>
  );
}
