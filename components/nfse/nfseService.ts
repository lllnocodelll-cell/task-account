import { supabase } from '../../utils/supabaseClient';
import { Client } from '../../types';
import {
  NfseInvoice,
  NfsePattern,
  NfseRecipient,
  NfseServiceItem,
} from './nfseTypes';
import { normalizeDocumentDigits } from './nfseCalculations';

// Acesso isolado às tabelas nfse_* sem alterar types/database.ts central antes da migration ser aplicada
const db = supabase as any;

export const isMissingNfseTablesError = (error: unknown): boolean => {
  const err = error as { code?: string; message?: string } | null;
  if (!err) return false;
  return (
    err.code === '42P01' ||
    err.code === 'PGRST205' ||
    Boolean(err.message && /nfse_patterns|nfse_invoices|schema cache/i.test(err.message))
  );
};

export const generateUuid = (): string => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
};

export async function fetchNfsePatterns(orgId: string): Promise<NfsePattern[]> {
  const { data: patternsData, error: patternsError } = await db
    .from('nfse_patterns')
    .select('*')
    .eq('org_id', orgId)
    .order('emitter_company_name', { ascending: true });

  if (patternsError) throw patternsError;
  if (!patternsData || patternsData.length === 0) return [];

  const patternIds = patternsData.map((p: any) => p.id);

  const [servicesRes, recipientsRes] = await Promise.all([
    db
      .from('nfse_pattern_services')
      .select('*')
      .eq('org_id', orgId)
      .in('pattern_id', patternIds)
      .order('sort_order', { ascending: true }),
    db
      .from('nfse_pattern_recipients')
      .select('*')
      .eq('org_id', orgId)
      .in('pattern_id', patternIds)
      .order('legal_name', { ascending: true }),
  ]);

  if (servicesRes.error) throw servicesRes.error;
  if (recipientsRes.error) throw recipientsRes.error;

  const servicesByPattern = new Map<string, NfseServiceItem[]>();
  (servicesRes.data || []).forEach((s: any) => {
    const list = servicesByPattern.get(s.pattern_id) || [];
    list.push({
      id: s.id,
      pattern_id: s.pattern_id,
      service_title: s.service_title || '',
      national_code: s.national_code || '',
      municipal_code: s.municipal_code || '',
      nbs_code: s.nbs_code || '',
      default_amount: s.default_amount !== null && s.default_amount !== undefined ? Number(s.default_amount) : null,
      description_template: s.description_template || '',
      ibs_cbs_cst: s.ibs_cbs_cst || '',
      ibs_cbs_cclasstrib: s.ibs_cbs_cclasstrib || '',
      ibs_cbs_indop: s.ibs_cbs_indop || '',
      ibs_rate: Number(s.ibs_rate) || 0,
      cbs_rate: Number(s.cbs_rate) || 0,
      iss_supply_city: s.iss_supply_city || '',
      iss_supply_state: s.iss_supply_state || '',
      iss_supply_ibge: s.iss_supply_ibge || '',
      iss_incidence_city: s.iss_incidence_city || '',
      iss_incidence_state: s.iss_incidence_state || '',
      iss_incidence_ibge: s.iss_incidence_ibge || '',
      iss_operation_nature: s.iss_operation_nature || 'tributavel',
      iss_retained: Boolean(s.iss_retained),
      iss_base_percent: Number(s.iss_base_percent ?? 100),
      iss_deduction_mode: s.iss_deduction_mode || 'valor',
      iss_deduction_value: Number(s.iss_deduction_value) || 0,
      iss_rate: Number(s.iss_rate) || 0,
      approx_tax_rate: Number(s.approx_tax_rate) || 0,
      iss_exigibility_note: s.iss_exigibility_note || '',
      irrf_base_percent: Number(s.irrf_base_percent ?? 100),
      irrf_rate: Number(s.irrf_rate) || 0,
      inss_base_percent: Number(s.inss_base_percent ?? 100),
      inss_deduction_mode: s.inss_deduction_mode || 'valor',
      inss_deduction_value: Number(s.inss_deduction_value) || 0,
      inss_rate: Number(s.inss_rate) || 0,
      csrf_base_percent: Number(s.csrf_base_percent ?? 100),
      csrf_rate: Number(s.csrf_rate) || 0,
      pis_cofins_csll_type: s.pis_cofins_csll_type || '0',
      deduct_federal_from_net: s.deduct_federal_from_net !== false,
      export_mode: s.export_mode || '',
      export_party_link: s.export_party_link || '',
      export_currency_code: s.export_currency_code || '',
      export_foreign_amount:
        s.export_foreign_amount !== null && s.export_foreign_amount !== undefined
          ? Number(s.export_foreign_amount)
          : null,
      export_mec_comex_emitter: s.export_mec_comex_emitter || '00',
      export_mec_comex_recipient: s.export_mec_comex_recipient || '00',
      export_temp_goods_link: s.export_temp_goods_link || '0',
      export_mdic_share: Boolean(s.export_mdic_share),
      is_default: Boolean(s.is_default),
      sort_order: Number(s.sort_order) || 0,
    });
    servicesByPattern.set(s.pattern_id, list);
  });

  const recipientsByPattern = new Map<string, NfseRecipient[]>();
  (recipientsRes.data || []).forEach((r: any) => {
    const list = recipientsByPattern.get(r.pattern_id) || [];
    list.push({
      id: r.id,
      pattern_id: r.pattern_id,
      linked_service_id: r.linked_service_id || null,
      document_type: r.document_type || 'CNPJ',
      document_number: r.document_number || '',
      legal_name: r.legal_name || '',
      email: r.email || '',
      phone: r.phone || '',
      zip_code: r.zip_code || '',
      street: r.street || '',
      street_number: r.street_number || '',
      complement: r.complement || '',
      neighborhood: r.neighborhood || '',
      city: r.city || '',
      state: r.state || '',
      ibge_code: r.ibge_code || '',
      foreign_postal_code: r.foreign_postal_code || '',
      foreign_state_province: r.foreign_state_province || '',
      foreign_country: r.foreign_country || '',
      municipal_registration: r.municipal_registration || '',
      is_service_export: Boolean(r.is_service_export),
      is_governmental: Boolean(r.is_governmental),
      is_use_consumption: Boolean(r.is_use_consumption),
      supply_type: r.supply_type || 'prestacao_servico',
      default_amount: r.default_amount !== null && r.default_amount !== undefined ? Number(r.default_amount) : null,
      default_due_day: r.default_due_day !== null && r.default_due_day !== undefined ? Number(r.default_due_day) : null,
      auto_send_email: Boolean(r.auto_send_email),
    });
    recipientsByPattern.set(r.pattern_id, list);
  });

  return patternsData.map((row: any): NfsePattern => ({
    id: row.id,
    org_id: row.org_id,
    client_id: row.client_id,
    pattern_name: row.pattern_name || 'Padrão NFS-e',
    is_active: Boolean(row.is_active),
    emitter_company_name: row.emitter_company_name || '',
    emitter_cnpj: row.emitter_cnpj || '',
    emitter_city: row.emitter_city || '',
    emitter_state: row.emitter_state || '',
    emitter_ibge_code: row.emitter_ibge_code || '',
    emitter_municipal_registration: row.emitter_municipal_registration || '',
    emitter_tax_regime: row.emitter_tax_regime || '',
    simples_optant: row.simples_optant || 'nao_optante',
    simples_apuration_regime: row.simples_apuration_regime || 'sn',
    special_tax_regime: row.special_tax_regime || '0',
    dps_series: row.dps_series || '1',
    dps_next_number: Number(row.dps_next_number) || 1,
    environment: row.environment || 'homologacao',
    credential_mode: row.credential_mode || 'contador_procuracao',
    cert_subject: row.cert_subject || '',
    cert_cnpj: row.cert_cnpj || '',
    cert_valid_until: row.cert_valid_until || '',
    procuracao_valid_until: row.procuracao_valid_until || '',
    portal_username: row.portal_username || '',
    has_secret_configured: Boolean(row.has_secret_configured),
    credential_verified: Boolean(row.credential_verified),
    services: servicesByPattern.get(row.id) || [],
    recipients: recipientsByPattern.get(row.id) || [],
    created_at: row.created_at,
    updated_at: row.updated_at,
  }));
}

