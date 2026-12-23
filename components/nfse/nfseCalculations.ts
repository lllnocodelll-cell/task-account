import { NfseOperationNature, NfseRecipient, PisCofinsCsllRetentionType } from './nfseTypes';

export interface NfseTaxCalculationInput {
  grossAmount: number;
  discountAmount?: number;
  issBasePercent: number;
  issDeductionMode: 'valor' | 'percentual';
  issDeductionValue: number;
  issRate: number;
  issRetained: boolean;
  issOperationNature: NfseOperationNature;
  approxTaxRate: number;
  irrfBasePercent: number;
  irrfRate: number;
  inssBasePercent: number;
  inssDeductionMode?: 'valor' | 'percentual';
  inssDeductionValue?: number;
  inssRate: number;
  csrfBasePercent: number;
  csrfRate: number;
  pisRate?: number;
  cofinsRate?: number;
  csllRate?: number;
  pisCofinsCst?: string;
  pisCofinsCsllType: PisCofinsCsllRetentionType;
  deductFederalFromNet: boolean;
  recipientDocumentType?: 'CNPJ' | 'CPF' | 'NIF';
  retainFederalForPf?: boolean;
  retainIrrfBelow10?: boolean;
  retainCsrfBelow10?: boolean;
  issBaseOverride?: number | null;
  irrfBaseOverride?: number | null;
  inssBaseOverride?: number | null;
  csrfBaseOverride?: number | null;
  ibsUfRate?: number;
  ibsMunRate?: number;
  ibsUfReductionPercent?: number;
  ibsMunReductionPercent?: number;
  cbsRate?: number;
  cbsReductionPercent?: number;
  ibsCbsDeductionValue?: number;
  ibsCbsBaseOverride?: number | null;
  /** Regime do Prestador (opSimpNac / regApTribSN) para regra de base ISSQN zerada no Simples DAS / MEI */
  simplesOptant?: 'nao_optante' | 'mei' | 'me_epp' | string | null;
  simplesApurationRegime?: '1' | '2' | '3' | string | null;
  /** Quando true (Regime Normal / Simples Híbrido), soma IBS e CBS por fora no valor total líquido */
  addIbsCbsToTotal?: boolean;
}

export interface NfseTaxCalculationResult {
  deductionsAmount: number;
  issBaseApplicable: boolean;
  issBase: number;
  issAmount: number;
  approxTaxAmount: number;
  irrfBase: number;
  irrfAmount: number;
  inssBase: number;
  inssAmount: number;
  csrfBase: number;
  csrfAmount: number;
  pisAmount: number;
  cofinsAmount: number;
  csllAmount: number;
  pisCofinsOwnApplicable: boolean;
  pisOwnAmount: number;
  cofinsOwnAmount: number;
  totalFederalRetained: number;
  ibsCbsDeductionAmount: number;
  ibsCbsBase: number;
  ibsUfEffectiveRate: number;
  ibsMunEffectiveRate: number;
  cbsEffectiveRate: number;
  ibsUfAmount: number;
  ibsMunAmount: number;
  ibsTotalAmount: number;
  cbsAmount: number;
  ibsCbsTotalAmount: number;
  ibsCbsAddedToTotal: boolean;
  netAmount: number;
  netAmountWithIbsCbs: number;
}

/**
 * Define se há destaque/cálculo de PIS e COFINS na Apuração Própria (NT 007 — Sefin Nacional):
 * - SIM (true): somente CSTs tributáveis de apuração própria ('01' Alíquota Básica, '02' Alíquota Diferenciada, '03' Unidade de Medida).
 * - NÃO (false — zerado/omitido):
 *   '00' (Nenhum), '04' (Monofásica alíq. zero), '05' (Substituição Tributária),
 *   '06' (Alíquota Zero), '07' (Isenta), '08' (Sem Incidência), '09' (Suspensão).
 */
export const shouldComputePisCofinsOwnApuration = (cst?: string | null): boolean => {
  const clean = (cst || '00').trim();
  return clean === '01' || clean === '02' || clean === '03';
};

