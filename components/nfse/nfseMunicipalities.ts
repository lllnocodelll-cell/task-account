export interface IbgeMunicipality {
  ibge: string;
  name: string;
  state: string;
  searchName: string;
  searchKey: string;
}

export const BRAZIL_UF_LIST = [
  'AC', 'AL', 'AM', 'AP', 'BA', 'CE', 'DF', 'ES', 'GO',
  'MA', 'MG', 'MS', 'MT', 'PA', 'PB', 'PE', 'PI', 'PR',
  'RJ', 'RN', 'RO', 'RR', 'RS', 'SC', 'SE', 'SP', 'TO',
] as const;

const CACHE_KEY = 'nfse_ibge_municipalities_v1';
const CACHE_TTL_MS = 1000 * 60 * 60 * 24 * 30; // 30 dias

type CompactMunicipalityTuple = [string, string, string];

interface StoredCachePayload {
  savedAt: number;
  items: CompactMunicipalityTuple[];
}

let memoryCache: IbgeMunicipality[] | null = null;
let inFlightPromise: Promise<IbgeMunicipality[]> | null = null;
const stateFallbackCache = new Map<string, IbgeMunicipality[]>();

export const normalizeMunicipalityText = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

const buildMunicipalityItem = (ibge: string, name: string, state: string): IbgeMunicipality => {
  const cleanIbge = String(ibge || '').replace(/\D/g, '').slice(0, 7);
  const cleanName = String(name || '').trim();
  const cleanState = String(state || '').trim().toUpperCase().slice(0, 2);
  const searchName = normalizeMunicipalityText(cleanName);
  return {
    ibge: cleanIbge,
    name: cleanName,
    state: cleanState,
    searchName,
    searchKey: `${searchName} ${cleanState.toLowerCase()} ${cleanIbge}`,
  };
};

const readLocalCache = (): IbgeMunicipality[] | null => {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredCachePayload;
    if (
      !parsed ||
      typeof parsed.savedAt !== 'number' ||
      !Array.isArray(parsed.items) ||
      parsed.items.length < 5000
    ) {
      return null;
    }
    if (Date.now() - parsed.savedAt > CACHE_TTL_MS) {
      return null;
    }
    return parsed.items.map(([ibge, name, state]) => buildMunicipalityItem(ibge, name, state));
  } catch {
    return null;
  }
};

const writeLocalCache = (items: IbgeMunicipality[]): void => {
  if (typeof window === 'undefined' || items.length < 5000) return;
  try {
    const payload: StoredCachePayload = {
      savedAt: Date.now(),
      items: items.map((m) => [m.ibge, m.name, m.state]),
    };
    window.localStorage.setItem(CACHE_KEY, JSON.stringify(payload));
  } catch {
    // Quota de localStorage indisponível — segue apenas com cache em memória
  }
};

/**
 * Carrega a lista oficial dos ~5.570 municípios brasileiros da API pública do IBGE,
 * com cache em memória e localStorage (30 dias) para buscas instantâneas.
 */
export async function loadIbgeMunicipalities(): Promise<IbgeMunicipality[]> {
  if (memoryCache && memoryCache.length > 0) {
    return memoryCache;
  }

  const cached = readLocalCache();
  if (cached && cached.length > 0) {
    memoryCache = cached;
    return cached;
  }

  if (inFlightPromise) {
    return inFlightPromise;
  }

  inFlightPromise = (async () => {
    try {
      const response = await fetch(
        'https://servicodados.ibge.gov.br/api/v1/localidades/municipios?orderBy=nome'
      );
      if (!response.ok) {
        throw new Error(`Falha ao consultar API do IBGE (HTTP ${response.status}).`);
      }

      const rawData = await response.json();
      if (!Array.isArray(rawData) || rawData.length === 0) {
        throw new Error('Retorno inválido da API do IBGE.');
      }

      const parsed: IbgeMunicipality[] = [];
      for (const row of rawData) {
        const ibge = String(row?.id ?? '').replace(/\D/g, '').slice(0, 7);
        const name = String(row?.nome ?? '').trim();
        const ufSigla =
          row?.microrregiao?.mesorregiao?.UF?.sigla ||
          row?.['regiao-imediata']?.['regiao-intermediaria']?.UF?.sigla ||
          '';

        if (ibge.length === 7 && name && ufSigla) {
          parsed.push(buildMunicipalityItem(ibge, name, ufSigla));
        }
      }

      if (parsed.length === 0) {
        throw new Error('Nenhum município válido retornado pela API do IBGE.');
      }

      memoryCache = parsed;
      writeLocalCache(parsed);
      return parsed;
    } finally {
      inFlightPromise = null;
    }
  })();

  return inFlightPromise;
}