export async function saveNfsePattern(params: {
  pattern: NfsePattern;
  officialClient: Client;
  userId: string;
}): Promise<NfsePattern> {
  const { pattern, officialClient, userId } = params;

  const clientDigits = normalizeDocumentDigits(officialClient.document);
  const patternDigits = normalizeDocumentDigits(pattern.emitter_cnpj);

  if (!clientDigits) {
    throw new Error('O Prestador selecionado não possui CPF/CNPJ preenchido no módulo de Cadastros.');
  }

  if (clientDigits !== patternDigits) {
    throw new Error('Bloqueio de segurança: o CNPJ/CPF do padrão diverge do cadastro oficial do Prestador.');
  }

  if (pattern.credential_mode === 'certificado_cliente' && pattern.cert_cnpj) {
    const certDigits = normalizeDocumentDigits(pattern.cert_cnpj);
    if (certDigits && certDigits !== clientDigits) {
      throw new Error('Bloqueio de segurança: o CNPJ do certificado A1 não pertence a este Prestador.');
    }
  }

  const patternId = pattern.id || generateUuid();

  const headerPayload = {
    id: patternId,
    org_id: pattern.org_id,
    client_id: officialClient.id,
    pattern_name: pattern.pattern_name.trim() || `Padrão ${officialClient.tradeName || officialClient.companyName}`,
    is_active: pattern.is_active,
    emitter_company_name: officialClient.companyName,
    emitter_cnpj: clientDigits,
    emitter_city: pattern.emitter_city.trim() || officialClient.city || null,
    emitter_state: pattern.emitter_state.trim().toUpperCase() || officialClient.state || null,
    emitter_ibge_code: pattern.emitter_ibge_code.trim() || null,
    emitter_municipal_registration: pattern.emitter_municipal_registration.trim() || null,
    emitter_tax_regime: pattern.emitter_tax_regime || officialClient.tax_regime || null,
    simples_optant: pattern.simples_optant,
    simples_apuration_regime: pattern.simples_apuration_regime,
    special_tax_regime: pattern.special_tax_regime || '0',
    dps_series: pattern.dps_series.trim() || '1',
    dps_next_number: Math.max(1, Number(pattern.dps_next_number) || 1),
    environment: pattern.environment,
    credential_mode: pattern.credential_mode,
    cert_subject: pattern.cert_subject || null,
    cert_cnpj: pattern.cert_cnpj ? normalizeDocumentDigits(pattern.cert_cnpj) : null,
    cert_valid_until: pattern.cert_valid_until || null,
    procuracao_valid_until: pattern.procuracao_valid_until || null,
    portal_username: pattern.portal_username.trim() || null,
    has_secret_configured: pattern.has_secret_configured,
    credential_verified: pattern.credential_verified,
    created_by: userId,
    updated_at: new Date().toISOString(),
  };

  const { error: upsertPatternError } = await db
    .from('nfse_patterns')
    .upsert(headerPayload, { onConflict: 'id' });

  if (upsertPatternError) throw upsertPatternError;

  // Sincronizar Serviços (1 ou +) com suas regras próprias de ISSQN, Retenção Federal e IBS/CBS
  const validServices = pattern.services.map((svc, idx) => ({
    id: svc.id || generateUuid(),
    org_id: pattern.org_id,
    pattern_id: patternId,
    service_title: svc.service_title.trim() || `Serviço ${idx + 1}`,
    national_code: svc.national_code.trim(),
    municipal_code: svc.municipal_code.trim() || null,
    nbs_code: svc.nbs_code.trim() || null,
    default_amount: svc.default_amount !== null && svc.default_amount !== undefined ? Number(svc.default_amount) : null,
    description_template: svc.description_template || '',
    ibs_cbs_cst: svc.ibs_cbs_cst.trim() || null,
    ibs_cbs_cclasstrib: svc.ibs_cbs_cclasstrib.trim() || null,
    ibs_cbs_indop: svc.ibs_cbs_indop.trim() || null,
    ibs_rate: Number(svc.ibs_rate) || 0,
    cbs_rate: Number(svc.cbs_rate) || 0,
    iss_supply_city: svc.iss_supply_city.trim() || null,
    iss_supply_state: svc.iss_supply_state.trim().toUpperCase() || null,
    iss_supply_ibge: svc.iss_supply_ibge.trim() || null,
    iss_incidence_city: svc.iss_incidence_city.trim() || null,
    iss_incidence_state: svc.iss_incidence_state.trim().toUpperCase() || null,
    iss_incidence_ibge: svc.iss_incidence_ibge.trim() || null,
    iss_operation_nature: svc.iss_operation_nature || 'tributavel',
    iss_retained: Boolean(svc.iss_retained),
    iss_base_percent: Number(svc.iss_base_percent) || 100,
    iss_deduction_mode: svc.iss_deduction_mode || 'valor',
    iss_deduction_value: Number(svc.iss_deduction_value) || 0,
    iss_rate: Number(svc.iss_rate) || 0,
    approx_tax_rate: Number(svc.approx_tax_rate) || 0,
    iss_exigibility_note: svc.iss_exigibility_note.trim() || null,
    irrf_base_percent: 100,
    irrf_rate: Number(svc.irrf_rate) || 0,
    inss_base_percent: Number(svc.inss_base_percent ?? 100),
    inss_deduction_mode: svc.inss_deduction_mode || 'valor',
    inss_deduction_value: Number(svc.inss_deduction_value) || 0,
    inss_rate: Number(svc.inss_rate) || 0,
    csrf_base_percent: 100,
    csrf_rate: Number(svc.csrf_rate) || 0,
    pis_cofins_csll_type: svc.pis_cofins_csll_type || '0',
    deduct_federal_from_net: svc.deduct_federal_from_net !== false,
    export_mode: svc.export_mode?.trim() || null,
    export_party_link: svc.export_party_link?.trim() || null,
    export_currency_code: svc.export_currency_code?.trim() || null,
    export_foreign_amount:
      svc.export_foreign_amount !== null && svc.export_foreign_amount !== undefined
        ? Number(svc.export_foreign_amount)
        : null,
    export_mec_comex_emitter: svc.export_mec_comex_emitter || '00',
    export_mec_comex_recipient: svc.export_mec_comex_recipient || '00',
    export_temp_goods_link: svc.export_temp_goods_link || '0',
    export_mdic_share: Boolean(svc.export_mdic_share),
    is_default: idx === 0 ? true : Boolean(svc.is_default),
    sort_order: idx,
    updated_at: new Date().toISOString(),
  }));

  const keptServiceIds = validServices.map((s) => s.id);
  const { data: existingServices } = await db
    .from('nfse_pattern_services')
    .select('id')
    .eq('pattern_id', patternId);

  const serviceIdsToDelete = (existingServices || [])
    .map((s: any) => s.id)
    .filter((id: string) => !keptServiceIds.includes(id));

  if (serviceIdsToDelete.length > 0) {
    const { error: delSvcErr } = await db
      .from('nfse_pattern_services')
      .delete()
      .in('id', serviceIdsToDelete);
    if (delSvcErr) throw delSvcErr;
  }

  if (validServices.length > 0) {
    const { error: upsertSvcErr } = await db
      .from('nfse_pattern_services')
      .upsert(validServices, { onConflict: 'id' });
    if (upsertSvcErr) throw upsertSvcErr;
  }

  // Sincronizar Tomadores (1 ou +) vinculados ao serviço desejado
  const validServiceIdSet = new Set(keptServiceIds);
  const validRecipients = pattern.recipients.map((rec) => ({
    id: rec.id || generateUuid(),
    org_id: pattern.org_id,
    pattern_id: patternId,
    linked_service_id: rec.linked_service_id && validServiceIdSet.has(rec.linked_service_id)
      ? rec.linked_service_id
      : null,
    document_type: rec.document_type || 'CNPJ',
    document_number: rec.document_type === 'NIF'
      ? rec.document_number.trim()
      : normalizeDocumentDigits(rec.document_number),
    legal_name: rec.legal_name.trim(),
    email: rec.email.trim() || null,
    phone: rec.phone.trim() || null,
    zip_code: normalizeDocumentDigits(rec.zip_code) || null,
    street: rec.street.trim() || null,
    street_number: rec.street_number.trim() || null,
    complement: rec.complement.trim() || null,
    neighborhood: rec.neighborhood.trim() || null,
    city: rec.city.trim() || null,
    state: rec.state.trim().toUpperCase() || null,
    ibge_code: rec.ibge_code.trim() || null,
    foreign_postal_code: rec.foreign_postal_code.trim() || null,
    foreign_state_province: rec.foreign_state_province.trim() || null,
    foreign_country: rec.foreign_country.trim() || null,
    municipal_registration: rec.municipal_registration.trim() || null,
    is_service_export: Boolean(rec.is_service_export),
    is_governmental: Boolean(rec.is_governmental),
    is_use_consumption: Boolean(rec.is_use_consumption),
    supply_type: rec.supply_type || 'prestacao_servico',
    default_amount: rec.default_amount !== null && rec.default_amount !== undefined ? Number(rec.default_amount) : null,
    default_due_day: rec.default_due_day ? Number(rec.default_due_day) : null,
    auto_send_email: Boolean(rec.auto_send_email),
    updated_at: new Date().toISOString(),
  }));

  const keptRecipientIds = validRecipients.map((r) => r.id);
  const { data: existingRecipients } = await db
    .from('nfse_pattern_recipients')
    .select('id')
    .eq('pattern_id', patternId);

  const recipientIdsToDelete = (existingRecipients || [])
    .map((r: any) => r.id)
    .filter((id: string) => !keptRecipientIds.includes(id));

  if (recipientIdsToDelete.length > 0) {
    const { error: delRecErr } = await db
      .from('nfse_pattern_recipients')
      .delete()
      .in('id', recipientIdsToDelete);
    if (delRecErr) throw delRecErr;
  }

  if (validRecipients.length > 0) {
    const { error: upsertRecErr } = await db
      .from('nfse_pattern_recipients')
      .upsert(validRecipients, { onConflict: 'id' });
    if (upsertRecErr) throw upsertRecErr;
  }

  const allPatterns = await fetchNfsePatterns(pattern.org_id);
  const saved = allPatterns.find((p) => p.id === patternId);
  if (!saved) throw new Error('Padrão salvo, mas não foi possível recarregar os dados.');
  return saved;
}

