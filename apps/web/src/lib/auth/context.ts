import { createContext } from 'react';
import type { User } from '../schemas';

export interface AuthContextValue {
  /** null = visitante; undefined enquanto a sessão ainda está sendo verificada */
  user: User | null | undefined;
  isLoading: boolean;
  /** true depois que o usuário clicou em "Sair" (distingue logout voluntário de sessão expirada) */
  signedOut: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (name: string, email: string, password: string) => Promise<User>;
  logout: () => Promise<void>;
  /** recarrega o usuário (ex.: depois de confirmar o e-mail) */
  refresh: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);
