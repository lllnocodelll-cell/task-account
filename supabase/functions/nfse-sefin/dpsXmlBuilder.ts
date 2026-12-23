// Gerador versionado de XML da DPS v1.00 e Evento de Cancelamento (e101101) — Sefin Nacional
// Referência: docs/nfse/sefin-layout/LAYOUT_MAPPING.md

const digitsOnly = (value?: string | null): string => (value || '').replace(/\D/g, '');

const escapeXml = (value?: string | null): string =>
  (value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

const fmt2 = (n?: number | null): string => (Number(n) || 0).toFixed(2);
const fmt4 = (n?: number | null): string => (Number(n) || 0).toFixed(4);

const tag = (name: string, value?: string | number | null): string => {
  if (value === null || value === undefined || value === '') return '';
  return `<${name}>${escapeXml(String(value))}</${name}>`;
};

const padLeft = (val: string | number, size: number): string =>
  digitsOnly(String(val)).padStart(size, '0').slice(-size);

const mapSimplesOptant = (opt?: string | null): string => {
  if (opt === 'mei') return '2';
  if (opt === 'me_epp') return '3';
  return '1';
};

const mapIssNature = (nature?: string | null): string => {
  switch (nature) {
    case 'imune':
      return '2';
    case 'exportacao':
      return '3';
    case 'nao_incidencia':
      return '4';
    default:
      return '1';
  }
};

const buildEmissionDateTimeIso = (issueDateYYYYMMDD?: string | null): string => {
  const now = new Date();
  // Fuso oficial de Brasília (-03:00)
  const brOffsetMs = -3 * 60 * 60 * 1000;
  const brNow = new Date(now.getTime() + brOffsetMs);
  const hh = String(brNow.getUTCHours()).padStart(2, '0');
  const mm = String(brNow.getUTCMinutes()).padStart(2, '0');
  const ss = String(brNow.getUTCSeconds()).padStart(2, '0');
  const datePart =
    issueDateYYYYMMDD && /^\d{4}-\d{2}-\d{2}$/.test(issueDateYYYYMMDD)
      ? issueDateYYYYMMDD
      : `${brNow.getUTCFullYear()}-${String(brNow.getUTCMonth() + 1).padStart(2, '0')}-${String(brNow.getUTCDate()).padStart(2, '0')}`;
  return `${datePart}T${hh}:${mm}:${ss}-03:00`;
};

export interface DpsBuildContext {
  pattern: Record<string, any>;
  service: Record<string, any> | null;
  recipient: Record<string, any> | null;
  invoice: Record<string, any>;
  dpsNumber: number;
}

/**
 * Gera o ID oficial de 45 caracteres da DPS:
 * DPS + cLocEmi(7) + tpInsc(1: 1=CPF, 2=CNPJ) + nInsc(14) + serie(5) + nDPS(15)
 */
export function buildDpsId(params: {
  emitterIbge: string;
  emitterDocument: string;
  dpsSeries: string;
  dpsNumber: number;
}): string {
  const cLocEmi = padLeft(params.emitterIbge, 7);
  const docDigits = digitsOnly(params.emitterDocument);
  const tpInsc = docDigits.length === 11 ? '1' : '2';
  const nInsc = padLeft(docDigits, 14);
  const serie = padLeft(params.dpsSeries || '1', 5);
  const nDps = padLeft(params.dpsNumber, 15);
  return `DPS${cLocEmi}${tpInsc}${nInsc}${serie}${nDps}`;
}

function buildPartyGroupXml(groupTag: 'interm' | 'dest', party: any): string {
  if (!party || typeof party !== 'object' || !String(party.legal_name || '').trim()) {
    return '';
  }

  const isExterior = party.location_scope === 'exterior';
  let idXml = '';

  if (isExterior) {
    const nif = String(party.nif || '').trim();
    const informNif = party.inform_nif !== false;
    if (informNif && nif) {
      idXml = tag('NIF', nif);
    } else {
      const reason = String(party.no_nif_reason || '1').trim() || '1';
      idXml = tag('cNaoNIF', reason);
    }
  } else {
    const docDigits = digitsOnly(party.document_number);
    if (docDigits.length === 11) {
      idXml = tag('CPF', docDigits);
    } else if (docDigits.length === 14) {
      idXml = tag('CNPJ', docDigits);
    }
  }

  const imXml = !isExterior ? tag('IM', digitsOnly(party.municipal_registration)) : '';
  const xNomeXml = tag('xNome', String(party.legal_name || '').trim());

  let endXml = '';
  const street = String(party.street || '').trim();
  const number = String(party.street_number || '').trim() || 'S/N';
  const complement = String(party.complement || '').trim();
  const neighborhood = String(party.neighborhood || '').trim();
  const city = String(party.city || '').trim();

  if (isExterior) {
    const cPais = String(party.foreign_country_code || '').trim().toUpperCase().slice(0, 2);
    const cEndPost = String(party.zip_code || '').trim();
    const xEstProvReg = String(party.foreign_state_province || '').trim();
    if (cPais.length === 2 && (street || city)) {
      endXml =
        `<end>` +
        `<endExt>${tag('cPais', cPais)}${tag('cEndPost', cEndPost)}${tag('xCidade', city)}${tag('xEstProvReg', xEstProvReg)}</endExt>` +
        tag('xLgr', street || 'N/A') +
        tag('nro', number) +
        tag('xCpl', complement) +
        tag('xBairro', neighborhood || 'N/A') +
        `</end>`;
    }
  } else {
    const ibge = digitsOnly(party.ibge_code);
    const zip = digitsOnly(party.zip_code);
    if (ibge.length === 7 && zip.length === 8 && street) {
      endXml =
        `<end>` +
        `<endNac>${tag('cMun', ibge)}${tag('CEP', zip)}</endNac>` +
        tag('xLgr', street) +
        tag('nro', number) +
        tag('xCpl', complement) +
        tag('xBairro', neighborhood || 'Centro') +
        `</end>`;
    }
  }

  const foneXml = tag('fone', digitsOnly(party.phone));
  const emailXml = tag('email', String(party.email || '').trim());

  return `<${groupTag}>${idXml}${imXml}${xNomeXml}${endXml}${foneXml}${emailXml}</${groupTag}>`;
}

export function buildDpsXmlV1(ctx: DpsBuildContext): { dpsId: string; xml: string } {
  const { pattern, service, recipient, invoice, dpsNumber } = ctx;
  const snap = invoice.payload_snapshot || {};

  const emitterIbge = digitsOnly(pattern.emitter_ibge_code);
  if (emitterIbge.length !== 7) {
    throw new Error(
      'Código IBGE do Município do Prestador (7 dígitos) é obrigatório para gerar o XML da DPS.'
    );
  }

  const emitterDoc = digitsOnly(pattern.emitter_cnpj || invoice.emitter_cnpj);
  if (emitterDoc.length !== 11 && emitterDoc.length !== 14) {
    throw new Error('CPF/CNPJ do Prestador inválido para emissão na Sefin Nacional.');
  }

  const dpsSeries = digitsOnly(pattern.dps_series || invoice.dps_series || '1') || '1';
  const dpsId = buildDpsId({
    emitterIbge,
    emitterDocument: emitterDoc,
    dpsSeries,
    dpsNumber,
  });

  const tpAmb = (pattern.environment || invoice.environment) === 'producao' ? '1' : '2';
  const dhEmi = buildEmissionDateTimeIso(invoice.issue_date);
  const dCompet = snap.dps_competence_date || invoice.issue_date || dhEmi.slice(0, 10);

  // 1. Prestador
  const opSimpNac = mapSimplesOptant(pattern.simples_optant);
  const regApTribSN = opSimpNac === '3' ? tag('regApTribSN', pattern.simples_apuration_regime || '1') : '';
  const regEspTrib = tag('regEspTrib', pattern.special_tax_regime || '0');
  const prestXml =
    `<prest>` +
    (emitterDoc.length === 11 ? tag('CPF', emitterDoc) : tag('CNPJ', emitterDoc)) +
    tag('IM', digitsOnly(pattern.emitter_municipal_registration)) +
    `<regTrib>${tag('opSimpNac', opSimpNac)}${regApTribSN}${regEspTrib}</regTrib>` +
    `</prest>`;

  // 2. Tomador (Vinculado ou Avulso)
  const manualRec = snap.manual_recipient || null;
  const recDocType = recipient?.document_type || manualRec?.document_type || (digitsOnly(invoice.recipient_document).length === 11 ? 'CPF' : 'CNPJ');
  const recDocRaw = invoice.recipient_document || recipient?.document_number || '';
  const recDocDigits = digitsOnly(recDocRaw);

  let recIdXml = '';
  if (recDocType === 'NIF') {
    const noNif = recipient?.no_nif_reason || manualRec?.no_nif_reason || '';
    if (recDocRaw.trim()) {
      recIdXml = tag('NIF', recDocRaw.trim());
    } else if (noNif) {
      recIdXml = tag('cNaoNIF', noNif);
    } else {
      recIdXml = tag('cNaoNIF', '1');
    }
  } else if (recDocType === 'CPF' || recDocDigits.length === 11) {
    recIdXml = tag('CPF', recDocDigits);
  } else {
    recIdXml = tag('CNPJ', recDocDigits);
  }

  let tomaEndXml = '';
  const recStreet = recipient?.street || manualRec?.street || '';
  const recNumber = recipient?.street_number || manualRec?.street_number || 'S/N';
  const recComplement = recipient?.complement || manualRec?.complement || '';
  const recNeighborhood = recipient?.neighborhood || manualRec?.neighborhood || '';
  const recCity = snap.recipient_location?.city || recipient?.city || manualRec?.city || '';
  const recIbge = digitsOnly(recipient?.ibge_code || manualRec?.ibge_code);
  const recZip = digitsOnly(recipient?.zip_code || manualRec?.zip_code);

  if (recDocType === 'NIF') {
    const cPais = (recipient?.foreign_country_code || manualRec?.foreign_country_code || 'US').toUpperCase().slice(0, 2);
    const cEndPost = recipient?.foreign_postal_code || manualRec?.zip_code || '';
    const xEstProvReg = recipient?.foreign_state_province || manualRec?.foreign_state_province || '';
    if (recStreet || recCity) {
      tomaEndXml =
        `<end>` +
        `<endExt>${tag('cPais', cPais)}${tag('cEndPost', cEndPost)}${tag('xCidade', recCity)}${tag('xEstProvReg', xEstProvReg)}</endExt>` +
        tag('xLgr', recStreet || 'N/A') +
        tag('nro', recNumber) +
        tag('xCpl', recComplement) +
        tag('xBairro', recNeighborhood || 'N/A') +
        `</end>`;
    }
  } else if (recIbge.length === 7 && recZip.length === 8 && recStreet) {
    tomaEndXml =
      `<end>` +
      `<endNac>${tag('cMun', recIbge)}${tag('CEP', recZip)}</endNac>` +
      tag('xLgr', recStreet) +
      tag('nro', recNumber) +
      tag('xCpl', recComplement) +
      tag('xBairro', recNeighborhood || 'Centro') +
      `</end>`;
  }

  const tomaPhone = digitsOnly(recipient?.phone || manualRec?.phone);
  const tomaEmail = recipient?.email || manualRec?.email || '';
  const tomaIm = digitsOnly(recipient?.municipal_registration);

  const tomaXml =
    `<toma>` +
    recIdXml +
    tag('IM', tomaIm) +
    tag('xNome', invoice.recipient_name) +
    tomaEndXml +
    tag('fone', tomaPhone) +
    tag('email', tomaEmail) +
    `</toma>`;

  // 3. Serviço + Exportação (comExt) + Informações Complementares
  const cPaisPrestacao = String(
    snap.supply_location?.country_code || service?.iss_supply_country_code || 'BR'
  )
    .trim()
    .toUpperCase()
    .replace(/[^A-Z]/g, '')
    .slice(0, 2);
  const isForeignSupply = cPaisPrestacao.length === 2 && cPaisPrestacao !== 'BR';
  const cLocPrestacao = digitsOnly(snap.supply_location?.ibge || service?.iss_supply_ibge || emitterIbge);
  const locPrestXml = isForeignSupply
    ? `<locPrest>${tag('cPaisPrestacao', cPaisPrestacao)}</locPrest>`
    : `<locPrest>${tag('cLocPrestacao', cLocPrestacao || emitterIbge)}</locPrest>`;

  const cTribNac = digitsOnly(invoice.national_code || service?.national_code);
  if (cTribNac.length !== 6) {
    throw new Error(
      `Código de Tributação Nacional (cTribNac) inválido ("${invoice.national_code || ''}"). Informe os 6 dígitos da LC 116.`
    );
  }
  const cTribMun = (invoice.municipal_code || service?.municipal_code || '').trim();
  const cNbs = digitsOnly(invoice.nbs_code || service?.nbs_code);

  let comExtXml = '';
  const exp = snap.export_comex;
  if (exp && exp.mode) {
    // Sefin Nacional v1.02:
    // - <vFatura> substitui <vServMoeda> após <tpMoeda>
    // - Em mecAFComexP, mecAFComexT e movTempBens, o valor 00/0 significa "Desconhecido" (proibido na emissão — E0341).
    //   Normalizamos 00/0/vazio para 01 ("Nenhum") e 1 ("Não") mantendo compatibilidade com rascunhos/padrões já salvos.
    const rawMecP = String(exp.mec_comex_emitter ?? '').trim();
    const mecAFComexP = !rawMecP || rawMecP === '0' || rawMecP === '00' ? '01' : rawMecP.padStart(2, '0');
    const rawMecT = String(exp.mec_comex_recipient ?? '').trim();
    const mecAFComexT = !rawMecT || rawMecT === '0' || rawMecT === '00' ? '01' : rawMecT.padStart(2, '0');
    const rawMovTemp = String(exp.temp_goods_link ?? '').trim();
    const movTempBens = !rawMovTemp || rawMovTemp === '0' ? '1' : rawMovTemp;

    comExtXml =
      `<comExt>` +
      tag('mdPrestacao', exp.mode) +
      tag('vincPrest', exp.party_link || '0') +
      tag('tpMoeda', exp.currency_code || '220') +
      (exp.invoice_number ? tag('nFatura', String(exp.invoice_number).trim()) : '') +
      tag('vFatura', fmt2(exp.foreign_amount ?? invoice.gross_amount)) +
      tag('mecAFComexP', mecAFComexP) +
      tag('mecAFComexT', mecAFComexT) +
      tag('movTempBens', movTempBens) +
      tag('mdic', exp.mdic_share ? '1' : '0') +
      `</comExt>`;
  }

  const infoComplXml = snap.additional_info
    ? `<infoCompl>${tag('xInfComp', snap.additional_info)}</infoCompl>`
    : '';

  const servXml =
    `<serv>` +
    locPrestXml +
    `<cServ>${tag('cTribNac', cTribNac)}${tag('cTribMun', cTribMun)}${tag('cNBS', cNbs)}${tag('xDescServ', invoice.service_description)}</cServ>` +
    comExtXml +
    infoComplXml +
    `</serv>`;

  // 4. Valores e Tributos
  const vServ = fmt2(invoice.gross_amount);
  const vDescIncond = Number(invoice.discount_amount) || 0;
  const vDescCond = Number(snap.conditional_discount) || 0;
  const descXml =
    vDescIncond > 0 || vDescCond > 0
      ? `<vDescCondIncond>${vDescIncond > 0 ? tag('vDescIncond', fmt2(vDescIncond)) : ''}${vDescCond > 0 ? tag('vDescCond', fmt2(vDescCond)) : ''}</vDescCondIncond>`
      : '';

  const vDed = Number(invoice.deductions_amount) || 0;
  const dedXml = vDed > 0 ? `<vDedRed>${tag('vDR', fmt2(vDed))}</vDedRed>` : '';

  const tribISSQN = mapIssNature(snap.iss_operation_nature || service?.iss_operation_nature);
  // Sefin Nacional (E0590 / E0591 — planilha EXPORTACAO_EMISSÃO_NFS-e):
  // <cPaisResult> é obrigatório quando tribISSQN = 3 (Exportação) COM prestação no Brasil (<cLocPrestacao>)
  // e PROIBIDO quando a prestação já ocorre no exterior (<cPaisPrestacao>) ou quando tribISSQN != 3.
  const shouldSendResultCountry = tribISSQN === '3' && !isForeignSupply;
  const rawResultCountry = shouldSendResultCountry
    ? String(
        snap.iss_result_country_code ||
          service?.iss_result_country_code ||
          recipient?.foreign_country_code ||
          manualRec?.foreign_country_code ||
          ''
      )
        .trim()
        .toUpperCase()
        .replace(/[^A-Z]/g, '')
        .slice(0, 2)
    : '';
  const cPaisResultXml =
    shouldSendResultCountry && rawResultCountry.length === 2 && rawResultCountry !== 'BR'
      ? tag('cPaisResult', rawResultCountry)
      : '';
  const tpImunidade = tribISSQN === '2' ? tag('tpImunidade', service?.iss_immunity_type || '0') : '';
  const tpRetISSQN = invoice.iss_retained ? '2' : '1';
  const issRateNum = Number(invoice.iss_rate) || 0;
  // MEI (opSimpNac=2) ou Simples Tradicional no DAS (opSimpNac=3 + regApTribSN=1) sem retenção:
  // omitir <pAliq> para evitar rejeição E0625 na Sefin Nacional
  const isIssPaidInDas =
    opSimpNac === '2' ||
    (opSimpNac === '3' && regApTribSN === '1' && !invoice.iss_retained);
  const pAliqXml = !isIssPaidInDas && tribISSQN === '1' && issRateNum > 0 ? tag('pAliq', fmt2(issRateNum)) : '';

  const tribMunXml =
    `<tribMun>` +
    tag('tribISSQN', tribISSQN) +
    cPaisResultXml +
    tpImunidade +
    tag('tpRetISSQN', tpRetISSQN) +
    pAliqXml +
    `</tribMun>`;

  // Tributos Federais (NT 007: somente CST 01, 02 e 03 destacam base/alíquota/valor de PIS/COFINS Apuração Própria;
  // CST 00, 04, 05, 06, 07, 08 e 09 mantêm apuração própria zerada/omitida)
  const split = snap.tax_split_amounts || {};
  const cstPisCofins = String(split.pis_cofins_cst || service?.pis_cofins_cst || '00').trim();
  const tpRetPisCofins = invoice.pis_cofins_csll_type || '0';
  const isOwnPisCofinsTaxable = cstPisCofins === '01' || cstPisCofins === '02' || cstPisCofins === '03';
  const vPisOwn = isOwnPisCofinsTaxable ? Number(split.pis_own_amount ?? split.pis_amount ?? 0) : 0;
  const vCofinsOwn = isOwnPisCofinsTaxable ? Number(split.cofins_own_amount ?? split.cofins_amount ?? 0) : 0;
  const vCsll = Number(split.csll_amount) || 0;
  const vIrrf = Number(invoice.irrf_amount) || 0;
  const vInss = Number(invoice.inss_amount) || 0;

  let pisCofinsXml = '';
  if (cstPisCofins !== '00' || tpRetPisCofins !== '0') {
    pisCofinsXml =
      `<piscofins>` +
      tag('CST', cstPisCofins) +
      (isOwnPisCofinsTaxable && Number(invoice.csrf_base) > 0 ? tag('vBCPisCofins', fmt2(invoice.csrf_base)) : '') +
      (isOwnPisCofinsTaxable && Number(service?.pis_rate) > 0 ? tag('pAliqPis', fmt2(service.pis_rate)) : '') +
      (isOwnPisCofinsTaxable && Number(service?.cofins_rate) > 0 ? tag('pAliqCofins', fmt2(service.cofins_rate)) : '') +
      (isOwnPisCofinsTaxable && vPisOwn > 0 ? tag('vPis', fmt2(vPisOwn)) : '') +
      (isOwnPisCofinsTaxable && vCofinsOwn > 0 ? tag('vCofins', fmt2(vCofinsOwn)) : '') +
      tag('tpRetPisCofins', tpRetPisCofins) +
      `</piscofins>`;
  }

  const hasTribFed = Boolean(pisCofinsXml) || vInss > 0 || vIrrf > 0 || vCsll > 0;
  const tribFedXml = hasTribFed
    ? `<tribFed>` +
      pisCofinsXml +
      (vInss > 0 ? tag('vRetCP', fmt2(vInss)) : '') +
      (vIrrf > 0 ? tag('vRetIRRF', fmt2(vIrrf)) : '') +
      (vCsll > 0 ? tag('vRetCSLL', fmt2(vCsll)) : '') +
      `</tribFed>`
    : '';

  // Totais Aproximados de Tributos (obrigatório na DPS)
  const approxRate = Number(service?.approx_tax_rate) || 0;
  const totTribXml =
    opSimpNac === '3'
      ? `<totTrib>${tag('pTotTribSN', fmt2(approxRate))}</totTrib>`
      : `<totTrib><indTotTrib>0</indTotTrib></totTrib>`;

  const valoresXml =
    `<valores>` +
    `<vServPrest>${tag('vServ', vServ)}</vServPrest>` +
    descXml +
    dedXml +
    `<trib>${tribMunXml}${tribFedXml}${totTribXml}</trib>` +
    `</valores>`;

  // IBS/CBS (NT 009 v1.02: IBSCBS -> indFinal -> cIndOp -> valores -> trib -> CST / cClassTrib)
  // Regra E0859: CSTs com ind_gIBSCBS = 0 (400, 410, 800, 810, 820) NÃO permitem informar <cIndOp>.
  const CST_WITHOUT_INDOP = new Set(['400', '410', '800', '810', '820']);
  const ibsCbs = snap.ibs_cbs;
  let ibsCbsXml = '';
  if (ibsCbs && (ibsCbs.cst || ibsCbs.cclasstrib)) {
    const indFinal = snap.recipient_flags?.use_consumption ? '1' : '0';
    const cstIbs = digitsOnly(ibsCbs.cst);
    const cClassTrib = digitsOnly(ibsCbs.cclasstrib);
    const cstPrefix = (cstIbs || cClassTrib).slice(0, 3);
    const cIndOp = CST_WITHOUT_INDOP.has(cstPrefix) ? '' : digitsOnly(ibsCbs.indop);
    ibsCbsXml =
      `<IBSCBS>` +
      tag('indFinal', indFinal) +
      (cIndOp ? tag('cIndOp', cIndOp) : '') +
      `<valores><trib>` +
      tag('CST', cstIbs) +
      tag('cClassTrib', cClassTrib) +
      `</trib></valores>` +
      `</IBSCBS>`;
  }

  const finNFSe = String(invoice.fin_nfse || service?.fin_nfse || '0');
  const indDest = String(invoice.ind_dest || recipient?.ind_dest || '0');

  // Intermediário do Serviço (<interm> — opcional: prioridade Nota > Tomador > Padrão legado)
  const intermData =
    snap.intermediary ||
    (recipient?.has_intermediary ? recipient?.intermediary_data : null) ||
    (pattern?.has_intermediary ? pattern?.intermediary_data : null);
  const intermXml = intermData ? buildPartyGroupXml('interm', intermData) : '';

  // Destinatário IBS/CBS (<dest> — exigido na NT 009 v1.02 quando indDest = 1)
  const destData = indDest === '1' ? (snap.ibs_cbs_dest || recipient?.ibs_cbs_dest || null) : null;
  if (indDest === '1' && (!destData || !String(destData.legal_name || '').trim())) {
    throw new Error(
      'Quando o Destinatário IBS/CBS difere do Adquirente (indDest = 1), é obrigatório preencher os dados do Destinatário.'
    );
  }
  const destXml = indDest === '1' && destData ? buildPartyGroupXml('dest', destData) : '';

  const xml =
    `<?xml version="1.0" encoding="UTF-8"?>` +
    `<DPS xmlns="http://www.sped.fazenda.gov.br/nfse" versao="1.02">` +
    `<infDPS Id="${dpsId}">` +
    tag('tpAmb', tpAmb) +
    tag('dhEmi', dhEmi) +
    tag('verAplic', 'Contadoor_1.0') +
    tag('serie', dpsSeries) +
    tag('nDPS', String(dpsNumber)) +
    tag('dCompet', dCompet) +
    tag('tpEmit', '1') +
    tag('finNFSe', finNFSe) +
    tag('cLocEmi', emitterIbge) +
    prestXml +
    tomaXml +
    tag('indDest', indDest) +
    destXml +
    intermXml +
    servXml +
    valoresXml +
    ibsCbsXml +
    `</infDPS>` +
    `</DPS>`;

  return { dpsId, xml };
}

export function buildCancelEventXmlV1(params: {
  environment: 'homologacao' | 'producao';
  accessKey: string;
  authorDocument: string;
  cancellationCode: string;
  reason: string;
}): { eventId: string; xml: string } {
  const tpAmb = params.environment === 'producao' ? '1' : '2';
  // Na NT 009 (v1.02) a Chave de Acesso de 50 caracteres pode conter letras (alfanumérica)
  const chNFSe = (params.accessKey || '').trim().toUpperCase().replace(/[^0-9A-Z]/g, '');
  const authorDigits = digitsOnly(params.authorDocument);
  const eventType = '101101';
  // TSIdPedRegEvt (59 chars): PRE + chNFSe(50) + tipoEvento(6) — sem sufixo nPedRegEvento
  const eventId = `PRE${chNFSe}${eventType}`;
  const dhEvento = buildEmissionDateTimeIso(null);

  const xml =
    `<?xml version="1.0" encoding="UTF-8"?>` +
    `<pedRegEvento xmlns="http://www.sped.fazenda.gov.br/nfse" versao="1.02">` +
    `<infPedReg Id="${eventId}">` +
    tag('tpAmb', tpAmb) +
    tag('verAplic', 'Contadoor_1.0') +
    tag('dhEvento', dhEvento) +
    (authorDigits.length === 11 ? tag('CPFAutor', authorDigits) : tag('CNPJAutor', authorDigits)) +
    tag('chNFSe', chNFSe) +
    `<e101101>` +
    tag('xDesc', 'Cancelamento de NFS-e') +
    tag('cMotivo', params.cancellationCode || '1') +
    tag('xMotivo', params.reason.trim()) +
    `</e101101>` +
    `</infPedReg>` +
    `</pedRegEvento>`;

  return { eventId, xml };
}
