import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { Bell, Heart, MailWarning, Plus, Trash2, UserRound } from 'lucide-react';
import { useAuth } from '../lib/auth/useAuth';
import { useBookmarks, useToggleBookmark } from '../hooks/useBookmarks';
import { useAlerts, useDeleteAlert } from '../hooks/useAlerts';
import { useTitle } from '../hooks/useTitle';
import { api, errorMessage } from '../lib/api';
import { brl, CATEGORY_LABELS, formatDateBR, timeAgo } from '../lib/format';
import { SiteNav } from '../components/SiteNav';
import { CarOfferCard } from '../components/CarOfferCard';
import { AlertDialog } from '../components/AlertDialog';
import { Field, FormError, FormSuccess } from '../components/Field';
import { ToastContainer } from '../components/Toast';
import { useToast } from '../hooks/useToast';

type Tab = 'bookmarks' | 'alerts' | 'account';
const TABS: Array<{ id: Tab; label: string; icon: typeof Heart }> = [
  { id: 'bookmarks', label: 'Favoritos', icon: Heart },
  { id: 'alerts', label: 'Alertas', icon: Bell },
  { id: 'account', label: 'Conta', icon: UserRound },
];

function VerifyBanner({ onToast }: { onToast: (m: string, t?: 'success' | 'error' | 'info') => void }) {
  const [pending, setPending] = useState(false);
  async function resend() {
    setPending(true);
    try {
      await api('/api/auth/resend-verification', { method: 'POST' });
      onToast('Enviamos um novo link de confirmação.', 'success');
    } catch (err) {
      onToast(errorMessage(err), 'error');
    } finally {
      setPending(false);
    }
  }
  return (
    <div role="status" className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-100">
      <span className="flex items-center gap-2"><MailWarning className="h-4 w-4 shrink-0" aria-hidden /><span>Confirme seu e-mail para receber os avisos dos alertas de preço.{import.meta.env.DEV && <span className="block text-xs text-amber-200/80">Modo demonstração: sem servidor de e-mail, o link de confirmação aparece no log do worker.</span>}</span></span>
      <button onClick={resend} disabled={pending} className="rounded-lg border border-amber-400/40 px-3 py-1.5 font-medium transition-colors hover:bg-amber-500/20 disabled:opacity-50">{pending ? 'Enviando…' : 'Reenviar link'}</button>
    </div>
  );
}