export async function deleteNfsePattern(orgId: string, patternId: string): Promise<void> {
  const { error } = await db
    .from('nfse_patterns')
    .delete()
    .eq('id', patternId)
    .eq('org_id', orgId);

  if (error) throw error;
}

export async function fetchNfseInvoices(orgId: string): Promise<NfseInvoice[]> {
  const { data, error } = await db
    .from('nfse_invoices')
    .select('*')
    .eq('org_id', orgId)
    .order('created_at', { ascending: false })
    .limit(250);

  if (error) throw error;

  return (data || []).map((row: any): NfseInvoice => ({
    id: row.id,
    org_id: row.org_id,
    pattern_id: row.pattern_id,
    client_id: row.client_id,
    service_id: row.service_id || null,
    recipient_id: row.recipient_id || null,
    emitter_cnpj: row.emitter_cnpj,
    emitter_name: row.emitter_name,
    recipient_document: row.recipient_document,
    recipient_name: row.recipient_name,
    service_title: row.service_title || '',
    national_code: row.national_code || '',
    municipal_code: row.municipal_code || '',
    nbs_code: row.nbs_code || '',
    dps_series: row.dps_series || '1',
    dps_number: row.dps_number ?? null,
    nfse_number: row.nfse_number || null,
    access_key: row.access_key || null,
    environment: row.environment || 'homologacao',
    status: row.status || 'rascunho',
    competence: row.competence,
    issue_date: row.issue_date,
    due_date: row.due_date || null,
    service_description: row.service_description,
    gross_amount: Number(row.gross_amount) || 0,
    deductions_amount: Number(row.deductions_amount) || 0,
    discount_amount: Number(row.discount_amount) || 0,
    iss_base: Number(row.iss_base) || 0,
    iss_rate: Number(row.iss_rate) || 0,
    iss_amount: Number(row.iss_amount) || 0,
    iss_retained: Boolean(row.iss_retained),
    approx_tax_amount: Number(row.approx_tax_amount) || 0,
    irrf_amount: Number(row.irrf_amount) || 0,
    inss_amount: Number(row.inss_amount) || 0,
    csrf_amount: Number(row.csrf_amount) || 0,
    pis_cofins_csll_type: row.pis_cofins_csll_type || '0',
    net_amount: Number(row.net_amount) || 0,
    payload_snapshot: row.payload_snapshot || {},
    error_message: row.error_message || null,
    cancellation_reason: row.cancellation_reason || null,
    cancelled_at: row.cancelled_at || null,
    created_at: row.created_at,
  }));
}

