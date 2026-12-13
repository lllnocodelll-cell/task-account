import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const XLSX = require('xlsx');

const ROOT = process.cwd();
const ANEXO_B_PATH = path.join(
  ROOT,
  'docs/nfse/sefin-layout/anexo-b-nbs2-lista-servico-nacional-snnfse-v1.01-20260122.xlsx'
);
const ANEXO_VII_PATH = path.join(
  ROOT,
  'docs/nfse/sefin-layout/anexovii-indop_ibscbs_v1-03-00-nt009.xlsx'
);
const ANEXO_VIII_PATH = path.join(
  ROOT,
  'docs/nfse/sefin-layout/anexo_viii-tabela-correlacao-v01-02-00-20261026.xlsx'
);
const OUTPUT_PATH = path.join(ROOT, 'components/nfse/nfseNationalCatalog.ts');

const cleanText = (val) => String(val ?? '').replace(/\s+/g, ' ').trim();

const formatTwo = (n) => String(Number(n) || 0).padStart(2, '0');

// 1. Ler Anexo B - Lista de Serviços Nacional (cTribNac 6 dígitos)
const wbB = XLSX.readFile(ANEXO_B_PATH);
const servRows = XLSX.utils.sheet_to_json(wbB.Sheets['LISTA.SERV.NAC.'], {
  header: 1,
  defval: '',
});

const groupDescriptions = new Map();
const services = [];

for (let i = 1; i < servRows.length; i++) {
  const [rawCode, rawItem, rawSubitem, rawDesdobro, rawDesc] = servRows[i];
  const itemNum = Number(rawItem);
  const subitemNum = Number(rawSubitem);
  const desdobroNum = Number(rawDesdobro);
  const desc = cleanText(rawDesc);
  if (!itemNum || !desc) continue;

  const itemStr = formatTwo(itemNum);
  if (subitemNum === 0 && desdobroNum === 0) {
    groupDescriptions.set(itemStr, desc);
    continue;
  }

  const codeDigits = String(rawCode ?? '').replace(/\D/g, '');
  if (!codeDigits) continue;

  const digits = codeDigits.padStart(6, '0');
  const formattedCode = `${digits.slice(0, 2)}.${digits.slice(2, 4)}.${digits.slice(4, 6)}`;
  const itemSubitem = `${digits.slice(0, 2)}.${digits.slice(2, 4)}`;

  services.push({
    code: formattedCode,
    digits,
    itemSubitem,
    groupCode: itemStr,
    groupTitle: groupDescriptions.get(itemStr) || `Item ${itemStr}`,
    description: desc,
  });
}

// 2. Ler Anexo B - Lista NBS 2.0 (códigos folha 9 dígitos)
const nbsRows = XLSX.utils.sheet_to_json(wbB.Sheets['LISTA.NBS_v2.0'], {
  header: 1,
  defval: '',
});

const allNbsMap = new Map();
for (let i = 1; i < nbsRows.length; i++) {
  const rawCode = cleanText(nbsRows[i][0]);
  const desc = cleanText(nbsRows[i][1]);
  const digits = rawCode.replace(/\D/g, '');
  if (digits.length !== 9 || !desc) continue;
  const formatted = `${digits[0]}.${digits.slice(1, 5)}.${digits.slice(5, 7)}.${digits.slice(7, 9)}`;
  if (!allNbsMap.has(formatted)) {
    allNbsMap.set(formatted, { code: formatted, digits, description: desc });
  }
}
const allNbs = Array.from(allNbsMap.values());

// 3. Ler Anexo VIII - Correlação Item LC 116 x NBS x cIndOp x cClassTrib
const wb8 = XLSX.readFile(ANEXO_VIII_PATH);
const corrRows = XLSX.utils.sheet_to_json(wb8.Sheets['tabela geral'], {
  header: 1,
  defval: '',
});

const correlationsByItemSubitem = {};
let currentItemSubitem = '';
let currentIndOp = '';
let currentCClassTrib = '';
let currentCClassTribName = '';

