import { useEffect, useState } from 'react';

/** true quando algo continua `active` por mais de `ms` (ex.: busca que não sai da fila — worker parado). */
export function useStuck(active: boolean, ms: number): boolean {
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    if (!active) return;
    const t = setTimeout(() => setStuck(true), ms);
    return () => { clearTimeout(t); setStuck(false); };
  }, [active, ms]);
  return active && stuck;
}
