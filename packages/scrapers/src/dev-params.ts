import type { ScraperParams } from './types';

const addDays = (n: number) => new Date(Date.now() + n * 86_400_000).toLocaleDateString('en-CA');

/** Parâmetros dos scripts manuais (`npm run test:*`): cidade pelo 1º argumento (padrão Guarulhos), retirada em +21 dias, 3 dias. */
export function devParams(): ScraperParams {
  return { location: process.argv[2] || 'Guarulhos', startDate: addDays(21), endDate: addDays(24) };
}
