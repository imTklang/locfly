import { useId, type InputHTMLAttributes, type ReactNode } from 'react';

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string | undefined;
  hint?: ReactNode;
}

/** Input com label associado (htmlFor/id), erro anunciado (aria-invalid + aria-describedby) e foco visível. */
export function Field({ label, error, hint, className = '', ...props }: FieldProps) {
  const id = useId();
  const describedBy = [error ? `${id}-err` : '', hint ? `${id}-hint` : ''].filter(Boolean).join(' ') || undefined;
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-white/80">{label}</label>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={`w-full rounded-xl border bg-white/5 px-4 py-3 text-sm outline-none transition-all placeholder:text-white/40 focus-visible:ring-2 focus-visible:ring-[#0070F3] ${
          error ? 'border-red-500/60' : 'border-white/15 focus:border-[#0070F3]'
        } ${className}`}
        {...props}
      />
      {hint && !error && <p id={`${id}-hint`} className="mt-1 text-xs text-white/60">{hint}</p>}
      {error && <p id={`${id}-err`} role="alert" className="mt-1 text-xs text-red-300">{error}</p>}
    </div>
  );
}

export function FormError({ message }: { message?: string | null }) {
  if (!message) return null;
  return <div role="alert" className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">{message}</div>;
}

export function FormSuccess({ message }: { message?: string | null }) {
  if (!message) return null;
  return <div role="status" className="mb-4 rounded-lg border border-green-500/30 bg-green-500/10 px-4 py-3 text-sm text-green-200">{message}</div>;
}
