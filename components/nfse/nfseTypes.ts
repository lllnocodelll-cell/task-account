import { Client } from '../../types';

export type NfseEnvironment = 'homologacao' | 'producao';
export type NfseOperationNature = 'tributavel' | 'imune' | 'exportacao' | 'nao_incidencia';
export type NfseDeductionMode = 'valor' | 'percentual';
export type NfseCredentialMode = 'certificado_cliente' | 'contador_procuracao' | 'portal_nacional';
export type NfseTransmissionProvider = 'sefin_nacional' | 'integrador';
export type NfseDocumentType = 'CNPJ' | 'CPF' | 'NIF';
export type NfsePartyLocationScope = 'brasil' | 'exterior';

export interface NfsePartyInfo {
  location_scope: NfsePartyLocationScope;
  // Brasil
  document_number: string;
  municipal_registration: string;
  // Exterior
  inform_nif: boolean;
  nif: string;
  no_nif_reason: string;
  // Identificação e contato
  legal_name: string;
  phone: string;
  email: string;
  // Endereço
  zip_code: string;
  street: string;
  street_number: string;
  complement: string;
  neighborhood: string;
  city: string;
  state: string;
  ibge_code: string;
  foreign_state_province: string;
  foreign_country: string;
  foreign_country_code: string;
}

export const createEmptyNfsePartyInfo = (): NfsePartyInfo => ({
  location_scope: 'brasil',
  document_number: '',
  municipal_registration: '',
  inform_nif: true,
  nif: '',
  no_nif_reason: '1',
  legal_name: '',
  phone: '',
  email: '',
  zip_code: '',
  street: '',
  street_number: '',
  complement: '',
  neighborhood: '',
  city: '',
  state: '',
  ibge_code: '',
  foreign_state_province: '',
  foreign_country: '',
  foreign_country_code: '',
});

export const normalizeNfsePartyInfo = (raw: unknown): NfsePartyInfo | null => {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, any>;
  const empty = createEmptyNfsePartyInfo();
  const scope: NfsePartyLocationScope = r.location_scope === 'exterior' ? 'exterior' : 'brasil';
  return {
    ...empty,
    location_scope: scope,
    document_number: String(r.document_number || ''),
    municipal_registration: String(r.municipal_registration || ''),
    inform_nif: r.inform_nif !== undefined ? Boolean(r.inform_nif) : true,
    nif: String(r.nif || ''),
    no_nif_reason: String(r.no_nif_reason || '1'),
    legal_name: String(r.legal_name || ''),
    phone: String(r.phone || ''),
    email: String(r.email || ''),
    zip_code: String(r.zip_code || ''),
    street: String(r.street || ''),
    street_number: String(r.street_number || ''),
    complement: String(r.complement || ''),
    neighborhood: String(r.neighborhood || ''),
    city: String(r.city || ''),
    state: String(r.state || ''),
    ibge_code: String(r.ibge_code || ''),
    foreign_state_province: String(r.foreign_state_province || ''),
    foreign_country: String(r.foreign_country || ''),
    foreign_country_code: String(r.foreign_country_code || ''),
  };
};
export type NfseInvoiceStatus = 'rascunho' | 'processando' | 'autorizada' | 'rejeitada' | 'cancelada';

export interface NfseCertificateRecord {
  id: string;
  org_id: string;
  owner_type: 'escritorio' | 'cliente';
  client_id: string | null;
  holder_name: string;
  holder_cnpj: string;
  issuer_name: string | null;
  serial_number: string | null;
  valid_from: string | null;
  valid_until: string | null;
  pfx_storage_path: string | null;
  pfx_file_name: string | null;
  has_password_configured: boolean;
  is_active: boolean;
  updated_at?: string;
}

export interface NfseClientOption extends Client {
  municipal_registration?: string;
  nfse_series?: string;
  tax_regime_start_date?: string | null;
  tax_regime_end_date?: string | null;
}

export type PisCofinsCsllRetentionType = '0' | '3' | '4' | '5' | '6' | '7' | '8' | '9';

