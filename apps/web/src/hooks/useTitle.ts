import { useEffect } from 'react';

/** Título da aba por página (também é o que leitores de tela anunciam ao navegar). */
export function useTitle(title: string) {
  useEffect(() => {
    document.title = `${title} · LocFly`;
  }, [title]);
}