/**
 * Define se a Base de Cálculo do ISSQN (vBC) e o valor de ISSQN devem ser destacados na nota (Sefin Nacional):
 * - ZERADO (false):
 *   1) Natureza não tributável (imune, exportacao, nao_incidencia);
 *   2) MEI (recolhimento fixo no DAS-MEI);
 *   3) Simples Nacional Tradicional (me_epp + regApTribSN = '1', ISS no DAS) SEM ISS retido.
 * - PREENCHIDO (true):
 *   1) Operação tributável com ISS Retido (issRetained = true);
 *   2) Simples Nacional com ISS por fora do DAS (regApTribSN = '2' ou '3', ex.: sublimite excedido);
 *   3) Regime Normal (nao_optante — Lucro Presumido / Lucro Real).
 */
export const shouldComputeIssBase = (params: {
  issOperationNature: NfseOperationNature;
  issRetained: boolean;
  simplesOptant?: 'nao_optante' | 'mei' | 'me_epp' | string | null;
  simplesApurationRegime?: '1' | '2' | '3' | string | null;
}): boolean => {
  if (params.issOperationNature !== 'tributavel') return false;
  const opt = params.simplesOptant || 'nao_optante';
  if (opt === 'mei') return false;
  if (opt === 'me_epp') {
    if (params.issRetained) return true;
    return params.simplesApurationRegime === '2' || params.simplesApurationRegime === '3';
  }
  return true;
};

/**
 * Define se o IBS e a CBS somam "por fora" no Valor Líquido Total da NFS-e (LC 214/2025 + NT 009):
 * - MEI e Simples Nacional Tradicional (opSimpNac = me_epp com regApTribSN = '1', tudo no DAS): NÃO somam.
 * - Simples Nacional Híbrido (regApTribSN = '2' ou '3') e Regime Normal (Lucro Presumido / Lucro Real): SOMAM.
 */
export const shouldAddIbsCbsToInvoiceTotal = (params?: {
  simplesOptant?: 'nao_optante' | 'mei' | 'me_epp' | string | null;
  simplesApurationRegime?: '1' | '2' | '3' | string | null;
}): boolean => {
  const opt = params?.simplesOptant || 'nao_optante';
  if (opt === 'mei') return false;
  if (opt === 'me_epp') {
    return params?.simplesApurationRegime === '2' || params?.simplesApurationRegime === '3';
  }
  return true;
};

const round2 = (value: number): number => Math.round((value + Number.EPSILON) * 100) / 100;
const round4 = (value: number): number => Math.round((value + Number.EPSILON) * 10000) / 10000;

export const normalizeDocumentDigits = (doc?: string | null): string =>
  (doc || '').replace(/\D/g, '');

export const formatCpfCnpjDisplay = (value: string): string => {
  const digits = normalizeDocumentDigits(value);
  if (digits.length <= 11) {
    return digits
      .replace(/^(\d{3})(\d)/, '$1.$2')
      .replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3')
      .replace(/\.(\d{3})(\d)/, '.$1-$2');
  }
  return digits
    .slice(0, 14)
    .replace(/^(\d{2})(\d)/, '$1.$2')
    .replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d)/, '.$1/$2')
    .replace(/(\d{4})(\d)/, '$1-$2');
};

export const formatCepDisplay = (value: string): string => {
  const digits = normalizeDocumentDigits(value).slice(0, 8);
  return digits.replace(/^(\d{5})(\d)/, '$1-$2');
};

export const formatCurrencyBRL = (value: number): string =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value || 0);

/**
 * Monta nome padronizado e seguro de arquivo para download de PDF e XML da NFS-e.
 * Exemplo: NFSe_1_CELSO_ALVES_DE_ANDRADE_JUNIOR.pdf
 */
export const buildNfseDownloadFileName = (params: {
  prefix?: 'NFSe' | 'DPS' | 'RASCUNHO_NFSe';
  invoiceNumber?: string | number | null;
  recipientName?: string | null;
  extension: 'pdf' | 'xml';
}): string => {
  const prefix = params.prefix || 'NFSe';
  const safeNumber = String(params.invoiceNumber ?? 'rascunho')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '') || 'rascunho';

  const safeRecipient = (params.recipientName || 'TOMADOR')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9\s-]/g, ' ')
    .trim()
    .replace(/\s+/g, '_')
    .slice(0, 60) || 'TOMADOR';

  return `${prefix}_${safeNumber}_${safeRecipient}.${params.extension}`;
};