export interface NfseServiceItem {
  id: string;
  pattern_id?: string;
  service_title: string;
  national_code: string;
  municipal_code: string;
  nbs_code: string;
  fin_nfse: string;
  default_amount: number | null;
  description_template: string;
  // Sub-aba: IBS / CBS
  ibs_cbs_cst: string;
  ibs_cbs_cclasstrib: string;
  ibs_cbs_indop: string;
  ibs_rate: number;
  ibs_uf_rate: number;
  ibs_mun_rate: number;
  ibs_uf_reduction_percent: number;
  ibs_mun_reduction_percent: number;
  cbs_rate: number;
  cbs_reduction_percent: number;
  ibs_cbs_deduction_value: number;
  // Sub-aba: ISSQN (por código de serviço)
  iss_supply_country_code?: string;
  iss_result_country_code?: string;
  iss_supply_city: string;
  iss_supply_state: string;
  iss_supply_ibge: string;
  iss_incidence_city: string;
  iss_incidence_state: string;
  iss_incidence_ibge: string;
  iss_operation_nature: NfseOperationNature;
  iss_retained: boolean;
  iss_base_percent: number;
  iss_deduction_mode: NfseDeductionMode;
  iss_deduction_value: number;
  iss_rate: number;
  approx_tax_rate: number;
  iss_exigibility_note: string;
  iss_immunity_type: string;
  additional_info: string;
  // Sub-aba: Retenção Federal (por código de serviço)
  irrf_base_percent: number;
  irrf_rate: number;
  inss_base_percent: number;
  inss_deduction_mode: NfseDeductionMode;
  inss_deduction_value: number;
  inss_rate: number;
  csrf_base_percent: number;
  csrf_rate: number;
  pis_cofins_cst: string;
  pis_rate: number;
  cofins_rate: number;
  csll_rate: number;
  pis_cofins_csll_type: PisCofinsCsllRetentionType;
  deduct_federal_from_net: boolean;
  retain_federal_for_pf: boolean;
  retain_irrf_below_10: boolean;
  retain_csrf_below_10: boolean;
  // Sub-aba: Exportação (Comércio Exterior)
  export_mode: string;
  export_party_link: string;
  export_currency_code: string;
  export_foreign_amount: number | null;
  export_mec_comex_emitter: string;
  export_mec_comex_recipient: string;
  export_temp_goods_link: string;
  export_mdic_share: boolean;
  is_default: boolean;
  sort_order: number;
}

export interface NfseRecipientLinkedService {
  service_id: string;
  default_amount: number | null;
  default_due_day: number | null;
  is_primary?: boolean;
}

export const normalizeRecipientLinkedServices = (
  raw: unknown,
  legacyServiceId?: string | null,
  legacyAmount?: number | null,
  legacyDueDay?: number | null
): NfseRecipientLinkedService[] => {
  const seen = new Set<string>();
  const result: NfseRecipientLinkedService[] = [];

  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (!item || typeof item !== 'object') continue;
      const r = item as Record<string, any>;
      const sid = String(r.service_id || '').trim();
      if (!sid || seen.has(sid)) continue;
      seen.add(sid);
      result.push({
        service_id: sid,
        default_amount:
          r.default_amount !== null && r.default_amount !== undefined && r.default_amount !== ''
            ? Number(r.default_amount)
            : null,
        default_due_day:
          r.default_due_day !== null && r.default_due_day !== undefined && r.default_due_day !== ''
            ? Number(r.default_due_day)
            : null,
        is_primary: Boolean(r.is_primary),
      });
    }
  }

  if (result.length === 0 && legacyServiceId) {
    result.push({
      service_id: legacyServiceId,
      default_amount: legacyAmount !== null && legacyAmount !== undefined ? Number(legacyAmount) : null,
      default_due_day: legacyDueDay !== null && legacyDueDay !== undefined ? Number(legacyDueDay) : null,
      is_primary: true,
    });
  }

  if (result.length > 0 && !result.some((x) => x.is_primary)) {
    result[0].is_primary = true;
  }

  return result;
};

