/**
 * Monta o catálogo de lugares (cidades e aeroportos) a partir das listas de lojas das quatro locadoras.
 * Lógica pura (sem rede): quem coleta os dados é `build-locations.ts`.
 */
export type Provider = 'LOCALIZA' | 'MOVIDA' | 'UNIDAS' | 'FOCO';

export interface RawStore {
  provider: Provider;
  city: string;
  /** sigla ("SP") ou nome do estado ("São Paulo") */
  uf: string;
  /** só para aeroportos */
  airport?: { iata: string; name: string };
}

export interface CatalogCity { name: string; uf: string; providers: Provider[] }
export interface CatalogAirport { iata: string; name: string; city: string; uf: string; providers: Provider[] }
export interface Catalog { cities: CatalogCity[]; airports: CatalogAirport[] }

const STATES: Record<string, string> = {
  acre: 'AC', alagoas: 'AL', amapa: 'AP', amazonas: 'AM', bahia: 'BA', ceara: 'CE', 'distrito federal': 'DF', 'espirito santo': 'ES',
  goias: 'GO', maranhao: 'MA', 'mato grosso': 'MT', 'mato grosso do sul': 'MS', 'minas gerais': 'MG', para: 'PA', paraiba: 'PB',
  parana: 'PR', pernambuco: 'PE', piaui: 'PI', 'rio de janeiro': 'RJ', 'rio grande do norte': 'RN', 'rio grande do sul': 'RS',
  rondonia: 'RO', roraima: 'RR', 'santa catarina': 'SC', 'sao paulo': 'SP', sergipe: 'SE', tocantins: 'TO',
};

export const strip = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');
export const norm = (s: string) => strip(s).toLowerCase().replace(/\s+/g, ' ').trim();

export function toUF(state: string): string {
  const t = state.trim();
  if (/^[A-Za-z]{2}$/.test(t)) return t.toUpperCase();
  return STATES[norm(t)] ?? '';
}

const PARTICLES = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'em', 'a', 'o']);

