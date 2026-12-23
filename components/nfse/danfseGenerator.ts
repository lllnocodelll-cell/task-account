import {
  FIN_NFSE_OPTIONS,
  ISSQN_NATURE_OPTIONS,
  NfseInvoice,
  NfsePattern,
  PIS_COFINS_CSLL_OPTIONS,
  SIMPLES_APURATION_REGIME_OPTIONS,
  SIMPLES_OPTANT_OPTIONS,
} from './nfseTypes';
import {
  buildNfseDownloadFileName,
  formatCepDisplay,
  formatCpfCnpjDisplay,
  formatCurrencyBRL,
  shouldAddIbsCbsToInvoiceTotal,
  shouldComputePisCofinsOwnApuration,
} from './nfseCalculations';
import { findCountryByCode } from './nfseCountries';

const formatDateBr = (iso?: string | null): string => {
  if (!iso) return '-';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso.trim());
  if (!match) return iso;
  return `${match[3]}/${match[2]}/${match[1]}`;
};

const formatDateTimeBr = (iso?: string | null): string => {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return formatDateBr(iso);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} ${hh}:${mi}:${ss}`;
};

const formatMoneyOrDash = (val?: number | null): string => {
  const num = Number(val) || 0;
  return num > 0 ? formatCurrencyBRL(num) : '-';
};

const formatPercentBr = (val?: number | null): string => {
  const num = Number(val) || 0;
  return `${num.toFixed(2).replace('.', ',')} %`;
};

const formatNationalCode = (code?: string | null): string => {
  const digits = (code || '').replace(/\D/g, '');
  if (digits.length === 6) {
    return `${digits.slice(0, 2)}.${digits.slice(2, 4)}.${digits.slice(4, 6)}`;
  }
  return code || '-';
};

/**
 * Gera um PDF vetorial A4 do DANFSe v2.0 (Padrão Nacional NT 008 / NT 009)
 * ou Prévia de Rascunho para Validação do Tomador (com identidade visual âmbar e marca d'água).
 */
export async function downloadDanfsePdf(
  invoice: NfseInvoice,
  pattern?: NfsePattern | null,
  options?: { isDraft?: boolean }
): Promise<void> {
  const [{ jsPDF }, QRCode] = await Promise.all([import('jspdf'), import('qrcode')]);

  const snap = invoice.payload_snapshot || {};
  const isHomolog = invoice.environment !== 'producao';
  const accessKey = invoice.access_key || '';
  const isDraftPreview =
    Boolean(options?.isDraft) ||
    !accessKey ||
    invoice.status === 'rascunho' ||
    invoice.status === 'rejeitada';
  const consultBase = isHomolog
    ? 'https://www.producaorestrita.nfse.gov.br/ConsultaPublica'
    : 'https://www.nfse.gov.br/ConsultaPublica';
  const consultUrl = accessKey ? `${consultBase}/?tpc=1&chave=${encodeURIComponent(accessKey)}` : consultBase;

  let qrDataUrl: string | null = null;
  if (accessKey && !isDraftPreview) {
    try {
      qrDataUrl = await QRCode.toDataURL(consultUrl, { width: 200, margin: 1, color: { dark: '#0f172a', light: '#ffffff' } });
    } catch {
      qrDataUrl = null;
    }
  }

  const matchedRecipient =
    pattern && invoice.recipient_id
      ? pattern.recipients.find((r) => r.id === invoice.recipient_id) || null
      : null;
  const matchedService =
    pattern && invoice.service_id
      ? pattern.services.find((s) => s.id === invoice.service_id) || null
      : null;
  const manualRec = snap.manual_recipient || null;

  // Prestador
  const emitterCity = pattern?.emitter_city || '';
  const emitterState = pattern?.emitter_state || '';
  const emitterCityDash = [emitterCity, emitterState].filter(Boolean).join(' - ') || '-';
  const emitterCitySlash = [emitterCity, emitterState].filter(Boolean).join(' / ') || '-';
  const emitterIbge = pattern?.emitter_ibge_code || '-';
  const simplesLabel =
    SIMPLES_OPTANT_OPTIONS.find((o) => o.value === pattern?.simples_optant)?.label || 'Não Optante';
  const simplesApurLabel =
    pattern?.simples_optant === 'me_epp'
      ? SIMPLES_APURATION_REGIME_OPTIONS.find((o) => o.value === pattern?.simples_apuration_regime)?.label || '-'
      : '-';

  // Tomador
  const recCity = snap.recipient_location?.city || matchedRecipient?.city || manualRec?.city || '';
  const recState = snap.recipient_location?.state || matchedRecipient?.state || manualRec?.state || '';
  const recCitySlash = [recCity, recState].filter(Boolean).join(' / ') || '-';
  const recIbge = matchedRecipient?.ibge_code || manualRec?.ibge_code || '-';
  const recZipRaw = matchedRecipient?.zip_code || manualRec?.zip_code || '';
  const recZip = recZipRaw ? formatCepDisplay(recZipRaw) : '-';
  const recPhone = matchedRecipient?.phone || manualRec?.phone || '-';
  const recEmail = matchedRecipient?.email || manualRec?.email || '-';
  const recIm = matchedRecipient?.municipal_registration || '-';
  const recAddressParts = [
    matchedRecipient?.street || manualRec?.street,
    matchedRecipient?.street_number || manualRec?.street_number,
    matchedRecipient?.complement || manualRec?.complement,
    matchedRecipient?.neighborhood || manualRec?.neighborhood,
  ].filter(Boolean);
  const recAddress = recAddressParts.length > 0 ? recAddressParts.join(', ') : '-';

  // Serviço & Local
  const supplyCountryCode = String(
    snap.supply_location?.country_code || matchedService?.iss_supply_country_code || 'BR'
  )
    .trim()
    .toUpperCase()
    .slice(0, 2) || 'BR';
  const isForeignSupply = supplyCountryCode !== 'BR';
  const supplyCountryInfo = findCountryByCode(supplyCountryCode);
  const supplyCity = snap.supply_location?.city || emitterCity;
  const supplyState = snap.supply_location?.state || emitterState;
  const supplyIbge = snap.supply_location?.ibge || emitterIbge;
  const supplyLocDisplay = isForeignSupply
    ? `Exterior — ${supplyCountryInfo ? `${supplyCountryInfo.name} (${supplyCountryInfo.code})` : supplyCountryCode}`
    : [supplyCity, supplyState, 'Brasil'].filter(Boolean).join(' / ');
  const codeDisplay =
    [formatNationalCode(invoice.national_code), invoice.municipal_code].filter(Boolean).join(' / ') || '-';

  // Finalidade / Situação / Destinatário
  const finLabel =
    FIN_NFSE_OPTIONS.find((o) => o.value === (invoice.fin_nfse || '0'))?.label?.replace(/^\d+\s*-\s*/, '') ||
    'NFS-e Regular';
  const situacaoLabel =
    invoice.status === 'cancelada'
      ? 'NFS-e Cancelada'
      : invoice.status === 'autorizada'
        ? 'NFS-e Autorizada'
        : invoice.status === 'rejeitada'
          ? 'DPS Rejeitada'
          : 'Rascunho';
  const indDestBanner =
    (invoice.ind_dest || '0') === '1'
      ? 'DESTINATÁRIO DIFERENTE DO TOMADOR/ADQUIRENTE DA OPERAÇÃO'
      : 'O DESTINATÁRIO É O PRÓPRIO TOMADOR/ADQUIRENTE DA OPERAÇÃO';

  // Tributação
  const issNatureLabel =
    ISSQN_NATURE_OPTIONS.find((o) => o.value === (snap.iss_operation_nature || matchedService?.iss_operation_nature))
      ?.label || 'Operação Tributável';
  const incCity = snap.incidence_location?.city || matchedService?.iss_incidence_city || supplyCity || emitterCity;
  const incState = snap.incidence_location?.state || matchedService?.iss_incidence_state || supplyState || emitterState;
  const incDisplay = [incCity, incState, '-'].filter(Boolean).join(' / ');
  const split = snap.tax_split_amounts || {};
  const pisCofinsDesc =
    invoice.pis_cofins_csll_type && invoice.pis_cofins_csll_type !== '0'
      ? PIS_COFINS_CSLL_OPTIONS.find((o) => o.value === invoice.pis_cofins_csll_type)?.label || '-'
      : '-';
  const totalRetencoes =
    (invoice.iss_retained ? invoice.iss_amount || 0 : 0) +
    (invoice.irrf_amount || 0) +
    (invoice.inss_amount || 0) +
    (invoice.csrf_amount || 0);

  // IBS / CBS (com desdobramento Estadual, Municipal, CBS, reduções e alíquotas efetivas)
  const ibsCbs = snap.ibs_cbs || null;
  const hasIbsCbs = Boolean(
    (ibsCbs && (ibsCbs.cst || ibsCbs.cclasstrib)) ||
      (Number(invoice.ibs_cbs_total_amount) || 0) > 0
  );
  const ibsCbsDeduction =
    Number(invoice.ibs_cbs_deduction_amount) || Number(ibsCbs?.deduction_value) || 0;
  const baseAfterDed =
    Number(invoice.ibs_cbs_base) ||
    Number(ibsCbs?.base_amount) ||
    Math.max(0, (invoice.gross_amount || 0) - (invoice.discount_amount || 0) - ibsCbsDeduction);
  const ibsUfRate = Number(ibsCbs?.ibs_uf_rate) || Number(ibsCbs?.ibs_rate) || 0;
  const ibsMunRate = Number(ibsCbs?.ibs_mun_rate) || 0;
  const cbsRate = Number(ibsCbs?.cbs_rate) || 0;
  const ibsUfRed = Number(ibsCbs?.ibs_uf_reduction) || 0;
  const ibsMunRed = Number(ibsCbs?.ibs_mun_reduction) || 0;
  const cbsRed = Number(ibsCbs?.cbs_reduction) || 0;
  const ibsUfEff =
    ibsCbs?.ibs_uf_effective_rate !== undefined
      ? Number(ibsCbs.ibs_uf_effective_rate)
      : Number((ibsUfRate * (1 - ibsUfRed / 100)).toFixed(4));
  const ibsMunEff =
    ibsCbs?.ibs_mun_effective_rate !== undefined
      ? Number(ibsCbs.ibs_mun_effective_rate)
      : Number((ibsMunRate * (1 - ibsMunRed / 100)).toFixed(4));
  const cbsEff =
    ibsCbs?.cbs_effective_rate !== undefined
      ? Number(ibsCbs.cbs_effective_rate)
      : Number((cbsRate * (1 - cbsRed / 100)).toFixed(4));
  const ibsUfAmount =
    Number(invoice.ibs_uf_amount) ||
    Number(ibsCbs?.ibs_uf_amount) ||
    (hasIbsCbs ? Math.round(baseAfterDed * (ibsUfEff / 100) * 100) / 100 : 0);
  const ibsMunAmount =
    Number(invoice.ibs_mun_amount) ||
    Number(ibsCbs?.ibs_mun_amount) ||
    (hasIbsCbs ? Math.round(baseAfterDed * (ibsMunEff / 100) * 100) / 100 : 0);
  const ibsTotalAmount =
    Number(invoice.ibs_total_amount) ||
    Number(ibsCbs?.ibs_total_amount) ||
    Math.round((ibsUfAmount + ibsMunAmount) * 100) / 100;
  const cbsAmount =
    Number(invoice.cbs_amount) ||
    Number(ibsCbs?.cbs_amount) ||
    (hasIbsCbs ? Math.round(baseAfterDed * (cbsEff / 100) * 100) / 100 : 0);
  const totalIbsCbs =
    Number(invoice.ibs_cbs_total_amount) ||
    Number(ibsCbs?.total_amount) ||
    Math.round((ibsTotalAmount + cbsAmount) * 100) / 100;

  const dCompetDisplay = formatDateBr(snap.dps_competence_date || invoice.issue_date);
  const emissionDateTime = formatDateTimeBr(invoice.authorized_at || invoice.created_at || invoice.issue_date);
  const conditionalDiscount = Number(snap.conditional_discount) || 0;
  const approxRate = Number(matchedService?.approx_tax_rate) || 0;
  const additionalInfo = snap.additional_info || '';

  // Configuração da página A4 (210 x 297 mm)
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const M = 7;
  const W = 210 - M * 2; // 196mm
  const TOP = M;
  const BOTTOM = 297 - M; // 290mm
  const FOOTER_H = 12;

  // Paleta moderna
  const SLATE_900: [number, number, number] = [15, 23, 42];
  const SLATE_700: [number, number, number] = [51, 65, 85];
  const SLATE_500: [number, number, number] = [100, 116, 139];
  const BORDER_COLOR: [number, number, number] = [203, 213, 225];
  const FRAME_COLOR: [number, number, number] = [30, 41, 59];
  const SECTION_BG: [number, number, number] = [241, 245, 249];
  const ACCENT_INDIGO: [number, number, number] = [79, 70, 229];
  const ACCENT_PURPLE: [number, number, number] = [124, 58, 237];
  const ACCENT_GREEN: [number, number, number] = [21, 128, 61];
  const ACCENT_BLUE: [number, number, number] = [2, 132, 199];
  const ACCENT_AMBER: [number, number, number] = [180, 83, 9];
  const ACCENT_AMBER_LIGHT: [number, number, number] = [245, 158, 11];

  let y = TOP;

  const hLine = (yy: number, dark = false) => {
    doc.setDrawColor(...(dark ? FRAME_COLOR : BORDER_COLOR));
    doc.setLineWidth(dark ? 0.35 : 0.22);
    doc.line(M, yy, M + W, yy);
  };

  const drawSectionBar = (title: string, accentRgb: [number, number, number] = ACCENT_INDIGO) => {
    const barH = 5.4;
    doc.setFillColor(...SECTION_BG);
    doc.rect(M, y, W, barH, 'F');
    // Barra lateral de destaque
    doc.setFillColor(...accentRgb);
    doc.rect(M, y, 1.8, barH, 'F');
    // Linha inferior suave
    hLine(y + barH, false);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(...SLATE_900);
    doc.text(title.toUpperCase(), M + 3.6, y + 3.7);
    y += barH;
  };

  const drawField = (
    x: number,
    yy: number,
    label: string,
    value: string,
    maxW: number,
    opts?: { bold?: boolean; mono?: boolean; color?: [number, number, number]; fontSize?: number }
  ): number => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.9);
    doc.setTextColor(...SLATE_500);
    doc.text(label.toUpperCase(), x, yy);

    doc.setFont(opts?.mono ? 'courier' : 'helvetica', opts?.bold ? 'bold' : 'normal');
    doc.setFontSize(opts?.fontSize ?? 7.3);
    doc.setTextColor(...(opts?.color || SLATE_900));
    const lines = doc.splitTextToSize(value || '-', maxW);
    doc.text(lines, x, yy + 3.1);
    return lines.length * 3.1 + 3.5;
  };

  // === 1. CABEÇALHO TOPO ===
  const headerH = 15.5;
  doc.setFillColor(...(isDraftPreview ? ([255, 251, 235] as [number, number, number]) : ([248, 250, 252] as [number, number, number])));
  doc.rect(M, y, W, headerH, 'F');
  // Barra superior institucional (âmbar no rascunho; verde + azul no DANFSe oficial)
  if (isDraftPreview) {
    doc.setFillColor(...ACCENT_AMBER);
    doc.rect(M, y, W * 0.5, 1.4, 'F');
    doc.setFillColor(...ACCENT_AMBER_LIGHT);
    doc.rect(M + W * 0.5, y, W * 0.5, 1.4, 'F');
  } else {
    doc.setFillColor(...ACCENT_GREEN);
    doc.rect(M, y, W * 0.5, 1.2, 'F');
    doc.setFillColor(...ACCENT_BLUE);
    doc.rect(M + W * 0.5, y, W * 0.5, 1.2, 'F');
  }

  // Logo NFSe (NF + Se perfeitamente unidos, sem espaço!)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(19);
  const logoX = M + 3.5;
  const logoY = y + 10.6;
  doc.setTextColor(...(isDraftPreview ? ACCENT_AMBER : ACCENT_GREEN));
  doc.text('NF', logoX, logoY);
  const nfWidth = doc.getTextWidth('NF');
  doc.setTextColor(...(isDraftPreview ? SLATE_700 : ACCENT_BLUE));
  doc.text('Se', logoX + nfWidth - 0.35, logoY);
  const seWidth = doc.getTextWidth('Se');

  // Subtítulo do logo alinhado
  const subX = logoX + nfWidth + seWidth + 1.8;
  doc.setDrawColor(...BORDER_COLOR);
  doc.setLineWidth(0.25);
  doc.line(subX - 1.0, y + 4.4, subX - 1.0, y + 11.4);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.2);
  doc.setTextColor(...SLATE_500);
  doc.text(isDraftPreview ? 'Prévia para' : 'Nota Fiscal de', subX, y + 7.2);
  doc.text(isDraftPreview ? 'Conferência' : 'Serviço eletrônica', subX, y + 10.1);

  // Título central
  doc.setTextColor(...(isDraftPreview ? ACCENT_AMBER : SLATE_900));
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(isDraftPreview ? 9.6 : 10.5);
  doc.text(isDraftPreview ? 'PRÉVIA DE NFS-e (RASCUNHO)' : 'DANFSe v2.0', M + W / 2, y + 7.4, { align: 'center' });
  doc.setFont('helvetica', isDraftPreview ? 'bold' : 'normal');
  doc.setFontSize(isDraftPreview ? 6.8 : 7.6);
  doc.setTextColor(...(isDraftPreview ? ACCENT_AMBER : SLATE_700));
  doc.text(
    isDraftPreview ? 'Espelho para Validação — Sem Valor Fiscal' : 'Documento Auxiliar da NFS-e',
    M + W / 2,
    y + 11.3,
    { align: 'center' }
  );

  // Município do Emitente (em destaque) + Ambiente à direita
  const rx = M + W - 62;
  const rBoxW = 59.5;
  doc.setFillColor(238, 242, 255);
  doc.setDrawColor(199, 210, 254);
  doc.setLineWidth(0.22);
  doc.roundedRect(rx, y + 2.3, rBoxW, 7.0, 1.2, 1.2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5.2);
  doc.setTextColor(...ACCENT_INDIGO);
  doc.text('MUNICÍPIO EMISSOR', rx + 2.2, y + 4.8);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  doc.setTextColor(...SLATE_900);
  const munDisplay = doc.splitTextToSize(emitterCityDash.toUpperCase(), rBoxW - 4.4)[0] || '-';
  doc.text(munDisplay, rx + 2.2, y + 8.3);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(5.9);
  doc.setTextColor(...SLATE_500);
  doc.text('Amb. Gerador: 2  •', rx + 1.5, y + 12.6);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...(isHomolog ? ([180, 83, 9] as [number, number, number]) : ACCENT_GREEN));
  doc.text(isHomolog ? 'Tipo: 2 (Homologação)' : 'Tipo: 1 (Produção)', rx + 22.5, y + 12.6);

  y += headerH;
  hLine(y, true);

  // === 2. IDENTIFICAÇÃO + CHAVE + QR CODE ===
  const idBlockH = 32;
  const qrSize = 20.5;
  const qrBoxW = 36;
  const qrBoxX = M + W - qrBoxW;
  const leftW = W - qrBoxW - 4;
  const col3W = leftW / 3;

  // Box suave da Chave de Acesso
  doc.setFillColor(...(isDraftPreview ? ([254, 243, 199] as [number, number, number]) : ([248, 250, 252] as [number, number, number])));
  doc.setDrawColor(...(isDraftPreview ? ACCENT_AMBER_LIGHT : BORDER_COLOR));
  doc.setLineWidth(0.22);
  doc.roundedRect(M + 2.5, y + 2, leftW, 8.2, 1.2, 1.2, 'FD');
  drawField(
    M + 4,
    y + 4.7,
    'Chave de Acesso da NFS-e',
    isDraftPreview ? 'AGUARDANDO TRANSMISSÃO — PRÉVIA SEM CHAVE DE ACESSO' : accessKey,
    leftW - 3,
    { bold: true, mono: !isDraftPreview, fontSize: isDraftPreview ? 6.9 : 7.4, color: isDraftPreview ? ACCENT_AMBER : SLATE_900 }
  );

  // Linha 1
  drawField(
    M + 3,
    y + 13.4,
    'Número da NFS-e',
    isDraftPreview ? 'RASCUNHO' : String(invoice.nfse_number || '-'),
    col3W - 2,
    { bold: true, color: isDraftPreview ? ACCENT_AMBER : SLATE_900 }
  );
  drawField(M + 3 + col3W, y + 13.4, 'Competência da NFS-e', dCompetDisplay, col3W - 2);
  drawField(M + 3 + col3W * 2, y + 13.4, isDraftPreview ? 'Data/Hora da Prévia' : 'Data e Hora Emissão NFS-e', emissionDateTime, col3W - 2);

  // Linha 2
  drawField(M + 3, y + 20.2, 'Número da DPS', String(invoice.dps_number ?? '-'), col3W - 2);
  drawField(M + 3 + col3W, y + 20.2, 'Série da DPS', invoice.dps_series || '-', col3W - 2);
  drawField(M + 3 + col3W * 2, y + 20.2, 'Data e Hora Emissão DPS', isDraftPreview ? 'Aguardando transmissão' : emissionDateTime, col3W - 2);

  // Linha 3
  drawField(M + 3, y + 26.8, 'Emitente da NFS-e', 'Prestador', col3W - 2);
  const statusColor: [number, number, number] =
    invoice.status === 'cancelada'
      ? [185, 28, 28]
      : invoice.status === 'autorizada'
        ? [21, 128, 61]
        : isDraftPreview
          ? ACCENT_AMBER
          : SLATE_700;
  drawField(
    M + 3 + col3W,
    y + 26.8,
    'Situação da NFS-e',
    isDraftPreview ? (invoice.status === 'rejeitada' ? 'Prévia (DPS Rejeitada)' : 'Rascunho (Não Transmitida)') : situacaoLabel,
    col3W - 2,
    {
      bold: true,
      color: statusColor,
    }
  );
  drawField(M + 3 + col3W * 2, y + 26.8, 'Finalidade', finLabel, col3W - 2);

  // Divisória vertical para o QR Code (ou selo Aguardando Transmissão no rascunho)
  doc.setDrawColor(...BORDER_COLOR);
  doc.line(qrBoxX, y, qrBoxX, y + idBlockH);
  if (isDraftPreview) {
    doc.setFillColor(255, 251, 235);
    doc.setDrawColor(...ACCENT_AMBER_LIGHT);
    doc.setLineWidth(0.3);
    doc.roundedRect(qrBoxX + 3, y + 3, qrBoxW - 6, 17, 1.4, 1.4, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.4);
    doc.setTextColor(...ACCENT_AMBER);
    doc.text('AGUARDANDO', qrBoxX + qrBoxW / 2, y + 9.4, { align: 'center' });
    doc.text('TRANSMISSÃO', qrBoxX + qrBoxW / 2, y + 12.8, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.0);
    doc.setTextColor(...SLATE_700);
    doc.text('SEM VALOR FISCAL', qrBoxX + qrBoxW / 2, y + 16.8, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(4.9);
    doc.setTextColor(...SLATE_500);
    const draftHint = doc.splitTextToSize(
      'Chave de acesso e QR Code serão gerados após autorização na Sefin Nacional',
      qrBoxW - 3
    );
    doc.text(draftHint, qrBoxX + qrBoxW / 2, y + 23.8, { align: 'center' });
  } else {
    if (qrDataUrl) {
      doc.addImage(qrDataUrl, 'PNG', qrBoxX + (qrBoxW - qrSize) / 2, y + 2, qrSize, qrSize);
    }
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.1);
    doc.setTextColor(...SLATE_500);
    const qrHint = doc.splitTextToSize(
      'Consulte a autenticidade pelo QR Code ou chave no portal nacional da NFS-e',
      qrBoxW - 3
    );
    doc.text(qrHint, qrBoxX + qrBoxW / 2, y + 24.8, { align: 'center' });
  }

  y += idBlockH;
  hLine(y, false);

  const c4 = (W - 6) / 4;
  const c3 = (W - 6) / 3;

  // === 3. PRESTADOR / FORNECEDOR ===
  drawSectionBar('Prestador / Fornecedor', ACCENT_INDIGO);
  y += 3.3;
  drawField(M + 3, y, 'Nome / Nome Empresarial', invoice.emitter_name, c4 * 2 - 3, { bold: true });
  drawField(M + 3 + c4 * 2, y, 'CNPJ / CPF / NIF', formatCpfCnpjDisplay(invoice.emitter_cnpj), c4 - 2, { mono: true });
  drawField(M + 3 + c4 * 3, y, 'Inscrição Municipal', pattern?.emitter_municipal_registration || '-', c4 - 2);
  y += 7.0;
  drawField(M + 3, y, 'Município / Sigla UF', emitterCitySlash, c4 - 2);
  drawField(M + 3 + c4, y, 'Código IBGE / CEP', `${emitterIbge} / -`, c4 - 2);
  drawField(M + 3 + c4 * 2, y, 'Simples Nacional na Competência', simplesLabel, c4 - 2);
  drawField(M + 3 + c4 * 3, y, 'Regime de Apuração pelo SN', simplesApurLabel, c4 - 2);
  y += 7.4;
  hLine(y, false);

  // === 4. TOMADOR / ADQUIRENTE ===
  drawSectionBar('Tomador / Adquirente', ACCENT_BLUE);
  y += 3.3;
  drawField(M + 3, y, 'Nome / Nome Empresarial', invoice.recipient_name, c4 * 2 - 3, { bold: true });
  drawField(M + 3 + c4 * 2, y, 'CNPJ / CPF / NIF', formatCpfCnpjDisplay(invoice.recipient_document), c4 - 2, { mono: true });
  drawField(M + 3 + c4 * 3, y, 'Inscrição Municipal / Telefone', `${recIm}  •  ${recPhone}`, c4 - 2);
  y += 7.0;
  drawField(M + 3, y, 'Endereço', recAddress, c4 * 2 - 3);
  drawField(M + 3 + c4 * 2, y, 'Município / Sigla UF', recCitySlash, c4 - 2);
  drawField(M + 3 + c4 * 3, y, 'Código IBGE / CEP', `${recIbge} / ${recZip}`, c4 - 2);
  y += 7.0;
  drawField(M + 3, y, 'E-mail', recEmail, W - 6);
  y += 6.6;
  hLine(y, false);

  // === 5. DESTINATÁRIO IBS/CBS & INTERMEDIÁRIO DO SERVIÇO ===
  const destParty =
    (invoice.ind_dest || '0') === '1'
      ? snap.ibs_cbs_dest || matchedRecipient?.ibs_cbs_dest || null
      : null;
  const intermParty =
    snap.intermediary ||
    (matchedRecipient?.has_intermediary ? matchedRecipient.intermediary_data : null) ||
    (pattern?.has_intermediary ? pattern.intermediary_data : null);

  const drawCompactPartyBlock = (
    title: string,
    accentRgb: [number, number, number],
    party: Record<string, any>
  ) => {
    const isExt = party.location_scope === 'exterior';
    const docDisplay = isExt
      ? party.inform_nif !== false && party.nif
        ? `NIF ${party.nif}`
        : party.no_nif_reason === '2'
          ? 'Sem NIF (Não exigência)'
          : 'Sem NIF (Dispensado)'
      : formatCpfCnpjDisplay(party.document_number || '') || '-';
    const contactParts = [
      !isExt && party.municipal_registration ? `IM: ${party.municipal_registration}` : '',
      party.phone || '',
      party.email || '',
    ].filter(Boolean);
    const addrParts = [party.street, party.street_number, party.complement, party.neighborhood].filter(Boolean);
    const locDisplay = isExt
      ? [party.city, party.foreign_state_province, party.foreign_country || party.foreign_country_code]
          .filter(Boolean)
          .join(' / ') || '-'
      : [party.city, party.state].filter(Boolean).join(' / ') || '-';
    const codeZipDisplay = isExt
      ? [party.foreign_country_code ? `ISO ${String(party.foreign_country_code).toUpperCase()}` : '', party.zip_code || '']
          .filter(Boolean)
          .join(' / ') || '-'
      : `${party.ibge_code || '-'} / ${party.zip_code ? formatCepDisplay(party.zip_code) : '-'}`;

    drawSectionBar(title, accentRgb);
    y += 3.0;
    drawField(M + 3, y, 'Nome / Razão Social', String(party.legal_name || '-'), c4 * 2 - 3, { bold: true });
    drawField(M + 3 + c4 * 2, y, isExt ? 'NIF / Identificação Exterior' : 'CPF / CNPJ', docDisplay, c4 - 2, {
      mono: !isExt,
    });
    drawField(M + 3 + c4 * 3, y, 'IM / Contato', contactParts.join(' • ') || '-', c4 - 2);
    y += 6.6;
    drawField(M + 3, y, 'Endereço', addrParts.join(', ') || '-', c4 * 2 - 3);
    drawField(M + 3 + c4 * 2, y, isExt ? 'Cidade / Região / País' : 'Município / UF', locDisplay, c4 - 2);
    drawField(M + 3 + c4 * 3, y, isExt ? 'ISO País / Cód. Postal' : 'Código IBGE / CEP', codeZipDisplay, c4 - 2);
    y += 6.8;
    hLine(y, false);
  };

  if (destParty?.legal_name) {
    drawCompactPartyBlock('Destinatário (IBS / CBS)', ACCENT_PURPLE, destParty);
  } else {
    doc.setFillColor(248, 250, 252);
    doc.rect(M, y, W, 4.1, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.2);
    doc.setTextColor(...SLATE_700);
    doc.text(indDestBanner, M + W / 2, y + 3.0, { align: 'center' });
    y += 4.1;
    hLine(y, false);
  }

  if (intermParty?.legal_name) {
    drawCompactPartyBlock('Intermediário do Serviço', ACCENT_INDIGO, intermParty);
  } else {
    doc.setFillColor(248, 250, 252);
    doc.rect(M, y, W, 4.1, 'F');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.2);
    doc.setTextColor(...SLATE_700);
    doc.text('INTERMEDIÁRIO DA OPERAÇÃO NÃO IDENTIFICADO NA NFS-e', M + W / 2, y + 3.0, { align: 'center' });
    y += 4.1;
    hLine(y, false);
  }

  // === 6. SERVIÇO PRESTADO ===
  drawSectionBar('Serviço Prestado', ACCENT_INDIGO);
  y += 3.3;
  drawField(M + 3, y, 'Cód. Tributação Nacional / Municipal', codeDisplay, c3 - 3, { bold: true });
  drawField(M + 3 + c3, y, 'Código da NBS', invoice.nbs_code || '-', c3 - 3);
  drawField(M + 3 + c3 * 2, y, 'Local da Prestação / UF / País', supplyLocDisplay, c3 - 3);
  y += 7.2;
  const descPrefix = invoice.service_title ? `${invoice.service_title}\n` : '';
  const descH = drawField(
    M + 3,
    y,
    'Descrição do Serviço',
    `${descPrefix}${invoice.service_description || '-'}`,
    W - 6
  );
  y += Math.max(descH, 8.5) + 1.2;
  hLine(y, false);

  // === 7. TRIBUTAÇÃO MUNICIPAL (ISSQN) ===
  drawSectionBar('Tributação Municipal (ISSQN)', ACCENT_INDIGO);
  y += 3.3;
  drawField(M + 3, y, 'Tipo de Tributação do ISSQN', issNatureLabel, W / 2 - 4);
  drawField(M + 3 + W / 2, y, 'Município / UF / País de Incidência do ISSQN', incDisplay, W / 2 - 4);
  y += 7.0;
  const hasIssHighlight = (Number(invoice.iss_base) || 0) > 0 || (Number(invoice.iss_amount) || 0) > 0;
  drawField(M + 3, y, 'Base de Cálculo ISSQN', formatMoneyOrDash(invoice.iss_base), c4 - 2);
  drawField(M + 3 + c4, y, 'Alíquota Aplicada', hasIssHighlight && invoice.iss_rate > 0 ? formatPercentBr(invoice.iss_rate) : '-', c4 - 2);
  drawField(M + 3 + c4 * 2, y, 'Retenção do ISSQN', invoice.iss_retained ? 'Retido pelo Tomador' : 'Não Retido', c4 - 2);
  drawField(M + 3 + c4 * 3, y, 'ISSQN Apurado', formatMoneyOrDash(invoice.iss_amount), c4 - 2, { bold: true });
  y += 7.4;
  hLine(y, false);

  const pisCofinsCst = split.pis_cofins_cst || matchedService?.pis_cofins_cst || '00';
  const showPisCofinsOwn = shouldComputePisCofinsOwnApuration(pisCofinsCst);
  const pisOwnVal = showPisCofinsOwn ? Number(split.pis_own_amount ?? split.pis_amount ?? 0) : 0;
  const cofinsOwnVal = showPisCofinsOwn ? Number(split.cofins_own_amount ?? split.cofins_amount ?? 0) : 0;

  // === 8. TRIBUTAÇÃO FEDERAL (EXCETO CBS) ===
  drawSectionBar('Tributação Federal (Exceto CBS)', [217, 119, 6]);
  y += 3.3;
  drawField(M + 3, y, 'IRRF Retido', formatMoneyOrDash(invoice.irrf_amount), c4 - 2);
  drawField(M + 3 + c4, y, 'Contrib. Previdenciária (INSS)', formatMoneyOrDash(invoice.inss_amount), c4 - 2);
  drawField(M + 3 + c4 * 2, y, 'Contrib. Sociais Retidas (CSRF)', formatMoneyOrDash(invoice.csrf_amount), c4 - 2);
  drawField(
    M + 3 + c4 * 3,
    y,
    'PIS / COFINS Apuração Própria',
    showPisCofinsOwn ? `${formatMoneyOrDash(pisOwnVal)} / ${formatMoneyOrDash(cofinsOwnVal)}` : '- / -',
    c4 - 2
  );
  y += 7.0;
  drawField(M + 3, y, 'Enquadramento das Contribuições Sociais Retidas (PIS / COFINS / CSLL)', pisCofinsDesc, W - 6);
  y += 6.8;
  hLine(y, false);

  // === 9. TRIBUTAÇÃO IBS / CBS ===
  drawSectionBar('Tributação IBS / CBS', [124, 58, 237]);
  y += 3.2;
  drawField(
    M + 3,
    y,
    'CST / cClassTrib',
    hasIbsCbs ? `${ibsCbs?.cst || '-'} / ${ibsCbs?.cclasstrib || '-'}` : '-',
    c4 - 2
  );
  drawField(
    M + 3 + c4,
    y,
    'Indicador Operação / IBGE / Município / UF',
    hasIbsCbs ? `${ibsCbs?.indop || '-'} / ${supplyIbge} / ${supplyCity} / ${supplyState}` : '-',
    c4 * 3 - 4
  );
  y += 6.7;
  drawField(M + 3, y, 'Exclusões / Reduções Base', hasIbsCbs ? formatCurrencyBRL(ibsCbsDeduction) : '-', c4 - 2);
  drawField(M + 3 + c4, y, 'Base Após Exclusões', hasIbsCbs ? formatCurrencyBRL(baseAfterDed) : '-', c4 - 2);
  drawField(
    M + 3 + c4 * 2,
    y,
    'Red. Alíq. IBS UF / Mun / CBS',
    hasIbsCbs ? `${formatPercentBr(ibsUfRed)} / ${formatPercentBr(ibsMunRed)} / ${formatPercentBr(cbsRed)}` : '-',
    c4 - 2
  );
  drawField(
    M + 3 + c4 * 3,
    y,
    'Alíq. Nom. IBS UF / Mun / CBS',
    hasIbsCbs ? `${formatPercentBr(ibsUfRate)} / ${formatPercentBr(ibsMunRate)} / ${formatPercentBr(cbsRate)}` : '-',
    c4 - 2
  );
  y += 6.7;
  drawField(
    M + 3,
    y,
    'IBS Est. (Efetiva / Valor)',
    hasIbsCbs ? `${formatPercentBr(ibsUfEff)}  •  ${formatCurrencyBRL(ibsUfAmount)}` : '-',
    c4 - 2
  );
  drawField(
    M + 3 + c4,
    y,
    'IBS Mun. (Efetiva / Valor)',
    hasIbsCbs ? `${formatPercentBr(ibsMunEff)}  •  ${formatCurrencyBRL(ibsMunAmount)}` : '-',
    c4 - 2
  );
  drawField(
    M + 3 + c4 * 2,
    y,
    'CBS Fed. (Efetiva / Valor)',
    hasIbsCbs ? `${formatPercentBr(cbsEff)}  •  ${formatCurrencyBRL(cbsAmount)}` : '-',
    c4 - 2
  );
  drawField(
    M + 3 + c4 * 3,
    y,
    'Total IBS / Total IBS+CBS',
    hasIbsCbs ? `${formatCurrencyBRL(ibsTotalAmount)} / ${formatCurrencyBRL(totalIbsCbs)}` : '-',
    c4 - 2,
    { bold: true }
  );
  y += 7.0;
  hLine(y, false);

  // === 10. VALOR TOTAL DA NFS-e ===
  drawSectionBar('Valor Total da NFS-e', ACCENT_GREEN);
  y += 3.3;
  drawField(M + 3, y, 'Valor da Operação / Serviço', formatCurrencyBRL(invoice.gross_amount), c4 - 2, { bold: true });
  drawField(M + 3 + c4, y, 'Desconto Incondicionado', formatMoneyOrDash(invoice.discount_amount), c4 - 2);
  drawField(M + 3 + c4 * 2, y, 'Desconto Condicionado', formatMoneyOrDash(conditionalDiscount), c4 - 2);
  drawField(M + 3 + c4 * 3, y, 'Total Retenções (ISSQN / Fed.)', formatMoneyOrDash(totalRetencoes), c4 - 2);
  y += 10.6;

  // Destaque esmeralda para o Valor Líquido (com padding superior confortável)
  doc.setFillColor(236, 253, 245);
  doc.setDrawColor(167, 243, 208);
  doc.setLineWidth(0.25);
  doc.roundedRect(M + 2.5, y - 2.6, W - 5, 9.4, 1.2, 1.2, 'FD');

  const ibsCbsAddedToTotal =
    typeof ibsCbs?.added_to_total === 'boolean'
      ? ibsCbs.added_to_total
      : shouldAddIbsCbsToInvoiceTotal({
          simplesOptant: pattern?.simples_optant,
          simplesApurationRegime: pattern?.simples_apuration_regime,
        });

  const serviceNetAmount =
    snap?.net_amount_before_ibs_cbs !== undefined && snap?.net_amount_before_ibs_cbs !== null
      ? Number(snap.net_amount_before_ibs_cbs)
      : Number(invoice.net_amount) || 0;

  const netWithIbsCbs = ibsCbsAddedToTotal
    ? Math.round((serviceNetAmount + totalIbsCbs) * 100) / 100
    : serviceNetAmount;

  drawField(M + 4.5, y + 0.4, 'Valor Líquido da NFS-e', formatCurrencyBRL(serviceNetAmount), c3 - 4, {
    bold: true,
    color: [4, 120, 87],
    fontSize: 8.6,
  });
  drawField(M + 4.5 + c3, y + 0.4, 'Total do IBS / CBS', totalIbsCbs > 0 ? formatCurrencyBRL(totalIbsCbs) : '-', c3 - 4, {
    bold: true,
  });
  drawField(M + 4.5 + c3 * 2, y + 0.4, 'Valor Líquido da NFS-e + IBS/CBS', formatCurrencyBRL(netWithIbsCbs), c3 - 4, {
    bold: true,
    color: [4, 120, 87],
    fontSize: 8.6,
  });
  y += 8.6;
  hLine(y, false);

  // === 11. INFORMAÇÕES COMPLEMENTARES ===
  drawSectionBar('Informações Complementares', SLATE_700);
  y += 3.5;
  const compLines: string[] = [];
  if (approxRate > 0) {
    compLines.push(
      `Totais Aproximados dos Tributos cfe. Lei nº 12.741/2012: Alíquota aproximada ${formatPercentBr(approxRate)} (${formatCurrencyBRL(invoice.approx_tax_amount)}).`
    );
  }
  if (additionalInfo) {
    compLines.push(additionalInfo);
  }
  if (compLines.length > 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.1);
    doc.setTextColor(...SLATE_700);
    const wrapped = doc.splitTextToSize(compLines.join('\n'), W - 6);
    doc.text(wrapped, M + 3, y);
  } else {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...SLATE_500);
    doc.text('Sem informações complementares adicionais.', M + 3, y);
  }

  // Faixa de aviso acima do rodapé (Rascunho tem prioridade sobre Homologação)
  if (isDraftPreview || isHomolog) {
    const warnY = BOTTOM - FOOTER_H - 6.5;
    doc.setFillColor(254, 243, 199);
    doc.setDrawColor(245, 158, 11);
    doc.setLineWidth(0.25);
    doc.roundedRect(M + 8, warnY, W - 16, 5.2, 1, 1, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.6);
    doc.setTextColor(180, 83, 9);
    doc.text(
      isDraftPreview
        ? 'DOCUMENTO DE CONFERÊNCIA (RASCUNHO) — SEM VALIDADE FISCAL • ENVIE PARA APROVAÇÃO ANTES DA TRANSMISSÃO'
        : 'AMBIENTE DE HOMOLOGAÇÃO (PRODUÇÃO RESTRITA) — DOCUMENTO SEM VALOR FISCAL',
      M + W / 2,
      warnY + 3.5,
      { align: 'center' }
    );
  }

  // === 12. RODAPÉ / CANHOTO DE ASSINATURA (ou Aprovação do Tomador no Rascunho) ===
  const footerY = BOTTOM - FOOTER_H;
  doc.setFillColor(...(isDraftPreview ? ([255, 251, 235] as [number, number, number]) : ([248, 250, 252] as [number, number, number])));
  doc.rect(M, footerY, W, FOOTER_H, 'F');
  hLine(footerY, true);

  const f1 = M + 46;
  const f2 = M + 108;
  doc.setDrawColor(...BORDER_COLOR);
  doc.setLineWidth(0.22);
  doc.line(f1, footerY, f1, BOTTOM);
  doc.line(f2, footerY, f2, BOTTOM);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5.9);
  doc.setTextColor(...SLATE_500);
  if (isDraftPreview) {
    doc.text('DATA DE APROVAÇÃO:', M + 2.5, footerY + 3.4);
    doc.text('APROVADO POR (TOMADOR / RESPONSÁVEL):', f1 + 2.5, footerY + 3.4);
    doc.text('REFERÊNCIA / STATUS:', f2 + 2.5, footerY + 3.4);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.6);
    doc.setTextColor(...ACCENT_AMBER);
    doc.text(
      `PRÉVIA PARA VALIDAÇÃO • DPS ${invoice.dps_series || '1'}/${invoice.dps_number ?? '-'}`,
      f2 + 2.5,
      footerY + 7.9
    );
  } else {
    doc.text('DATA CIENTIFICAÇÃO:', M + 2.5, footerY + 3.4);
    doc.text('IDENTIFICAÇÃO E ASSINATURA', f1 + 2.5, footerY + 3.4);
    doc.text('Nº NFS-e / CHAVE DE ACESSO', f2 + 2.5, footerY + 3.4);

    doc.setFont('courier', 'bold');
    doc.setFontSize(6.4);
    doc.setTextColor(...SLATE_900);
    doc.text(`${invoice.nfse_number || '-'} / ${accessKey || '-'}`, f2 + 2.5, footerY + 7.8);
  }

  // Marca d'água diagonal suave sobre a página quando for Rascunho/Prévia
  if (isDraftPreview) {
    try {
      const GStateCtor = (doc as any).GState;
      if (typeof GStateCtor === 'function') {
        doc.saveGraphicsState();
        doc.setGState(new GStateCtor({ opacity: 0.09 }));
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(34);
        doc.setTextColor(...ACCENT_AMBER);
        doc.text('RASCUNHO • SEM VALOR FISCAL', 105, 168, {
          align: 'center',
          angle: 38,
        });
        doc.setFontSize(14);
        doc.text('DOCUMENTO APENAS PARA CONFERÊNCIA DO TOMADOR', 105, 182, {
          align: 'center',
          angle: 38,
        });
        doc.restoreGraphicsState();
      }
    } catch {
      // Fallback silencioso caso o ambiente do canvas não suporte GState
    }
  }

  // Moldura externa final por cima de tudo
  doc.setDrawColor(...(isDraftPreview ? ACCENT_AMBER : FRAME_COLOR));
  doc.setLineWidth(0.35);
  doc.rect(M, TOP, W, BOTTOM - TOP);

  const fileName = buildNfseDownloadFileName({
    prefix: isDraftPreview ? 'RASCUNHO_NFSe' : 'NFSe',
    invoiceNumber: isDraftPreview
      ? invoice.dps_number
        ? `DPS${invoice.dps_number}`
        : 'PREVIA'
      : invoice.nfse_number || invoice.dps_number || 'rascunho',
    recipientName: invoice.recipient_name,
    extension: 'pdf',
  });
  doc.save(fileName);
}