export interface NfseRecipient {
  id: string;
  pattern_id?: string;
  linked_service_id: string | null;
  linked_services?: NfseRecipientLinkedService[];
  document_type: NfseDocumentType;
  document_number: string;
  legal_name: string;
  email: string;
  phone: string;
  zip_code: string;
  street: string;
  street_number: string;
  complement: string;
  neighborhood: string;
  city: string;
  state: string;
  ibge_code: string;
  foreign_postal_code: string;
  foreign_state_province: string;
  foreign_country: string;
  foreign_country_code: string;
  no_nif_reason: string;
  municipal_registration: string;
  is_service_export: boolean;
  is_governmental: boolean;
  is_use_consumption: boolean;
  supply_type: string;
  ind_dest: string;
  ibs_cbs_dest?: NfsePartyInfo | null;
  has_intermediary?: boolean;
  intermediary_data?: NfsePartyInfo | null;
  default_amount: number | null;
  default_due_day: number | null;
  auto_send_email: boolean;
}

export interface NfsePattern {
  id: string;
  org_id: string;
  client_id: string;
  pattern_name: string;
  is_active: boolean;

  // #1 PRESTADOR
  emitter_company_name: string;
  emitter_cnpj: string;
  emitter_city: string;
  emitter_state: string;
  emitter_ibge_code: string;
  emitter_municipal_registration: string;
  emitter_tax_regime: string;
  simples_optant: 'nao_optante' | 'mei' | 'me_epp';
  simples_apuration_regime: '1' | '2' | '3';
  special_tax_regime: string;
  dps_series: string;
  dps_next_number: number;
  contracted_monthly_qty: number | null;
  environment: NfseEnvironment;
  transmission_provider: NfseTransmissionProvider;
  has_intermediary?: boolean;
  intermediary_data?: NfsePartyInfo | null;

  // #4 CREDENCIAIS
  credential_mode: NfseCredentialMode;
  cert_subject: string;
  cert_cnpj: string;
  cert_valid_until: string;
  procuracao_valid_until: string;
  portal_username: string;
  has_secret_configured: boolean;
  credential_verified: boolean;

  // Relacionamentos carregados
  services: NfseServiceItem[];
  recipients: NfseRecipient[];

  created_at?: string;
  updated_at?: string;
}

export interface NfseInvoice {
  id: string;
  org_id: string;
  pattern_id: string;
  client_id: string;
  service_id: string | null;
  recipient_id: string | null;
  emitter_cnpj: string;
  emitter_name: string;
  recipient_document: string;
  recipient_name: string;
  service_title: string;
  national_code: string;
  municipal_code: string;
  nbs_code: string;
  dps_series: string;
  dps_number: number | null;
  dps_id?: string | null;
  fin_nfse?: string;
  ind_dest?: string;
  nfse_number: string | null;
  access_key: string | null;
  environment: NfseEnvironment;
  transmission_provider?: NfseTransmissionProvider;
  status: NfseInvoiceStatus;
  competence: string;
  issue_date: string;
  due_date: string | null;
  service_description: string;
  gross_amount: number;
  deductions_amount: number;
  discount_amount: number;
  iss_base: number;
  iss_rate: number;
  iss_amount: number;
  iss_retained: boolean;
  approx_tax_amount: number;
  irrf_base: number;
  irrf_amount: number;
  inss_base: number;
  inss_amount: number;
  csrf_base: number;
  csrf_amount: number;
  ibs_cbs_base?: number;
  ibs_cbs_deduction_amount?: number;
  ibs_uf_amount?: number;
  ibs_mun_amount?: number;
  ibs_total_amount?: number;
  cbs_amount?: number;
  ibs_cbs_total_amount?: number;
  pis_cofins_csll_type: string;
  net_amount: number;
  payload_snapshot: Record<string, any>;
  error_message: string | null;
  protocol_number?: string | null;
  authorized_at?: string | null;
  xml_dps_path?: string | null;
  xml_nfse_path?: string | null;
  danfse_pdf_path?: string | null;
  cancellation_code?: string | null;
  cancellation_reason: string | null;
  cancellation_protocol?: string | null;
  cancellation_xml_path?: string | null;
  cancelled_at: string | null;
  sefin_response_raw?: Record<string, any> | null;
  created_at: string;
}

