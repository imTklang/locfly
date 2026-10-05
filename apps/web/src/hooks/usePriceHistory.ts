import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { historySchema } from '../lib/schemas';

/** Série de preço de uma oferta na cidade (para as mesmas datas de viagem, quando informadas). */
export function usePriceHistory(args: { offerKey: string; location: string; startDate: string; endDate: string } | null) {
  return useQuery({
    queryKey: ['history', args],
    enabled: !!args,
    queryFn: () => {
      const q = new URLSearchParams({ offerKey: args!.offerKey, location: args!.location, startDate: args!.startDate, endDate: args!.endDate, days: '30' });
      return api(`/api/history?${q}`, { schema: historySchema });
    },
  });
}
