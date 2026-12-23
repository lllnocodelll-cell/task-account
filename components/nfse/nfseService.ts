import { supabase } from '../../utils/supabaseClient';
import { toTitleCase } from '../../utils/stringUtils';
import { Client } from '../../types';
import {
  NfseCertificateRecord,
  NfseInvoice,
  NfsePattern,
  NfseRecipient,
  NfseServiceItem,
  normalizeNfsePartyInfo,
  normalizeRecipientLinkedServices,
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

export interface CepAddressLookupResult {
  zipCode: string;
  street: string;
  complement: string;
  neighborhood: string;
  city: string;
  state: string;
  ibge: string;
}

/**
 * Consulta gratuita de endereço por CEP via ViaCEP (com fallback automático BrasilAPI).
 * Retorna logradouro, bairro, cidade, UF e código IBGE de 7 dígitos (exigido pela Sefin Nacional).
 */
export async function lookupAddressByCep(rawCep: string): Promise<CepAddressLookupResult> {
  const digits = normalizeDocumentDigits(rawCep);
  if (digits.length !== 8) {
    throw new Error('Informe um CEP válido com 8 dígitos.');
  }

  // 1. Tentativa principal: ViaCEP (gratuito, retorna código IBGE de 7 dígitos)
  try {
    const res = await fetch(`https://viacep.com.br/ws/${digits}/json/`);
    if (res.ok) {
      const data = await res.json();
      if (data?.erro) {
        throw new Error('CEP não encontrado na base dos Correios.');
      }
      if (data?.localidade || data?.uf) {
        return {
          zipCode: digits,
          street: toTitleCase(String(data.logradouro || '').trim()),
          complement: toTitleCase(String(data.complemento || '').trim()),
          neighborhood: toTitleCase(String(data.bairro || '').trim()),
          city: toTitleCase(String(data.localidade || '').trim()),
          state: String(data.uf || '').trim().toUpperCase(),
          ibge: String(data.ibge || '').replace(/\D/g, '').slice(0, 7),
        };
      }
    }
  } catch (err: any) {
    if (err?.message?.includes('não encontrado')) {
      throw err;
    }
    // segue para fallback BrasilAPI
  }

  // 2. Fallback gratuito: BrasilAPI v2
  const fallbackRes = await fetch(`https://brasilapi.com.br/api/cep/v2/${digits}`);
  if (!fallbackRes.ok) {
    throw new Error('CEP não encontrado ou serviço temporariamente indisponível.');
  }
  const fb = await fallbackRes.json();
  return {
    zipCode: digits,
    street: toTitleCase(String(fb.street || '').trim()),
    complement: '',
    neighborhood: toTitleCase(String(fb.neighborhood || '').trim()),
    city: toTitleCase(String(fb.city || '').trim()),
    state: String(fb.state || '').trim().toUpperCase(),
    ibge: '',
  };
}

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
      fin_nfse: s.fin_nfse || '0',
      default_amount: s.default_amount !== null && s.default_amount !== undefined ? Number(s.default_amount) : null,
      description_template: s.description_template || '',
      ibs_cbs_cst: s.ibs_cbs_cst || '',
      ibs_cbs_cclasstrib: s.ibs_cbs_cclasstrib || '',
      ibs_cbs_indop: s.ibs_cbs_indop || '',
      ibs_rate: Number(s.ibs_rate) || 0,
      ibs_uf_rate: Number(s.ibs_uf_rate) || 0,
      ibs_mun_rate: Number(s.ibs_mun_rate) || 0,
      ibs_uf_reduction_percent: Number(s.ibs_uf_reduction_percent) || 0,
      ibs_mun_reduction_percent: Number(s.ibs_mun_reduction_percent) || 0,
      cbs_rate: Number(s.cbs_rate) || 0,
      cbs_reduction_percent: Number(s.cbs_reduction_percent) || 0,
      ibs_cbs_deduction_value: Number(s.ibs_cbs_deduction_value) || 0,
      iss_supply_country_code: s.iss_supply_country_code || 'BR',
      iss_result_country_code: s.iss_result_country_code || '',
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
      iss_immunity_type: s.iss_immunity_type || '',
      additional_info: s.additional_info || '',
      irrf_base_percent: Number(s.irrf_base_percent ?? 100),
      irrf_rate: Number(s.irrf_rate) || 0,
      inss_base_percent: Number(s.inss_base_percent ?? 100),
      inss_deduction_mode: s.inss_deduction_mode || 'valor',
      inss_deduction_value: Number(s.inss_deduction_value) || 0,
      inss_rate: Number(s.inss_rate) || 0,
      csrf_base_percent: Number(s.csrf_base_percent ?? 100),
      csrf_rate: Number(s.csrf_rate) || 0,
      pis_cofins_cst: s.pis_cofins_cst || '00',
      pis_rate: Number(s.pis_rate) || 0,
      cofins_rate: Number(s.cofins_rate) || 0,
      csll_rate: Number(s.csll_rate) || 0,
      pis_cofins_csll_type: s.pis_cofins_csll_type || '0',
      deduct_federal_from_net: s.deduct_federal_from_net !== false,
      retain_federal_for_pf: Boolean(s.retain_federal_for_pf),
      retain_irrf_below_10: Boolean(s.retain_irrf_below_10),
      retain_csrf_below_10: Boolean(s.retain_csrf_below_10),
      export_mode: s.export_mode || '',
      export_party_link: s.export_party_link || '',
      export_currency_code: s.export_currency_code || '',
      export_foreign_amount:
        s.export_foreign_amount !== null && s.export_foreign_amount !== undefined
          ? Number(s.export_foreign_amount)
          : null,
      export_mec_comex_emitter:
        !s.export_mec_comex_emitter || s.export_mec_comex_emitter === '00' || s.export_mec_comex_emitter === '0'
          ? '01'
          : s.export_mec_comex_emitter,
      export_mec_comex_recipient:
        !s.export_mec_comex_recipient || s.export_mec_comex_recipient === '00' || s.export_mec_comex_recipient === '0'
          ? '01'
          : s.export_mec_comex_recipient,
      export_temp_goods_link:
        !s.export_temp_goods_link || s.export_temp_goods_link === '0'
          ? '1'
          : s.export_temp_goods_link,
      export_mdic_share: Boolean(s.export_mdic_share),
      is_default: Boolean(s.is_default),
      sort_order: Number(s.sort_order) || 0,
    });
    servicesByPattern.set(s.pattern_id, list);
  });

  const recipientsByPattern = new Map<string, NfseRecipient[]>();
  (recipientsRes.data || []).forEach((r: any) => {
    const list = recipientsByPattern.get(r.pattern_id) || [];
    const normalizedLinked = normalizeRecipientLinkedServices(
      r.linked_services,
      r.linked_service_id || null,
      r.default_amount !== null && r.default_amount !== undefined ? Number(r.default_amount) : null,
      r.default_due_day !== null && r.default_due_day !== undefined ? Number(r.default_due_day) : null
    );
    const primaryLink = normalizedLinked.find((x) => x.is_primary) || normalizedLinked[0] || null;
    list.push({
      id: r.id,
      pattern_id: r.pattern_id,
      linked_service_id: primaryLink?.service_id || r.linked_service_id || null,
      linked_services: normalizedLinked,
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
      foreign_country_code: r.foreign_country_code || '',
      no_nif_reason: r.no_nif_reason || '',
      municipal_registration: r.municipal_registration || '',
      is_service_export: Boolean(r.is_service_export),
      is_governmental: Boolean(r.is_governmental),
      is_use_consumption: Boolean(r.is_use_consumption),
      supply_type: r.supply_type || 'prestacao_servico',
      ind_dest: r.ind_dest || '0',
      ibs_cbs_dest: normalizeNfsePartyInfo(r.ibs_cbs_dest),
      has_intermediary: Boolean(r.has_intermediary),
      intermediary_data: normalizeNfsePartyInfo(r.intermediary_data),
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
    simples_apuration_regime:
      row.simples_apuration_regime === '2' || row.simples_apuration_regime === '3'
        ? row.simples_apuration_regime
        : row.simples_apuration_regime === 'normal'
          ? '3'
          : '1',
    special_tax_regime: row.special_tax_regime || '0',
    dps_series: row.dps_series || '1',
    dps_next_number: Number(row.dps_next_number) || 1,
    contracted_monthly_qty:
      row.contracted_monthly_qty !== null && row.contracted_monthly_qty !== undefined && Number(row.contracted_monthly_qty) > 0
        ? Math.floor(Number(row.contracted_monthly_qty))
        : null,
    environment: row.environment || 'homologacao',
    transmission_provider: row.transmission_provider === 'integrador' ? 'integrador' : 'sefin_nacional',
    has_intermediary: Boolean(row.has_intermediary),
    intermediary_data: normalizeNfsePartyInfo(row.intermediary_data),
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
    contracted_monthly_qty:
      pattern.contracted_monthly_qty !== null &&
      pattern.contracted_monthly_qty !== undefined &&
      Number(pattern.contracted_monthly_qty) > 0
        ? Math.floor(Number(pattern.contracted_monthly_qty))
        : null,
    environment: pattern.environment,
    transmission_provider: pattern.transmission_provider || 'sefin_nacional',
    has_intermediary: Boolean(pattern.has_intermediary),
    intermediary_data: pattern.has_intermediary && pattern.intermediary_data ? pattern.intermediary_data : null,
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
    fin_nfse: svc.fin_nfse || '0',
    default_amount: svc.default_amount !== null && svc.default_amount !== undefined ? Number(svc.default_amount) : null,
    description_template: svc.description_template || '',
    ibs_cbs_cst: svc.ibs_cbs_cst.trim() || null,
    ibs_cbs_cclasstrib: svc.ibs_cbs_cclasstrib.trim() || null,
    ibs_cbs_indop: svc.ibs_cbs_indop.trim() || null,
    ibs_rate: Number(((Number(svc.ibs_uf_rate) || 0) + (Number(svc.ibs_mun_rate) || 0)).toFixed(4)) || Number(svc.ibs_rate) || 0,
    ibs_uf_rate: Number(svc.ibs_uf_rate) || 0,
    ibs_mun_rate: Number(svc.ibs_mun_rate) || 0,
    ibs_uf_reduction_percent: Number(svc.ibs_uf_reduction_percent) || 0,
    ibs_mun_reduction_percent: Number(svc.ibs_mun_reduction_percent) || 0,
    cbs_rate: Number(svc.cbs_rate) || 0,
    cbs_reduction_percent: Number(svc.cbs_reduction_percent) || 0,
    ibs_cbs_deduction_value: Number(svc.ibs_cbs_deduction_value) || 0,
    iss_supply_country_code: (svc.iss_supply_country_code || 'BR').trim().toUpperCase().slice(0, 2) || 'BR',
    iss_result_country_code:
      svc.iss_operation_nature === 'exportacao' &&
      ((svc.iss_supply_country_code || 'BR').trim().toUpperCase() === 'BR') &&
      svc.iss_result_country_code
        ? svc.iss_result_country_code.trim().toUpperCase().slice(0, 2)
        : null,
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
    iss_immunity_type: svc.iss_immunity_type?.trim() || null,
    additional_info: svc.additional_info?.trim() || null,
    irrf_base_percent: 100,
    irrf_rate: Number(svc.irrf_rate) || 0,
    inss_base_percent: Number(svc.inss_base_percent ?? 100),
    inss_deduction_mode: svc.inss_deduction_mode || 'valor',
    inss_deduction_value: Number(svc.inss_deduction_value) || 0,
    inss_rate: Number(svc.inss_rate) || 0,
    csrf_base_percent: 100,
    csrf_rate: Number(svc.csrf_rate) || 0,
    pis_cofins_cst: svc.pis_cofins_cst || '00',
    pis_rate: Number(svc.pis_rate) || 0,
    cofins_rate: Number(svc.cofins_rate) || 0,
    csll_rate: Number(svc.csll_rate) || 0,
    pis_cofins_csll_type: svc.pis_cofins_csll_type || '0',
    deduct_federal_from_net: svc.deduct_federal_from_net !== false,
    retain_federal_for_pf: Boolean(svc.retain_federal_for_pf),
    retain_irrf_below_10: Boolean(svc.retain_irrf_below_10),
    retain_csrf_below_10: Boolean(svc.retain_csrf_below_10),
    export_mode: svc.export_mode?.trim() || null,
    export_party_link: svc.export_party_link?.trim() || null,
    export_currency_code: svc.export_currency_code?.trim() || null,
    export_foreign_amount:
      svc.export_foreign_amount !== null && svc.export_foreign_amount !== undefined
        ? Number(svc.export_foreign_amount)
        : null,
    export_mec_comex_emitter:
      !svc.export_mec_comex_emitter || svc.export_mec_comex_emitter === '00' || svc.export_mec_comex_emitter === '0'
        ? '01'
        : svc.export_mec_comex_emitter,
    export_mec_comex_recipient:
      !svc.export_mec_comex_recipient || svc.export_mec_comex_recipient === '00' || svc.export_mec_comex_recipient === '0'
        ? '01'
        : svc.export_mec_comex_recipient,
    export_temp_goods_link:
      !svc.export_temp_goods_link || svc.export_temp_goods_link === '0'
        ? '1'
        : svc.export_temp_goods_link,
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

  // Sincronizar Tomadores (1 ou +) vinculados a 1 ou mais serviços desejados
  const validServiceIdSet = new Set(keptServiceIds);
  const validRecipients = pattern.recipients.map((rec) => {
    const cleanedLinked = normalizeRecipientLinkedServices(
      rec.linked_services,
      rec.linked_service_id,
      rec.default_amount,
      rec.default_due_day
    ).filter((item) => validServiceIdSet.has(item.service_id));
    if (cleanedLinked.length > 0 && !cleanedLinked.some((x) => x.is_primary)) {
      cleanedLinked[0].is_primary = true;
    }
    const primaryLink = cleanedLinked.find((x) => x.is_primary) || cleanedLinked[0] || null;

    return {
      id: rec.id || generateUuid(),
      org_id: pattern.org_id,
      pattern_id: patternId,
      linked_service_id: primaryLink ? primaryLink.service_id : null,
      linked_services: cleanedLinked,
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
      foreign_country_code: rec.foreign_country_code?.trim().toUpperCase().slice(0, 2) || null,
      no_nif_reason: rec.no_nif_reason?.trim() || null,
      municipal_registration: rec.municipal_registration.trim() || null,
      is_service_export: Boolean(rec.is_service_export),
      is_governmental: Boolean(rec.is_governmental),
      is_use_consumption: Boolean(rec.is_use_consumption),
      supply_type: rec.supply_type || 'prestacao_servico',
      ind_dest: rec.ind_dest || '0',
      ibs_cbs_dest: rec.ind_dest === '1' && rec.ibs_cbs_dest ? rec.ibs_cbs_dest : null,
      has_intermediary: Boolean(rec.has_intermediary),
      intermediary_data: rec.has_intermediary && rec.intermediary_data ? rec.intermediary_data : null,
      default_amount: primaryLink
        ? primaryLink.default_amount
        : rec.default_amount !== null && rec.default_amount !== undefined
          ? Number(rec.default_amount)
          : null,
      default_due_day: primaryLink
        ? primaryLink.default_due_day
        : rec.default_due_day
          ? Number(rec.default_due_day)
          : null,
      auto_send_email: Boolean(rec.auto_send_email),
      updated_at: new Date().toISOString(),
    };
  });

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
    dps_id: row.dps_id || null,
    fin_nfse: row.fin_nfse || '0',
    ind_dest: row.ind_dest || '0',
    nfse_number: row.nfse_number || null,
    access_key: row.access_key || null,
    environment: row.environment || 'homologacao',
    transmission_provider: row.transmission_provider === 'integrador' ? 'integrador' : 'sefin_nacional',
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
    irrf_base: Number(row.irrf_base) || 0,
    irrf_amount: Number(row.irrf_amount) || 0,
    inss_base: Number(row.inss_base) || 0,
    inss_amount: Number(row.inss_amount) || 0,
    csrf_base: Number(row.csrf_base) || 0,
    csrf_amount: Number(row.csrf_amount) || 0,
    ibs_cbs_base: Number(row.ibs_cbs_base) || 0,
    ibs_cbs_deduction_amount: Number(row.ibs_cbs_deduction_amount) || 0,
    ibs_uf_amount: Number(row.ibs_uf_amount) || 0,
    ibs_mun_amount: Number(row.ibs_mun_amount) || 0,
    ibs_total_amount: Number(row.ibs_total_amount) || 0,
    cbs_amount: Number(row.cbs_amount) || 0,
    ibs_cbs_total_amount: Number(row.ibs_cbs_total_amount) || 0,
    pis_cofins_csll_type: row.pis_cofins_csll_type || '0',
    net_amount: Number(row.net_amount) || 0,
    payload_snapshot: row.payload_snapshot || {},
    error_message: row.error_message || null,
    protocol_number: row.protocol_number || null,
    authorized_at: row.authorized_at || null,
    xml_dps_path: row.xml_dps_path || null,
    xml_nfse_path: row.xml_nfse_path || null,
    danfse_pdf_path: row.danfse_pdf_path || null,
    cancellation_code: row.cancellation_code || null,
    cancellation_reason: row.cancellation_reason || null,
    cancellation_protocol: row.cancellation_protocol || null,
    cancellation_xml_path: row.cancellation_xml_path || null,
    cancelled_at: row.cancelled_at || null,
    sefin_response_raw: row.sefin_response_raw || null,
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
      dps_id: invoice.dps_id || null,
      fin_nfse: invoice.fin_nfse || '0',
      ind_dest: invoice.ind_dest || '0',
      nfse_number: isSimulatedIssued ? String(nextDps).padStart(6, '0') : null,
      access_key: invoice.access_key,
      environment: pattern.environment,
      transmission_provider: pattern.transmission_provider || 'sefin_nacional',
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
      irrf_base: invoice.irrf_base,
      irrf_amount: invoice.irrf_amount,
      inss_base: invoice.inss_base,
      inss_amount: invoice.inss_amount,
      csrf_base: invoice.csrf_base,
      csrf_amount: invoice.csrf_amount,
      ibs_cbs_base: Number(invoice.ibs_cbs_base) || 0,
      ibs_cbs_deduction_amount: Number(invoice.ibs_cbs_deduction_amount) || 0,
      ibs_uf_amount: Number(invoice.ibs_uf_amount) || 0,
      ibs_mun_amount: Number(invoice.ibs_mun_amount) || 0,
      ibs_total_amount: Number(invoice.ibs_total_amount) || 0,
      cbs_amount: Number(invoice.cbs_amount) || 0,
      ibs_cbs_total_amount: Number(invoice.ibs_cbs_total_amount) || 0,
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
    .in('status', ['rascunho', 'rejeitada'])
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
    .in('status', ['rascunho', 'rejeitada']);

  if (error) throw error;
}

export async function cancelNfseInvoiceRecord(params: {
  orgId: string;
  invoiceId: string;
  reason: string;
  cancellationCode?: string;
}): Promise<void> {
  const { error } = await db
    .from('nfse_invoices')
    .update({
      status: 'cancelada',
      cancellation_code: params.cancellationCode || '1',
      cancellation_reason: params.reason.trim(),
      cancelled_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('id', params.invoiceId)
    .eq('org_id', params.orgId);

  if (error) throw error;
}

export async function fetchOfficeNfseCertificate(orgId: string): Promise<NfseCertificateRecord | null> {
  const { data, error } = await db
    .from('nfse_certificates')
    .select(
      'id, org_id, owner_type, client_id, holder_name, holder_cnpj, issuer_name, serial_number, valid_from, valid_until, pfx_storage_path, pfx_file_name, password_encrypted, is_active, updated_at'
    )
    .eq('org_id', orgId)
    .eq('owner_type', 'escritorio')
    .eq('is_active', true)
    .maybeSingle();

  if (error) throw error;
  if (!data) return null;

  return {
    id: data.id,
    org_id: data.org_id,
    owner_type: 'escritorio',
    client_id: null,
    holder_name: data.holder_name || '',
    holder_cnpj: data.holder_cnpj || '',
    issuer_name: data.issuer_name || null,
    serial_number: data.serial_number || null,
    valid_from: data.valid_from || null,
    valid_until: data.valid_until || null,
    pfx_storage_path: data.pfx_storage_path || null,
    pfx_file_name: data.pfx_file_name || null,
    has_password_configured: Boolean(data.password_encrypted),
    is_active: Boolean(data.is_active),
    updated_at: data.updated_at,
  };
}

export async function upsertOfficeNfseCertificate(params: {
  orgId: string;
  userId: string;
  holderName: string;
  holderCnpj: string;
  issuerName?: string | null;
  serialNumber?: string | null;
  validFrom?: string | null;
  validUntil?: string | null;
  pfxFile?: File | null;
  pfxFileName?: string | null;
  certPem?: string;
  certChainPem?: string;
  pkcs8KeyPem?: string;
  password?: string;
}): Promise<NfseCertificateRecord> {
  const existing = await fetchOfficeNfseCertificate(params.orgId);

  let storagePath = existing?.pfx_storage_path || null;
  if (params.certPem && params.pkcs8KeyPem) {
    storagePath = `${params.orgId}/certificates/office/${Date.now()}_a1_bundle.bin`;
    const bundleBlob = new Blob(
      [
        JSON.stringify({
          certPem: params.certPem,
          certChainPem: params.certChainPem || params.certPem,
          pkcs8KeyPem: params.pkcs8KeyPem,
        }),
      ],
      { type: 'application/octet-stream' }
    );
    const { error: uploadErr } = await supabase.storage
      .from('nfse-files')
      .upload(storagePath, bundleBlob, {
        contentType: 'application/octet-stream',
        upsert: true,
      });
    if (uploadErr) {
      throw new Error(`Falha ao enviar o certificado A1 para o Storage privado: ${uploadErr.message}`);
    }
    if (existing?.pfx_storage_path && existing.pfx_storage_path !== storagePath) {
      await supabase.storage.from('nfse-files').remove([existing.pfx_storage_path]);
    }
  } else if (params.pfxFile) {
    const safeName = params.pfxFile.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    storagePath = `${params.orgId}/certificates/office/${Date.now()}_${safeName}`;
    const { error: uploadErr } = await supabase.storage
      .from('nfse-files')
      .upload(storagePath, params.pfxFile, {
        contentType: params.pfxFile.type || 'application/x-pkcs12',
        upsert: true,
      });
    if (uploadErr) {
      throw new Error(`Falha ao enviar o arquivo .pfx para o Storage privado: ${uploadErr.message}`);
    }
  }

  const payload: Record<string, any> = {
    org_id: params.orgId,
    owner_type: 'escritorio',
    client_id: null,
    holder_name: params.holderName.trim(),
    holder_cnpj: normalizeDocumentDigits(params.holderCnpj),
    issuer_name: params.issuerName || null,
    serial_number: params.serialNumber || null,
    valid_from: params.validFrom || null,
    valid_until: params.validUntil || null,
    pfx_storage_path: storagePath,
    pfx_file_name: params.pfxFileName ?? params.pfxFile?.name ?? existing?.pfx_file_name ?? null,
    is_active: true,
    uploaded_by: params.userId,
    updated_at: new Date().toISOString(),
  };

  if (params.password && params.password.trim()) {
    payload.password_encrypted = params.password.trim();
  }

  if (existing?.id) {
    const { error } = await db
      .from('nfse_certificates')
      .update(payload)
      .eq('id', existing.id)
      .eq('org_id', params.orgId);
    if (error) throw error;
  } else {
    const { error } = await db.from('nfse_certificates').insert(payload);
    if (error) throw error;
  }

  const saved = await fetchOfficeNfseCertificate(params.orgId);
  if (!saved) throw new Error('Certificado salvo, mas não foi possível recarregar os dados.');
  return saved;
}

export async function deleteOfficeNfseCertificate(orgId: string): Promise<void> {
  const existing = await fetchOfficeNfseCertificate(orgId);
  if (existing?.pfx_storage_path) {
    await supabase.storage.from('nfse-files').remove([existing.pfx_storage_path]);
  }
  const { error } = await db
    .from('nfse_certificates')
    .delete()
    .eq('org_id', orgId)
    .eq('owner_type', 'escritorio');
  if (error) throw error;
}

export interface SefinTransmissionResult {
  ok: boolean;
  status: 'autorizada' | 'rejeitada' | 'processando' | 'cancelada';
  nfse_number?: string | null;
  access_key?: string | null;
  dps_id?: string | null;
  protocol_number?: string | null;
  xml_nfse_path?: string | null;
  danfse_pdf_path?: string | null;
  error?: string;
  raw?: any;
}

async function extractFunctionInvokeError(error: any, fallback: string): Promise<string> {
  try {
    if (error?.context && typeof error.context.json === 'function') {
      const body = await error.context.json();
      if (body?.error) return String(body.error);
      if (body?.message) return String(body.message);
    } else if (error?.context && typeof error.context.text === 'function') {
      const txt = await error.context.text();
      if (txt) return txt;
    }
  } catch {
    // fallback silencioso
  }
  return error?.message || fallback;
}

export async function transmitNfseToSefin(params: {
  invoiceId: string;
  orgId: string;
}): Promise<SefinTransmissionResult> {
  const { data, error } = await supabase.functions.invoke('nfse-sefin', {
    body: {
      action: 'emit',
      invoice_id: params.invoiceId,
      org_id: params.orgId,
    },
  });

  if (error) {
    const detailedMessage = await extractFunctionInvokeError(
      error,
      'Falha ao chamar a Edge Function nfse-sefin.'
    );
    throw new Error(detailedMessage);
  }

  return data as SefinTransmissionResult;
}

export async function cancelNfseOnSefin(params: {
  invoiceId: string;
  orgId: string;
  cancellationCode: string;
  reason: string;
}): Promise<SefinTransmissionResult> {
  const { data, error } = await supabase.functions.invoke('nfse-sefin', {
    body: {
      action: 'cancel',
      invoice_id: params.invoiceId,
      org_id: params.orgId,
      cancellation_code: params.cancellationCode,
      reason: params.reason,
    },
  });

  if (error) {
    const detailedMessage = await extractFunctionInvokeError(
      error,
      'Falha ao enviar cancelamento para a Edge Function nfse-sefin.'
    );
    throw new Error(detailedMessage);
  }

  return data as SefinTransmissionResult;
}

export async function fetchDanfseFromSefin(params: {
  invoiceId: string;
  orgId: string;
}): Promise<{ ok: boolean; danfse_pdf_path?: string | null; error?: string }> {
  const { data, error } = await supabase.functions.invoke('nfse-sefin', {
    body: {
      action: 'danfse',
      invoice_id: params.invoiceId,
      org_id: params.orgId,
    },
  });

  if (error) {
    const detailedMessage = await extractFunctionInvokeError(
      error,
      'Falha ao baixar o DANFSe na Sefin Nacional.'
    );
    throw new Error(detailedMessage);
  }

  return data as { ok: boolean; danfse_pdf_path?: string | null; error?: string };
}

export interface NfseMunicipalParamItem {
  code: string;
  description: string;
  rate?: number | null;
}

export interface NfseMunicipalParamsResult {
  ok: boolean;
  error?: string;
  environment?: 'homologacao' | 'producao';
  ibge_code?: string;
  national_code?: string;
  convenio?: {
    aderenteAmbienteNacional?: number;
    aderenteEmissorNacional?: number;
    permiteAproveitametoDeCreditos?: boolean;
  } | null;
  items?: NfseMunicipalParamItem[];
}

export async function queryMunicipalServiceParams(params: {
  orgId: string;
  patternId?: string | null;
  ibgeCode: string;
  nationalCode: string;
  environment?: 'homologacao' | 'producao';
}): Promise<NfseMunicipalParamsResult> {
  const { data, error } = await supabase.functions.invoke('nfse-sefin', {
    body: {
      action: 'municipal_params',
      org_id: params.orgId,
      pattern_id: params.patternId || null,
      ibge_code: params.ibgeCode,
      national_code: params.nationalCode,
      environment: params.environment || 'producao',
    },
  });

  if (error) {
    const detailedMessage = await extractFunctionInvokeError(
      error,
      'Falha ao consultar Parâmetros Municipais no ADN da Sefin Nacional.'
    );
    throw new Error(detailedMessage);
  }

  return data as NfseMunicipalParamsResult;
}

export async function getNfseFileSignedUrl(storagePath: string): Promise<string> {
  const { data, error } = await supabase.storage
    .from('nfse-files')
    .createSignedUrl(storagePath, 120);
  if (error || !data?.signedUrl) {
    throw new Error(error?.message || 'Não foi possível gerar o link seguro do arquivo.');
  }
  return data.signedUrl;
}

export async function downloadNfseStoredFile(storagePath: string, fileName?: string): Promise<void> {
  const { data, error } = await supabase.storage.from('nfse-files').download(storagePath);
  if (error || !data) {
    throw new Error(error?.message || 'Não foi possível baixar o arquivo do Storage.');
  }

  const finalName = fileName || storagePath.split('/').pop() || 'documento.xml';
  const blobUrl = URL.createObjectURL(data);
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = finalName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
}
