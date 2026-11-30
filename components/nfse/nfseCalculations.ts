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
  pisCofinsCsllType: PisCofinsCsllRetentionType;
  deductFederalFromNet: boolean;
}

export interface NfseTaxCalculationResult {
  deductionsAmount: number;
  issBase: number;
  issAmount: number;
  approxTaxAmount: number;
  irrfBase: number;
  irrfAmount: number;
  inssBase: number;
  inssAmount: number;
  csrfBase: number;
  csrfAmount: number;
  totalFederalRetained: number;
  netAmount: number;
}

const round2 = (value: number): number => Math.round((value + Number.EPSILON) * 100) / 100;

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

  const issBaseFactor = Math.max(0, Math.min(100, Number(input.issBasePercent) || 0)) / 100;
  const issBase = round2(Math.max(0, (netAfterDiscount - deductionsAmount) * issBaseFactor));

  const isTaxableIss = input.issOperationNature === 'tributavel';
  const issAmount = isTaxableIss
    ? round2(issBase * (Math.max(0, Number(input.issRate) || 0) / 100))
    : 0;

  const approxTaxAmount = round2(netAfterDiscount * (Math.max(0, Number(input.approxTaxRate) || 0) / 100));

  const irrfBase = round2(netAfterDiscount * (Math.max(0, Number(input.irrfBasePercent) || 0) / 100));
  const irrfAmount = round2(irrfBase * (Math.max(0, Number(input.irrfRate) || 0) / 100));

  const inssMode = input.inssDeductionMode || 'percentual';
  const inssBase =
    inssMode === 'valor'
      ? round2(Math.max(0, netAfterDiscount - Math.max(0, Number(input.inssDeductionValue) || 0)))
      : round2(netAfterDiscount * (Math.max(0, Math.min(100, Number(input.inssBasePercent) || 0)) / 100));
  const inssAmount = round2(inssBase * (Math.max(0, Number(input.inssRate) || 0) / 100));

  const csrfBase = round2(netAfterDiscount * (Math.max(0, Number(input.csrfBasePercent) || 0) / 100));
  const csrfEnabled = input.pisCofinsCsllType !== '0';
  const csrfAmount = csrfEnabled
    ? round2(csrfBase * (Math.max(0, Number(input.csrfRate) || 0) / 100))
    : 0;

  const totalFederalRetained = round2(irrfAmount + inssAmount + csrfAmount);
  const issDeducted = input.issRetained ? issAmount : 0;
  const federalDeducted = input.deductFederalFromNet ? totalFederalRetained : 0;

  const netAmount = round2(Math.max(0, netAfterDiscount - issDeducted - federalDeducted));

  return {
    deductionsAmount,
    issBase,
    issAmount,
    approxTaxAmount,
    irrfBase,
    irrfAmount,
    inssBase,
    inssAmount,
    csrfBase,
    csrfAmount,
    totalFederalRetained,
    netAmount,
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
