import { Suspense, lazy } from 'react';
import { Route, Routes } from 'react-router-dom';
import App from './App.tsx';

// A landing carrega junto; as demais telas viram arquivos separados (o bundle inicial deixa de ter tudo).
const Login = lazy(() => import('./pages/Login.tsx'));
const Register = lazy(() => import('./pages/Register.tsx'));
const ForgotPassword = lazy(() => import('./pages/ForgotPassword.tsx'));
const ResetPassword = lazy(() => import('./pages/ResetPassword.tsx'));
const VerifyEmail = lazy(() => import('./pages/VerifyEmail.tsx'));
const SearchResults = lazy(() => import('./pages/SearchResults.tsx'));
const Dashboard = lazy(() => import('./pages/Dashboard.tsx'));
const Status = lazy(() => import('./pages/Status.tsx'));
const Legal = lazy(() => import('./pages/Legal.tsx'));
const GoMovida = lazy(() => import('./pages/GoMovida.tsx'));
const NotFound = lazy(() => import('./pages/NotFound.tsx'));

export function AppRoutes() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#050505]" aria-busy="true" />}>
      <Routes>
              <Route path="/" element={<App />} />
              <Route path="/login" element={<Login />} />
              <Route path="/register" element={<Register />} />
              <Route path="/forgot-password" element={<ForgotPassword />} />
              <Route path="/reset-password" element={<ResetPassword />} />
              <Route path="/verify-email" element={<VerifyEmail />} />
              <Route path="/search" element={<SearchResults />} />
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/ir/movida" element={<GoMovida />} />
              <Route path="/status" element={<Status />} />
              <Route path="/termos" element={<Legal page="termos" />} />
              <Route path="/privacidade" element={<Legal page="privacidade" />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
    </Suspense>
  );
}