for (let i = 1; i < corrRows.length; i++) {
  const row = corrRows[i];
  const rawItem = cleanText(row[0]);
  if (rawItem) {
    const parts = rawItem.split('.').map((p) => p.replace(/\D/g, ''));
    if (parts.length >= 2 && parts[0] && parts[1]) {
      currentItemSubitem = `${parts[0].padStart(2, '0')}.${parts[1].padStart(2, '0')}`;
    } else {
      currentItemSubitem = rawItem;
    }
    currentIndOp = '';
    currentCClassTrib = '';
    currentCClassTribName = '';
  }

  const rawIndOp = cleanText(row[6]).replace(/\D/g, '');
  if (rawIndOp) currentIndOp = rawIndOp.padStart(6, '0');

  const rawCClass = cleanText(row[8]).replace(/\D/g, '');
  if (rawCClass) {
    currentCClassTrib = rawCClass.padStart(6, '0');
    currentCClassTribName = cleanText(row[9]);
  }

  const rawNbs = cleanText(row[2]);
  const nbsDigits = rawNbs.replace(/\D/g, '');
  if (!currentItemSubitem || nbsDigits.length !== 9) continue;

  const formattedNbs = `${nbsDigits[0]}.${nbsDigits.slice(1, 5)}.${nbsDigits.slice(5, 7)}.${nbsDigits.slice(7, 9)}`;
  const nbsDesc = cleanText(row[3]) || allNbsMap.get(formattedNbs)?.description || '';
  const cst = currentCClassTrib ? currentCClassTrib.slice(0, 3) : '';

  if (!correlationsByItemSubitem[currentItemSubitem]) {
    correlationsByItemSubitem[currentItemSubitem] = [];
  }

  const list = correlationsByItemSubitem[currentItemSubitem];
  if (!list.some((entry) => entry.nbs === formattedNbs)) {
    list.push({
      nbs: formattedNbs,
      nbsDigits,
      description: nbsDesc,
      indOp: currentIndOp,
      cClassTrib: currentCClassTrib,
      cClassTribName: currentCClassTribName,
      cst,
    });
  }
}

// 4. Ler Anexo VII - Lista oficial de cIndOp (NT 009)
const wb7 = XLSX.readFile(ANEXO_VII_PATH);
const indOpRows = XLSX.utils.sheet_to_json(wb7.Sheets['cIndOp Public'], {
  header: 1,
  defval: '',
});

const indOpCodes = [];
for (let i = 1; i < indOpRows.length; i++) {
  const row = indOpRows[i];
  const code = cleanText(row[0]).replace(/\D/g, '');
  if (!code) continue;
  const indNFSe = cleanText(row[7]).toUpperCase() === 'S';
  if (!indNFSe) continue;
  indOpCodes.push({
    code: code.padStart(6, '0'),
    operationType: cleanText(row[1]),
    characteristic: cleanText(row[2]),
    supplyLocation: cleanText(row[3]),
    legalBasis: cleanText(row[4]),
    incidenceLocation: cleanText(row[9]),
  });
}

// 5. Consolidar CST IBS/CBS e cClassTrib (Anexo VIII + códigos gerais LC 214/2025)
const CST_CATALOG = [
  { code: '000', description: 'Tributação integral' },
  { code: '010', description: 'Tributação com alíquotas uniformes' },
  { code: '011', description: 'Tributação com alíquotas uniformes reduzidas' },
  { code: '200', description: 'Alíquota reduzida' },
  { code: '220', description: 'Alíquota fixa' },
  { code: '221', description: 'Alíquota fixa proporcional / sobre receita bruta' },
  { code: '400', description: 'Isenção' },
  { code: '410', description: 'Imunidade e não incidência' },
  { code: '510', description: 'Diferimento' },
  { code: '550', description: 'Suspensão' },
  { code: '620', description: 'Tributação monofásica' },
  { code: '800', description: 'Transferência de crédito' },
  { code: '810', description: 'Ajuste de IBS na ZFM' },
  { code: '820', description: 'Tributação em declaração de regime específico' },
  { code: '830', description: 'Exclusão de base de cálculo' },
];

const cClassTribMap = new Map();
for (let i = 1; i < corrRows.length; i++) {
  const code = cleanText(corrRows[i][8]).replace(/\D/g, '');
  const name = cleanText(corrRows[i][9]);
  if (!code || !name) continue;
  const padded = code.padStart(6, '0');
  if (!cClassTribMap.has(padded)) {
    cClassTribMap.set(padded, {
      code: padded,
      cst: padded.slice(0, 3),
      description: name,
    });
  }
}