export const PIS_COFINS_CSLL_OPTIONS: { value: PisCofinsCsllRetentionType; label: string }[] = [
  { value: '0', label: '0 - PIS/COFINS/CSLL Não Retidos' },
  { value: '3', label: '3 - PIS/COFINS/CSLL Retidos' },
  { value: '4', label: '4 - PIS/COFINS Retidos, CSLL Não Retido' },
  { value: '5', label: '5 - PIS Retido, COFINS/CSLL Não Retido' },
  { value: '6', label: '6 - COFINS Retido, PIS/CSLL Não Retido' },
  { value: '7', label: '7 - PIS Não Retido, COFINS/CSLL Retidos' },
  { value: '8', label: '8 - PIS/COFINS Não Retidos, CSLL Retido' },
  { value: '9', label: '9 - COFINS Não Retido, PIS/CSLL Retidos' },
];

export const ISSQN_NATURE_OPTIONS: { value: NfseOperationNature; label: string }[] = [
  { value: 'tributavel', label: 'Tributável' },
  { value: 'imune', label: 'Imune' },
  { value: 'exportacao', label: 'Exportação' },
  { value: 'nao_incidencia', label: 'Não Incidência' },
];

export const SUPPLY_TYPE_OPTIONS: { value: string; label: string }[] = [
  { value: 'prestacao_servico', label: 'Prestação de Serviço (Padrão)' },
  { value: 'locacao_cessao', label: 'Locação / Cessão de Direito' },
  { value: 'construcao_civil', label: 'Obra / Construção Civil' },
  { value: 'intermediacao', label: 'Intermediação / Agenciamento' },
  { value: 'exportacao_servico', label: 'Exportação para o Exterior' },
];

export const SIMPLES_OPTANT_OPTIONS: { value: NfsePattern['simples_optant']; label: string }[] = [
  { value: 'nao_optante', label: 'Não Optante (Presumido / Real)' },
  { value: 'me_epp', label: 'Optante Simples Nacional (ME / EPP)' },
  { value: 'mei', label: 'Optante SIMEI (MEI)' },
];

export const SPECIAL_TAX_REGIME_OPTIONS: { value: string; label: string }[] = [
  { value: '0', label: '0 - Nenhum' },
  { value: '1', label: '1 - Ato Cooperado (Cooperativa)' },
  { value: '2', label: '2 - Estimativa' },
  { value: '3', label: '3 - Microempresa Municipal' },
  { value: '4', label: '4 - Notário ou Registrador' },
  { value: '5', label: '5 - Profissional Autônomo' },
  { value: '6', label: '6 - Sociedade de Profissionais' },
];

export type NfseDescriptionTagKey = 'competencia' | 'periodo' | 'vencimento' | 'razao_prestador';

export const NFSE_DESCRIPTION_TAGS: { key: NfseDescriptionTagKey; tag: string; label: string; example: string }[] = [
  { key: 'competencia', tag: '{competencia}', label: 'Competência', example: '11/2026' },
  { key: 'periodo', tag: '{periodo}', label: 'Período (Mês/Ano extenso)', example: 'Novembro/2026' },
  { key: 'vencimento', tag: '{vencimento}', label: 'Vencimento', example: '10/12/2026' },
  { key: 'razao_prestador', tag: '{razao_prestador}', label: 'Razão Social Prestador', example: 'Prestador Ltda' },
];