/** "SÃO JOSÉ DO RIO PRETO" → "São José do Rio Preto"; "SANTA BÁRBARA D'OESTE" → "Santa Bárbara d'Oeste". */
export function titleCasePt(s: string): string {
  const cap = (w: string) => w.charAt(0).toUpperCase() + w.slice(1);
  return s
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .map((word, i) => {
      if (i > 0 && PARTICLES.has(strip(word))) return word;
      if (i > 0 && /^d'/.test(word)) return `d'${cap(word.slice(2))}`;
      return word.split(/([(-])/).map(cap).join(''); // também depois de "(" e "-"
    })
    .join(' ');
}

/** Grafias que algumas fontes mandam sem acento (a Unidas, por exemplo). Chave: nome sem acento e em minúsculas. */
const KNOWN_SPELLINGS: Record<string, string> = Object.fromEntries(
  [
    'Água Boa', 'Araguaína', 'Araxá', 'Armação dos Búzios', 'Avaré', 'Balneário Camboriú', 'Caçador', 'Cáceres', 'Camaçari',
    'Concórdia', 'Corumbá', 'Criciúma', 'Divinópolis', 'Guaxupé', 'Itaboraí', 'Jaguariúna', 'Matão', 'Muriaé', 'Pará de Minas',
    'Rondonópolis', 'Santarém', 'Taboão da Serra', 'Tangará da Serra', 'Três Lagoas', 'Tucuruí', 'Brasília', 'Maceió', 'Belém',
    'Goiânia', 'Florianópolis', 'Vitória', 'Uberlândia', 'Ribeirão Preto', 'São Luís', 'Foz do Iguaçu', 'Itajaí', 'Maringá',
    'Cuiabá', 'Macapá', 'Teresina', 'João Pessoa', 'Paraíba', 'Marília', 'Jundiaí', 'Mossoró', 'Parnaíba', 'Anápolis', 'Itumbiara',
  ].map((n) => [norm(n), n]),
);
const WORD_SPELLINGS: Record<string, string> = { sao: 'São', jose: 'José', joao: 'João', luis: 'Luís', goncalo: 'Gonçalo', conceicao: 'Conceição' };

/** Devolve a grafia acentuada de um nome de cidade quando a fonte mandou sem acento. */
export function restoreAccents(name: string): string {
  const known = KNOWN_SPELLINGS[norm(name)];
  if (known) return known;
  return name.split(' ').map((w) => (strip(w) === w ? (WORD_SPELLINGS[w.toLowerCase()] ?? w) : w)).join(' ');
}

const diacritics = (s: string) => [...s.normalize('NFD')].filter((c) => /[̀-ͯ]/.test(c)).length;
/** Entre variantes da mesma grafia ("BRASILIA" / "Brasília"), a que tem acentos. */
const bestSpelling = (variants: string[]) => [...variants].sort((a, b) => diacritics(b) - diacritics(a) || b.length - a.length)[0]!;

const PROVIDER_PRIORITY: Provider[] = ['LOCALIZA', 'UNIDAS', 'FOCO', 'MOVIDA'];

export function buildCatalog(stores: RawStore[]): Catalog {
  const cities = new Map<string, { uf: string; spellings: string[]; providers: Set<Provider> }>();
  const airports = new Map<string, { names: Array<{ provider: Provider; name: string }>; city: string[]; uf: string; providers: Set<Provider> }>();

  for (const s of stores) {
    const uf = toUF(s.uf);
    const cityName = titleCasePt(s.city);
    if (cityName && uf) {
      const key = `${norm(cityName)}|${uf}`;
      const c = cities.get(key) ?? { uf, spellings: [], providers: new Set<Provider>() };
      c.spellings.push(cityName);
      c.providers.add(s.provider);
      cities.set(key, c);
    }
    if (s.airport && /^[A-Z]{3}$/.test(s.airport.iata)) {
      const a = airports.get(s.airport.iata) ?? { names: [], city: [], uf, providers: new Set<Provider>() };
      a.names.push({ provider: s.provider, name: s.airport.name });
      if (cityName) a.city.push(cityName);
      if (!a.uf) a.uf = uf;
      a.providers.add(s.provider);
      airports.set(s.airport.iata, a);
    }
  }

  const order = (set: Set<Provider>) => PROVIDER_PRIORITY.filter((p) => set.has(p));
  return {
    cities: [...cities.values()]
      .map((c) => ({ name: restoreAccents(bestSpelling(c.spellings)), uf: c.uf, providers: order(c.providers) }))
      .sort((a, b) => norm(a.name).localeCompare(norm(b.name)) || a.uf.localeCompare(b.uf)),
    airports: [...airports.entries()]
      .map(([iata, a]) => {
        const named = [...a.names].sort((x, y) => PROVIDER_PRIORITY.indexOf(x.provider) - PROVIDER_PRIORITY.indexOf(y.provider))[0]!;
        return { iata, name: named.name, city: restoreAccents(bestSpelling(a.city.length ? a.city : [named.name])), uf: a.uf, providers: order(a.providers) };
      })
      .sort((x, y) => x.iata.localeCompare(y.iata)),
  };
}

/** "AEROPORTO DE GUARULHOS (GRU)" → "Aeroporto de Guarulhos"; "SÃO PAULO - GUARULHOS AEROPORTO" → "Aeroporto Guarulhos". */
export function cleanAirportName(raw: string, city?: string): string {
  let n = raw.replace(/\([A-Za-z]{3}\)/g, '').replace(/\s+/g, ' ').trim();
  if (n.includes(' - ')) {
    const [head, ...rest] = n.split(' - ');
    // "AEROPORTO - ALTA FLORESTA" mantém o prefixo; "SÃO PAULO - GUARULHOS AEROPORTO" descarta a cidade do início
    n = /^AEROPORTO$/i.test(head!.trim()) ? `AEROPORTO ${rest.join(' - ')}` : rest.join(' - ');
  }
  if (/AEROPORTO\s*$/i.test(n) && !/^AEROPORTO/i.test(n)) n = `AEROPORTO ${n.replace(/\s*AEROPORTO\s*$/i, '')}`;
  const clean = titleCasePt(n.trim());
  // "Natal - Aeroporto (NAT)" sobra só "Aeroporto": usa a cidade para nomear
  return /^Aeroporto$/i.test(clean) && city ? `Aeroporto de ${titleCasePt(city)}` : clean;
}

export function iataFromText(s: string): string | null {
  return s.match(/\(([A-Za-z]{3})\)/)?.[1]?.toUpperCase() ?? null;
}
