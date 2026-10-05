import { Component, type ErrorInfo, type ReactNode } from 'react';

/** Rede de segurança: um erro de renderização mostra uma mensagem e um caminho de volta, em vez de tela em branco. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Erro de renderização:', error, info.componentStack);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main role="alert" className="flex min-h-screen flex-col items-center justify-center bg-[#050505] px-6 text-center text-[#FAFAFA]">
        <h1 className="mb-2 text-2xl font-bold">Algo deu errado por aqui</h1>
        <p className="mb-6 max-w-sm text-white/70">Houve um problema inesperado ao mostrar esta tela. Recarregue a página ou volte ao início.</p>
        <div className="flex gap-3">
          <button onClick={() => window.location.reload()} className="rounded-xl bg-[#0060D9] px-5 py-2.5 text-sm font-semibold hover:bg-[#0052B8]">Recarregar</button>
          <a href="/" className="rounded-xl border border-white/20 px-5 py-2.5 text-sm hover:bg-white/10">Ir para o início</a>
        </div>
      </main>
    );
  }
}