// Complementos oficiais de Imunidade/Não incidência/Exportação/Diferimento/Suspensão (LC 214/2025)
const EXTRA_CCLASSTRIB = [
  { code: '410001', cst: '410', description: 'Fornecimento de serviços com não incidência ou imunidade constitucional' },
  { code: '410004', cst: '410', description: 'Exportação de serviços para o exterior (Art. 79 LC 214/2025)' },
  { code: '510001', cst: '510', description: 'Operações sujeitas a diferimento do IBS e da CBS' },
  { code: '550001', cst: '550', description: 'Operações sujeitas a suspensão do IBS e da CBS' },
];
for (const extra of EXTRA_CCLASSTRIB) {
  if (!cClassTribMap.has(extra.code)) {
    cClassTribMap.set(extra.code, extra);
  }
}

const cClassTribCodes = Array.from(cClassTribMap.values()).sort((a, b) => a.code.localeCompare(b.code));

const fileContent = `/**
 * Catálogo Oficial da Sefin Nacional (NFS-e Padrão Nacional)
 * Gerado automaticamente a partir das planilhas oficiais do Portal Nacional (gov.br/nfse):
 * - Anexo B: anexo-b-nbs2-lista-servico-nacional-snnfse-v1.01-20260122.xlsx
 * - Anexo VII: anexovii-indop_ibscbs_v1-03-00-nt009.xlsx
 * - Anexo VIII: anexo_viii-tabela-correlacao-v01-02-00-20261026.xlsx
 *
 * Para regenerar após uma atualização oficial da Receita Federal:
 *   node docs/nfse/sefin-layout/scripts/generate_catalog.mjs
 */

export interface NfseNationalServiceItem {
  /** Código formatado XX.XX.XX (ex.: "17.19.01") */
  code: string;
  /** Código numérico de 6 dígitos (ex.: "171901") */
  digits: string;
  /** Item.Subitem da LC 116/2003 (ex.: "17.19") */
  itemSubitem: string;
  /** Número do item pai (ex.: "17") */
  groupCode: string;
  /** Título do grupo/item da LC 116/2003 */
  groupTitle: string;
  /** Descrição oficial do desdobro nacional */
  description: string;
}

export interface NfseNbsCorrelationItem {
  /** Código NBS formatado X.XXXX.XX.XX (ex.: "1.1302.21.00") */
  nbs: string;
  /** Código NBS numérico de 9 dígitos (ex.: "113022100") */
  nbsDigits: string;
  /** Descrição oficial da NBS 2.0 */
  description: string;
  /** Código Indicador de Operação IBS/CBS (cIndOp - 6 dígitos) */
  indOp: string;
  /** Código de Classificação Tributária IBS/CBS (cClassTrib - 6 dígitos) */
  cClassTrib: string;
  /** Nome da Classificação Tributária IBS/CBS */
  cClassTribName: string;
  /** CST IBS/CBS inferido dos 3 primeiros dígitos do cClassTrib (ex.: "000", "200") */
  cst: string;
}

export interface NfseNbsItem {
  code: string;
  digits: string;
  description: string;
}

export interface NfseCstItem {
  code: string;
  description: string;
}

export interface NfseCClassTribItem {
  code: string;
  cst: string;
  description: string;
}

export interface NfseIndOpItem {
  code: string;
  operationType: string;
  characteristic: string;
  supplyLocation: string;
  legalBasis: string;
  incidenceLocation: string;
}

export const NFSE_CATALOG_METADATA = {
  anexoBVersion: 'v1.01 (22/01/2026)',
  anexoVIIVersion: 'v1.03.00 NT 009',
  anexoVIIIVersion: 'v01.02.00 (26/10/2026)',
  totalServices: ${services.length},
  totalNbsCodes: ${allNbs.length},
  totalIndOpCodes: ${indOpCodes.length},
  totalCClassTribCodes: ${cClassTribCodes.length},
} as const;

export const NFSE_NATIONAL_SERVICES: NfseNationalServiceItem[] = ${JSON.stringify(services)};

export const NFSE_NBS_CORRELATIONS: Record<string, NfseNbsCorrelationItem[]> = ${JSON.stringify(correlationsByItemSubitem)};

export const NFSE_ALL_NBS_CODES: NfseNbsItem[] = ${JSON.stringify(allNbs)};

export const NFSE_CST_CODES: NfseCstItem[] = ${JSON.stringify(CST_CATALOG)};

export const NFSE_CCLASSTRIB_CODES: NfseCClassTribItem[] = ${JSON.stringify(cClassTribCodes)};

export const NFSE_INDOP_CODES: NfseIndOpItem[] = ${JSON.stringify(indOpCodes)};

/**
 * Extrai o Item.Subitem ("XX.XX") a partir de um cTribNac informado (ex.: "17.19.01" ou "171901").
 */
export function extractItemSubitemFromCTribNac(code: string | null | undefined): string {
  const digits = String(code || '').replace(/\\D/g, '');
  if (digits.length < 4) return '';
  return \`\${digits.slice(0, 2)}.\${digits.slice(2, 4)}\`;
}

/**
 * Retorna a lista oficial de códigos NBS correlacionados ao cTribNac (via Anexo VIII).
 */
export function getCorrelatedNbsForService(cTribNac: string | null | undefined): NfseNbsCorrelationItem[] {
  const key = extractItemSubitemFromCTribNac(cTribNac);
  if (!key) return [];
  return NFSE_NBS_CORRELATIONS[key] || [];
}

/**
 * Busca um serviço oficial pelo cTribNac (com ou sem pontos).
 */
export function findNationalServiceByCode(cTribNac: string | null | undefined): NfseNationalServiceItem | undefined {
  const digits = String(cTribNac || '').replace(/\\D/g, '');
  if (digits.length !== 6) return undefined;
  return NFSE_NATIONAL_SERVICES.find((item) => item.digits === digits);
}

/**
 * Retorna os cClassTrib recomendados pelo Anexo VIII para um serviço (cTribNac) e/ou NBS.
 */
export function getCorrelatedCClassTribForService(
  cTribNac: string | null | undefined,
  nbsCode?: string | null
): NfseCClassTribItem[] {
  const correlations = getCorrelatedNbsForService(cTribNac);
  if (correlations.length === 0) return [];
  const nbsDigits = String(nbsCode || '').replace(/\\D/g, '');
  const prioritized = nbsDigits
    ? correlations.filter((c) => c.nbsDigits === nbsDigits)
    : [];
  const source = prioritized.length > 0 ? prioritized : correlations;
  const seen = new Set<string>();
  const result: NfseCClassTribItem[] = [];
  for (const c of source) {
    if (!c.cClassTrib || seen.has(c.cClassTrib)) continue;
    seen.add(c.cClassTrib);
    result.push({
      code: c.cClassTrib,
      cst: c.cst || c.cClassTrib.slice(0, 3),
      description: c.cClassTribName || NFSE_CCLASSTRIB_CODES.find((x) => x.code === c.cClassTrib)?.description || '',
    });
  }
  return result;
}

/**
 * Retorna os códigos cIndOp recomendados pelo Anexo VIII para um serviço (cTribNac) e/ou NBS.
 */
export function getCorrelatedIndOpForService(
  cTribNac: string | null | undefined,
  nbsCode?: string | null
): NfseIndOpItem[] {
  const correlations = getCorrelatedNbsForService(cTribNac);
  if (correlations.length === 0) return [];
  const nbsDigits = String(nbsCode || '').replace(/\\D/g, '');
  const prioritized = nbsDigits
    ? correlations.filter((c) => c.nbsDigits === nbsDigits)
    : [];
  const source = prioritized.length > 0 ? prioritized : correlations;
  const seen = new Set<string>();
  const result: NfseIndOpItem[] = [];
  for (const c of source) {
    if (!c.indOp || seen.has(c.indOp)) continue;
    seen.add(c.indOp);
    const full = NFSE_INDOP_CODES.find((x) => x.code === c.indOp);
    if (full) {
      result.push(full);
    } else {
      result.push({
        code: c.indOp,
        operationType: 'Correlação Anexo VIII',
        characteristic: c.description,
        supplyLocation: '',
        legalBasis: '',
        incidenceLocation: '',
      });
    }
  }
  return result;
}
`;

fs.writeFileSync(OUTPUT_PATH, fileContent, 'utf8');
const stats = fs.statSync(OUTPUT_PATH);
console.log(
  `Generated ${OUTPUT_PATH} (${(stats.size / 1024).toFixed(1)} KB): ${services.length} services, ${Object.keys(correlationsByItemSubitem).length} correlated item.subitems, ${allNbs.length} NBS codes, ${indOpCodes.length} IndOp codes, ${cClassTribCodes.length} cClassTrib codes.`
);
