import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { api } from '../lib/api';
import { alertSchema } from '../lib/schemas';
import { useAuth } from '../lib/auth/useAuth';

const KEY = ['alerts'] as const;

export interface NewAlert {
  location: string;
  targetPrice: number;
  carCategory?: string;
  startDate?: string;
  endDate?: string;
}

export function useAlerts() {
  const { user } = useAuth();
  const query = useQuery({ queryKey: KEY, queryFn: () => api('/api/alerts', { schema: z.array(alertSchema) }), enabled: !!user });
  return { alerts: query.data ?? [], isLoading: query.isLoading };
}

export function useCreateAlert() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (alert: NewAlert) => api('/api/alerts', { method: 'POST', body: alert, schema: alertSchema }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });
}

export function useDeleteAlert() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api(`/api/alerts/${id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });
}
