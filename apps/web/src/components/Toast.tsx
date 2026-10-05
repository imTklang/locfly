import { motion, AnimatePresence } from 'framer-motion';
import { CheckCircle2, Info, X, XCircle } from 'lucide-react';

export type ToastType = 'success' | 'error' | 'info';

export interface ToastItem {
  id: number;
  message: string;
  type: ToastType;
}

const ICONS = {
  success: <CheckCircle2 className="h-4 w-4 shrink-0 text-ok" aria-hidden />,
  error: <XCircle className="h-4 w-4 shrink-0 text-bad" aria-hidden />,
  info: <Info className="h-4 w-4 shrink-0 text-ink-2" aria-hidden />,
};

interface ToastContainerProps {
  toasts: ToastItem[];
  removeToast: (id: number) => void;
}

export function ToastContainer({ toasts, removeToast }: ToastContainerProps) {
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed bottom-5 right-5 z-[100] flex flex-col gap-2">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            transition={{ duration: 0.18 }}
            className="pointer-events-auto flex min-w-[240px] max-w-[340px] items-center gap-3 rounded-xl border border-line bg-surface px-4 py-3 shadow-pop"
          >
            {ICONS[t.type]}
            <span className="flex-1 text-sm text-ink">{t.message}</span>
            <button onClick={() => removeToast(t.id)} aria-label="Fechar aviso" className="rounded p-0.5 text-muted hover:text-ink">
              <X className="h-3.5 w-3.5" aria-hidden />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
