import { create } from 'zustand';
import { emptyFilters, type OfferFilters, type SortKey } from '../lib/offers';

/** Estado de UI da tela de resultados (filtros aplicados no cliente, sem nova busca). */
interface SearchUiState {
  filters: OfferFilters;
  sort: SortKey;
  /** única opção que depende do servidor: incluir ofertas estimadas (frota de referência) */
  includeEstimated: boolean;
  setFilters: (filters: Partial<OfferFilters>) => void;
  resetFilters: () => void;
  setSort: (sort: SortKey) => void;
  setIncludeEstimated: (v: boolean) => void;
}

export const useSearchStore = create<SearchUiState>((set) => ({
  filters: emptyFilters,
  sort: 'price-asc',
  includeEstimated: false,
  setFilters: (filters) => set((s) => ({ filters: { ...s.filters, ...filters } })),
  resetFilters: () => set({ filters: emptyFilters }),
  setSort: (sort) => set({ sort }),
  setIncludeEstimated: (includeEstimated) => set({ includeEstimated }),
}));