function AccountPanel({ onToast }: { onToast: (m: string, t?: 'success' | 'error' | 'info') => void }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [cur, setCur] = useState('');
  const [next, setNext] = useState('');
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwOk, setPwOk] = useState(false);
  const [delOpen, setDelOpen] = useState(false);
  const [delPw, setDelPw] = useState('');
  const [delError, setDelError] = useState<string | null>(null);

  async function changePassword(e: FormEvent) {
    e.preventDefault();
    setPwError(null); setPwOk(false);
    try {
      await api('/api/auth/change-password', { method: 'POST', body: { currentPassword: cur, newPassword: next } });
      setPwOk(true); setCur(''); setNext('');
    } catch (err) { setPwError(errorMessage(err)); }
  }

  async function deleteAccount(e: FormEvent) {
    e.preventDefault();
    setDelError(null);
    try {
      await api('/api/auth/me', { method: 'DELETE', body: { password: delPw } });
      await logout();
      onToast('Conta excluída.', 'info');
      navigate('/');
    } catch (err) { setDelError(errorMessage(err)); }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <section aria-labelledby="acc-profile" className="rounded-2xl border border-white/10 bg-white/5 p-6">
        <h2 id="acc-profile" className="mb-4 text-lg font-semibold">Seus dados</h2>
        <dl className="space-y-2 text-sm">
          <div className="flex justify-between gap-4"><dt className="text-white/70">Nome</dt><dd>{user?.name ?? '—'}</dd></div>
          <div className="flex justify-between gap-4"><dt className="text-white/70">E-mail</dt><dd>{user?.email}</dd></div>
          <div className="flex justify-between gap-4"><dt className="text-white/70">Confirmação</dt><dd className={user?.emailVerified ? 'text-green-300' : 'text-amber-300'}>{user?.emailVerified ? 'E-mail confirmado' : 'Pendente'}</dd></div>
        </dl>
      </section>

      <section aria-labelledby="acc-pw" className="rounded-2xl border border-white/10 bg-white/5 p-6">
        <h2 id="acc-pw" className="mb-4 text-lg font-semibold">Trocar senha</h2>
        <FormError message={pwError} />
        <FormSuccess message={pwOk ? 'Senha alterada. As outras sessões foram encerradas.' : null} />
        <form onSubmit={changePassword} className="space-y-3">
          <Field label="Senha atual" type="password" autoComplete="current-password" required value={cur} onChange={(e) => setCur(e.target.value)} />
          <Field label="Nova senha" type="password" autoComplete="new-password" required minLength={8} value={next} onChange={(e) => setNext(e.target.value)} hint="Mínimo de 8 caracteres." />
          <button type="submit" className="rounded-xl bg-[#0060D9] px-5 py-2.5 text-sm font-semibold hover:bg-[#0052B8]">Alterar senha</button>
        </form>
      </section>

      <section aria-labelledby="acc-del" className="rounded-2xl border border-red-500/30 bg-red-500/5 p-6 lg:col-span-2">
        <h2 id="acc-del" className="mb-1 text-lg font-semibold text-red-200">Excluir conta</h2>
        <p className="mb-4 text-sm text-white/70">Apaga sua conta, favoritos e alertas. Não dá para desfazer.</p>
        {!delOpen ? (
          <button onClick={() => setDelOpen(true)} className="rounded-xl border border-red-500/40 px-4 py-2 text-sm text-red-200 hover:bg-red-500/10">Excluir minha conta…</button>
        ) : (
          <form onSubmit={deleteAccount} className="max-w-sm space-y-3">
            <FormError message={delError} />
            <Field label="Confirme com a sua senha" type="password" autoComplete="current-password" required value={delPw} onChange={(e) => setDelPw(e.target.value)} />
            <div className="flex gap-2">
              <button type="submit" className="rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold hover:bg-red-700">Excluir definitivamente</button>
              <button type="button" onClick={() => { setDelOpen(false); setDelPw(''); setDelError(null); }} className="rounded-xl border border-white/20 px-4 py-2 text-sm hover:bg-white/10">Cancelar</button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}

export default function Dashboard() {
  useTitle('Meu painel');
  const { user, isLoading, signedOut } = useAuth();
  const { bookmarks } = useBookmarks();
  const toggle = useToggleBookmark();
  const { alerts } = useAlerts();
  const delAlert = useDeleteAlert();
  const { toasts, addToast, removeToast } = useToast();
  const [tab, setTab] = useState<Tab>('bookmarks');
  const [alertOpen, setAlertOpen] = useState(false);

  if (isLoading) return <div className="min-h-screen bg-[#050505]" aria-busy="true" />;
  // Visitante (ou sessão expirada) → login, e volta aqui depois. "Sair" → início: mandar ao login nesse
  // caso brigaria com a navegação do botão (a atualização de estado do logout vence a transição de rota).
  if (!user) return <Navigate to={signedOut ? '/' : '/login?next=%2Fdashboard'} replace />;

  const counts: Record<Tab, number | null> = { bookmarks: bookmarks.length, alerts: alerts.length, account: null };

  return (
    <div className="min-h-screen bg-[#050505] text-[#FAFAFA]">
      <SiteNav />
      <main className="mx-auto max-w-7xl px-6 py-8">
        <h1 className="mb-1 text-2xl font-bold">Olá, {user.name?.split(' ')[0] ?? 'você'}</h1>
        <p className="mb-6 text-sm text-white/70">Seus favoritos, alertas de preço e dados da conta.</p>

        {!user.emailVerified && <VerifyBanner onToast={addToast} />}

        <div role="tablist" aria-label="Seções do painel" className="mb-8 flex w-fit gap-1 rounded-xl border border-white/10 bg-white/5 p-1">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button key={id} role="tab" id={`tab-${id}`} aria-selected={tab === id} aria-controls={`panel-${id}`} tabIndex={tab === id ? 0 : -1} onClick={() => setTab(id)}
              className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-all ${tab === id ? 'bg-[#0060D9] text-white' : 'text-white/75 hover:text-white'}`}>
              <Icon className="h-4 w-4" aria-hidden />{label}{counts[id] !== null && ` (${counts[id]})`}
            </button>
          ))}
        </div>

        <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
          {tab === 'bookmarks' && (
            bookmarks.length === 0 ? (
              <div className="py-20 text-center text-white/75">
                <Heart className="mx-auto mb-3 h-10 w-10 opacity-40" aria-hidden />
                <p className="text-lg">Nenhum favorito ainda</p>
                <p className="mt-1 text-sm text-white/70">Toque no coração de uma oferta nos resultados da busca.</p>
                <Link to="/" className="mt-4 inline-block text-[#4da3ff] hover:underline">Fazer uma busca</Link>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {bookmarks.map((offer) => (
                  <CarOfferCard key={offer.id} offer={offer} days={null} note={`Consultado ${timeAgo(offer.capturedAt)}`} isBookmarked
                    onBookmark={async (o) => { await toggle.mutateAsync({ id: o.id, bookmarked: true }); addToast('Removido dos favoritos', 'info'); }} />
                ))}
              </div>
            )
          )}

          {tab === 'alerts' && (
            <div>
              <div className="mb-4 flex items-center justify-between">
                <p className="text-sm text-white/70">Avisamos por e-mail quando uma oferta real fica abaixo do preço alvo.</p>
                <button onClick={() => setAlertOpen(true)} className="flex items-center gap-2 rounded-xl bg-[#0060D9] px-4 py-2 text-sm font-semibold hover:bg-[#0052B8]"><Plus className="h-4 w-4" aria-hidden />Novo alerta</button>
              </div>
              {alerts.length === 0 ? (
                <div className="py-20 text-center text-white/75"><Bell className="mx-auto mb-3 h-10 w-10 opacity-40" aria-hidden /><p className="text-lg">Nenhum alerta criado</p></div>
              ) : (
                <ul className="space-y-3">
                  {alerts.map((a) => (
                    <li key={a.id} className="flex items-center justify-between gap-4 rounded-2xl border border-white/10 bg-white/5 px-5 py-4">
                      <div className="min-w-0">
                        <p className="font-semibold">{a.location} <span className="font-normal text-white/70">· até {brl(a.targetPrice)}/dia</span></p>
                        <p className="text-sm text-white/70">
                          {a.carCategory ? CATEGORY_LABELS[a.carCategory] ?? a.carCategory : 'Qualquer categoria'} ·{' '}
                          {a.startDate && a.endDate ? `${formatDateBR(a.startDate)} → ${formatDateBR(a.endDate)}` : 'janela padrão (a partir de +14 dias)'}
                          {a.lastNotifiedAt && ` · último aviso ${timeAgo(a.lastNotifiedAt)}`}
                        </p>
                      </div>
                      <button onClick={async () => { await delAlert.mutateAsync(a.id); addToast('Alerta removido', 'info'); }} aria-label={`Remover alerta de ${a.location}`} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/15 text-white/75 transition-colors hover:border-red-500/50 hover:text-red-300"><Trash2 className="h-4 w-4" aria-hidden /></button>
                    </li>
                  ))}
                </ul>
              )}
              {alertOpen && <AlertDialog open onOpenChange={setAlertOpen} onCreated={() => addToast('Alerta criado!', 'success')} />}
            </div>
          )}

          {tab === 'account' && <AccountPanel onToast={addToast} />}
        </div>
      </main>
      <ToastContainer toasts={toasts} removeToast={removeToast} />
    </div>
  );
}
