import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { api } from '../api';
import { userSchema, type User } from '../schemas';
import { AuthContext, type AuthContextValue } from './context';

const ME_KEY = ['me'] as const;
const sessionResponse = z.object({ user: userSchema.nullable() });
const authResponse = z.object({ user: userSchema }).passthrough(); // o corpo ainda traz `token` (legado); ignoramos

// Versões antigas guardavam o token e o usuário no localStorage (exposto a XSS): limpa o que sobrou.
try {
  localStorage.removeItem('locfly_token');
  localStorage.removeItem('locfly_user');
} catch {
  /* armazenamento indisponível */
}

/** Sessão por cookie httpOnly: o front só pergunta à API "quem sou eu?" — nunca guarda credencial. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [signedOut, setSignedOut] = useState(false);

  const me = useQuery<User | null>({
    queryKey: ME_KEY,
    // /session responde 200 também para visitante ({ user: null }): sem 401 vermelho no console a cada visita
    queryFn: async () => (await api('/api/auth/session', { schema: sessionResponse })).user,
    staleTime: 5 * 60_000,
    retry: false,
  });

  const login = useCallback<AuthContextValue['login']>(async (email, password) => {
    const { user } = await api('/api/auth/login', { method: 'POST', body: { email, password }, schema: authResponse });
    setSignedOut(false);
    queryClient.setQueryData(ME_KEY, user);
    return user;
  }, [queryClient]);

  const register = useCallback<AuthContextValue['register']>(async (name, email, password) => {
    const { user } = await api('/api/auth/register', { method: 'POST', body: { name, email, password }, schema: authResponse });
    setSignedOut(false);
    queryClient.setQueryData(ME_KEY, user);
    return user;
  }, [queryClient]);

  const logout = useCallback<AuthContextValue['logout']>(async () => {
    setSignedOut(true);
    await api('/api/auth/logout', { method: 'POST' }).catch(() => {});
    queryClient.setQueryData(ME_KEY, null);
    queryClient.removeQueries({ queryKey: ['bookmarks'] });
    queryClient.removeQueries({ queryKey: ['alerts'] });
  }, [queryClient]);

  const refresh = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: ME_KEY });
  }, [queryClient]);

  const value = useMemo<AuthContextValue>(
    () => ({ user: me.data, isLoading: me.isLoading, signedOut, login, register, logout, refresh }),
    [me.data, me.isLoading, signedOut, login, register, logout, refresh],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