type NfseInvoiceWriteInput = Omit<
  NfseInvoice,
  'id' | 'created_at' | 'org_id' | 'pattern_id' | 'client_id' | 'emitter_cnpj' | 'emitter_name'
>;

function buildInvoiceWritePayload(params: {
  orgId: string;
  pattern: NfsePattern;
  officialClient: Client;
  invoice: NfseInvoiceWriteInput;
}) {
  const { orgId, pattern, officialClient, invoice } = params;

  const clientDigits = normalizeDocumentDigits(officialClient.document);
  const patternDigits = normalizeDocumentDigits(pattern.emitter_cnpj);

  if (!clientDigits || clientDigits !== patternDigits || pattern.client_id !== officialClient.id) {
    throw new Error('Bloqueio de segurança: Prestador selecionado não confere com o Padrão NFS-e.');
  }

  if (invoice.recipient_id && !pattern.recipients.some((r) => r.id === invoice.recipient_id)) {
    throw new Error('Bloqueio de segurança: o Tomador selecionado não pertence a este Prestador.');
  }

  const nextDps = Math.max(1, Number(pattern.dps_next_number) || 1);
  const isSimulatedIssued = invoice.status === 'autorizada';

  return {
    nextDps,
    payload: {
      org_id: orgId,
      pattern_id: pattern.id,
      client_id: officialClient.id,
      service_id: invoice.service_id,
      recipient_id: invoice.recipient_id,
      emitter_cnpj: clientDigits,
      emitter_name: officialClient.companyName,
      recipient_document: invoice.recipient_document,
      recipient_name: invoice.recipient_name,
      service_title: invoice.service_title,
      national_code: invoice.national_code,
      municipal_code: invoice.municipal_code,
      nbs_code: invoice.nbs_code,
      dps_series: pattern.dps_series || '1',
      dps_number: nextDps,
      nfse_number: isSimulatedIssued ? String(nextDps).padStart(6, '0') : null,
      access_key: invoice.access_key,
      environment: pattern.environment,
      status: invoice.status,
      competence: invoice.competence,
      issue_date: invoice.issue_date,
      due_date: invoice.due_date || null,
      service_description: invoice.service_description,
      gross_amount: invoice.gross_amount,
      deductions_amount: invoice.deductions_amount,
      discount_amount: invoice.discount_amount,
      iss_base: invoice.iss_base,
      iss_rate: invoice.iss_rate,
      iss_amount: invoice.iss_amount,
      iss_retained: invoice.iss_retained,
      approx_tax_amount: invoice.approx_tax_amount,
      irrf_amount: invoice.irrf_amount,
      inss_amount: invoice.inss_amount,
      csrf_amount: invoice.csrf_amount,
      pis_cofins_csll_type: invoice.pis_cofins_csll_type,
      net_amount: invoice.net_amount,
      payload_snapshot: invoice.payload_snapshot,
      error_message: invoice.error_message,
    },
  };
}

