import { StrictMode, Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from './lib/auth/AuthProvider';
import { AppRoutes } from './AppRoutes';
import { ErrorBoundary } from './components/ErrorBoundary';
import { queryClient } from './lib/queryClient';
import './index.css';

// Devtools do React Query só em desenvolvimento (e fora do bundle de produção).
const Devtools = import.meta.env.DEV
  ? lazy(() => import('./lib/Devtools'))
  : () => null;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <ErrorBoundary>
            <AppRoutes />
          </ErrorBoundary>
        </BrowserRouter>
      </AuthProvider>
      <Suspense fallback={null}><Devtools initialIsOpen={false} /></Suspense>
    </QueryClientProvider>
  </StrictMode>,
);