/**
 * Fallback gratuito via BrasilAPI quando a API do IBGE estiver indisponível
 * e o usuário filtrar por uma UF específica.
 */
export async function loadMunicipalitiesByUfFallback(uf: string): Promise<IbgeMunicipality[]> {
  const cleanUf = uf.trim().toUpperCase().slice(0, 2);
  if (cleanUf.length !== 2) return [];

  const cached = stateFallbackCache.get(cleanUf);
  if (cached) return cached;

  const response = await fetch(
    `https://brasilapi.com.br/api/ibge/municipios/v1/${cleanUf}?providers=dados-abertos-br,gov,wikipedia`
  );
  if (!response.ok) {
    throw new Error(`Não foi possível consultar municípios de ${cleanUf} na BrasilAPI.`);
  }

  const rawData = await response.json();
  if (!Array.isArray(rawData)) return [];

  const parsed: IbgeMunicipality[] = [];
  for (const row of rawData) {
    const ibge = String(row?.codigo_ibge ?? '').replace(/\D/g, '').slice(0, 7);
    const name = String(row?.nome ?? '').trim();
    if (ibge.length === 7 && name) {
      parsed.push(buildMunicipalityItem(ibge, name, cleanUf));
    }
  }

  parsed.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  stateFallbackCache.set(cleanUf, parsed);
  return parsed;
}

/**
 * Busca inteligente por nome (sem acento), UF ou código IBGE,
 * priorizando correspondência exata de código e prefixo de nome.
 */
export function searchIbgeMunicipalities(
  list: IbgeMunicipality[],
  query: string,
  stateFilter = '',
  limit = 60
): IbgeMunicipality[] {
  const cleanUf = stateFilter.trim().toUpperCase();
  const baseList = cleanUf ? list.filter((m) => m.state === cleanUf) : list;

  const normalizedQuery = normalizeMunicipalityText(query);
  const queryDigits = query.replace(/\D/g, '');

  if (!normalizedQuery) {
    return baseList.slice(0, limit);
  }

  const terms = normalizedQuery.split(/[\s/\-,]+/).filter(Boolean);
  const exactIbge: IbgeMunicipality[] = [];
  const exactName: IbgeMunicipality[] = [];
  const startsWithName: IbgeMunicipality[] = [];
  const includesMatch: IbgeMunicipality[] = [];

  for (const item of baseList) {
    if (queryDigits && item.ibge === queryDigits) {
      exactIbge.push(item);
      continue;
    }

    const matchesAllTerms = terms.every((t) => item.searchKey.includes(t));
    if (!matchesAllTerms) continue;

    if (item.searchName === normalizedQuery) {
      exactName.push(item);
    } else if (item.searchName.startsWith(normalizedQuery) || item.searchName.startsWith(terms[0])) {
      startsWithName.push(item);
    } else {
      includesMatch.push(item);
    }
  }

  return [...exactIbge, ...exactName, ...startsWithName, ...includesMatch].slice(0, limit);
}

/**
 * Resolve o código IBGE a partir de município + UF usando a base carregada.
 */
export function findIbgeMunicipalityByNameAndState(
  list: IbgeMunicipality[],
  city: string,
  state: string
): IbgeMunicipality | null {
  const targetName = normalizeMunicipalityText(city);
  const targetState = state.trim().toUpperCase();
  if (!targetName) return null;

  return (
    list.find(
      (m) => m.searchName === targetName && (!targetState || m.state === targetState)
    ) || null
  );
}