export async function createNfseInvoiceRecord(params: {
  orgId: string;
  userId: string;
  pattern: NfsePattern;
  officialClient: Client;
  invoice: NfseInvoiceWriteInput;
}): Promise<NfseInvoice> {
  const { nextDps, payload } = buildInvoiceWritePayload(params);

  const { data, error } = await db
    .from('nfse_invoices')
    .insert({ ...payload, created_by: params.userId })
    .select('*')
    .single();

  if (error) throw error;

  // Avança contador de DPS quando a nota deixa o status de rascunho
  if (params.invoice.status !== 'rascunho') {
    await db
      .from('nfse_patterns')
      .update({ dps_next_number: nextDps + 1, updated_at: new Date().toISOString() })
      .eq('id', params.pattern.id)
      .eq('org_id', params.orgId);
  }

  return data as NfseInvoice;
}

export async function updateNfseInvoiceDraft(params: {
  orgId: string;
  invoiceId: string;
  pattern: NfsePattern;
  officialClient: Client;
  invoice: NfseInvoiceWriteInput;
}): Promise<NfseInvoice> {
  const { nextDps, payload } = buildInvoiceWritePayload(params);

  const { data, error } = await db
    .from('nfse_invoices')
    .update({ ...payload, updated_at: new Date().toISOString() })
    .eq('id', params.invoiceId)
    .eq('org_id', params.orgId)
    .eq('status', 'rascunho')
    .select('*')
    .single();

  if (error) throw error;
  if (!data) {
    throw new Error('Rascunho não encontrado ou não pode mais ser editado.');
  }

  if (params.invoice.status !== 'rascunho') {
    await db
      .from('nfse_patterns')
      .update({ dps_next_number: nextDps + 1, updated_at: new Date().toISOString() })
      .eq('id', params.pattern.id)
      .eq('org_id', params.orgId);
  }

  return data as NfseInvoice;
}

export async function deleteNfseInvoiceDraft(params: {
  orgId: string;
  invoiceId: string;
}): Promise<void> {
  const { error } = await db
    .from('nfse_invoices')
    .delete()
    .eq('id', params.invoiceId)
    .eq('org_id', params.orgId)
    .eq('status', 'rascunho');

  if (error) throw error;
}

export async function cancelNfseInvoiceRecord(params: {
  orgId: string;
  invoiceId: string;
  reason: string;
}): Promise<void> {
  const { error } = await db
    .from('nfse_invoices')
    .update({
      status: 'cancelada',
      cancellation_reason: params.reason.trim(),
      cancelled_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', params.invoiceId)
    .eq('org_id', params.orgId);

  if (error) throw error;
}
