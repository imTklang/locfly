import raw from './locations.json';

/**
 * Catálogo de lugares atendidos pelas locadoras (gerado por `npm run locations:build -w @locfly/scrapers`) e a busca
 * usada pelo autocomplete: prefixo de cidade, de palavra, nome de aeroporto ou código IATA — sem acento, sem caixa.
 */
export type LocationProvider = 'LOCALIZA' | 'MOVIDA' | 'UNIDAS' | 'FOCO';

export interface LocationOption {
  kind: 'city' | 'airport';
  /** o que vai para a busca: nome da cidade ou código IATA do aeroporto */
  value: string;
  /** texto principal: "Guarulhos" · "Aeroporto de Guarulhos (GRU)" */
  label: string;
  /** texto secundário: "SP" · "Guarulhos, SP" */
  detail: string;
  providers: LocationProvider[];
}

interface CatalogFile {
  cities: Array<{ name: string; uf: string; providers: LocationProvider[] }>;
  airports: Array<{ iata: string; name: string; city: string; uf: string; providers: LocationProvider[] }>;
}

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

const catalog = raw as CatalogFile;

const CITIES: Array<LocationOption & { key: string }> = catalog.cities.map((c) => ({
  kind: 'city', value: c.name, label: c.name, detail: c.uf, providers: c.providers, key: norm(c.name),
}));

const AIRPORTS: Array<LocationOption & { key: string; iata: string; cityKey: string; nameKey: string }> = catalog.airports.map((a) => ({
  kind: 'airport',
  value: a.iata,
  label: `${a.name} (${a.iata})`,
  detail: `${a.city}, ${a.uf}`,
  providers: a.providers,
  key: norm(`${a.name} ${a.iata} ${a.city}`),
  iata: a.iata.toLowerCase(),
  cityKey: norm(a.city),
  nameKey: norm(a.name),
}));

const startsAtWord = (text: string, q: string) => text.split(/[\s\-()/]+/).some((w) => w.startsWith(q));

/** Só conta começo de palavra: quem digita a inicial quer "Guarulhos", não "Porto Seguro" (que tem "gu" no meio). */
function cityScore(c: (typeof CITIES)[number], q: string): number {
  if (c.key === q) return 120;
  if (c.key.startsWith(q)) return 100;
  return startsAtWord(c.key, q) ? 70 : 0;
}

/** "aeroporto de brasilia" → "brasilia": a parte que a pessoa realmente digita. */
const airportCore = (nameKey: string) => nameKey.replace(/^aeroporto\s+(?:(?:de|do|da|dos|das)\s+)?/, '');

function airportScore(a: (typeof AIRPORTS)[number], q: string): number {
  const core = airportCore(a.nameKey);
  if (core.startsWith(q)) return 100;
  if (a.cityKey.startsWith(q)) return 90;
  if (a.iata === q) return 95; // código exato (GRU) — abaixo do nome da cidade, para "bra" achar Brasília antes de BRA
  if (startsAtWord(core, q)) return 80;
  if (startsAtWord(a.cityKey, q)) return 70;
  return a.iata.startsWith(q) && q.length >= 2 ? 40 : 0;
}

const rank = <T extends LocationOption>(items: Array<{ item: T; score: number }>) =>
  items
    .filter((x) => x.score > 0)
    // mais aderente primeiro; depois quem tem mais locadoras; depois ordem alfabética (estável e previsível)
    .sort((a, b) => b.score - a.score || b.item.providers.length - a.item.providers.length || a.item.label.localeCompare(b.item.label, 'pt-BR'))
    .map((x) => x.item);

export interface SearchOptions {
  /** máximo de cidades e de aeroportos devolvidos */
  maxCities?: number;
  maxAirports?: number;
}

/** Sugestões para o texto digitado: cidades primeiro, depois aeroportos. Texto vazio devolve os destinos populares. */
export function searchLocations(query: string, { maxCities = 6, maxAirports = 4 }: SearchOptions = {}): LocationOption[] {
  const q = norm(query);
  if (!q) return popularLocations();
  const cities = rank(CITIES.map((item) => ({ item, score: cityScore(item, q) }))).slice(0, maxCities);
  const airports = rank(AIRPORTS.map((item) => ({ item, score: airportScore(item, q) }))).slice(0, maxAirports);
  return [...cities, ...airports].map(strip);
}

const POPULAR = ['São Paulo', 'Rio de Janeiro', 'Belo Horizonte', 'Brasília', 'Salvador', 'Fortaleza', 'Recife', 'Curitiba', 'Porto Alegre'];

/** Destinos mais procurados que existem no catálogo (mostrados ao focar o campo vazio). */
export function popularLocations(): LocationOption[] {
  return POPULAR.flatMap((name) => CITIES.filter((c) => c.key === norm(name)).slice(0, 1)).map(strip);
}

function strip<T extends LocationOption>(o: T): LocationOption {
  return { kind: o.kind, value: o.value, label: o.label, detail: o.detail, providers: o.providers };
}

/** Nome amigável do que está na URL: "GRU" → "Aeroporto de Guarulhos (GRU)"; texto livre volta como veio. */
export function describeLocation(value: string): string {
  const q = norm(value);
  const airport = AIRPORTS.find((a) => a.iata === q);
  return airport ? airport.label : value;
}

export const catalogInfo = {
  cities: CITIES.length,
  airports: AIRPORTS.length,
  generatedAt: (raw as { generatedAt?: string }).generatedAt ?? '',
};
