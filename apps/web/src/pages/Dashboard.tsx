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

type Notify = (m: string, t?: 'success' | 'error' | 'info') => void;

function VerifyBanner({ onToast }: { onToast: Notify }) {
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
    <div role="status" className="mb-8 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-warn/30 bg-warn-soft px-5 py-4 text-sm text-warn">
      <span className="flex items-start gap-3">
        <MailWarning className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        <span>
          Confirme seu e-mail para receber os avisos dos alertas de preço.
          {import.meta.env.DEV && <span className="mt-0.5 block text-xs">Modo demonstração: sem servidor de e-mail, o link de confirmação aparece no log do worker.</span>}
        </span>
      </span>
      <button onClick={resend} disabled={pending} className="btn-outline btn-sm !border-warn/40 !bg-transparent !text-warn hover:!bg-warn/10">{pending ? 'Enviando…' : 'Reenviar link'}</button>
    </div>
  );
}

function AccountPanel({ onToast }: { onToast: Notify }) {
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
    <div className="grid gap-5 lg:grid-cols-2">
      <section aria-labelledby="acc-profile" className="card p-6">
        <h2 id="acc-profile" className="mb-5 text-xl font-bold">Seus dados</h2>
        <dl className="divide-y divide-line text-sm">
          <div className="flex justify-between gap-4 py-3"><dt className="text-muted">Nome</dt><dd className="font-medium">{user?.name ?? '—'}</dd></div>
          <div className="flex justify-between gap-4 py-3"><dt className="text-muted">E-mail</dt><dd className="font-medium">{user?.email}</dd></div>
          <div className="flex justify-between gap-4 py-3"><dt className="text-muted">Confirmação</dt><dd className={`font-medium ${user?.emailVerified ? 'text-ok' : 'text-warn'}`}>{user?.emailVerified ? 'E-mail confirmado' : 'Pendente'}</dd></div>
        </dl>
      </section>

      <section aria-labelledby="acc-pw" className="card p-6">
        <h2 id="acc-pw" className="mb-5 text-xl font-bold">Trocar senha</h2>
        <FormError message={pwError} />
        <FormSuccess message={pwOk ? 'Senha alterada. As outras sessões foram encerradas.' : null} />
        <form onSubmit={changePassword} className="space-y-4">
          <Field label="Senha atual" type="password" autoComplete="current-password" required value={cur} onChange={(e) => setCur(e.target.value)} />
          <Field label="Nova senha" type="password" autoComplete="new-password" required minLength={8} value={next} onChange={(e) => setNext(e.target.value)} hint="Mínimo de 8 caracteres." />
          <button type="submit" className="btn-primary">Alterar senha</button>
        </form>
      </section>

      <section aria-labelledby="acc-del" className="rounded-(--radius-card) border border-bad/30 bg-bad-soft/60 p-6 lg:col-span-2">
        <h2 id="acc-del" className="mb-1 text-xl font-bold text-bad">Excluir conta</h2>
        <p className="mb-5 text-sm text-ink-2">Apaga sua conta, favoritos e alertas. Não dá para desfazer.</p>
        {!delOpen ? (
          <button onClick={() => setDelOpen(true)} className="btn-outline !border-bad/40 !text-bad hover:!bg-bad-soft">Excluir minha conta…</button>
        ) : (
          <form onSubmit={deleteAccount} className="max-w-sm space-y-4">
            <FormError message={delError} />
            <Field label="Confirme com a sua senha" type="password" autoComplete="current-password" required value={delPw} onChange={(e) => setDelPw(e.target.value)} />
            <div className="flex gap-2">
              <button type="submit" className="btn-danger">Excluir definitivamente</button>
              <button type="button" onClick={() => { setDelOpen(false); setDelPw(''); setDelError(null); }} className="btn-outline">Cancelar</button>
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

  if (isLoading) return <div className="min-h-screen" aria-busy="true" />;
  // Visitante (ou sessão expirada) → login, e volta aqui depois. "Sair" → início: mandar ao login nesse
  // caso brigaria com a navegação do botão (a atualização de estado do logout vence a transição de rota).
  if (!user) return <Navigate to={signedOut ? '/' : '/login?next=%2Fdashboard'} replace />;

  const counts: Record<Tab, number | null> = { bookmarks: bookmarks.length, alerts: alerts.length, account: null };

  return (
    <div>
      <SiteNav />
      <main className="mx-auto max-w-[1200px] px-5 py-10 sm:px-8">
        <p className="eyebrow mb-2">Meu painel</p>
        <h1 className="text-4xl font-bold">Olá, {user.name?.split(' ')[0] ?? 'você'}</h1>
        <p className="mb-8 mt-2 text-muted">Seus favoritos, alertas de preço e dados da conta.</p>

        {!user.emailVerified && <VerifyBanner onToast={addToast} />}

        <div role="tablist" aria-label="Seções do painel" className="mb-8 flex gap-6 border-b border-line">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button key={id} role="tab" id={`tab-${id}`} aria-selected={tab === id} aria-controls={`panel-${id}`} tabIndex={tab === id ? 0 : -1} onClick={() => setTab(id)}
              className={`-mb-px flex items-center gap-2 border-b-2 px-0.5 py-3 text-sm font-semibold transition-colors ${tab === id ? 'border-ink text-ink' : 'border-transparent text-muted hover:text-ink'}`}>
              <Icon className="h-4 w-4" aria-hidden />{label}{counts[id] !== null && ` (${counts[id]})`}
            </button>
          ))}
        </div>

        <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
          {tab === 'bookmarks' && (
            bookmarks.length === 0 ? (
              <div className="card px-6 py-20 text-center">
                <Heart className="mx-auto mb-4 h-8 w-8 text-muted" aria-hidden />
                <p className="text-xl font-bold">Nenhum favorito ainda</p>
                <p className="mt-1 text-sm text-muted">Toque no coração de uma oferta nos resultados da busca.</p>
                <Link to="/" className="btn-primary mt-6">Fazer uma busca</Link>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
                {bookmarks.map((offer) => (
                  <CarOfferCard key={offer.id} offer={offer} days={null} note={`Consultado ${timeAgo(offer.capturedAt)}`} isBookmarked
                    onBookmark={async (o) => { await toggle.mutateAsync({ id: o.id, bookmarked: true }); addToast('Removido dos favoritos', 'info'); }} />
                ))}
              </div>
            )
          )}

          {tab === 'alerts' && (
            <div>
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-muted">Avisamos por e-mail quando uma oferta real fica abaixo do preço alvo.</p>
                <button onClick={() => setAlertOpen(true)} className="btn-primary"><Plus className="h-4 w-4" aria-hidden />Novo alerta</button>
              </div>
              {alerts.length === 0 ? (
                <div className="card px-6 py-20 text-center"><Bell className="mx-auto mb-4 h-8 w-8 text-muted" aria-hidden /><p className="text-xl font-bold">Nenhum alerta criado</p></div>
              ) : (
                <ul className="card divide-y divide-line">
                  {alerts.map((a) => (
                    <li key={a.id} className="flex items-center justify-between gap-4 px-5 py-4">
                      <div className="min-w-0">
                        <p className="font-semibold">{a.location} <span className="font-normal text-muted">· até {brl(a.targetPrice)}/dia</span></p>
                        <p className="mt-0.5 text-sm text-muted">
                          {a.carCategory ? CATEGORY_LABELS[a.carCategory] ?? a.carCategory : 'Qualquer categoria'} ·{' '}
                          {a.startDate && a.endDate ? `${formatDateBR(a.startDate)} → ${formatDateBR(a.endDate)}` : 'janela padrão (a partir de +14 dias)'}
                          {a.lastNotifiedAt && ` · último aviso ${timeAgo(a.lastNotifiedAt)}`}
                        </p>
                      </div>
                      <button onClick={async () => { await delAlert.mutateAsync(a.id); addToast('Alerta removido', 'info'); }} aria-label={`Remover alerta de ${a.location}`} className="btn-outline h-9 w-9 shrink-0 !px-0 hover:!border-bad/50 hover:!text-bad"><Trash2 className="h-4 w-4" aria-hidden /></button>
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
