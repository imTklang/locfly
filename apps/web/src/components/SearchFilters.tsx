import { useId } from 'react';
import { useSearchStore } from '../stores/searchStore';
import { hasActiveFilters } from '../lib/offers';
import { CATEGORY_LABELS, PROVIDER_LABELS, PROVIDER_ORDER } from '../lib/format';

const selectClass = 'rounded-xl border border-white/15 bg-[#050505] px-3 py-2 text-sm outline-none transition-colors focus:border-[#0070F3] focus-visible:ring-2 focus-visible:ring-[#0070F3]';
const labelClass = 'text-xs font-semibold uppercase tracking-wider text-white/70';

export function SearchFilters() {
  const { filters, setFilters, resetFilters, includeEstimated, setIncludeEstimated } = useSearchStore();
  const id = useId();

  const toggleProvider = (p: string) =>
    setFilters({ providers: filters.providers.includes(p) ? filters.providers.filter((x) => x !== p) : [...filters.providers, p] });

  return (
    <section aria-label="Filtros" className="mb-6 space-y-4 rounded-2xl border border-white/10 bg-white/5 p-4">
      <div className="flex flex-wrap items-end gap-4">
        <div className="flex flex-col gap-1">
          <label htmlFor={`${id}-cat`} className={labelClass}>Categoria</label>
          <select id={`${id}-cat`} value={filters.category} onChange={(e) => setFilters({ category: e.target.value })} className={selectClass}>
            <option value="">Todas</option>
            {Object.entries(CATEGORY_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor={`${id}-trans`} className={labelClass}>Câmbio</label>
          <select id={`${id}-trans`} value={filters.transmission ?? ''} onChange={(e) => setFilters({ transmission: e.target.value || null })} className={selectClass}>
            <option value="">Todos</option>
            <option value="Manual">Manual</option>
            <option value="Automático">Automático</option>
          </select>
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor={`${id}-max`} className={labelClass}>Preço máx. (R$/dia)</label>
          <input id={`${id}-max`} type="number" min="1" inputMode="numeric" value={filters.maxPrice ?? ''} onChange={(e) => setFilters({ maxPrice: e.target.value ? Number(e.target.value) : null })} placeholder="Sem limite" className={`${selectClass} w-36 placeholder:text-white/50`} />
        </div>

        <fieldset className="flex flex-col gap-1">
          <legend className={labelClass}>Locadoras</legend>
          <div className="flex flex-wrap gap-2">
            {PROVIDER_ORDER.map((p) => {
              const on = filters.providers.includes(p);
              return (
                <button key={p} type="button" aria-pressed={on} onClick={() => toggleProvider(p)} className={`rounded-full border px-3 py-1.5 text-sm transition-colors ${on ? 'border-[#0070F3] bg-[#0070F3]/20 text-white' : 'border-white/20 text-white/80 hover:bg-white/10'}`}>
                  {PROVIDER_LABELS[p]}
                </button>
              );
            })}
          </div>
        </fieldset>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3">
        <label className="flex items-center gap-2 text-sm text-white/80">
          <input type="checkbox" checked={includeEstimated} onChange={(e) => setIncludeEstimated(e.target.checked)} className="h-4 w-4 accent-[#0070F3]" />
          Incluir valores estimados (frota de referência, não é cotação real)
        </label>
        {hasActiveFilters(filters) && (
          <button type="button" onClick={resetFilters} className="text-sm text-[#4da3ff] underline-offset-2 hover:underline">Limpar filtros</button>
        )}
      </div>
    </section>
  );
}
