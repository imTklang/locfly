import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { providerStatusSchema } from '../lib/schemas';

export function useProviderStatus() {
  return useQuery({
    queryKey: ['provider-status'],
    queryFn: () => api('/api/status/providers', { schema: providerStatusSchema }),
    refetchInterval: 60_000,
  });
}
