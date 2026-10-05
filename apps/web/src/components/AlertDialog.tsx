import { useState, type FormEvent } from 'react';
import { Bell } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './ui/dialog';
import { Field, FormError } from './Field';
import { useCreateAlert } from '../hooks/useAlerts';
import { errorMessage } from '../lib/api';
import { CATEGORY_LABELS, formatDateBR } from '../lib/format';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** preenche o formulário a partir da busca atual */
  defaults?: { location?: string; startDate?: string; endDate?: string };
  onCreated?: () => void;
}

export function AlertDialog({ open, onOpenChange, defaults, onCreated }: Props) {
  const create = useCreateAlert();
  const hasDates = !!(defaults?.startDate && defaults?.endDate);
  const [location, setLocation] = useState(defaults?.location ?? '');
  const [price, setPrice] = useState('');
  const [category, setCategory] = useState('');
  const [useDates, setUseDates] = useState(hasDates);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const targetPrice = Number(price.replace(',', '.'));
    if (!(targetPrice > 0)) return;
    try {
      await create.mutateAsync({
        location: location.trim(),
        targetPrice,
        ...(category ? { carCategory: category } : {}),
        ...(useDates && hasDates ? { startDate: defaults!.startDate!, endDate: defaults!.endDate! } : {}),
      });
      onCreated?.();
      onOpenChange(false);
      setPrice('');
    } catch {
      /* o erro aparece no formulário (create.error) */
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-5 rounded-3xl border border-line bg-surface p-6 text-ink sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-display text-xl font-bold"><Bell className="h-5 w-5" aria-hidden />Criar alerta de preço</DialogTitle>
          <DialogDescription className="text-muted">Avisamos por e-mail quando houver oferta real abaixo do seu preço alvo.</DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="space-y-4">
          <FormError message={create.error ? errorMessage(create.error) : null} />
          <Field label="Local" value={location} onChange={(e) => setLocation(e.target.value)} required minLength={2} placeholder="Ex.: Guarulhos" />
          <Field label="Preço alvo (R$ por dia)" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} required placeholder="Ex.: 120" />
          <div>
            <label htmlFor="alert-category" className="label">Categoria (opcional)</label>
            <select id="alert-category" value={category} onChange={(e) => setCategory(e.target.value)} className="field">
              <option value="">Qualquer categoria</option>
              {Object.entries(CATEGORY_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          {hasDates && (
            <label className="flex items-start gap-2.5 text-sm text-ink-2">
              <input type="checkbox" checked={useDates} onChange={(e) => setUseDates(e.target.checked)} className="mt-0.5 h-4 w-4 accent-ink" />
              <span>Monitorar só estas datas ({formatDateBR(defaults!.startDate!)} → {formatDateBR(defaults!.endDate!)})</span>
            </label>
          )}
          <button type="submit" disabled={create.isPending} className="btn-primary w-full py-3">
            {create.isPending ? 'Salvando…' : 'Criar alerta'}
          </button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
