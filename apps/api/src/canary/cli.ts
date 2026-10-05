import '../instrument'; // carrega .env e Sentry
import { closeBrowser } from '@locfly/scrapers';
import { prisma } from '../db';
import { runCanary } from './run';

/** `npm run canary -w api`: roda o canário agora, imprime um resumo e sai com código 1 se alguma locadora falhou. */
(async () => {
  const report = await runCanary();
  console.log(`\nCanário — ${report.route.location}, ${report.route.startDate} → ${report.route.endDate}\n`);
  for (const p of report.providers) {
    const price = p.minPrice === null ? '    —' : `R$ ${p.minPrice.toFixed(2).padStart(7)}`;
    console.log(`${p.ok ? '✓' : '✗'} ${p.provider.padEnd(9)} ${String(p.liveOffers).padStart(2)} ofertas reais | menor ${price} | ${String(p.durationMs).padStart(6)}ms${p.ok ? '' : `\n    ↳ ${p.problems.join('\n    ↳ ')}`}`);
  }
  console.log(report.allOk ? '\nTudo certo.' : '\nHÁ LOCADORAS COM PROBLEMA.');
  await Promise.allSettled([closeBrowser(), prisma.$disconnect()]);
  process.exit(report.allOk ? 0 : 1);
})().catch(async (err) => {
  console.error(err);
  await Promise.allSettled([closeBrowser(), prisma.$disconnect()]);
  process.exit(2);
});
