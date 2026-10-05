/**
 * Levanta cidades e aeroportos atendidos pelas quatro locadoras e grava o catálogo usado no autocomplete:
 *   npm run locations:build -w @locfly/scrapers
 * Demora alguns minutos (usa os sites reais). Rode de vez em quando; o resultado vai para git.
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { closeBrowser } from '../browser';
import { listFocoDepots } from '../scrapers/foco';
import { listLocalizaAgencias } from '../scrapers/localiza';
import { listMovidaStores } from '../scrapers/movida';
import { listUnidasStores } from '../scrapers/unidas';
import { buildCatalog, cleanAirportName, iataFromText, norm, type RawStore } from './catalog';

const LETTERS = [...'abcdefghijklmnopqrstuvwxyz'];
const OUT = join(__dirname, '../../../shared/src/locations.json');

async function collect(queries: string[]): Promise<RawStore[]> {
  const stores: RawStore[] = [];

  const [unidas, localiza] = [await listUnidasStores(queries), await listLocalizaAgencias(queries)];
  for (const s of unidas) {
    const iata = s.airport ? iataFromText(s.name) : null;
    stores.push({ provider: 'UNIDAS', city: s.city, uf: s.uf, ...(iata ? { airport: { iata, name: cleanAirportName(s.name, s.city) } } : {}) });
  }
  for (const a of localiza) {
    const e = a.enderecos[0];
    const iata = a.aeroporto ? (a.codigoIata ?? iataFromText(a.nome)) : null;
    stores.push({ provider: 'LOCALIZA', city: e?.cidade ?? '', uf: e?.uf ?? '', ...(iata ? { airport: { iata, name: cleanAirportName(a.nome, e?.cidade ?? undefined) } } : {}) });
  }
  return stores;
}

(async () => {
  const t0 = Date.now();
  const stores: RawStore[] = [];

  console.log('Movida…');
  for (const l of await listMovidaStores()) {
    const airport = l.AEROPORTO === '1' && /^[A-Z]{3}$/.test(l.IATA) ? { iata: l.IATA, name: cleanAirportName(l.NOME, l.CIDADE ?? undefined) } : undefined;
    stores.push({ provider: 'MOVIDA', city: l.CIDADE ?? '', uf: l.ESTADO ?? '', ...(airport ? { airport } : {}) });
  }
  console.log('Foco…');
  for (const d of await listFocoDepots()) {
    const iata = iataFromText(d.title);
    stores.push({ provider: 'FOCO', city: d.city, uf: d.uf, ...(iata ? { airport: { iata, name: cleanAirportName(d.title, d.city) } } : {}) });
  }

  console.log('Unidas e Localiza — passada 1 (letras a–z)…');
  stores.push(...(await collect(LETTERS)));

  // passada 2: cada cidade conhecida, para achar lojas que as letras soltas não trouxeram
  const cities = [...new Map(stores.filter((s) => s.city).map((s) => [norm(s.city), s.city])).values()];
  console.log(`Unidas e Localiza — passada 2 (${cities.length} cidades)…`);
  stores.push(...(await collect(cities)));

  const catalog = buildCatalog(stores);
  writeFileSync(OUT, JSON.stringify({ generatedAt: new Date().toISOString(), ...catalog }, null, 1) + '\n');
  const byProvider = (list: Array<{ providers: string[] }>) => ['LOCALIZA', 'MOVIDA', 'UNIDAS', 'FOCO'].map((p) => `${p} ${list.filter((x) => x.providers.includes(p)).length}`).join(' · ');
  console.log(`\nCatálogo: ${catalog.cities.length} cidades, ${catalog.airports.length} aeroportos em ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  console.log('Cidades por locadora:', byProvider(catalog.cities));
  console.log('Aeroportos por locadora:', byProvider(catalog.airports));
  console.log('Gravado em', OUT);
  await closeBrowser();
  process.exit(0);
})().catch(async (err) => { console.error(err); await closeBrowser(); process.exit(1); });
