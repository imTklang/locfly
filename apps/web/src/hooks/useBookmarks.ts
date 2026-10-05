import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { api } from '../lib/api';
import { offerSchema } from '../lib/schemas';
import { useAuth } from '../lib/auth/useAuth';

const KEY = ['bookmarks'] as const;

export function useBookmarks() {
  const { user } = useAuth();
  const query = useQuery({
    queryKey: KEY,
    queryFn: () => api('/api/bookmarks', { schema: z.array(offerSchema) }),
    enabled: !!user,
  });
  const ids = new Set((query.data ?? []).map((o) => o.id));
  return { bookmarks: query.data ?? [], ids, isLoading: query.isLoading };
}

export function useToggleBookmark() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, bookmarked }: { id: string; bookmarked: boolean }) =>
      api(`/api/bookmarks/${id}`, { method: bookmarked ? 'DELETE' : 'POST' }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });
}
