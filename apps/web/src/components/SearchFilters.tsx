import { useId } from 'react';
import { useSearchStore } from '../stores/searchStore';
import { hasActiveFilters } from '../lib/offers';
import { CATEGORY_LABELS, PROVIDER_LABELS, PROVIDER_ORDER } from '../lib/format';

export function SearchFilters({ className = '' }: { className?: string }) {
  const { filters, setFilters, resetFilters, includeEstimated, setIncludeEstimated } = useSearchStore();
  const id = useId();

  const toggleProvider = (p: string) =>
    setFilters({ providers: filters.providers.includes(p) ? filters.providers.filter((x) => x !== p) : [...filters.providers, p] });

  return (
    <section aria-label="Filtros" className={`space-y-6 ${className}`}>
      <div>
        <label htmlFor={`${id}-cat`} className="label">Categoria</label>
        <select id={`${id}-cat`} value={filters.category} onChange={(e) => setFilters({ category: e.target.value })} className="field">
          <option value="">Todas</option>
          {Object.entries(CATEGORY_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </div>

      <div>
        <label htmlFor={`${id}-trans`} className="label">Câmbio</label>
        <select id={`${id}-trans`} value={filters.transmission ?? ''} onChange={(e) => setFilters({ transmission: e.target.value || null })} className="field">
          <option value="">Todos</option>
          <option value="Manual">Manual</option>
          <option value="Automático">Automático</option>
        </select>
      </div>

      <div>
        <label htmlFor={`${id}-max`} className="label">Preço máx. (R$/dia)</label>
        <input id={`${id}-max`} type="number" min="1" inputMode="numeric" value={filters.maxPrice ?? ''} onChange={(e) => setFilters({ maxPrice: e.target.value ? Number(e.target.value) : null })} placeholder="Sem limite" className="field" />
      </div>

      <fieldset>
        <legend className="label">Locadoras</legend>
        <div className="flex flex-wrap gap-2">
          {PROVIDER_ORDER.map((p) => {
            const on = filters.providers.includes(p);
            return (
              <button key={p} type="button" aria-pressed={on} onClick={() => toggleProvider(p)} className={`chip transition-colors ${on ? '!border-ink !bg-ink !text-paper' : 'hover:bg-sand'}`}>
                {PROVIDER_LABELS[p]}
              </button>
            );
          })}
        </div>
      </fieldset>

      <label className="flex items-start gap-2.5 text-[13px] leading-snug text-ink-2">
        <input type="checkbox" checked={includeEstimated} onChange={(e) => setIncludeEstimated(e.target.checked)} className="mt-0.5 h-4 w-4 accent-ink" />
        Incluir valores estimados (frota de referência, não é cotação real)
      </label>

      {hasActiveFilters(filters) && (
        <button type="button" onClick={resetFilters} className="btn-outline btn-sm w-full">Limpar filtros</button>
      )}
    </section>
  );
}