/**
 * Calcula bases, deduções, ISSQN, retenções federais e valor líquido da NFS-e.
 */
export const calculateNfseTaxes = (input: NfseTaxCalculationInput): NfseTaxCalculationResult => {
  const gross = Math.max(0, Number(input.grossAmount) || 0);
  const discount = Math.max(0, Number(input.discountAmount) || 0);
  const netAfterDiscount = Math.max(0, gross - discount);

  const rawDeduction = Math.max(0, Number(input.issDeductionValue) || 0);
  const deductionsAmount = input.issDeductionMode === 'percentual'
    ? round2(netAfterDiscount * (Math.min(100, rawDeduction) / 100))
    : round2(Math.min(netAfterDiscount, rawDeduction));

  const issBaseApplicable = shouldComputeIssBase({
    issOperationNature: input.issOperationNature,
    issRetained: input.issRetained,
    simplesOptant: input.simplesOptant,
    simplesApurationRegime: input.simplesApurationRegime,
  });

  const issBaseFactor = Math.max(0, Math.min(100, Number(input.issBasePercent) || 0)) / 100;
  const computedIssBase = issBaseApplicable
    ? round2(Math.max(0, (netAfterDiscount - deductionsAmount) * issBaseFactor))
    : 0;
  const issBase = !issBaseApplicable
    ? 0
    : input.issBaseOverride !== null && input.issBaseOverride !== undefined
      ? round2(Math.max(0, Number(input.issBaseOverride) || 0))
      : computedIssBase;

  const issAmount = issBaseApplicable
    ? round2(issBase * (Math.max(0, Number(input.issRate) || 0) / 100))
    : 0;

  const approxTaxAmount = round2(netAfterDiscount * (Math.max(0, Number(input.approxTaxRate) || 0) / 100));

  const skipFederalForPf = input.recipientDocumentType === 'CPF' && input.retainFederalForPf === false;

  const computedIrrfBase = round2(netAfterDiscount * (Math.max(0, Number(input.irrfBasePercent) || 0) / 100));
  const irrfBase =
    input.irrfBaseOverride !== null && input.irrfBaseOverride !== undefined
      ? round2(Math.max(0, Number(input.irrfBaseOverride) || 0))
      : computedIrrfBase;
  let irrfAmount = skipFederalForPf
    ? 0
    : round2(irrfBase * (Math.max(0, Number(input.irrfRate) || 0) / 100));
  if (input.retainIrrfBelow10 === false && irrfAmount > 0 && irrfAmount < 10) {
    irrfAmount = 0;
  }

  const inssMode = input.inssDeductionMode || 'percentual';
  const computedInssBase =
    inssMode === 'valor'
      ? round2(Math.max(0, netAfterDiscount - Math.max(0, Number(input.inssDeductionValue) || 0)))
      : round2(netAfterDiscount * (Math.max(0, Math.min(100, Number(input.inssBasePercent) || 0)) / 100));
  const inssBase =
    input.inssBaseOverride !== null && input.inssBaseOverride !== undefined
      ? round2(Math.max(0, Number(input.inssBaseOverride) || 0))
      : computedInssBase;
  const inssAmount = skipFederalForPf
    ? 0
    : round2(inssBase * (Math.max(0, Number(input.inssRate) || 0) / 100));

  const computedCsrfBase = round2(netAfterDiscount * (Math.max(0, Number(input.csrfBasePercent) || 0) / 100));
  const csrfBase =
    input.csrfBaseOverride !== null && input.csrfBaseOverride !== undefined
      ? round2(Math.max(0, Number(input.csrfBaseOverride) || 0))
      : computedCsrfBase;
  const csrfEnabled = !skipFederalForPf && input.pisCofinsCsllType !== '0';
  const hasSplitCsrfRates =
    (Number(input.pisRate) || 0) > 0 ||
    (Number(input.cofinsRate) || 0) > 0 ||
    (Number(input.csllRate) || 0) > 0;
  let pisAmount = csrfEnabled && hasSplitCsrfRates
    ? round2(csrfBase * (Math.max(0, Number(input.pisRate) || 0) / 100))
    : 0;
  let cofinsAmount = csrfEnabled && hasSplitCsrfRates
    ? round2(csrfBase * (Math.max(0, Number(input.cofinsRate) || 0) / 100))
    : 0;
  let csllAmount = csrfEnabled && hasSplitCsrfRates
    ? round2(csrfBase * (Math.max(0, Number(input.csllRate) || 0) / 100))
    : 0;
  let csrfAmount = csrfEnabled
    ? (hasSplitCsrfRates
        ? round2(pisAmount + cofinsAmount + csllAmount)
        : round2(csrfBase * (Math.max(0, Number(input.csrfRate) || 0) / 100)))
    : 0;

  if (input.retainCsrfBelow10 === false && csrfAmount > 0 && csrfAmount < 10) {
    csrfAmount = 0;
    pisAmount = 0;
    cofinsAmount = 0;
    csllAmount = 0;
  }

  const pisCofinsOwnApplicable = shouldComputePisCofinsOwnApuration(input.pisCofinsCst);
  const pisOwnAmount = pisCofinsOwnApplicable
    ? round2(csrfBase * (Math.max(0, Number(input.pisRate) || 0) / 100))
    : 0;
  const cofinsOwnAmount = pisCofinsOwnApplicable
    ? round2(csrfBase * (Math.max(0, Number(input.cofinsRate) || 0) / 100))
    : 0;

  const totalFederalRetained = round2(irrfAmount + inssAmount + csrfAmount);
  const issDeducted = input.issRetained ? issAmount : 0;
  const federalDeducted = input.deductFederalFromNet ? totalFederalRetained : 0;

  // Reforma Tributária (IBS Estadual + IBS Municipal + CBS Federal) com redução de alíquota e exclusões da base
  const ibsCbsDeductionAmount = round2(
    Math.min(netAfterDiscount, Math.max(0, Number(input.ibsCbsDeductionValue) || 0))
  );
  const computedIbsCbsBase = round2(Math.max(0, netAfterDiscount - ibsCbsDeductionAmount));
  const ibsCbsBase =
    input.ibsCbsBaseOverride !== null && input.ibsCbsBaseOverride !== undefined
      ? round2(Math.max(0, Number(input.ibsCbsBaseOverride) || 0))
      : computedIbsCbsBase;

  const clampPct = (v?: number) => Math.max(0, Math.min(100, Number(v) || 0));
  const ibsUfEffectiveRate = round4(
    Math.max(0, Number(input.ibsUfRate) || 0) * (1 - clampPct(input.ibsUfReductionPercent) / 100)
  );
  const ibsMunEffectiveRate = round4(
    Math.max(0, Number(input.ibsMunRate) || 0) * (1 - clampPct(input.ibsMunReductionPercent) / 100)
  );
  const cbsEffectiveRate = round4(
    Math.max(0, Number(input.cbsRate) || 0) * (1 - clampPct(input.cbsReductionPercent) / 100)
  );

  const ibsUfAmount = round2(ibsCbsBase * (ibsUfEffectiveRate / 100));
  const ibsMunAmount = round2(ibsCbsBase * (ibsMunEffectiveRate / 100));
  const ibsTotalAmount = round2(ibsUfAmount + ibsMunAmount);
  const cbsAmount = round2(ibsCbsBase * (cbsEffectiveRate / 100));
  const ibsCbsTotalAmount = round2(ibsTotalAmount + cbsAmount);

  const ibsCbsAddedToTotal = Boolean(input.addIbsCbsToTotal);
  const netAmount = round2(Math.max(0, netAfterDiscount - issDeducted - federalDeducted));
  const netAmountWithIbsCbs = round2(netAmount + (ibsCbsAddedToTotal ? ibsCbsTotalAmount : 0));

  return {
    deductionsAmount,
    issBaseApplicable,
    issBase,
    issAmount,
    approxTaxAmount,
    irrfBase,
    irrfAmount,
    inssBase,
    inssAmount,
    csrfBase,
    csrfAmount,
    pisAmount,
    cofinsAmount,
    csllAmount,
    pisCofinsOwnApplicable,
    pisOwnAmount,
    cofinsOwnAmount,
    totalFederalRetained,
    ibsCbsDeductionAmount,
    ibsCbsBase,
    ibsUfEffectiveRate,
    ibsMunEffectiveRate,
    cbsEffectiveRate,
    ibsUfAmount,
    ibsMunAmount,
    ibsTotalAmount,
    cbsAmount,
    ibsCbsTotalAmount,
    ibsCbsAddedToTotal,
    netAmount,
    netAmountWithIbsCbs,
  };
};

