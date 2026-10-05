import { useQuery } from '@tanstack/react-query';
import { api, ApiError } from '../lib/api';
import { searchViewSchema, startSearchSchema, type SearchStatus } from '../lib/schemas';

export interface SearchParams {
  location: string;
  startDate: string;
  endDate: string;
}

const isActive = (s: SearchStatus | undefined) => s === 'PENDING' || s === 'RUNNING';

/**
 * Busca assíncrona: dispara `POST /api/searches` (a API reaproveita buscas equivalentes) e acompanha com polling
 * até terminar. Cada locadora que termina aparece na hora em `view.offers`/`view.providers`.
 */
export function useSearchRun(params: SearchParams, includeEstimated: boolean) {
  const enabled = !!(params.location && params.startDate && params.endDate);

  const start = useQuery({
    queryKey: ['search-start', params.location, params.startDate, params.endDate],
    queryFn: () => api('/api/searches', { method: 'POST', body: params, schema: startSearchSchema }),
    enabled,
    staleTime: 10 * 60_000,
    retry: (count, err) => !(err instanceof ApiError && err.status < 500 && err.status !== 0) && count < 2,
  });

  const id = start.data?.id;
  const view = useQuery({
    queryKey: ['search', id, includeEstimated],
    queryFn: () => api(`/api/searches/${id}${includeEstimated ? '?includeEstimated=true' : ''}`, { schema: searchViewSchema }),
    enabled: !!id,
    staleTime: 0,
    refetchInterval: (q) => (isActive(q.state.data?.status) || q.state.data === undefined ? 1_500 : false),
    retry: 3,
  });

  return {
    view: view.data,
    /** ainda criando a busca ou esperando a primeira resposta */
    isStarting: enabled && (start.isLoading || (!!id && view.isLoading)),
    isRunning: isActive(view.data?.status) || (enabled && !view.data && !start.error),
    reused: start.data?.reused ?? false,
    error: start.error ?? view.error,
  };
}