export const EXPORT_MODE_OPTIONS: { value: string; label: string }[] = [
  { value: '', label: 'Não informado (Selecione...)' },
  { value: '1', label: 'Transfronteiriço' },
  { value: '2', label: 'Consumo no Brasil' },
  { value: '3', label: 'Movimento Temporário de Pessoas Físicas' },
  { value: '4', label: 'Consumo no Exterior' },
];

export const EXPORT_PARTY_LINK_OPTIONS: { value: string; label: string }[] = [
  { value: '', label: 'Não informado (Selecione...)' },
  { value: '0', label: 'Sem vínculo com o tomador/ Prestador' },
  { value: '1', label: 'Controlada' },
  { value: '2', label: 'Controladora' },
  { value: '3', label: 'Coligada' },
  { value: '4', label: 'Matriz' },
  { value: '5', label: 'Filial ou Sucursal' },
  { value: '6', label: 'Outro Vínculo' },
  { value: '9', label: 'Desconhecido' },
];

export const EXPORT_MEC_COMEX_EMITTER_OPTIONS: { value: string; label: string }[] = [
  { value: '01', label: '01 - Nenhum' },
  { value: '02', label: '02 - ACC - Adiantamento sobre Contrato de Câmbio - Redução a Zero do IR e do IOF' },
  { value: '03', label: '03 - ACE - Adiantamento sobre Cambiais Entregues - Redução a Zero do IR e do IOF' },
  { value: '04', label: '04 - BNDES-Exim Pós-Embarque - Serviços' },
  { value: '05', label: '05 - BNDES-Exim Pré-Embarque - Serviços' },
  { value: '06', label: '06 - FGE - Fundo de Garantia à Exportação' },
  { value: '07', label: '07 - PROEX - Equalização' },
  { value: '08', label: '08 - PROEX - Financiamento' },
];

export const EXPORT_MEC_COMEX_RECIPIENT_OPTIONS: { value: string; label: string }[] = [
  { value: '01', label: '01 - Nenhum' },
  { value: '02', label: '02 - Adm. Pública e Repr. Internacional' },
  { value: '03', label: '03 - Aluguéis e Arrend. Mercantil de máquinas, equip., embarc. e aeronaves' },
  { value: '04', label: '04 - Arrendamento Mercantil de aeronave para transporte aéreo público' },
  { value: '05', label: '05 - Comissão a agentes externos na exportação' },
  { value: '06', label: '06 - Despesas de armazenagem, mov. e transporte de carga no exterior' },
  { value: '07', label: '07 - Eventos FIFA (subsidiária)' },
  { value: '08', label: '08 - Eventos FIFA' },
  { value: '09', label: '09 - Fretes, arrendamentos de embarcações ou aeronaves e outros' },
  { value: '10', label: '10 - Material Aeronáutico' },
  { value: '11', label: '11 - Promoção de Bens no Exterior' },
  { value: '12', label: '12 - Promoção de Dest. Turísticos Brasileiros' },
  { value: '13', label: '13 - Promoção do Brasil no Exterior' },
  { value: '14', label: '14 - Promoção Serviços no Exterior' },
  { value: '15', label: '15 - RECINE' },
  { value: '16', label: '16 - RECOPA' },
  { value: '17', label: '17 - Registro e Manutenção de marcas, patentes e cultivares' },
  { value: '18', label: '18 - REICOMP' },
  { value: '19', label: '19 - REIDI' },
  { value: '20', label: '20 - REPENEC' },
  { value: '21', label: '21 - REPES' },
  { value: '22', label: '22 - RETAERO' },
  { value: '23', label: '23 - RETID' },
  { value: '24', label: '24 - Royalties, Assistência Técnica, Científica e Assemelhados' },
  { value: '25', label: '25 - Serviços de avaliação da conformidade vinculados aos Acordos da OMC' },
  { value: '26', label: '26 - ZPE' },
];

export const EXPORT_TEMP_GOODS_LINK_OPTIONS: { value: string; label: string }[] = [
  { value: '1', label: '1 - Não' },
  { value: '2', label: '2 - Vinculada - Declaração Única de Importação (DUIMP)' },
  { value: '3', label: '3 - Vinculada - Declaração Única de Exportação (DUE)' },
];