const MONTH_NAMES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];

export const formatMonthYearExtended = (monthYear: string): string => {
  const isoMatch = /^(\d{4})-(\d{2})$/.exec(monthYear.trim());
  if (isoMatch) {
    const monthIndex = parseInt(isoMatch[2], 10) - 1;
    if (monthIndex >= 0 && monthIndex < 12) {
      return `${MONTH_NAMES[monthIndex]}/${isoMatch[1]}`;
    }
  }
  const brMatch = /^(\d{2})\/(\d{4})$/.exec(monthYear.trim());
  if (brMatch) {
    const monthIndex = parseInt(brMatch[1], 10) - 1;
    if (monthIndex >= 0 && monthIndex < 12) {
      return `${MONTH_NAMES[monthIndex]}/${brMatch[2]}`;
    }
  }
  return monthYear;
};

export const formatMonthYearMask = (raw: string): string => {
  const digits = raw.replace(/\D/g, '').slice(0, 6);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}/${digits.slice(2)}`;
};

export const formatDateBrMask = (raw: string): string => {
  const digits = raw.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
};

/**
 * Resolve placeholders dinâmicos da descrição padrão da NFS-e.
 */
export const resolveNfseDescriptionTags = (
  template: string,
  context: {
    competence: string; // YYYY-MM ou MM/YYYY
    dueDate?: string;   // YYYY-MM-DD
    recipient?: Pick<NfseRecipient, 'legal_name' | 'document_number'> | null;
    emitterName?: string;
  }
): string => {
  if (!template) return '';

  let compDisplay = context.competence || '';
  const isoMonthMatch = /^(\d{4})-(\d{2})$/.exec(context.competence);
  if (isoMonthMatch) {
    compDisplay = `${isoMonthMatch[2]}/${isoMonthMatch[1]}`;
  }
  const periodDisplay = context.competence ? formatMonthYearExtended(context.competence) : '';

  let dueDateDisplay = '';
  if (context.dueDate && /^\d{4}-\d{2}-\d{2}$/.test(context.dueDate)) {
    const [y, m, d] = context.dueDate.split('-');
    dueDateDisplay = `${d}/${m}/${y}`;
  }

  return template
    .replace(/\{competencia\}/gi, compDisplay)
    .replace(/\{periodo\}/gi, periodDisplay)
    .replace(/\{mes_ano\}/gi, periodDisplay)
    .replace(/\{vencimento\}/gi, dueDateDisplay || '-')
    .replace(/\{razao_tomador\}/gi, context.recipient?.legal_name || '')
    .replace(/\{cnpj_tomador\}/gi, context.recipient?.document_number || '')
    .replace(/\{razao_prestador\}/gi, context.emitterName || '')
    .trim();
};

export const suggestDueDateFromDay = (competenceYYYYMM: string, dueDay?: number | null): string => {
  if (!dueDay || dueDay < 1 || dueDay > 31) return '';
  const match = /^(\d{4})-(\d{2})$/.exec(competenceYYYYMM);
  if (!match) return '';

  let year = parseInt(match[1], 10);
  let month = parseInt(match[2], 10) + 1; // Vencimento padrão no mês seguinte à competência
  if (month > 12) {
    month = 1;
    year += 1;
  }

  const lastDayOfMonth = new Date(year, month, 0).getDate();
  const safeDay = Math.min(dueDay, lastDayOfMonth);
  return `${year}-${String(month).padStart(2, '0')}-${String(safeDay).padStart(2, '0')}`;
};
