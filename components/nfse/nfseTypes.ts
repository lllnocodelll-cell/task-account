import { Client } from '../../types';

export type NfseEnvironment = 'homologacao' | 'producao';
export type NfseOperationNature = 'tributavel' | 'imune' | 'exportacao' | 'nao_incidencia';
export type NfseDeductionMode = 'valor' | 'percentual';
export type NfseCredentialMode = 'certificado_cliente' | 'contador_procuracao' | 'portal_nacional';
export type NfseDocumentType = 'CNPJ' | 'CPF' | 'NIF';
export type NfseInvoiceStatus = 'rascunho' | 'processando' | 'autorizada' | 'rejeitada' | 'cancelada';

export interface NfseClientOption extends Client {
  municipal_registration?: string;
  nfse_series?: string;
}

export type PisCofinsCsllRetentionType = '0' | '3' | '4' | '5' | '6' | '7' | '8' | '9';

export interface NfseServiceItem {
  id: string;
  pattern_id?: string;
  service_title: string;
  national_code: string;
  municipal_code: string;
  nbs_code: string;
  default_amount: number | null;
  description_template: string;
  // Sub-aba: IBS / CBS
  ibs_cbs_cst: string;
  ibs_cbs_cclasstrib: string;
  ibs_cbs_indop: string;
  ibs_rate: number;
  cbs_rate: number;
  // Sub-aba: ISSQN (por código de serviço)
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
  // Sub-aba: Retenção Federal (por código de serviço)
  irrf_base_percent: number;
  irrf_rate: number;
  inss_base_percent: number;
  inss_deduction_mode: NfseDeductionMode;
  inss_deduction_value: number;
  inss_rate: number;
  csrf_base_percent: number;
  csrf_rate: number;
  pis_cofins_csll_type: PisCofinsCsllRetentionType;
  deduct_federal_from_net: boolean;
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

export interface NfseRecipient {
  id: string;
  pattern_id?: string;
  linked_service_id: string | null;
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
  municipal_registration: string;
  is_service_export: boolean;
  is_governmental: boolean;
  is_use_consumption: boolean;
  supply_type: string;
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
  simples_apuration_regime: 'sn' | 'normal';
  special_tax_regime: string;
  dps_series: string;
  dps_next_number: number;
  environment: NfseEnvironment;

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
  nfse_number: string | null;
  access_key: string | null;
  environment: NfseEnvironment;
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
  irrf_amount: number;
  inss_amount: number;
  csrf_amount: number;
  pis_cofins_csll_type: string;
  net_amount: number;
  payload_snapshot: Record<string, any>;
  error_message: string | null;
  cancellation_reason: string | null;
  cancelled_at: string | null;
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
  { value: '00', label: 'Nenhum' },
  { value: '01', label: 'ACC - Adiantamento sobre Contrato de Câmbio - Redução a Zero do IR e do IOF' },
  { value: '02', label: 'ACE - Adiantamento sobre Cambiais Entregues - Redução a Zero do IR e do IOF' },
  { value: '03', label: 'BNDES-Exim Pós-Embarque - Serviços' },
  { value: '04', label: 'BNDES-Exim Pré-Embarque - Serviços' },
  { value: '05', label: 'FGE - Fundo de Garantia à Exportação' },
  { value: '06', label: 'PROEX - Equalização' },
  { value: '07', label: 'PROEX - Financiamento' },
];

export const EXPORT_MEC_COMEX_RECIPIENT_OPTIONS: { value: string; label: string }[] = [
  { value: '00', label: 'Nenhum' },
];

export const EXPORT_TEMP_GOODS_LINK_OPTIONS: { value: string; label: string }[] = [
  { value: '0', label: 'Não' },
  { value: '1', label: 'Vinculada - Declaração de Importação' },
  { value: '2', label: 'Vinculada - Declaração de Exportação' },
];