export const SIMPLES_APURATION_REGIME_OPTIONS: { value: '1' | '2' | '3'; label: string }[] = [
  { value: '1', label: '1 - Tributos federais e municipal pelo Simples Nacional (DAS)' },
  { value: '2', label: '2 - Federais pelo SN e ISSQN por fora (guia municipal)' },
  { value: '3', label: '3 - Federais e municipal por fora do SN (sublimite excedido)' },
];

export const ISS_IMMUNITY_TYPE_OPTIONS: { value: string; label: string }[] = [
  { value: '', label: 'Não informado (Selecione...)' },
  { value: '0', label: '0 - Imunidade (tipo não informado na nota de origem)' },
  { value: '1', label: '1 - Patrimônio, renda ou serviços uns dos outros (entes públicos)' },
  { value: '2', label: '2 - Templos de qualquer culto' },
  { value: '3', label: '3 - Partidos políticos, sindicatos e instituições de educação/assistência' },
  { value: '4', label: '4 - Livros, jornais, periódicos e papel destinado à impressão' },
  { value: '5', label: '5 - Fonogramas e videofonogramas musicais produzidos no Brasil' },
];

export const PIS_COFINS_CST_OPTIONS: { value: string; label: string }[] = [
  { value: '00', label: '00 - Nenhum / Não informar CST' },
  { value: '01', label: '01 - Operação Tributável com Alíquota Básica' },
  { value: '02', label: '02 - Operação Tributável com Alíquota Diferenciada' },
  { value: '03', label: '03 - Operação Tributável com Alíquota por Unidade de Medida' },
  { value: '04', label: '04 - Operação Tributável Monofásica - Revenda a Alíquota Zero' },
  { value: '05', label: '05 - Operação Tributável por Substituição Tributária' },
  { value: '06', label: '06 - Operação Tributável a Alíquota Zero' },
  { value: '07', label: '07 - Operação Isenta da Contribuição' },
  { value: '08', label: '08 - Operação sem Incidência da Contribuição' },
  { value: '09', label: '09 - Operação com Suspensão da Contribuição' },
];

export const NO_NIF_REASON_OPTIONS: { value: string; label: string }[] = [
  { value: '', label: 'Possui NIF (informado acima)' },
  { value: '0', label: '0 - Não informado na nota de origem' },
  { value: '1', label: '1 - Dispensado do NIF' },
  { value: '2', label: '2 - Não exigência do NIF' },
];

export const PARTY_NO_NIF_REASON_OPTIONS: { value: string; label: string }[] = [
  { value: '1', label: '1 - Dispensado do NIF' },
  { value: '2', label: '2 - Não exigência do NIF' },
];

export const TRANSMISSION_PROVIDER_OPTIONS: { value: NfseTransmissionProvider; label: string }[] = [
  { value: 'sefin_nacional', label: 'Sefin Nacional (API Direta — MEI / Simples / Nacional)' },
  { value: 'integrador', label: 'Integrador Externo (Prefeituras Legadas / Presumido / Real)' },
];

export const SEFIN_CANCELLATION_REASON_OPTIONS: { value: string; label: string }[] = [
  { value: '1', label: '1 - Erro na emissão' },
  { value: '2', label: '2 - Serviço não prestado' },
  { value: '9', label: '9 - Outros' },
];

export const FIN_NFSE_OPTIONS: { value: string; label: string }[] = [
  { value: '0', label: '0 - NFS-e Regular (Operação Normal)' },
  { value: '1', label: '1 - NFS-e de Crédito (Ajuste IBS/CBS)' },
  { value: '2', label: '2 - NFS-e de Débito (Ajuste IBS/CBS)' },
];

export const IND_DEST_OPTIONS: { value: string; label: string }[] = [
  { value: '0', label: '0 - Destinatário é o próprio Tomador / Adquirente' },
  { value: '1', label: '1 - Destinatário diferente do Tomador / Adquirente' },
];
