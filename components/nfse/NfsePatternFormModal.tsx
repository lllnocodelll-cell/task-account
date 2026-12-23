import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Building2,
  Briefcase,
  Calculator,
  Landmark,
  Users,
  ShieldCheck,
  Plus,
  Trash2,
  Search,
  CheckCircle2,
  AlertTriangle,
  KeyRound,
  FileKey2,
  Lock,
  Tag,
  CopyCheck,
  FileText,
  Globe,
  ExternalLink,
  Loader2,
  MapPin,
  Pencil,
  ChevronUp,
  RotateCcw,
  Mail,
  Receipt,
  SlidersHorizontal,
} from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Input, SearchableSelect, Select } from '../ui/Input';
import { Toggle } from '../ui/Toggle';
import { Tooltip } from '../ui/Tooltip';
import { TAX_REGIME_LABELS } from '../../types';
import { supabase } from '../../utils/supabaseClient';
import { toTitleCase } from '../../utils/stringUtils';
import { readA1Certificate } from '../../utils/certificateUtils';
import { useToast } from '../../contexts/ToastContext';
import { NfseNumericInput } from './NfseNumericInput';
import { NfseDescriptionTagEditor, NfseTagValues } from './NfseDescriptionTagEditor';
import { NfseMunicipalityPicker } from './NfseMunicipalityPicker';
import { NfseIssLocationsBar } from './NfseIssLocationsBar';
import { NfsePartyFields } from './NfsePartyFields';
import { findCountryByCode, NFSE_COUNTRY_SELECT_OPTIONS } from './nfseCountries';
import { findIbgeMunicipalityByNameAndState, loadIbgeMunicipalities } from './nfseMunicipalities';
import {
  NfseCClassTribPicker,
  NfseCstPicker,
  NfseIndOpPicker,
  NfseNationalServicePicker,
  NfseNbsCorrelationPicker,
} from './NfseCatalogPickers';
import {
  getCorrelatedNbsForService,
  getSuggestedIndOpForService,
  isIndOpDisallowedForCst,
  NfseCClassTribItem,
  NfseNationalServiceItem,
  NfseNbsCorrelationItem,
} from './nfseNationalCatalog';
import {
  createEmptyNfsePartyInfo,
  EXPORT_MEC_COMEX_EMITTER_OPTIONS,
  EXPORT_MEC_COMEX_RECIPIENT_OPTIONS,
  EXPORT_MODE_OPTIONS,
  EXPORT_PARTY_LINK_OPTIONS,
  EXPORT_TEMP_GOODS_LINK_OPTIONS,
  FIN_NFSE_OPTIONS,
  IND_DEST_OPTIONS,
  ISS_IMMUNITY_TYPE_OPTIONS,
  ISSQN_NATURE_OPTIONS,
  NfseClientOption,
  NfsePattern,
  NfseRecipient,
  NfseRecipientLinkedService,
  NfseServiceItem,
  NO_NIF_REASON_OPTIONS,
  normalizeRecipientLinkedServices,
  PIS_COFINS_CSLL_OPTIONS,
  PIS_COFINS_CST_OPTIONS,
  PisCofinsCsllRetentionType,
  SIMPLES_APURATION_REGIME_OPTIONS,
  SIMPLES_OPTANT_OPTIONS,
  SPECIAL_TAX_REGIME_OPTIONS,
  SUPPLY_TYPE_OPTIONS,
  TRANSMISSION_PROVIDER_OPTIONS,
} from './nfseTypes';
import {
  calculateNfseTaxes,
  formatCepDisplay,
  formatCpfCnpjDisplay,
  formatCurrencyBRL,
  normalizeDocumentDigits,
} from './nfseCalculations';
import {
  generateUuid,
  lookupAddressByCep,
  NfseMunicipalParamsResult,
  queryMunicipalServiceParams,
  saveNfsePattern,
} from './nfseService';

type PatternFormTab = 'prestador' | 'servico' | 'tomador' | 'credenciais';
type ServiceDetailSubTab = 'geral' | 'issqn' | 'retencao' | 'ibs_cbs' | 'exportacao';
type RecipientDetailSubTab = 'cadastro' | 'fiscal' | 'fornecimento';

interface NfsePatternFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  orgId: string;
  userId: string;
  clients: NfseClientOption[];
  existingPatternIdsByClient: Set<string>;
  editingPattern: NfsePattern | null;
  onSaved: (saved: NfsePattern) => void;
}

const createEmptyService = (
  index: number,
  emitterLocation?: { city?: string; state?: string; ibge?: string }
): NfseServiceItem => ({
  id: generateUuid(),
  service_title: index === 0 ? 'Serviço Principal' : `Serviço ${index + 1}`,
  national_code: '',
  municipal_code: '',
  nbs_code: '',
  fin_nfse: '0',
  default_amount: null,
  description_template: 'Prestação de serviços referente à competência {competencia}.',
  ibs_cbs_cst: '',
  ibs_cbs_cclasstrib: '',
  ibs_cbs_indop: '',
  ibs_rate: 0,
  ibs_uf_rate: 0,
  ibs_mun_rate: 0,
  ibs_uf_reduction_percent: 0,
  ibs_mun_reduction_percent: 0,
  cbs_rate: 0,
  cbs_reduction_percent: 0,
  ibs_cbs_deduction_value: 0,
  iss_supply_country_code: 'BR',
  iss_result_country_code: '',
  iss_supply_city: emitterLocation?.city || '',
  iss_supply_state: emitterLocation?.state || '',
  iss_supply_ibge: emitterLocation?.ibge || '',
  iss_incidence_city: emitterLocation?.city || '',
  iss_incidence_state: emitterLocation?.state || '',
  iss_incidence_ibge: emitterLocation?.ibge || '',
  iss_operation_nature: 'tributavel',
  iss_retained: false,
  iss_base_percent: 100,
  iss_deduction_mode: 'valor',
  iss_deduction_value: 0,
  iss_rate: 2,
  approx_tax_rate: 0,
  iss_exigibility_note: '',
  iss_immunity_type: '',
  additional_info: '',
  irrf_base_percent: 100,
  irrf_rate: 0,
  inss_base_percent: 100,
  inss_deduction_mode: 'valor',
  inss_deduction_value: 0,
  inss_rate: 0,
  csrf_base_percent: 100,
  csrf_rate: 0,
  pis_cofins_cst: '00',
  pis_rate: 0,
  cofins_rate: 0,
  csll_rate: 0,
  pis_cofins_csll_type: '0',
  deduct_federal_from_net: true,
  retain_federal_for_pf: false,
  retain_irrf_below_10: false,
  retain_csrf_below_10: false,
  export_mode: '',
  export_party_link: '',
  export_currency_code: '',
  export_foreign_amount: null,
  export_mec_comex_emitter: '01',
  export_mec_comex_recipient: '01',
  export_temp_goods_link: '1',
  export_mdic_share: false,
  is_default: index === 0,
  sort_order: index,
});

const createEmptyRecipient = (defaultServiceId: string | null): NfseRecipient => ({
  id: generateUuid(),
  linked_service_id: defaultServiceId,
  linked_services: defaultServiceId
    ? [{ service_id: defaultServiceId, default_amount: null, default_due_day: null, is_primary: true }]
    : [],
  document_type: 'CNPJ',
  document_number: '',
  legal_name: '',
  email: '',
  phone: '',
  zip_code: '',
  street: '',
  street_number: '',
  complement: '',
  neighborhood: '',
  city: '',
  state: '',
  ibge_code: '',
  foreign_postal_code: '',
  foreign_state_province: '',
  foreign_country: '',
  foreign_country_code: '',
  no_nif_reason: '',
  municipal_registration: '',
  is_service_export: false,
  is_governmental: false,
  is_use_consumption: false,
  supply_type: 'prestacao_servico',
  ind_dest: '0',
  ibs_cbs_dest: null,
  has_intermediary: false,
  intermediary_data: null,
  default_amount: null,
  default_due_day: null,
  auto_send_email: false,
});

const createInitialPattern = (orgId: string): NfsePattern => {
  const initialService = createEmptyService(0);
  return {
    id: generateUuid(),
    org_id: orgId,
    client_id: '',
    pattern_name: '',
    is_active: true,
    emitter_company_name: '',
    emitter_cnpj: '',
    emitter_city: '',
    emitter_state: '',
    emitter_ibge_code: '',
    emitter_municipal_registration: '',
    emitter_tax_regime: '',
    simples_optant: 'nao_optante',
    simples_apuration_regime: '1',
    special_tax_regime: '0',
    dps_series: '1',
    dps_next_number: 1,
    contracted_monthly_qty: null,
    environment: 'homologacao',
    transmission_provider: 'sefin_nacional',
    has_intermediary: false,
    intermediary_data: null,
    credential_mode: 'contador_procuracao',
    cert_subject: '',
    cert_cnpj: '',
    cert_valid_until: '',
    procuracao_valid_until: '',
    portal_username: '',
    has_secret_configured: false,
    credential_verified: false,
    services: [initialService],
    recipients: [],
  };
};

const inferSimplesOptant = (taxRegime?: string): NfsePattern['simples_optant'] => {
  if (!taxRegime) return 'nao_optante';
  if (taxRegime === 'mei') return 'mei';
  if (taxRegime.startsWith('simples')) return 'me_epp';
  return 'nao_optante';
};

export const NfsePatternFormModal: React.FC<NfsePatternFormModalProps> = ({
  isOpen,
  onClose,
  orgId,
  userId,
  clients,
  existingPatternIdsByClient,
  editingPattern,
  onSaved,
}) => {
  const { addToast } = useToast();
  const [activeTab, setActiveTab] = useState<PatternFormTab>('prestador');
  const [activeServiceSubTab, setActiveServiceSubTab] = useState<ServiceDetailSubTab>('geral');
  const [activeRecipientSubTab, setActiveRecipientSubTab] = useState<RecipientDetailSubTab>('cadastro');
  const [form, setForm] = useState<NfsePattern>(() => createInitialPattern(orgId));
  const [selectedServiceIndex, setSelectedServiceIndex] = useState(0);
  const [selectedRecipientIndex, setSelectedRecipientIndex] = useState(0);
  const [issSimBaseValue, setIssSimBaseValue] = useState(1000);
  const [fedSimBaseValue, setFedSimBaseValue] = useState(1000);
  const [isSearchingRecipientCnpj, setIsSearchingRecipientCnpj] = useState(false);
  const [isSearchingRecipientCep, setIsSearchingRecipientCep] = useState(false);
  const [certFile, setCertFile] = useState<File | null>(null);
  const [certPassword, setCertPassword] = useState('');
  const [portalPassword, setPortalPassword] = useState('');
  const [isValidatingCert, setIsValidatingCert] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isEditingIssLocations, setIsEditingIssLocations] = useState(false);
  const [issIncidenceSameAsSupply, setIssIncidenceSameAsSupply] = useState(true);
  const certInputRef = useRef<HTMLInputElement>(null);
  const [previewTagValues, setPreviewTagValues] = useState<NfseTagValues>(() => {
    const now = new Date();
    const monthStr = String(now.getMonth() + 1).padStart(2, '0');
    const yearStr = String(now.getFullYear());
    const nextMonthDate = new Date(now.getFullYear(), now.getMonth() + 1, 10);
    const dueStr = `10/${String(nextMonthDate.getMonth() + 1).padStart(2, '0')}/${nextMonthDate.getFullYear()}`;
    return {
      competencia: `${monthStr}/${yearStr}`,
      periodo: `${monthStr}/${yearStr}`,
      vencimento: dueStr,
      razao_prestador: 'Prestador Ltda',
    };
  });

  const [isLoadingMunicipalParams, setIsLoadingMunicipalParams] = useState(false);
  const [municipalParamsResult, setMunicipalParamsResult] = useState<NfseMunicipalParamsResult | null>(null);

  const buscadorNcmCtribMunUrl = useMemo(() => {
    const base = 'https://buscadorncm.com.br/nfse/ctribmun';
    const activeSvc = form.services[selectedServiceIndex] || form.services[0];
    const ibge = (activeSvc?.iss_incidence_ibge || form.emitter_ibge_code || '')
      .replace(/\D/g, '')
      .slice(0, 7);
    const cTribNacDigits = (activeSvc?.national_code || '').replace(/\D/g, '').slice(0, 6);
    const formattedSvc =
      cTribNacDigits.length === 6
        ? `${cTribNacDigits.slice(0, 2)}.${cTribNacDigits.slice(2, 4)}.${cTribNacDigits.slice(4, 6)}`
        : (activeSvc?.national_code || '').trim();
    const params = new URLSearchParams();
    if (ibge.length === 7) params.set('cidade', ibge);
    if (formattedSvc) params.set('q', formattedSvc);
    const qs = params.toString();
    return qs ? `${base}?${qs}` : base;
  }, [form.services, selectedServiceIndex, form.emitter_ibge_code]);

  useEffect(() => {
    if (!isOpen) return;
    setActiveTab('prestador');
    setActiveServiceSubTab('geral');
    setActiveRecipientSubTab('cadastro');
    setSelectedServiceIndex(0);
    setSelectedRecipientIndex(0);
    setIsEditingIssLocations(false);
    setMunicipalParamsResult(null);
    setCertFile(null);
    setCertPassword('');
    setPortalPassword('');

    if (editingPattern) {
      setForm({
        ...editingPattern,
        services:
          editingPattern.services.length > 0
            ? editingPattern.services
            : [
                createEmptyService(0, {
                  city: editingPattern.emitter_city,
                  state: editingPattern.emitter_state,
                  ibge: editingPattern.emitter_ibge_code,
                }),
              ],
        recipients: editingPattern.recipients || [],
      });
    } else {
      setForm(createInitialPattern(orgId));
    }
  }, [isOpen, editingPattern, orgId]);

  const availableClients = useMemo(() => {
    return clients.filter((c) => {
      if (editingPattern && c.id === editingPattern.client_id) return true;
      return !existingPatternIdsByClient.has(c.id);
    });
  }, [clients, existingPatternIdsByClient, editingPattern]);

  const selectedClient = useMemo(
    () => clients.find((c) => c.id === form.client_id) || null,
    [clients, form.client_id]
  );

  useEffect(() => {
    const emitterName = selectedClient?.companyName || form.emitter_company_name;
    if (emitterName) {
      setPreviewTagValues((prev) => ({ ...prev, razao_prestador: emitterName }));
    }
  }, [selectedClient, form.emitter_company_name]);

  const handleSelectEmitterClient = async (clientId: string) => {
    const client = clients.find((c) => c.id === clientId);
    if (!client) return;

    const cleanCnpj = normalizeDocumentDigits(client.document);
    const regimeCode = client.tax_regime || '';
    const city = client.city || '';
    const state = client.state || '';

    setForm((prev) => ({
      ...prev,
      client_id: client.id,
      pattern_name: `Padrão ${client.tradeName || client.companyName}`,
      emitter_company_name: client.companyName,
      emitter_cnpj: cleanCnpj,
      emitter_city: city,
      emitter_state: state,
      emitter_municipal_registration: client.municipal_registration || '',
      emitter_tax_regime: regimeCode,
      simples_optant: inferSimplesOptant(regimeCode),
      dps_series: client.nfse_series || prev.dps_series || '1',
      services: prev.services.map((svc) => ({
        ...svc,
        iss_supply_city: svc.iss_supply_city || city,
        iss_supply_state: svc.iss_supply_state || state,
        iss_incidence_city: svc.iss_incidence_city || city,
        iss_incidence_state: svc.iss_incidence_state || state,
      })),
      credential_verified: prev.client_id === client.id ? prev.credential_verified : false,
      cert_cnpj: prev.client_id === client.id ? prev.cert_cnpj : '',
    }));

    // Preenche código IBGE automaticamente caso o prestador possua CEP cadastrado
    const cepDigits = normalizeDocumentDigits(client.zip_code);
    if (cepDigits.length === 8) {
      try {
        const res = await fetch(`https://viacep.com.br/ws/${cepDigits}/json/`);
        if (res.ok) {
          const viaCep = await res.json();
          if (viaCep?.ibge) {
            const ibge = String(viaCep.ibge);
            setForm((prev) =>
              prev.client_id === client.id
                ? {
                    ...prev,
                    emitter_ibge_code: prev.emitter_ibge_code || ibge,
                    services: prev.services.map((svc) => ({
                      ...svc,
                      iss_supply_ibge: svc.iss_supply_ibge || ibge,
                      iss_incidence_ibge: svc.iss_incidence_ibge || ibge,
                    })),
                  }
                : prev
            );
          }
        }
      } catch {
        // Preenchimento opcional silencioso
      }
    }
  };

  const currentService = form.services[selectedServiceIndex] || form.services[0];
  const currentRecipient = form.recipients[selectedRecipientIndex] || null;

  // Tomador de referência (vinculado ao serviço atual ou primeiro com município preenchido) para atalho rápido no ISSQN
  const referenceRecipientLocation = useMemo(() => {
    const hasLocation = (r: NfseRecipient) =>
      Boolean((r.city || '').trim() || (r.ibge_code || '').replace(/\D/g, ''));
    const linked = currentService
      ? form.recipients.find((r) => r.linked_service_id === currentService.id && hasLocation(r))
      : undefined;
    return linked || form.recipients.find(hasLocation) || null;
  }, [form.recipients, currentService]);

  const applyRecipientLocationToIss = async (target: 'both' | 'incidence') => {
    if (!referenceRecipientLocation) return;
    let city = (referenceRecipientLocation.city || '').trim();
    let state = (referenceRecipientLocation.state || '').trim().toUpperCase().slice(0, 2);
    let ibge = (referenceRecipientLocation.ibge_code || '').replace(/\D/g, '').slice(0, 7);

    // Se o tomador tiver cidade/UF mas ainda não tiver código IBGE salvo, resolve automaticamente pela base oficial IBGE
    if (ibge.length !== 7 && city) {
      try {
        const list = await loadIbgeMunicipalities();
        const match = findIbgeMunicipalityByNameAndState(list, city, state);
        if (match) {
          city = match.name;
          state = match.state;
          ibge = match.ibge;
        }
      } catch {
        // Segue com os dados disponíveis do tomador
      }
    }

    if (target === 'both') {
      updateCurrentService({
        iss_supply_city: city,
        iss_supply_state: state,
        iss_supply_ibge: ibge,
        iss_incidence_city: city,
        iss_incidence_state: state,
        iss_incidence_ibge: ibge,
      });
    } else {
      updateCurrentService({
        iss_incidence_city: city,
        iss_incidence_state: state,
        iss_incidence_ibge: ibge,
      });
    }
  };

  // Sincroniza o estado do editor de locais ao alternar o serviço selecionado
  useEffect(() => {
    if (!currentService) return;
    const sameLocation =
      (currentService.iss_supply_city || '').trim().toLowerCase() ===
        (currentService.iss_incidence_city || '').trim().toLowerCase() &&
      (currentService.iss_supply_state || '').trim().toUpperCase() ===
        (currentService.iss_incidence_state || '').trim().toUpperCase() &&
      (currentService.iss_supply_ibge || '').replace(/\D/g, '') ===
        (currentService.iss_incidence_ibge || '').replace(/\D/g, '');
    setIssIncidenceSameAsSupply(sameLocation);
    setIsEditingIssLocations(false);
  }, [currentService?.id]);

  // Diagnóstico dos campos obrigatórios de Local do Fornecimento e Incidência ISSQN
  const issLocationStatus = useMemo(() => {
    if (!currentService) {
      return {
        supplyCity: '',
        supplyState: '',
        supplyIbge: '',
        incidenceCity: '',
        incidenceState: '',
        incidenceIbge: '',
        isSameLocation: true,
        supplyCityMissing: false,
        supplyStateMissing: false,
        supplyIbgeInvalid: false,
        incidenceCityMissing: false,
        incidenceStateMissing: false,
        incidenceIbgeInvalid: false,
        missingItems: [] as string[],
        hasMissing: false,
        onlyIbgeMissing: false,
      };
    }

    const supplyCountry = (currentService.iss_supply_country_code || 'BR').trim().toUpperCase();
    const isForeignSupply = supplyCountry !== 'BR';

    const supplyCity = (currentService.iss_supply_city || '').trim();
    const supplyState = (currentService.iss_supply_state || '').trim().toUpperCase();
    const supplyIbge = (currentService.iss_supply_ibge || '').replace(/\D/g, '');

    const incidenceCity = (currentService.iss_incidence_city || '').trim();
    const incidenceState = (currentService.iss_incidence_state || '').trim().toUpperCase();
    const incidenceIbge = (currentService.iss_incidence_ibge || '').replace(/\D/g, '');

    const isSameLocation =
      !isForeignSupply &&
      issIncidenceSameAsSupply &&
      supplyCity.toLowerCase() === incidenceCity.toLowerCase() &&
      supplyState === incidenceState &&
      supplyIbge === incidenceIbge;

    const supplyCityMissing = !isForeignSupply && !supplyCity;
    const supplyStateMissing = !isForeignSupply && supplyState.length !== 2;
    const supplyIbgeInvalid = !isForeignSupply && supplyIbge.length !== 7;

    const incidenceCityMissing = !isForeignSupply && !isSameLocation && !incidenceCity;
    const incidenceStateMissing = !isForeignSupply && !isSameLocation && incidenceState.length !== 2;
    const incidenceIbgeInvalid = !isForeignSupply && !isSameLocation && incidenceIbge.length !== 7;

    const missingItems: string[] = [];
    if (supplyCityMissing) missingItems.push('Município do Fornecimento');
    if (supplyStateMissing) missingItems.push('UF do Fornecimento');
    if (supplyIbgeInvalid) {
      missingItems.push(
        supplyIbge.length === 0
          ? 'Código IBGE do Fornecimento'
          : 'Código IBGE do Fornecimento (precisa ter 7 dígitos)'
      );
    }
    if (!isSameLocation) {
      if (incidenceCityMissing) missingItems.push('Município de Incidência do ISSQN');
      if (incidenceStateMissing) missingItems.push('UF de Incidência do ISSQN');
      if (incidenceIbgeInvalid) {
        missingItems.push(
          incidenceIbge.length === 0
            ? 'Código IBGE de Incidência do ISSQN'
            : 'Código IBGE de Incidência do ISSQN (precisa ter 7 dígitos)'
        );
      }
    }

    const onlyIbgeMissing =
      missingItems.length > 0 &&
      !supplyCityMissing &&
      !supplyStateMissing &&
      !incidenceCityMissing &&
      !incidenceStateMissing;

    return {
      supplyCity,
      supplyState,
      supplyIbge,
      incidenceCity,
      incidenceState,
      incidenceIbge,
      isSameLocation,
      supplyCityMissing,
      supplyStateMissing,
      supplyIbgeInvalid,
      incidenceCityMissing,
      incidenceStateMissing,
      incidenceIbgeInvalid,
      missingItems,
      hasMissing: missingItems.length > 0,
      onlyIbgeMissing,
    };
  }, [currentService, issIncidenceSameAsSupply]);

  const updateCurrentService = (patch: Partial<NfseServiceItem>) => {
    setForm((prev) => {
      const next = [...prev.services];
      const currentSvc = next[selectedServiceIndex];
      if (!currentSvc) return prev;
      next[selectedServiceIndex] = { ...currentSvc, ...patch };

      const switchedToExport =
        patch.iss_operation_nature === 'exportacao' && currentSvc.iss_operation_nature !== 'exportacao';
      const nextRecipients = switchedToExport
        ? prev.recipients.map((r) =>
            r.linked_service_id === currentSvc.id
              ? {
                  ...r,
                  is_service_export: true,
                  supply_type: 'exportacao_servico',
                  document_type: 'NIF' as const,
                }
              : r
          )
        : prev.recipients;

      return { ...prev, services: next, recipients: nextRecipients };
    });
  };

  const handleAddService = () => {
    setForm((prev) => {
      const nextIndex = prev.services.length;
      const newSvc = createEmptyService(nextIndex, {
        city: prev.emitter_city,
        state: prev.emitter_state,
        ibge: prev.emitter_ibge_code,
      });
      setSelectedServiceIndex(nextIndex);
      setActiveServiceSubTab('geral');
      return { ...prev, services: [...prev.services, newSvc] };
    });
  };

  const handleRemoveService = (idx: number) => {
    if (form.services.length <= 1) {
      addToast('warning', 'Atenção', 'O padrão precisa ter ao menos 1 serviço cadastrado.');
      return;
    }
    const removedId = form.services[idx]?.id;
    setForm((prev) => {
      const nextServices = prev.services.filter((_, i) => i !== idx);
      const nextRecipients = prev.recipients.map((r) =>
        r.linked_service_id === removedId ? { ...r, linked_service_id: nextServices[0]?.id || null } : r
      );
      return { ...prev, services: nextServices, recipients: nextRecipients };
    });
    setSelectedServiceIndex((prevIdx) => Math.max(0, Math.min(prevIdx, form.services.length - 2)));
  };

  const updateCurrentRecipient = (patch: Partial<NfseRecipient>) => {
    setForm((prev) => {
      const next = [...prev.recipients];
      if (!next[selectedRecipientIndex]) return prev;
      next[selectedRecipientIndex] = { ...next[selectedRecipientIndex], ...patch };
      return { ...prev, recipients: next };
    });
  };

  const handleAddRecipient = () => {
    const defaultService = form.services[0] || null;
    const baseRecipient = createEmptyRecipient(defaultService?.id || null);
    const newRecipient: NfseRecipient =
      defaultService?.iss_operation_nature === 'exportacao'
        ? {
            ...baseRecipient,
            is_service_export: true,
            supply_type: 'exportacao_servico',
            document_type: 'NIF',
          }
        : baseRecipient;

    setForm((prev) => {
      const nextIndex = prev.recipients.length;
      setSelectedRecipientIndex(nextIndex);
      setActiveRecipientSubTab('cadastro');
      return { ...prev, recipients: [...prev.recipients, newRecipient] };
    });
  };

  const handleSelectRecipientService = (serviceId: string) => {
    const nextServiceId = serviceId || null;
    const linkedSvc = nextServiceId ? form.services.find((s) => s.id === nextServiceId) : null;
    if (linkedSvc?.iss_operation_nature === 'exportacao') {
      updateCurrentRecipient({
        linked_service_id: nextServiceId,
        is_service_export: true,
        supply_type: 'exportacao_servico',
        document_type: 'NIF',
      });
      return;
    }
    updateCurrentRecipient({ linked_service_id: nextServiceId });
  };

  const handleRemoveRecipient = (idx: number) => {
    setForm((prev) => ({
      ...prev,
      recipients: prev.recipients.filter((_, i) => i !== idx),
    }));
    setSelectedRecipientIndex((prevIdx) => Math.max(0, Math.min(prevIdx, form.recipients.length - 2)));
  };

  const handleSearchRecipientCnpj = async () => {
    if (!currentRecipient) return;
    const cnpj = normalizeDocumentDigits(currentRecipient.document_number);
    if (cnpj.length !== 14) {
      addToast('warning', 'CNPJ inválido', 'Informe um CNPJ válido com 14 dígitos para buscar.');
      return;
    }

    try {
      setIsSearchingRecipientCnpj(true);
      const { data, error } = await supabase.functions.invoke('fetch-cnpj', { body: { cnpj } });
      if (error || !data || data.error) {
        throw new Error(error?.message || data?.error || 'Não foi possível consultar este CNPJ.');
      }

      updateCurrentRecipient({
        document_type: 'CNPJ',
        document_number: cnpj,
        legal_name: toTitleCase(String(data.razao_social || '').trim()) || currentRecipient.legal_name,
        email: data.email ? String(data.email).trim().toLowerCase() : currentRecipient.email,
        phone: data.ddd_telefone_1 || currentRecipient.phone,
        zip_code: data.cep ? String(data.cep).replace(/\D/g, '') : currentRecipient.zip_code,
        street: toTitleCase(String(data.logradouro || '').trim()) || currentRecipient.street,
        street_number: data.numero ? String(data.numero).trim() : currentRecipient.street_number,
        complement: toTitleCase(String(data.complemento || '').trim()) || currentRecipient.complement,
        neighborhood: toTitleCase(String(data.bairro || '').trim()) || currentRecipient.neighborhood,
        city: toTitleCase(String(data.municipio || '').trim()) || currentRecipient.city,
        state: data.uf ? String(data.uf).trim().toUpperCase() : currentRecipient.state,
        ibge_code: data.codigo_municipio_ibge ? String(data.codigo_municipio_ibge) : currentRecipient.ibge_code,
      });
      addToast('success', 'CNPJ localizado', 'Dados cadastrais do tomador preenchidos automaticamente.');
    } catch (err: any) {
      addToast('error', 'Consulta CNPJ', err?.message || 'Falha ao consultar CNPJ.');
    } finally {
      setIsSearchingRecipientCnpj(false);
    }
  };

  const handleSearchRecipientCep = async (cepOverride?: string) => {
    if (!currentRecipient || currentRecipient.document_type === 'NIF') return;
    const cepDigits = normalizeDocumentDigits(cepOverride ?? currentRecipient.zip_code);
    if (cepDigits.length !== 8) {
      addToast('warning', 'CEP inválido', 'Informe um CEP válido com 8 dígitos para buscar.');
      return;
    }

    try {
      setIsSearchingRecipientCep(true);
      const addr = await lookupAddressByCep(cepDigits);
      updateCurrentRecipient({
        zip_code: addr.zipCode,
        street: addr.street || currentRecipient.street,
        complement: currentRecipient.complement || addr.complement,
        neighborhood: addr.neighborhood || currentRecipient.neighborhood,
        city: addr.city || currentRecipient.city,
        state: addr.state || currentRecipient.state,
        ibge_code: addr.ibge || currentRecipient.ibge_code,
      });
      addToast('success', 'Endereço localizado', `${addr.city}/${addr.state} preenchido automaticamente pelo CEP.`);
    } catch (err: any) {
      addToast('error', 'Consulta CEP', err?.message || 'Não foi possível consultar este CEP.');
    } finally {
      setIsSearchingRecipientCep(false);
    }
  };

  const handleValidateClientCertificate = async () => {
    if (!certFile || !certPassword) {
      addToast('warning', 'Dados incompletos', 'Selecione o arquivo .pfx/.p12 e informe a senha do certificado.');
      return;
    }
    if (!selectedClient) {
      addToast('warning', 'Prestador obrigatório', 'Selecione o Prestador na aba #1 antes de validar o certificado.');
      return;
    }

    try {
      setIsValidatingCert(true);
      const certData = await readA1Certificate(certFile, certPassword);
      const clientDigits = normalizeDocumentDigits(selectedClient.document);
      const certDigits = normalizeDocumentDigits(certData.document);

      if (certDigits && clientDigits && certDigits !== clientDigits) {
        setForm((prev) => ({
          ...prev,
          credential_verified: false,
          cert_subject: certData.companyName,
          cert_cnpj: certDigits,
          cert_valid_until: certData.validTo,
        }));
        addToast(
          'error',
          'CNPJ incompatível (Trava de Segurança)',
          `Este certificado pertence ao documento ${formatCpfCnpjDisplay(certDigits)}, diferente do prestador ${formatCpfCnpjDisplay(clientDigits)}.`
        );
        return;
      }

      setForm((prev) => ({
        ...prev,
        cert_subject: certData.companyName,
        cert_cnpj: certDigits || clientDigits,
        cert_valid_until: certData.validTo,
        has_secret_configured: true,
        credential_verified: true,
      }));
      addToast('success', 'Certificado validado', 'CNPJ do certificado A1 confere com o Prestador selecionado.');
    } catch (err: any) {
      addToast('error', 'Certificado inválido', err?.message || 'Não foi possível ler o certificado A1.');
    } finally {
      setIsValidatingCert(false);
    }
  };

  const issPreview = useMemo(() => {
    if (!currentService) {
      return calculateNfseTaxes({
        grossAmount: issSimBaseValue,
        issBasePercent: 100,
        issDeductionMode: 'valor',
        issDeductionValue: 0,
        issRate: 0,
        issRetained: false,
        issOperationNature: 'tributavel',
        approxTaxRate: 0,
        irrfBasePercent: 100,
        irrfRate: 0,
        inssBasePercent: 100,
        inssRate: 0,
        csrfBasePercent: 100,
        csrfRate: 0,
        pisCofinsCsllType: '0',
        deductFederalFromNet: false,
      });
    }

    return calculateNfseTaxes({
      grossAmount: issSimBaseValue,
      issBasePercent: currentService.iss_base_percent,
      issDeductionMode: currentService.iss_deduction_mode,
      issDeductionValue: currentService.iss_deduction_value,
      issRate: currentService.iss_rate,
      issRetained: currentService.iss_retained,
      issOperationNature: currentService.iss_operation_nature,
      approxTaxRate: currentService.approx_tax_rate,
      irrfBasePercent: 100,
      irrfRate: 0,
      inssBasePercent: 100,
      inssRate: 0,
      csrfBasePercent: 100,
      csrfRate: 0,
      pisCofinsCsllType: '0',
      deductFederalFromNet: false,
      simplesOptant: form.simples_optant,
      simplesApurationRegime: form.simples_apuration_regime,
    });
  }, [issSimBaseValue, currentService, form.simples_optant, form.simples_apuration_regime]);

  const federalPreview = useMemo(() => {
    if (!currentService) {
      return calculateNfseTaxes({
        grossAmount: fedSimBaseValue,
        issBasePercent: 100,
        issDeductionMode: 'valor',
        issDeductionValue: 0,
        issRate: 0,
        issRetained: false,
        issOperationNature: 'tributavel',
        approxTaxRate: 0,
        irrfBasePercent: 100,
        irrfRate: 0,
        inssBasePercent: 100,
        inssRate: 0,
        csrfBasePercent: 100,
        csrfRate: 0,
        pisCofinsCsllType: '0',
        deductFederalFromNet: true,
      });
    }

    return calculateNfseTaxes({
      grossAmount: fedSimBaseValue,
      issBasePercent: 100,
      issDeductionMode: 'valor',
      issDeductionValue: 0,
      issRate: 0,
      issRetained: false,
      issOperationNature: 'tributavel',
      approxTaxRate: 0,
      irrfBasePercent: 100,
      irrfRate: currentService.irrf_rate,
      inssBasePercent: currentService.inss_base_percent,
      inssDeductionMode: currentService.inss_deduction_mode,
      inssDeductionValue: currentService.inss_deduction_value,
      inssRate: currentService.inss_rate,
      csrfBasePercent: 100,
      csrfRate: currentService.csrf_rate,
      pisRate: currentService.pis_rate,
      cofinsRate: currentService.cofins_rate,
      csllRate: currentService.csll_rate,
      pisCofinsCsllType: currentService.pis_cofins_csll_type,
      deductFederalFromNet: currentService.deduct_federal_from_net,
      retainFederalForPf: currentService.retain_federal_for_pf,
      retainIrrfBelow10: currentService.retain_irrf_below_10,
      retainCsrfBelow10: currentService.retain_csrf_below_10,
    });
  }, [fedSimBaseValue, currentService]);

  const handleSave = async () => {
    if (!selectedClient) {
      setActiveTab('prestador');
      addToast('warning', 'Prestador obrigatório', 'Selecione o cliente Prestador na aba #1.');
      return;
    }

    const emptyNationalCodeIdx = form.services.findIndex((s) => !s.national_code.trim());
    if (emptyNationalCodeIdx !== -1) {
      setActiveTab('servico');
      setActiveServiceSubTab('geral');
      setSelectedServiceIndex(emptyNationalCodeIdx);
      addToast('warning', 'Código Nacional obrigatório', `Informe o Código Nacional do Serviço ${emptyNationalCodeIdx + 1}.`);
      return;
    }

    const invalidRecipientIdx = form.recipients.findIndex((r) => !r.legal_name.trim() || !r.document_number.trim());
    if (invalidRecipientIdx !== -1) {
      setActiveTab('tomador');
      setActiveRecipientSubTab('cadastro');
      setSelectedRecipientIndex(invalidRecipientIdx);
      addToast('warning', 'Tomador incompleto', `Informe Razão Social e Documento no Tomador ${invalidRecipientIdx + 1}.`);
      return;
    }

    if (form.credential_mode === 'certificado_cliente' && form.cert_cnpj) {
      if (normalizeDocumentDigits(form.cert_cnpj) !== normalizeDocumentDigits(selectedClient.document)) {
        setActiveTab('credenciais');
        addToast('error', 'Trava de Segurança', 'O certificado A1 anexado não pertence ao CNPJ do Prestador.');
        return;
      }
    }

    try {
      setIsSaving(true);
      const updatedForm: NfsePattern = {
        ...form,
        has_secret_configured:
          form.has_secret_configured ||
          (form.credential_mode === 'portal_nacional' && Boolean(form.portal_username && portalPassword)) ||
          form.credential_mode === 'contador_procuracao',
        credential_verified:
          form.credential_verified ||
          form.credential_mode === 'contador_procuracao' ||
          (form.credential_mode === 'portal_nacional' && Boolean(form.portal_username)),
      };

      const saved = await saveNfsePattern({
        pattern: updatedForm,
        officialClient: selectedClient,
        userId,
      });

      addToast('success', 'Padrão NFS-e salvo', `Configuração de ${selectedClient.tradeName || selectedClient.companyName} salva com sucesso.`);
      onSaved(saved);
      onClose();
    } catch (err: any) {
      addToast('error', 'Erro ao salvar padrão', err?.message || 'Não foi possível salvar o padrão NFS-e.');
    } finally {
      setIsSaving(false);
    }
  };

  const tabs: { id: PatternFormTab; num: string; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'prestador', num: '#1', label: 'Prestador', icon: <Building2 size={14} /> },
    { id: 'servico', num: '#2', label: 'Serviço', icon: <Briefcase size={14} />, badge: form.services.length },
    { id: 'tomador', num: '#3', label: 'Tomador', icon: <Users size={14} />, badge: form.recipients.length },
    { id: 'credenciais', num: '#4', label: 'Credenciais', icon: <ShieldCheck size={14} /> },
  ];

  const recipientStatus = useMemo(() => {
    if (!currentRecipient) {
      return {
        missingGeral: [] as string[],
        missingAddress: [] as string[],
        missingCadastro: [] as string[],
        hasAddressComplete: false,
        hasSpecialFiscal: false,
        activeSpecialConditionsCount: 0,
        hasBillingConfig: false,
        hasFornecimentoConfig: false,
      };
    }

    const missingGeral: string[] = [];
    if (!currentRecipient.document_number.trim()) missingGeral.push('Documento');
    if (!currentRecipient.legal_name.trim()) missingGeral.push('Razão Social / Nome');

    const missingAddress: string[] = [];
    if (currentRecipient.document_type === 'NIF') {
      if (!currentRecipient.city.trim()) missingAddress.push('Cidade');
      if (!currentRecipient.foreign_country.trim()) missingAddress.push('País');
      if (currentRecipient.foreign_country_code.trim().length !== 2) missingAddress.push('ISO País (2 letras)');
    } else {
      const ibgeDigits = (currentRecipient.ibge_code || '').replace(/\D/g, '');
      if (!currentRecipient.city.trim()) missingAddress.push('Município');
      if (currentRecipient.state.trim().length !== 2) missingAddress.push('UF');
      if (ibgeDigits.length !== 7) {
        missingAddress.push(ibgeDigits.length === 0 ? 'Código IBGE' : 'Código IBGE (7 dígitos)');
      }
    }

    const activeSpecialConditionsCount =
      (currentRecipient.is_governmental ? 1 : 0) +
      (currentRecipient.is_service_export ? 1 : 0) +
      (currentRecipient.is_use_consumption ? 1 : 0);

    const currentLinkedServices = normalizeRecipientLinkedServices(
      currentRecipient.linked_services,
      currentRecipient.linked_service_id,
      currentRecipient.default_amount,
      currentRecipient.default_due_day
    );
    const hasBillingConfig = Boolean(
      currentLinkedServices.length > 0 ||
        currentRecipient.default_amount !== null ||
        currentRecipient.default_due_day !== null
    );

    const hasFornecimentoConfig = Boolean(
      (currentRecipient.ind_dest && currentRecipient.ind_dest !== '0') ||
        currentRecipient.has_intermediary
    );

    return {
      missingGeral,
      missingAddress,
      missingCadastro: [...missingGeral, ...missingAddress],
      hasAddressComplete: missingAddress.length === 0,
      hasSpecialFiscal: activeSpecialConditionsCount > 0,
      activeSpecialConditionsCount,
      hasBillingConfig,
      hasFornecimentoConfig,
    };
  }, [currentRecipient]);

  const recipientSubTabs: {
    id: RecipientDetailSubTab;
    label: string;
    icon: React.ReactNode;
    highlight?: boolean;
    warningTooltip?: string;
  }[] = [
    {
      id: 'cadastro',
      label: 'Cadastro',
      icon: <FileText size={13} />,
      highlight: recipientStatus.missingCadastro.length === 0,
      warningTooltip:
        recipientStatus.missingCadastro.length > 0
          ? `Pendências no cadastro: ${recipientStatus.missingCadastro.join(', ')}`
          : undefined,
    },
    {
      id: 'fiscal',
      label: 'Serviço Padrão',
      icon: <Receipt size={13} />,
      highlight: recipientStatus.hasBillingConfig,
    },
    {
      id: 'fornecimento',
      label: 'Participantes',
      icon: <Users size={13} />,
      highlight: recipientStatus.hasFornecimentoConfig,
    },
  ];

  const serviceSubTabs: {
    id: ServiceDetailSubTab;
    label: string;
    icon: React.ReactNode;
    highlight?: boolean;
    warningTooltip?: string;
  }[] = [
    { id: 'geral', label: 'Dados & Descrição', icon: <FileText size={13} /> },
    {
      id: 'issqn',
      label: 'ISSQN',
      icon: <Calculator size={13} />,
      warningTooltip: issLocationStatus.hasMissing
        ? `Pendências nos locais do ISSQN: ${issLocationStatus.missingItems.join(', ')}`
        : undefined,
    },
    { id: 'retencao', label: 'Retenção Federal', icon: <Landmark size={13} /> },
    { id: 'ibs_cbs', label: 'IBS e CBS', icon: <Tag size={13} /> },
    {
      id: 'exportacao',
      label: 'Exportação',
      icon: <Globe size={13} />,
      highlight: currentService?.iss_operation_nature === 'exportacao',
    },
  ];

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="7xl"
      backdropClassName="bg-slate-950/15 dark:bg-slate-950/35 backdrop-blur-sm"
      footerClassName="glass-card-inset"
      title={
        <div className="flex items-center gap-3">
          <div className="p-2 bg-slate-50 dark:bg-slate-800/50 glass-control-pill border border-slate-100 dark:border-slate-700/50 rounded-lg flex-shrink-0 shadow-sm">
            <Briefcase size={18} className="text-slate-500 dark:text-slate-400" />
          </div>
          <div className="flex flex-col">
            <h1 className="text-xs sm:text-sm font-black text-slate-500 dark:text-slate-400 tracking-[0.3em] uppercase leading-none">
              {editingPattern ? 'Editar Padrão NFS-e' : 'Novo Padrão NFS-e'}
            </h1>
            <div className="h-0.5 w-6 bg-indigo-500/30 dark:bg-indigo-400/20 mt-1.5 rounded-full" />
            <span className="text-[11px] text-slate-400 dark:text-slate-400 font-medium mt-1 tracking-tight">
              Estruture prestador, serviços com tributação individual (ISSQN, Retenções e IBS/CBS), tomadores e credenciais.
            </span>
          </div>
        </div>
      }
      footer={
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 w-full">
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            {selectedClient ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 font-medium">
                <Lock size={12} />
                CNPJ Travado: {formatCpfCnpjDisplay(selectedClient.document)}
              </span>
            ) : (
              <span>Selecione o Prestador na aba #1</span>
            )}
          </div>
          <div className="flex items-center gap-2.5 justify-end">
            <Button variant="ghost" onClick={onClose} disabled={isSaving} className="glass-control-pill">
              Cancelar
            </Button>
            <Button onClick={handleSave} loading={isSaving} icon={<CheckCircle2 size={16} />}>
              Salvar Padrão NFS-e
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-5">
        {/* Barra das 4 Abas Principais (#1 a #4) */}
        <div className="flex flex-wrap gap-1.5 p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/70 glass-chat-tab-bar">
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  isActive
                    ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm glass-chat-tab-active'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white/60 dark:hover:bg-slate-800'
                }`}
              >
                <span className="text-[10px] font-black opacity-75">{tab.num}</span>
                {tab.icon}
                <span>{tab.label}</span>
                {tab.badge !== undefined && (
                  <span className="ml-0.5 px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-indigo-100 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300">
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* #1 PRESTADOR */}
        {activeTab === 'prestador' && (
          <div className="space-y-4">
            {/* Cartão Unificado do Prestador: Linha #1 (Destaque) + Linha #2 (Barra Integrada) */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/40 glass-card-inset overflow-hidden">
              {/* #1 Selecionar Prestador + Ambiente de Emissão */}
              <div className="p-4 sm:p-5 border-b border-slate-200/80 dark:border-white/10">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
                  <div className="lg:col-span-7 xl:col-span-8">
                    <SearchableSelect
                      label="Prestador (Cliente cadastrado no Task Account) *"
                      placeholder="Busque por Razão Social ou Fantasia..."
                      value={form.client_id}
                      disabled={Boolean(editingPattern)}
                      onChange={handleSelectEmitterClient}
                      triggerClassName="glass-chat-field"
                      options={availableClients.map((c) => ({
                        value: c.id,
                        label: c.companyName,
                      }))}
                    />
                  </div>
                  <div className="lg:col-span-5 xl:col-span-4">
                    <div className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between h-5">
                        <label className="text-xs font-medium text-slate-500 dark:text-slate-400 leading-none">
                          Ambiente de Emissão
                        </label>
                        <span
                          className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                            form.environment === 'producao'
                              ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-500/30'
                              : 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200/80 dark:border-amber-500/30'
                          }`}
                        >
                          {form.environment === 'producao' ? 'Validade Fiscal' : 'Sem Validade'}
                        </span>
                      </div>
                      <div className="h-10 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/80 glass-chat-tab-bar grid grid-cols-2 gap-1">
                        <Tooltip content="Homologação: ambiente de testes sem validade fiscal" position="top">
                          <button
                            type="button"
                            onClick={() => setForm((p) => ({ ...p, environment: 'homologacao' }))}
                            className={`w-full h-full rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                              form.environment === 'homologacao'
                                ? 'bg-white dark:bg-slate-900 text-amber-600 dark:text-amber-400 border border-amber-200/80 dark:border-amber-500/35 shadow-sm glass-chat-tab-active'
                                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                            }`}
                          >
                            <span
                              className={`w-2 h-2 rounded-full transition-colors ${
                                form.environment === 'homologacao'
                                  ? 'bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.55)]'
                                  : 'bg-slate-300 dark:bg-slate-600'
                              }`}
                            />
                            <span>Homologação</span>
                          </button>
                        </Tooltip>
                        <Tooltip content="Produção: transmissão oficial com validade fiscal" position="top">
                          <button
                            type="button"
                            onClick={() => setForm((p) => ({ ...p, environment: 'producao' }))}
                            className={`w-full h-full rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                              form.environment === 'producao'
                                ? 'bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 border border-emerald-200/80 dark:border-emerald-500/35 shadow-sm glass-chat-tab-active'
                                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                            }`}
                          >
                            <span
                              className={`w-2 h-2 rounded-full transition-colors ${
                                form.environment === 'producao'
                                  ? 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.55)]'
                                  : 'bg-slate-300 dark:bg-slate-600'
                              }`}
                            />
                            <span>Produção</span>
                          </button>
                        </Tooltip>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* #2 Faixa Integrada: CNPJ, IM, Cidade/UF, Regime e Código IBGE Prestador */}
              <div className="px-4 sm:px-5 py-3.5 bg-slate-100/45 dark:bg-slate-950/25 glass-chat-canvas">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 items-stretch">
                  <div className="lg:col-span-3 min-h-[54px] px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/60 border border-slate-200/80 dark:border-white/10 glass-chat-item flex flex-col justify-center">
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 leading-none">
                      <Lock size={10} className="text-emerald-500 shrink-0" />
                      CNPJ
                    </span>
                    <span className="text-xs font-semibold font-mono tabular-nums text-slate-800 dark:text-slate-100 truncate mt-1.5 leading-none">
                      {formatCpfCnpjDisplay(selectedClient?.document || form.emitter_cnpj) || 'Não selecionado'}
                    </span>
                  </div>

                  <div className="lg:col-span-2 min-h-[54px] px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-500/20 transition-all glass-chat-field flex flex-col justify-center">
                    <label
                      htmlFor="nfse-emitter-im"
                      className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 leading-none cursor-text truncate"
                    >
                      Inscrição Municipal (IM)
                    </label>
                    <input
                      id="nfse-emitter-im"
                      type="text"
                      value={form.emitter_municipal_registration}
                      onChange={(e) => setForm((p) => ({ ...p, emitter_municipal_registration: e.target.value }))}
                      placeholder="Ex.: 1234567"
                      className="w-full bg-transparent text-xs font-semibold text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none mt-1.5 leading-none"
                    />
                  </div>

                  <div className="lg:col-span-3 min-h-[54px] px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/60 border border-slate-200/80 dark:border-white/10 glass-chat-item flex flex-col justify-center">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 leading-none">
                      Cidade / UF
                    </span>
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate mt-1.5 leading-none">
                      {selectedClient?.city || form.emitter_city || '-'}
                      {selectedClient?.state || form.emitter_state ? ` / ${selectedClient?.state || form.emitter_state}` : ''}
                    </span>
                  </div>

                  <div className="lg:col-span-2 min-h-[54px] px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/60 border border-slate-200/80 dark:border-white/10 glass-chat-item flex flex-col justify-center">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 leading-none">
                      Regime
                    </span>
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate mt-1.5 leading-none">
                      {(selectedClient?.tax_regime && TAX_REGIME_LABELS[selectedClient.tax_regime]) ||
                        selectedClient?.tax_regime ||
                        'Não informado'}
                    </span>
                  </div>

                  <div className="lg:col-span-2 min-h-[54px] px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-500/20 transition-all glass-chat-field flex flex-col justify-center">
                    <div className="flex items-center justify-between gap-1">
                      <label
                        htmlFor="nfse-contracted-qty"
                        className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 leading-none cursor-text truncate"
                      >
                        Qtde. Contratada (mês)
                      </label>
                      <Tooltip
                        content="Franquia mensal de NFS-e contratada pelo cliente (considera notas Autorizadas + Canceladas). Deixe vazio para sem limite."
                        position="top"
                      >
                        <span className="text-[9px] font-bold text-indigo-500 dark:text-indigo-400 cursor-help leading-none">?</span>
                      </Tooltip>
                    </div>
                    <input
                      id="nfse-contracted-qty"
                      type="number"
                      min={0}
                      step={1}
                      value={form.contracted_monthly_qty ?? ''}
                      onChange={(e) => {
                        const raw = e.target.value.trim();
                        if (!raw) {
                          setForm((p) => ({ ...p, contracted_monthly_qty: null }));
                          return;
                        }
                        const parsed = Math.floor(Number(raw));
                        setForm((p) => ({
                          ...p,
                          contracted_monthly_qty: Number.isFinite(parsed) && parsed > 0 ? parsed : null,
                        }));
                      }}
                      placeholder="Sem limite"
                      className="w-full bg-transparent text-xs font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none mt-1.5 leading-none"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* #3 Série RPS/DPS, Próxima DPS, Simples Nacional, Apuração SN (condicional) e Regime Especial */}
            <div className="p-3.5 rounded-xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 glass-card-inset">
              <div
                className={`grid grid-cols-1 sm:grid-cols-2 gap-3 items-end ${
                  form.simples_optant === 'me_epp'
                    ? 'lg:grid-cols-[112px_112px_minmax(0,1fr)_minmax(0,1.15fr)_minmax(0,1fr)]'
                    : 'lg:grid-cols-[128px_128px_minmax(0,1fr)_minmax(0,1fr)]'
                }`}
              >
                <Input
                  label="Série RPS / DPS"
                  value={form.dps_series}
                  onChange={(e) => setForm((p) => ({ ...p, dps_series: e.target.value }))}
                  placeholder="1"
                  className="glass-chat-field"
                />
                <Input
                  label="Próxima DPS"
                  type="number"
                  min={1}
                  value={form.dps_next_number}
                  onChange={(e) => setForm((p) => ({ ...p, dps_next_number: Math.max(1, Number(e.target.value) || 1) }))}
                  className="glass-chat-field"
                />
                <Select
                  label="Optante Simples Nacional"
                  tooltip="Código opSimpNac exigido pela Sefin Nacional"
                  value={form.simples_optant}
                  onChange={(e) => setForm((p) => ({ ...p, simples_optant: e.target.value as NfsePattern['simples_optant'] }))}
                  options={SIMPLES_OPTANT_OPTIONS}
                  className="glass-chat-field"
                />
                {form.simples_optant === 'me_epp' && (
                  <div className="sm:col-span-2 lg:col-span-1">
                    <Select
                      label="Apuração SN (regApTribSN) *"
                      tooltip="Regime de Apuração dos Tributos no Simples Nacional (obrigatório na DPS para ME/EPP)"
                      value={form.simples_apuration_regime}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          simples_apuration_regime: e.target.value as NfsePattern['simples_apuration_regime'],
                        }))
                      }
                      options={SIMPLES_APURATION_REGIME_OPTIONS}
                      className="glass-chat-field ring-1 ring-indigo-500/20"
                    />
                  </div>
                )}
                <Select
                  label="Regime Especial de Tributação"
                  value={form.special_tax_regime}
                  onChange={(e) => setForm((p) => ({ ...p, special_tax_regime: e.target.value }))}
                  options={SPECIAL_TAX_REGIME_OPTIONS}
                  className="glass-chat-field"
                />
              </div>
            </div>

            {/* Provedor de Transmissão + Código IBGE do Prestador */}
            <div className="p-3.5 rounded-xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 glass-card-inset space-y-3">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-end">
                <div className="lg:col-span-8">
                  <Select
                    label="Provedor de Transmissão da NFS-e"
                    value={form.transmission_provider || 'sefin_nacional'}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        transmission_provider: e.target.value as NfsePattern['transmission_provider'],
                      }))
                    }
                    options={TRANSMISSION_PROVIDER_OPTIONS}
                    className="glass-chat-field"
                  />
                </div>
                <div className="lg:col-span-4">
                  <div className="flex items-center justify-between gap-1 mb-1">
                    <label
                      htmlFor="nfse-emitter-ibge"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300 truncate"
                    >
                      Cód. IBGE Prestador
                    </label>
                    <Tooltip
                      content="Código IBGE do Município Prestador (7 dígitos)"
                      position="top"
                    >
                      <span className="text-[10px] font-bold text-indigo-500 dark:text-indigo-400 cursor-help shrink-0">
                        ?
                      </span>
                    </Tooltip>
                  </div>
                  <input
                    id="nfse-emitter-ibge"
                    type="text"
                    inputMode="numeric"
                    value={form.emitter_ibge_code}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        emitter_ibge_code: e.target.value.replace(/\D/g, '').slice(0, 7),
                      }))
                    }
                    placeholder="3550308"
                    className="w-full h-10 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 transition-all glass-chat-field"
                  />
                </div>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                MEI e Simples Nacional em municípios aderentes podem usar a <strong>Sefin Nacional (API Direta)</strong> a custo zero; a <strong>Qtde. Contratada</strong> alimenta o controle de franquia mensal no Dashboard.
              </p>
            </div>
          </div>
        )}

        {/* #2 SERVIÇO (1 ou + com sub-abas ISSQN, Retenção Federal e IBS/CBS por serviço) */}
        {activeTab === 'servico' && currentService && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Lista lateral de Serviços do Padrão */}
            <div className="lg:col-span-4 space-y-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 glass-card-inset">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Serviços ({form.services.length})
                </span>
                <Button size="sm" variant="secondary" icon={<Plus size={13} />} onClick={handleAddService}>
                  Adicionar
                </Button>
              </div>
              <div className="space-y-1.5 max-h-[460px] overflow-y-auto custom-scrollbar pr-1">
                {form.services.map((svc, idx) => {
                  const isSelected = idx === selectedServiceIndex;
                  const hasFedRetention = svc.irrf_rate > 0 || svc.inss_rate > 0 || (svc.pis_cofins_csll_type !== '0' && svc.csrf_rate > 0);
                  return (
                    <div
                      key={svc.id}
                      onClick={() => setSelectedServiceIndex(idx)}
                      className={`p-2.5 rounded-lg border cursor-pointer transition-all flex items-center justify-between gap-2 ${
                        isSelected
                          ? 'bg-indigo-50 dark:bg-indigo-500/15 border-indigo-300 dark:border-indigo-500/40 glass-chat-item-active'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 glass-chat-item'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                            {svc.service_title || `Serviço ${idx + 1}`}
                          </span>
                          {idx === 0 && (
                            <span className="text-[9px] px-1.5 py-0.2 rounded bg-indigo-100 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 font-bold">
                              Principal
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                          cTribNac: {svc.national_code || '—'}
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap gap-x-2">
                          <span>
                            ISS: {svc.iss_rate.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%
                            {svc.iss_retained ? ' (Retido)' : ''}
                          </span>
                          {hasFedRetention && (
                            <span className="text-amber-600 dark:text-amber-400 font-semibold">• c/ Ret. Federal</span>
                          )}
                        </div>
                      </div>
                      {form.services.length > 1 && (
                        <Tooltip content="Remover serviço" position="top">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRemoveService(idx);
                            }}
                            className="p-1.5 rounded-md text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors"
                          >
                            <Trash2 size={14} />
                          </button>
                        </Tooltip>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Editor do Serviço selecionado com suas sub-abas tributárias */}
            <div className="lg:col-span-8 space-y-4">
              {/* Barra de Sub-Abas do Serviço */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-800">
                <div className="flex flex-wrap gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/70 glass-chat-tab-bar">
                  {serviceSubTabs.map((sub) => {
                    const isSubActive = activeServiceSubTab === sub.id;
                    return (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => setActiveServiceSubTab(sub.id)}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold transition-all cursor-pointer ${
                          isSubActive
                            ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs glass-chat-tab-active'
                            : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {sub.icon}
                        <span>{sub.label}</span>
                        {sub.warningTooltip && (
                          <Tooltip content={sub.warningTooltip} position="top">
                            <span className="w-2 h-2 rounded-full bg-amber-500 shadow-[0_0_6px_rgba(245,158,11,0.75)] inline-block" />
                          </Tooltip>
                        )}
                        {sub.highlight && (
                          <span className="w-2 h-2 rounded-full bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.65)]" />
                        )}
                      </button>
                    );
                  })}
                </div>
                <span className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 truncate max-w-[200px]">
                  {currentService.service_title || `Serviço ${selectedServiceIndex + 1}`}
                </span>
              </div>

              {/* SUB-ABA 2.1: DADOS & DESCRIÇÃO */}
              {activeServiceSubTab === 'geral' && (
                <div className="space-y-4">
                  {/* #1 Código Nacional (Busca Sefin Anexo B) + Descrição do Código */}
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-start">
                    <div className="sm:col-span-5">
                      <NfseNationalServicePicker
                        label="Código Nacional (cTribNac) *"
                        value={currentService.national_code}
                        onChange={(val) => updateCurrentService({ national_code: val })}
                        onSelectService={(svc: NfseNationalServiceItem) => {
                          const correlated = getCorrelatedNbsForService(svc.code);
                          const isDefaultTitle =
                            !currentService.service_title.trim() ||
                            currentService.service_title === 'Serviço Principal' ||
                            /^Serviço \d+$/.test(currentService.service_title.trim());

                          const nextPatch: Partial<NfseServiceItem> = {
                            national_code: svc.code,
                            ...(isDefaultTitle
                              ? {
                                  service_title:
                                    svc.description.length > 85
                                      ? `${svc.description.slice(0, 82).trim()}...`
                                      : svc.description.replace(/\.$/, ''),
                                }
                              : {}),
                          };

                          if (correlated.length === 1) {
                            const only = correlated[0];
                            nextPatch.nbs_code = only.nbs;
                            if (!currentService.ibs_cbs_indop && only.indOp) {
                              nextPatch.ibs_cbs_indop = only.indOp;
                            }
                            if (!currentService.ibs_cbs_cclasstrib && only.cClassTrib) {
                              nextPatch.ibs_cbs_cclasstrib = only.cClassTrib;
                            }
                            if (!currentService.ibs_cbs_cst && only.cst) {
                              nextPatch.ibs_cbs_cst = only.cst;
                            }
                            addToast(
                              'info',
                              `Serviço ${svc.code} selecionado`,
                              `NBS ${only.nbs}${only.indOp ? ` • cIndOp ${only.indOp}` : ''}${only.cClassTrib ? ` • cClassTrib ${only.cClassTrib}` : ''} preenchido automaticamente pelo Anexo VIII.`
                            );
                          } else if (correlated.length > 1) {
                            addToast(
                              'info',
                              `Serviço ${svc.code} selecionado`,
                              `${correlated.length} códigos NBS correlacionados disponíveis no campo Código NBS.`
                            );
                          }

                          updateCurrentService(nextPatch);
                        }}
                      />
                    </div>
                    <div className="sm:col-span-7">
                      <Input
                        label="Descrição do Código"
                        value={currentService.service_title}
                        onChange={(e) => updateCurrentService({ service_title: e.target.value })}
                        placeholder="Ex.: Honorários Contábeis Mensais"
                        className="glass-chat-field"
                      />
                    </div>
                  </div>

                  {/* #2 Código Municipal, Código NBS (Correlação Anexo VIII / NBS 2.0) e Valor Programado */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-start">
                    <div className="w-full space-y-1">
                      <div className="flex items-center justify-between gap-1">
                        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 truncate">
                          Código Municipal (cTribMun)
                        </label>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <Tooltip
                            content="Consultar descrição dos códigos municipais (cTribMun) no Buscador NCM"
                            position="top"
                          >
                            <a
                              href={buscadorNcmCtribMunUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center justify-center p-0.5 rounded text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
                              aria-label="Consultar descrição do cTribMun"
                            >
                              <ExternalLink size={11} />
                            </a>
                          </Tooltip>
                          <Tooltip
                            content="Consultar parâmetros municipais (cTribMun / alíquotas) na API oficial do ADN da Receita Federal pelo IBGE do prestador e Código Nacional."
                            position="top"
                          >
                            <button
                              type="button"
                              disabled={isLoadingMunicipalParams}
                              onClick={async () => {
                                const ibge = (
                                  currentService.iss_incidence_ibge ||
                                  form.emitter_ibge_code ||
                                  ''
                                ).replace(/\D/g, '');
                                const cTribNac = (currentService.national_code || '').replace(/\D/g, '');
                                if (ibge.length !== 7) {
                                  addToast(
                                    'warning',
                                    'IBGE obrigatório',
                                    'Preencha o Código IBGE do Prestador (7 dígitos) antes de consultar o ADN.'
                                  );
                                  return;
                                }
                                setIsLoadingMunicipalParams(true);
                                setMunicipalParamsResult(null);
                                try {
                                  const res = await queryMunicipalServiceParams({
                                    orgId,
                                    patternId: editingPattern?.id || null,
                                    ibgeCode: ibge,
                                    nationalCode: cTribNac,
                                    environment: 'producao',
                                  });
                                  setMunicipalParamsResult(res);
                                  if (!res.ok) {
                                    addToast('error', 'Falha na consulta ADN', res.error || 'Não foi possível consultar.');
                                  } else if (res.items && res.items.length > 0) {
                                    addToast(
                                      'success',
                                      `${res.items.length} código(s) municipal(is) encontrado(s)`,
                                      'Selecione na lista abaixo ou digite manualmente.'
                                    );
                                  } else {
                                    addToast(
                                      'info',
                                      'Sem desdobramentos cadastrados no ADN',
                                      'Este município não possui códigos municipais parametrizados para este serviço — deixe o campo em branco.'
                                    );
                                  }
                                } catch (err: any) {
                                  addToast('error', 'Erro ao consultar ADN', err?.message || 'Falha na requisição.');
                                } finally {
                                  setIsLoadingMunicipalParams(false);
                                }
                              }}
                              className="inline-flex items-center gap-1 text-[10px] font-semibold text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 disabled:opacity-50 cursor-pointer shrink-0"
                            >
                              {isLoadingMunicipalParams ? (
                                <Loader2 size={11} className="animate-spin" />
                              ) : (
                                <Search size={11} />
                              )}
                              {isLoadingMunicipalParams ? 'Consultando...' : 'Consultar ADN'}
                            </button>
                          </Tooltip>
                        </div>
                      </div>
                      <Input
                        value={currentService.municipal_code}
                        onChange={(e) => updateCurrentService({ municipal_code: e.target.value })}
                        placeholder="Opcional (ex.: 001)"
                        className="glass-chat-field"
                      />
                    </div>
                    <NfseNbsCorrelationPicker
                      label="Código NBS"
                      cTribNac={currentService.national_code}
                      value={currentService.nbs_code}
                      onChange={(val) => updateCurrentService({ nbs_code: val })}
                      onSelectCorrelation={(corr: NfseNbsCorrelationItem) => {
                        const patch: Partial<NfseServiceItem> = {
                          nbs_code: corr.nbs,
                        };
                        const appliedTags: string[] = [];
                        if (corr.indOp) {
                          patch.ibs_cbs_indop = corr.indOp;
                          appliedTags.push(`cIndOp ${corr.indOp}`);
                        }
                        if (corr.cClassTrib) {
                          patch.ibs_cbs_cclasstrib = corr.cClassTrib;
                          appliedTags.push(`cClassTrib ${corr.cClassTrib}`);
                        }
                        if (corr.cst) {
                          patch.ibs_cbs_cst = corr.cst;
                          appliedTags.push(`CST ${corr.cst}`);
                        }
                        updateCurrentService(patch);
                        if (appliedTags.length > 0) {
                          addToast(
                            'success',
                            `NBS ${corr.nbs} aplicado`,
                            `Correlação IBS/CBS atualizada na aba IBS/CBS: ${appliedTags.join(' • ')}.`
                          );
                        }
                      }}
                    />
                    <NfseNumericInput
                      label="Valor Programado"
                      nullable
                      prefix="R$"
                      value={currentService.default_amount}
                      onChange={(val) => updateCurrentService({ default_amount: val })}
                      placeholder="1.500,00"
                      className="glass-chat-field"
                    />
                  </div>

                  {/* Painel de resultado da consulta de Parâmetros Municipais (ADN / Sefin) */}
                  {municipalParamsResult && (
                    <div className="p-3 rounded-xl border border-indigo-200/80 dark:border-indigo-500/30 bg-indigo-50/40 dark:bg-indigo-500/10 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-indigo-800 dark:text-indigo-300">
                          <span className="inline-flex items-center gap-1.5">
                            <Landmark size={13} className="shrink-0" />
                            Parâmetros Municipais ADN (IBGE {municipalParamsResult.ibge_code}
                            {municipalParamsResult.national_code ? ` • ${municipalParamsResult.national_code}` : ''})
                          </span>
                          {municipalParamsResult.convenio?.aderenteAmbienteNacional === 1 && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300">
                              <CheckCircle2 size={10} />
                              Aderente ao ADN
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => setMunicipalParamsResult(null)}
                          className="text-[10px] font-semibold text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200 cursor-pointer"
                        >
                          Fechar
                        </button>
                      </div>

                      {municipalParamsResult.items && municipalParamsResult.items.length > 0 ? (
                        <>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-44 overflow-y-auto pr-1">
                            {municipalParamsResult.items.map((item, idx) => {
                              const isSelected = currentService.municipal_code.trim() === item.code;
                              return (
                                <button
                                  key={item.code || `default-${idx}`}
                                  type="button"
                                  onClick={() => {
                                    updateCurrentService({
                                      municipal_code: item.code,
                                      ...(item.rate !== null && item.rate !== undefined
                                        ? { iss_rate: item.rate }
                                        : {}),
                                    });
                                    addToast(
                                      'success',
                                      item.code
                                        ? `Código municipal ${item.code} selecionado`
                                        : 'Padrão sem cTribMun aplicado',
                                      item.rate !== null && item.rate !== undefined
                                        ? `Alíquota ISSQN atualizada para ${item.rate}%.`
                                        : item.description
                                    );
                                  }}
                                  className={`text-left px-2.5 py-2 rounded-lg border transition-colors cursor-pointer flex items-start gap-2 ${
                                    isSelected
                                      ? 'bg-indigo-100/80 dark:bg-indigo-500/20 border-indigo-400 dark:border-indigo-400'
                                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                                  }`}
                                >
                                  <span className="shrink-0 px-1.5 py-0.5 rounded font-mono text-[11px] font-bold bg-indigo-100 dark:bg-indigo-500/25 text-indigo-700 dark:text-indigo-300">
                                    {item.code || 'Padrão'}
                                  </span>
                                  <div className="min-w-0 flex-1">
                                    <p className="text-[11px] font-medium text-slate-800 dark:text-slate-100 leading-snug">
                                      {item.description}
                                    </p>
                                    {item.rate !== null && item.rate !== undefined && (
                                      <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold">
                                        Alíquota ISS: {item.rate}%
                                      </span>
                                    )}
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                            <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-relaxed">
                              Códigos e alíquotas consultados em tempo real no ADN (produção). Ao selecionar, o código municipal e a alíquota de ISSQN são preenchidos automaticamente.
                            </p>
                            <a
                              href={buscadorNcmCtribMunUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[10px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline shrink-0"
                            >
                              Consultar descrições (Buscador NCM)
                              <ExternalLink size={10} />
                            </a>
                          </div>
                        </>
                      ) : (
                        <p className="text-[11px] text-slate-600 dark:text-slate-400">
                          Nenhum desdobramento municipal (<code className="font-mono text-[10px]">cTribMun</code>) parametrizado no ADN para este serviço. Deixe o campo em branco para evitar rejeição <code className="font-mono text-[10px]">E0314</code>.
                        </p>
                      )}
                    </div>
                  )}

                  {/* #2.1 Finalidade da NFS-e (NT 009 - finNFSe) */}
                  <Select
                    label="Finalidade da NFS-e (finNFSe)"
                    value={currentService.fin_nfse || '0'}
                    onChange={(e) => updateCurrentService({ fin_nfse: e.target.value })}
                    options={FIN_NFSE_OPTIONS}
                    className="glass-chat-field"
                  />

                  <NfseDescriptionTagEditor
                    label="Descrição Padrão da NFS-e"
                    value={currentService.description_template}
                    onChange={(nextText) => updateCurrentService({ description_template: nextText })}
                    tagValues={previewTagValues}
                    onChangeTagValues={setPreviewTagValues}
                    placeholder="Ex.: Serviços contábeis referente à competência {competencia}. Vencimento: {vencimento}."
                  />

                  <Input
                    label="Informações Complementares Padrão (xInfComp - Opcional)"
                    value={currentService.additional_info}
                    onChange={(e) => updateCurrentService({ additional_info: e.target.value })}
                    placeholder="Ex.: Documento emitido por ME ou EPP optante pelo Simples Nacional."
                    className="glass-chat-field"
                  />
                </div>
              )}

              {/* SUB-ABA 2.2: ISSQN DO SERVIÇO */}
              {activeServiceSubTab === 'issqn' && (
                <div className="space-y-4">
                  {/* Faixa Resumo Minimalista de Locais (País, Fornecimento & Incidência ISSQN) com Edição Sob Demanda */}
                  <NfseIssLocationsBar
                    contextKey={currentService.id}
                    supplyCountryCode={currentService.iss_supply_country_code || 'BR'}
                    supply={{
                      city: currentService.iss_supply_city,
                      state: currentService.iss_supply_state,
                      ibge: currentService.iss_supply_ibge,
                    }}
                    incidence={{
                      city: currentService.iss_incidence_city,
                      state: currentService.iss_incidence_state,
                      ibge: currentService.iss_incidence_ibge,
                    }}
                    emitterLocation={{
                      city: form.emitter_city || '',
                      state: form.emitter_state || '',
                      ibge: form.emitter_ibge_code || '',
                    }}
                    recipientLocation={
                      referenceRecipientLocation
                        ? {
                            city: referenceRecipientLocation.city || '',
                            state: referenceRecipientLocation.state || '',
                            ibge: referenceRecipientLocation.ibge_code || '',
                          }
                        : null
                    }
                    onChangeSupplyCountryCode={(code) =>
                      updateCurrentService({ iss_supply_country_code: code || 'BR' })
                    }
                    onChangeSupply={({ city, state, ibge }) =>
                      updateCurrentService({
                        iss_supply_city: city,
                        iss_supply_state: state,
                        iss_supply_ibge: ibge,
                      })
                    }
                    onChangeIncidence={({ city, state, ibge }) =>
                      updateCurrentService({
                        iss_incidence_city: city,
                        iss_incidence_state: state,
                        iss_incidence_ibge: ibge,
                      })
                    }
                  />

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                    <Select
                      label="Natureza da Operação *"
                      value={currentService.iss_operation_nature}
                      onChange={(e) =>
                        updateCurrentService({
                          iss_operation_nature: e.target.value as NfseServiceItem['iss_operation_nature'],
                        })
                      }
                      options={ISSQN_NATURE_OPTIONS}
                      className="glass-chat-field"
                    />
                    <div className="h-10 flex items-center justify-between px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 glass-chat-item">
                      <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                        ISSQN Retido
                      </span>
                      <Toggle
                        checked={currentService.iss_retained}
                        onChange={(checked) => updateCurrentService({ iss_retained: checked })}
                      />
                    </div>
                    <NfseNumericInput
                      label="Base de Cálculo ISSQN (%)"
                      suffix="%"
                      max={100}
                      value={currentService.iss_base_percent}
                      onChange={(val) => updateCurrentService({ iss_base_percent: val ?? 0 })}
                      className="glass-chat-field"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <Select
                      label="Tipo de Dedução"
                      value={currentService.iss_deduction_mode}
                      onChange={(e) =>
                        updateCurrentService({ iss_deduction_mode: e.target.value as 'valor' | 'percentual' })
                      }
                      options={[
                        { value: 'valor', label: 'Valor Fixo (R$)' },
                        { value: 'percentual', label: 'Percentual (%)' },
                      ]}
                      className="glass-chat-field"
                    />
                    <NfseNumericInput
                      label={currentService.iss_deduction_mode === 'percentual' ? 'Deduções (%)' : 'Deduções (R$)'}
                      prefix={currentService.iss_deduction_mode === 'valor' ? 'R$' : undefined}
                      suffix={currentService.iss_deduction_mode === 'percentual' ? '%' : undefined}
                      max={currentService.iss_deduction_mode === 'percentual' ? 100 : undefined}
                      value={currentService.iss_deduction_value}
                      onChange={(val) => updateCurrentService({ iss_deduction_value: val ?? 0 })}
                      className="glass-chat-field"
                    />
                    <NfseNumericInput
                      label="Alíquota ISSQN (%)"
                      suffix="%"
                      max={10}
                      value={currentService.iss_rate}
                      onChange={(val) => updateCurrentService({ iss_rate: val ?? 0 })}
                      className="glass-chat-field"
                    />
                    <NfseNumericInput
                      label="Aprox. Impostos (% IBPT)"
                      suffix="%"
                      value={currentService.approx_tax_rate}
                      onChange={(val) => updateCurrentService({ approx_tax_rate: val ?? 0 })}
                      className="glass-chat-field"
                    />
                  </div>

                  {currentService.iss_operation_nature === 'exportacao' && (
                    (currentService.iss_supply_country_code || 'BR').trim().toUpperCase() === 'BR' ? (
                      <div className="p-3.5 rounded-xl border border-indigo-200/80 dark:border-indigo-500/30 bg-indigo-50/50 dark:bg-indigo-500/10 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <Globe size={14} className="text-indigo-600 dark:text-indigo-400 shrink-0" />
                            <span className="text-xs font-semibold text-indigo-800 dark:text-indigo-300">
                              País do Resultado do Serviço (cPaisResult) *
                            </span>
                          </div>
                          {!currentService.iss_result_country_code && (
                            <Tooltip
                              content="Obrigatório na Sefin Nacional (E0590) para Exportação de Serviço com fornecimento no Brasil (tribISSQN = 3). Informe o país onde o serviço produziu resultado."
                              position="top"
                            >
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 cursor-help">
                                <AlertTriangle size={11} />
                                Obrigatório na exportação
                              </span>
                            </Tooltip>
                          )}
                        </div>
                        <SearchableSelect
                          value={currentService.iss_result_country_code || ''}
                          onChange={(val) =>
                            updateCurrentService({ iss_result_country_code: (val || '').trim().toUpperCase().slice(0, 2) })
                          }
                          options={NFSE_COUNTRY_SELECT_OPTIONS}
                          placeholder="Selecione o país onde ocorreu o resultado do serviço (ISO-2)..."
                          className="glass-chat-field"
                        />
                        <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                          Exigido pela Sefin Nacional nos cenários de exportação com execução no Brasil (planilha EXPORTACAO_EMISSÃO_NFS-e). Pode diferir do país do tomador quando o benefício do serviço ocorrer em outro país.
                        </p>
                      </div>
                    ) : (
                      <div className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/80 dark:bg-slate-800/40 flex items-center gap-2 text-[11px] text-slate-600 dark:text-slate-400">
                        <Globe size={14} className="text-indigo-500 dark:text-indigo-400 shrink-0" />
                        <span>
                          <strong className="text-slate-700 dark:text-slate-200">País do Resultado (cPaisResult) dispensado:</strong> como o fornecimento já ocorre no exterior (tag <code className="font-mono text-[10px]">&lt;cPaisPrestacao&gt;</code>), a Sefin Nacional proíbe informar <code className="font-mono text-[10px]">&lt;cPaisResult&gt;</code> (regra E0591) — o campo é omitido automaticamente no XML.
                        </span>
                      </div>
                    )
                  )}

                  {currentService.iss_operation_nature === 'imune' && (
                    <Select
                      label="Tipo de Imunidade (tpImunidade) *"
                      value={currentService.iss_immunity_type}
                      onChange={(e) => updateCurrentService({ iss_immunity_type: e.target.value })}
                      options={ISS_IMMUNITY_TYPE_OPTIONS}
                      className="glass-chat-field"
                    />
                  )}

                  {currentService.iss_operation_nature !== 'tributavel' && (
                    <Input
                      label="Justificativa / Amparo Legal (Imune, Exportação ou Não Incidência)"
                      value={currentService.iss_exigibility_note}
                      onChange={(e) => updateCurrentService({ iss_exigibility_note: e.target.value })}
                      placeholder="Informe o amparo legal ou número do processo quando aplicável"
                      className="glass-chat-field"
                    />
                  )}

                  <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 glass-card-inset flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="w-full sm:w-48">
                      <NfseNumericInput
                        label="Simular p/ Valor (R$)"
                        prefix="R$"
                        value={issSimBaseValue}
                        onChange={(val) => setIssSimBaseValue(val ?? 0)}
                        className="glass-chat-field"
                      />
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 flex-1 text-xs">
                      <div>
                        <span className="text-slate-400 block">Deduções</span>
                        <strong className="text-slate-800 dark:text-slate-100">{formatCurrencyBRL(issPreview.deductionsAmount)}</strong>
                      </div>
                      <div>
                        <span className="text-slate-400 block">Base ISSQN</span>
                        <strong className="text-slate-800 dark:text-slate-100">{formatCurrencyBRL(issPreview.issBase)}</strong>
                      </div>
                      <div>
                        <span className="text-slate-400 block">Valor ISSQN</span>
                        <strong className="text-indigo-600 dark:text-indigo-400">{formatCurrencyBRL(issPreview.issAmount)}</strong>
                      </div>
                      <div>
                        <span className="text-slate-400 block">Aprox. Impostos</span>
                        <strong className="text-slate-800 dark:text-slate-100">{formatCurrencyBRL(issPreview.approxTaxAmount)}</strong>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* SUB-ABA 2.3: RETENÇÃO FEDERAL DO SERVIÇO */}
              {activeServiceSubTab === 'retencao' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
                    <div className="lg:col-span-5">
                      <Select
                        label="Tipo de Retenção CSRF *"
                        value={currentService.pis_cofins_csll_type}
                        onChange={(e) =>
                          updateCurrentService({ pis_cofins_csll_type: e.target.value as PisCofinsCsllRetentionType })
                        }
                        options={PIS_COFINS_CSLL_OPTIONS}
                        className="glass-chat-field"
                      />
                    </div>
                    <div className="lg:col-span-4">
                      <Select
                        label="CST PIS-COFINS"
                        value={currentService.pis_cofins_cst}
                        onChange={(e) => updateCurrentService({ pis_cofins_cst: e.target.value })}
                        options={PIS_COFINS_CST_OPTIONS}
                        className="glass-chat-field"
                      />
                    </div>
                    <div className="lg:col-span-3">
                      <div className="h-10 flex items-center justify-between px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 glass-chat-item">
                        <Tooltip content="Subtrai IRRF, INSS e CSRF do valor líquido da nota" position="top">
                          <span className="text-xs font-medium text-slate-700 dark:text-slate-200 truncate pr-2 cursor-help">
                            Abater do Líquido
                          </span>
                        </Tooltip>
                        <Toggle
                          checked={currentService.deduct_federal_from_net}
                          onChange={(checked) => updateCurrentService({ deduct_federal_from_net: checked })}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Variáveis recorrentes de dispensa / aplicação de retenções federais */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                    {[
                      {
                        key: 'retain_federal_for_pf' as const,
                        label: 'Reter Pessoa Física?',
                        tooltip: 'Define se IRRF, INSS e CSRF devem ser retidos quando o tomador for CPF (Pessoa Física).',
                        value: currentService.retain_federal_for_pf,
                      },
                      {
                        key: 'retain_irrf_below_10' as const,
                        label: 'Reter IRRF < R$ 10,00?',
                        tooltip: 'Quando desativado (Não), dispensa a retenção de IRRF se o valor calculado for inferior a R$ 10,00.',
                        value: currentService.retain_irrf_below_10,
                      },
                      {
                        key: 'retain_csrf_below_10' as const,
                        label: 'Reter CSRF < R$ 10,00?',
                        tooltip: 'Quando desativado (Não), dispensa a retenção de PIS/COFINS/CSLL (CSRF) se a soma for inferior a R$ 10,00.',
                        value: currentService.retain_csrf_below_10,
                      },
                    ].map((rule) => (
                      <div
                        key={rule.key}
                        className="px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 glass-chat-item flex items-center justify-between gap-2"
                      >
                        <Tooltip content={rule.tooltip} position="top">
                          <span className="text-xs font-medium text-slate-700 dark:text-slate-200 leading-tight cursor-help">
                            {rule.label}
                          </span>
                        </Tooltip>
                        <div className="h-8 w-24 shrink-0 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 glass-chat-tab-bar grid grid-cols-2 gap-0.5">
                          <button
                            type="button"
                            onClick={() => updateCurrentService({ [rule.key]: false })}
                            className={`rounded-md text-[11px] font-semibold transition-all cursor-pointer ${
                              !rule.value
                                ? 'bg-white dark:bg-slate-900 text-slate-800 dark:text-white shadow-sm glass-chat-tab-active'
                                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                            }`}
                          >
                            Não
                          </button>
                          <button
                            type="button"
                            onClick={() => updateCurrentService({ [rule.key]: true })}
                            className={`rounded-md text-[11px] font-semibold transition-all cursor-pointer ${
                              rule.value
                                ? 'bg-indigo-600 dark:bg-indigo-500 text-white shadow-sm'
                                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                            }`}
                          >
                            Sim
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-stretch">
                    {/* Coluna 1: IRRF acima de CSRF (Base sempre 100% do bruto) */}
                    <div className="flex flex-col gap-3">
                      <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 glass-card-inset space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                            IRRF
                          </h4>
                          <span className="text-[10px] font-medium text-slate-400 dark:text-slate-400">
                            Base: 100% bruto
                          </span>
                        </div>
                        <NfseNumericInput
                          label="Alíquota IRRF (%)"
                          suffix="%"
                          max={100}
                          value={currentService.irrf_rate}
                          onChange={(val) => updateCurrentService({ irrf_rate: val ?? 0 })}
                          className="glass-chat-field"
                        />
                        <div className="pt-2 border-t border-slate-200/70 dark:border-slate-700/60 flex justify-between text-xs">
                          <span className="text-slate-500 dark:text-slate-400">Simulado:</span>
                          <strong className="text-slate-800 dark:text-slate-100">{formatCurrencyBRL(federalPreview.irrfAmount)}</strong>
                        </div>
                      </div>

                      <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 glass-card-inset space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                            CSRF (PIS/COFINS/CSLL)
                          </h4>
                          <span className="text-[10px] font-medium text-slate-400 dark:text-slate-400">
                            Base: 100% bruto
                          </span>
                        </div>
                        <NfseNumericInput
                          label="Alíquota CSRF (%)"
                          suffix="%"
                          max={100}
                          value={currentService.csrf_rate}
                          onChange={(val) => updateCurrentService({ csrf_rate: val ?? 0 })}
                          className="glass-chat-field"
                        />
                        <div className="grid grid-cols-3 gap-2 pt-1 border-t border-slate-200/70 dark:border-slate-700/60">
                          <NfseNumericInput
                            label="PIS (%)"
                            suffix="%"
                            max={100}
                            value={currentService.pis_rate}
                            onChange={(val) => {
                              const nextPis = val ?? 0;
                              const sum = Number((nextPis + currentService.cofins_rate + currentService.csll_rate).toFixed(4));
                              updateCurrentService({ pis_rate: nextPis, csrf_rate: sum });
                            }}
                            className="glass-chat-field"
                          />
                          <NfseNumericInput
                            label="COFINS (%)"
                            suffix="%"
                            max={100}
                            value={currentService.cofins_rate}
                            onChange={(val) => {
                              const nextCofins = val ?? 0;
                              const sum = Number((currentService.pis_rate + nextCofins + currentService.csll_rate).toFixed(4));
                              updateCurrentService({ cofins_rate: nextCofins, csrf_rate: sum });
                            }}
                            className="glass-chat-field"
                          />
                          <NfseNumericInput
                            label="CSLL (%)"
                            suffix="%"
                            max={100}
                            value={currentService.csll_rate}
                            onChange={(val) => {
                              const nextCsll = val ?? 0;
                              const sum = Number((currentService.pis_rate + currentService.cofins_rate + nextCsll).toFixed(4));
                              updateCurrentService({ csll_rate: nextCsll, csrf_rate: sum });
                            }}
                            className="glass-chat-field"
                          />
                        </div>
                        <div className="pt-2 border-t border-slate-200/70 dark:border-slate-700/60 flex justify-between text-xs">
                          <span className="text-slate-500 dark:text-slate-400">Simulado:</span>
                          <strong className="text-slate-800 dark:text-slate-100">
                            {currentService.pis_cofins_csll_type === '0' ? 'Não retido' : formatCurrencyBRL(federalPreview.csrfAmount)}
                          </strong>
                        </div>
                      </div>
                    </div>

                    {/* Coluna 2: INSS com alternância ($) Dedução vs (%) Base */}
                    <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 glass-card-inset flex flex-col justify-between gap-3">
                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                            INSS
                          </h4>
                          <span className="text-[10px] font-medium text-slate-400 dark:text-slate-400">
                            {currentService.inss_deduction_mode === 'valor' ? 'Dedução em R$' : 'Redução em %'}
                          </span>
                        </div>

                        <NfseNumericInput
                          label={currentService.inss_deduction_mode === 'valor' ? 'Dedução da Base ($)' : 'Base de Cálculo (%)'}
                          labelAction={
                            <div className="inline-flex items-center p-0.5 gap-0.5 rounded-lg bg-slate-200/80 dark:bg-slate-800/90 border border-slate-300/80 dark:border-slate-700 glass-chat-tab-bar shadow-inner">
                              <Tooltip content="Deduzir valor fixo (R$) da base do INSS" position="top">
                                <button
                                  type="button"
                                  onClick={() => updateCurrentService({ inss_deduction_mode: 'valor' })}
                                  className={`min-w-[34px] px-2.5 py-1 rounded-md text-xs font-extrabold leading-none flex items-center justify-center transition-all cursor-pointer ${
                                    currentService.inss_deduction_mode === 'valor'
                                      ? 'bg-emerald-600 dark:bg-emerald-500 text-white shadow-sm'
                                      : 'text-slate-600 dark:text-slate-300 hover:bg-white/80 dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-white'
                                  }`}
                                >
                                  R$
                                </button>
                              </Tooltip>
                              <Tooltip content="Aplicar percentual (%) sobre o bruto para a base do INSS" position="top">
                                <button
                                  type="button"
                                  onClick={() => updateCurrentService({ inss_deduction_mode: 'percentual' })}
                                  className={`min-w-[34px] px-2.5 py-1 rounded-md text-xs font-extrabold leading-none flex items-center justify-center transition-all cursor-pointer ${
                                    currentService.inss_deduction_mode === 'percentual'
                                      ? 'bg-indigo-600 dark:bg-indigo-500 text-white shadow-sm'
                                      : 'text-slate-600 dark:text-slate-300 hover:bg-white/80 dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-white'
                                  }`}
                                >
                                  %
                                </button>
                              </Tooltip>
                            </div>
                          }
                          prefix={currentService.inss_deduction_mode === 'valor' ? 'R$' : undefined}
                          suffix={currentService.inss_deduction_mode === 'percentual' ? '%' : undefined}
                          max={currentService.inss_deduction_mode === 'percentual' ? 100 : undefined}
                          value={
                            currentService.inss_deduction_mode === 'valor'
                              ? currentService.inss_deduction_value
                              : currentService.inss_base_percent
                          }
                          onChange={(val) =>
                            updateCurrentService(
                              currentService.inss_deduction_mode === 'valor'
                                ? { inss_deduction_value: val ?? 0 }
                                : { inss_base_percent: val ?? 0 }
                            )
                          }
                          className="glass-chat-field"
                        />

                        <NfseNumericInput
                          label="Alíquota INSS (%)"
                          suffix="%"
                          max={100}
                          value={currentService.inss_rate}
                          onChange={(val) => updateCurrentService({ inss_rate: val ?? 0 })}
                          className="glass-chat-field"
                        />
                      </div>

                      <div className="pt-2.5 border-t border-slate-200/70 dark:border-slate-700/60 flex items-center justify-between gap-3 text-xs">
                        <div>
                          <span className="text-slate-400 block text-[10px]">Base INSS</span>
                          <strong className="text-slate-700 dark:text-slate-200">{formatCurrencyBRL(federalPreview.inssBase)}</strong>
                        </div>
                        <div className="text-right">
                          <span className="text-slate-500 dark:text-slate-400 block text-[10px]">Simulado</span>
                          <strong className="text-slate-800 dark:text-slate-100">{formatCurrencyBRL(federalPreview.inssAmount)}</strong>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 glass-card-inset flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="w-full sm:w-48">
                      <NfseNumericInput
                        label="Base Simulação (R$)"
                        prefix="R$"
                        value={fedSimBaseValue}
                        onChange={(val) => setFedSimBaseValue(val ?? 0)}
                        className="glass-chat-field"
                      />
                    </div>
                    <div className="flex items-center gap-6 text-xs">
                      <div>
                        <span className="text-slate-400 block">Total Retenções Federais</span>
                        <strong className="text-rose-600 dark:text-rose-400">{formatCurrencyBRL(federalPreview.totalFederalRetained)}</strong>
                      </div>
                      <div>
                        <span className="text-slate-400 block">Líquido Estimado (sem ISS)</span>
                        <strong className="text-emerald-600 dark:text-emerald-400">{formatCurrencyBRL(federalPreview.netAmount)}</strong>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* SUB-ABA 2.4: IBS E CBS DO SERVIÇO */}
              {activeServiceSubTab === 'ibs_cbs' && (() => {
                const effIbsUf = Number(
                  ((Number(currentService.ibs_uf_rate) || 0) * (1 - Math.min(100, Math.max(0, Number(currentService.ibs_uf_reduction_percent) || 0)) / 100)).toFixed(4)
                );
                const effIbsMun = Number(
                  ((Number(currentService.ibs_mun_rate) || 0) * (1 - Math.min(100, Math.max(0, Number(currentService.ibs_mun_reduction_percent) || 0)) / 100)).toFixed(4)
                );
                const effCbs = Number(
                  ((Number(currentService.cbs_rate) || 0) * (1 - Math.min(100, Math.max(0, Number(currentService.cbs_reduction_percent) || 0)) / 100)).toFixed(4)
                );

                return (
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 glass-card-inset space-y-4">
                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-violet-600 dark:text-violet-400">
                        IBS e CBS (Reforma Tributária — LC 214/2025 / NT 009)
                      </h4>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        Configure códigos tributários, exclusões da base e alíquotas nominais + reduções para cálculo automático da alíquota efetiva.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-start">
                      <div className="sm:col-span-3">
                        <NfseCstPicker
                          label="CST IBS-CBS"
                          cTribNac={currentService.national_code}
                          nbsCode={currentService.nbs_code}
                          value={currentService.ibs_cbs_cst}
                          onChange={(val) => {
                            const patch: Partial<NfseServiceItem> = { ibs_cbs_cst: val };
                            if (isIndOpDisallowedForCst(val)) {
                              patch.ibs_cbs_indop = '';
                            } else if (!currentService.ibs_cbs_indop) {
                              const suggested = getSuggestedIndOpForService(
                                currentService.national_code,
                                currentService.nbs_code,
                                val
                              );
                              if (suggested) patch.ibs_cbs_indop = suggested;
                            }
                            updateCurrentService(patch);
                          }}
                          placeholder="Ex.: 000 / 200"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <NfseCClassTribPicker
                          label="cClassTrib"
                          cTribNac={currentService.national_code}
                          nbsCode={currentService.nbs_code}
                          cst={currentService.ibs_cbs_cst}
                          value={currentService.ibs_cbs_cclasstrib}
                          onChange={(val) => {
                            const patch: Partial<NfseServiceItem> = { ibs_cbs_cclasstrib: val };
                            if (isIndOpDisallowedForCst(val)) {
                              patch.ibs_cbs_indop = '';
                            }
                            updateCurrentService(patch);
                          }}
                          onSelectCClassTrib={(item: NfseCClassTribItem) => {
                            const patch: Partial<NfseServiceItem> = {
                              ibs_cbs_cclasstrib: item.code,
                              ibs_cbs_cst: item.cst,
                            };
                            if (isIndOpDisallowedForCst(item.cst)) {
                              patch.ibs_cbs_indop = '';
                            } else if (!currentService.ibs_cbs_indop) {
                              const suggested = getSuggestedIndOpForService(
                                currentService.national_code,
                                currentService.nbs_code,
                                item.cst
                              );
                              if (suggested) patch.ibs_cbs_indop = suggested;
                            }
                            updateCurrentService(patch);
                          }}
                          placeholder="Ex.: 200052"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <NfseIndOpPicker
                          label="Indicador cIndOp"
                          cTribNac={currentService.national_code}
                          nbsCode={currentService.nbs_code}
                          cstCode={currentService.ibs_cbs_cst || currentService.ibs_cbs_cclasstrib}
                          value={currentService.ibs_cbs_indop}
                          onChange={(val) => updateCurrentService({ ibs_cbs_indop: val })}
                          placeholder="Ex.: 100301"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <NfseNumericInput
                          label="Dedução Base IBS-CBS"
                          prefix="R$"
                          value={currentService.ibs_cbs_deduction_value}
                          onChange={(val) => updateCurrentService({ ibs_cbs_deduction_value: val ?? 0 })}
                          className="glass-chat-field"
                        />
                      </div>
                    </div>

                    {/* IBS Estadual */}
                    <div className="p-3 rounded-xl bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700/80 glass-chat-item space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                          IBS Estadual (pIBSUF)
                        </span>
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-500/30 tabular-nums">
                          Alíq. Efetiva: {effIbsUf.toFixed(2).replace('.', ',')}%
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <NfseNumericInput
                          label="Alíquota IBS Estadual (%)"
                          suffix="%"
                          max={100}
                          value={currentService.ibs_uf_rate}
                          onChange={(val) => updateCurrentService({ ibs_uf_rate: val ?? 0 })}
                          className="glass-chat-field"
                        />
                        <NfseNumericInput
                          label="Redução Alíquota IBS Estadual (%)"
                          suffix="%"
                          max={100}
                          value={currentService.ibs_uf_reduction_percent}
                          onChange={(val) => updateCurrentService({ ibs_uf_reduction_percent: val ?? 0 })}
                          className="glass-chat-field"
                        />
                      </div>
                    </div>

                    {/* IBS Municipal */}
                    <div className="p-3 rounded-xl bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700/80 glass-chat-item space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400">
                          IBS Municipal (pIBSMun)
                        </span>
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-200/80 dark:border-sky-500/30 tabular-nums">
                          Alíq. Efetiva: {effIbsMun.toFixed(2).replace('.', ',')}%
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <NfseNumericInput
                          label="Alíquota IBS Municipal (%)"
                          suffix="%"
                          max={100}
                          value={currentService.ibs_mun_rate}
                          onChange={(val) => updateCurrentService({ ibs_mun_rate: val ?? 0 })}
                          className="glass-chat-field"
                        />
                        <NfseNumericInput
                          label="Redução Alíquota IBS Municipal (%)"
                          suffix="%"
                          max={100}
                          value={currentService.ibs_mun_reduction_percent}
                          onChange={(val) => updateCurrentService({ ibs_mun_reduction_percent: val ?? 0 })}
                          className="glass-chat-field"
                        />
                      </div>
                    </div>

                    {/* CBS Federal */}
                    <div className="p-3 rounded-xl bg-white dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700/80 glass-chat-item space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-violet-600 dark:text-violet-400">
                          CBS Federal (pCBS)
                        </span>
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-violet-50 dark:bg-violet-500/15 text-violet-700 dark:text-violet-300 border border-violet-200/80 dark:border-violet-500/30 tabular-nums">
                          Alíq. Efetiva: {effCbs.toFixed(2).replace('.', ',')}%
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <NfseNumericInput
                          label="Alíquota CBS (%)"
                          suffix="%"
                          max={100}
                          value={currentService.cbs_rate}
                          onChange={(val) => updateCurrentService({ cbs_rate: val ?? 0 })}
                          className="glass-chat-field"
                        />
                        <NfseNumericInput
                          label="Redução Alíquota CBS (%)"
                          suffix="%"
                          max={100}
                          value={currentService.cbs_reduction_percent}
                          onChange={(val) => updateCurrentService({ cbs_reduction_percent: val ?? 0 })}
                          className="glass-chat-field"
                        />
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* SUB-ABA 2.5: EXPORTAÇÃO DE SERVIÇOS (COMÉRCIO EXTERIOR) */}
              {activeServiceSubTab === 'exportacao' && (
                <div className="space-y-4">
                  <div
                    className={`p-3 rounded-xl border text-xs flex items-center gap-2.5 ${
                      currentService.iss_operation_nature === 'exportacao'
                        ? 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-200'
                        : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 glass-card-inset'
                    }`}
                  >
                    <Globe size={16} className={currentService.iss_operation_nature === 'exportacao' ? 'text-emerald-500 shrink-0' : 'text-slate-400 shrink-0'} />
                    <span>
                      {currentService.iss_operation_nature === 'exportacao'
                        ? 'Natureza "Exportação" ativa no ISSQN — preencha os parâmetros de Comércio Exterior exigidos pelo Emissor Nacional.'
                        : 'Parâmetros opcionais para prestação de serviços ao exterior (utilizados quando a Natureza da Operação no ISSQN for "Exportação").'}
                    </span>
                  </div>

                  {/* Bloco 1: Operação e Moeda */}
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 glass-card-inset space-y-3.5">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                      Operação e Moeda Estrangeira
                    </h4>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <Select
                        label="Modo de Prestação"
                        value={currentService.export_mode}
                        onChange={(e) => updateCurrentService({ export_mode: e.target.value })}
                        options={EXPORT_MODE_OPTIONS}
                        className="glass-chat-field"
                      />
                      <Select
                        label="Vínculo entre as partes no negócio"
                        value={currentService.export_party_link}
                        onChange={(e) => updateCurrentService({ export_party_link: e.target.value })}
                        options={EXPORT_PARTY_LINK_OPTIONS}
                        className="glass-chat-field"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                      <div className="sm:col-span-5 flex flex-col gap-1.5">
                        <div className="flex items-center justify-between gap-2 h-5">
                          <label
                            htmlFor="nfse-export-currency"
                            className="text-xs font-medium text-slate-500 dark:text-slate-400 leading-none"
                          >
                            Moeda
                          </label>
                          <Tooltip content="Abrir tabela de códigos de moeda dos países (pt.iban.com)" position="top">
                            <a
                              href="https://pt.iban.com/currency-codes"
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline leading-none"
                            >
                              <span>Códigos de moeda</span>
                              <ExternalLink size={11} />
                            </a>
                          </Tooltip>
                        </div>
                        <Input
                          id="nfse-export-currency"
                          value={currentService.export_currency_code}
                          onChange={(e) =>
                            updateCurrentService({
                              export_currency_code: e.target.value.replace(/[^0-9A-Za-z]/g, '').toUpperCase().slice(0, 5),
                            })
                          }
                          placeholder="818"
                          className="glass-chat-field font-mono tabular-nums"
                        />
                      </div>

                      <div className="sm:col-span-7">
                        <NfseNumericInput
                          label="Valor do serviço em moeda estrangeira"
                          nullable
                          value={currentService.export_foreign_amount}
                          onChange={(val) => updateCurrentService({ export_foreign_amount: val })}
                          placeholder="0,00"
                          className="glass-chat-field"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Bloco 2: Fomento ao Comércio Exterior, Bens e MDIC */}
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 glass-card-inset space-y-3.5">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                      Comércio Exterior e MDIC
                    </h4>

                    <Select
                      label="Mecanismo de apoio ao Comércio Exterior"
                      value={currentService.export_mec_comex_emitter}
                      onChange={(e) => updateCurrentService({ export_mec_comex_emitter: e.target.value })}
                      options={EXPORT_MEC_COMEX_EMITTER_OPTIONS}
                      className="glass-chat-field"
                    />

                    <Select
                      label="Mecanismo de apoio ao Comércio Exterior utilizado pelo tomador do serviço"
                      value={currentService.export_mec_comex_recipient}
                      onChange={(e) => updateCurrentService({ export_mec_comex_recipient: e.target.value })}
                      options={EXPORT_MEC_COMEX_RECIPIENT_OPTIONS}
                      className="glass-chat-field"
                    />

                    <Select
                      label="Existe vínculo da operação à movimentação temporária de bens?"
                      value={currentService.export_temp_goods_link}
                      onChange={(e) => updateCurrentService({ export_temp_goods_link: e.target.value })}
                      options={EXPORT_TEMP_GOODS_LINK_OPTIONS}
                      className="glass-chat-field"
                    />

                    <div className="p-3 rounded-xl bg-white/80 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 glass-chat-item flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <span className="text-xs font-medium text-slate-700 dark:text-slate-200 leading-snug">
                        Deseja compartilhar a NFS-e que será gerada a partir desta DPS com o MDIC?
                      </span>
                      <div className="h-9 w-36 shrink-0 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 glass-chat-tab-bar grid grid-cols-2 gap-1">
                        <button
                          type="button"
                          onClick={() => updateCurrentService({ export_mdic_share: false })}
                          className={`rounded-md text-xs font-semibold transition-all cursor-pointer ${
                            !currentService.export_mdic_share
                              ? 'bg-white dark:bg-slate-900 text-slate-800 dark:text-white shadow-sm glass-chat-tab-active'
                              : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                          }`}
                        >
                          Não
                        </button>
                        <button
                          type="button"
                          onClick={() => updateCurrentService({ export_mdic_share: true })}
                          className={`rounded-md text-xs font-semibold transition-all cursor-pointer ${
                            currentService.export_mdic_share
                              ? 'bg-indigo-600 dark:bg-indigo-500 text-white shadow-sm'
                              : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                          }`}
                        >
                          Sim
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* #3 TOMADOR (1 ou +) */}
        {activeTab === 'tomador' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-4 space-y-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 glass-card-inset">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Tomadores ({form.recipients.length})
                </span>
                <Button size="sm" variant="secondary" icon={<Plus size={13} />} onClick={handleAddRecipient}>
                  Adicionar
                </Button>
              </div>
              {form.recipients.length === 0 ? (
                <div className="p-4 text-center rounded-lg border border-dashed border-slate-300 dark:border-slate-700 text-xs text-slate-500 dark:text-slate-400">
                  Nenhum tomador vinculado ainda. Clique em <strong>Adicionar</strong> para vincular tomadores frequentes a este padrão.
                </div>
              ) : (
                <div className="space-y-1.5 max-h-[420px] overflow-y-auto custom-scrollbar pr-1">
                  {form.recipients.map((rec, idx) => {
                    const isSelected = idx === selectedRecipientIndex;
                    const linkedSvc = form.services.find((s) => s.id === rec.linked_service_id);
                    return (
                      <div
                        key={rec.id}
                        onClick={() => setSelectedRecipientIndex(idx)}
                        className={`p-2.5 rounded-lg border cursor-pointer transition-all flex items-center justify-between gap-2 ${
                          isSelected
                            ? 'bg-indigo-50 dark:bg-indigo-500/15 border-indigo-300 dark:border-indigo-500/40 glass-chat-item-active'
                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 glass-chat-item'
                        }`}
                      >
                        <div className="min-w-0">
                          <span className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate block">
                            {rec.legal_name || `Novo Tomador ${idx + 1}`}
                          </span>
                          <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 block">
                            {rec.document_number ? formatCpfCnpjDisplay(rec.document_number) : 'Sem documento'}
                          </span>
                          {linkedSvc && (
                            <span className="text-[10px] text-indigo-600 dark:text-indigo-400 truncate block">
                              {linkedSvc.national_code || 's/ cód.'}
                              {linkedSvc.service_title ? ` - ${linkedSvc.service_title}` : ''}
                            </span>
                          )}
                        </div>
                        <Tooltip content="Remover tomador" position="top">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRemoveRecipient(idx);
                            }}
                            className="p-1.5 rounded-md text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors"
                          >
                            <Trash2 size={14} />
                          </button>
                        </Tooltip>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="lg:col-span-8">
              {!currentRecipient ? (
                <div className="h-full min-h-[260px] flex flex-col items-center justify-center p-6 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/30 text-center space-y-3">
                  <Users size={28} className="text-slate-400" />
                  <div>
                    <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                      Vincule Tomadores Frequentes
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mt-1">
                      Cada tomador cadastrado aqui puxará automaticamente o código de serviço (e suas regras de ISSQN/retenções) ao ser escolhido no Emissor.
                    </p>
                  </div>
                  <Button size="sm" icon={<Plus size={14} />} onClick={handleAddRecipient}>
                    Cadastrar Primeiro Tomador
                  </Button>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Barra de Sub-Abas do Tomador (mesmo padrão da aba Serviço) */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-800">
                    <div className="flex flex-wrap gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/70 glass-chat-tab-bar">
                      {recipientSubTabs.map((sub) => {
                        const isSubActive = activeRecipientSubTab === sub.id;
                        return (
                          <button
                            key={sub.id}
                            type="button"
                            onClick={() => setActiveRecipientSubTab(sub.id)}
                            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold transition-all cursor-pointer ${
                              isSubActive
                                ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs glass-chat-tab-active'
                                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                            }`}
                          >
                            {sub.icon}
                            <span>{sub.label}</span>
                            {sub.warningTooltip ? (
                              <Tooltip content={sub.warningTooltip} position="top">
                                <span className="w-2 h-2 rounded-full bg-amber-500 shadow-[0_0_6px_rgba(245,158,11,0.75)] inline-block" />
                              </Tooltip>
                            ) : sub.highlight ? (
                              <span className="w-2 h-2 rounded-full bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.65)]" />
                            ) : null}
                          </button>
                        );
                      })}
                    </div>
                    <span className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 truncate max-w-[220px]">
                      {currentRecipient.legal_name || `Novo Tomador ${selectedRecipientIndex + 1}`}
                    </span>
                  </div>

                  {/* SUB-ABA 3.1: CADASTRO (Identificação, Contato, Endereço e Condições Fiscais Especiais) */}
                  {activeRecipientSubTab === 'cadastro' && (
                    <div className="space-y-4">
                      {/* Card 1: Identificação do Tomador */}
                      <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 glass-card-inset space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <Building2 size={14} className="text-indigo-500 dark:text-indigo-400" />
                            <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                              Identificação
                            </h4>
                          </div>
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white/80 dark:bg-slate-900/70 text-slate-500 dark:text-slate-400 border border-slate-200/80 dark:border-slate-700/70">
                            {currentRecipient.document_type === 'NIF'
                              ? 'Tomador Exterior (NIF)'
                              : currentRecipient.document_type === 'CPF'
                                ? 'Pessoa Física (CPF)'
                                : 'Pessoa Jurídica (CNPJ)'}
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                          <div className="sm:col-span-3">
                            <Select
                              label="Tipo Doc."
                              value={currentRecipient.document_type}
                              onChange={(e) =>
                                updateCurrentRecipient({
                                  document_type: e.target.value as NfseRecipient['document_type'],
                                })
                              }
                              options={[
                                { value: 'CNPJ', label: 'CNPJ' },
                                { value: 'CPF', label: 'CPF' },
                                { value: 'NIF', label: 'NIF (Exterior)' },
                              ]}
                              className="glass-chat-field"
                            />
                          </div>
                          <div className="sm:col-span-6">
                            <Input
                              label="CNPJ / CPF / NIF *"
                              value={
                                currentRecipient.document_type === 'NIF'
                                  ? currentRecipient.document_number
                                  : formatCpfCnpjDisplay(currentRecipient.document_number)
                              }
                              onChange={(e) => updateCurrentRecipient({ document_number: e.target.value })}
                              placeholder={
                                currentRecipient.document_type === 'NIF'
                                  ? 'Informe o NIF do exterior'
                                  : currentRecipient.document_type === 'CPF'
                                    ? '000.000.000-00'
                                    : '00.000.000/0001-00'
                              }
                              className="glass-chat-field"
                            />
                          </div>
                          <div className="sm:col-span-3">
                            <Button
                              type="button"
                              variant="secondary"
                              className="w-full h-10"
                              loading={isSearchingRecipientCnpj}
                              disabled={currentRecipient.document_type !== 'CNPJ'}
                              onClick={handleSearchRecipientCnpj}
                              icon={<Search size={14} />}
                            >
                              Buscar CNPJ
                            </Button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                          <div className="sm:col-span-8">
                            <Input
                              label="Razão Social / Nome Completo *"
                              value={currentRecipient.legal_name}
                              onChange={(e) => updateCurrentRecipient({ legal_name: e.target.value })}
                              placeholder="Nome oficial do tomador"
                              className="glass-chat-field"
                            />
                          </div>
                          <div className="sm:col-span-4">
                            <Input
                              label="Inscrição Municipal"
                              value={currentRecipient.municipal_registration}
                              onChange={(e) => updateCurrentRecipient({ municipal_registration: e.target.value })}
                              placeholder="Opcional"
                              className="glass-chat-field"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Card 2: Contato & Envio Automático */}
                      <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 glass-card-inset space-y-3">
                        <div className="flex items-center gap-1.5">
                          <Mail size={14} className="text-indigo-500 dark:text-indigo-400" />
                          <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                            Contato & Envio
                          </h4>
                        </div>

                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
                          <div className="lg:col-span-5">
                            <Input
                              label="E-mail"
                              type="email"
                              value={currentRecipient.email}
                              onChange={(e) => updateCurrentRecipient({ email: e.target.value })}
                              placeholder="financeiro@tomador.com.br"
                              className="glass-chat-field"
                            />
                          </div>
                          <div className="lg:col-span-4">
                            <Input
                              label="Telefone"
                              value={currentRecipient.phone}
                              onChange={(e) => updateCurrentRecipient({ phone: e.target.value })}
                              placeholder="(11) 99999-9999"
                              className="glass-chat-field"
                            />
                          </div>
                          <div className="lg:col-span-3">
                            <div className="h-10 flex items-center justify-between px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 glass-chat-item">
                              <Tooltip
                                content="Envia automaticamente o PDF e o XML da NFS-e para o e-mail cadastrado após autorização."
                                position="top"
                              >
                                <span className="text-xs font-medium text-slate-700 dark:text-slate-200 truncate pr-2 cursor-help">
                                  E-mail Auto
                                </span>
                              </Tooltip>
                              <Toggle
                                checked={currentRecipient.auto_send_email}
                                onChange={(checked) => updateCurrentRecipient({ auto_send_email: checked })}
                              />
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Card 3: Endereço do Tomador (Nacional ou Exterior) */}
                      <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 glass-card-inset space-y-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <MapPin size={14} className="text-indigo-500 dark:text-indigo-400" />
                          <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                            {currentRecipient.document_type === 'NIF'
                              ? 'Endereço no Exterior (NIF / Exportação)'
                              : 'Endereço Nacional do Tomador'}
                          </h4>
                        </div>

                        {recipientStatus.hasAddressComplete ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-500/30">
                            <CheckCircle2 size={11} />
                            <span>Localização completa</span>
                          </span>
                        ) : (
                          <Tooltip
                            content={`Campos pendentes: ${recipientStatus.missingAddress.join(' • ')}`}
                            position="top"
                          >
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-300/70 dark:border-amber-500/35 cursor-help">
                              <AlertTriangle size={11} />
                              <span>{recipientStatus.missingAddress.length} pendência(s)</span>
                            </span>
                          </Tooltip>
                        )}
                      </div>

                      {currentRecipient.document_type === 'NIF' ? (
                        <div className="space-y-3">
                          <Select
                            label="Motivo de Não Informação do NIF (cNaoNIF — apenas se não possuir NIF)"
                            value={currentRecipient.no_nif_reason}
                            onChange={(e) => updateCurrentRecipient({ no_nif_reason: e.target.value })}
                            options={NO_NIF_REASON_OPTIONS}
                            className="glass-chat-field"
                          />

                          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                            <div className="sm:col-span-3">
                              <Input
                                label="Código Postal"
                                value={currentRecipient.foreign_postal_code}
                                onChange={(e) => updateCurrentRecipient({ foreign_postal_code: e.target.value })}
                                placeholder="Ex.: 10001 / SW1A 1AA"
                                className="glass-chat-field"
                              />
                            </div>
                            <div className="sm:col-span-5">
                              <Input
                                label="Logradouro"
                                value={currentRecipient.street}
                                onChange={(e) => updateCurrentRecipient({ street: e.target.value })}
                                placeholder="Rua / Street / Avenue"
                                className="glass-chat-field"
                              />
                            </div>
                            <div className="sm:col-span-2">
                              <Input
                                label="Número"
                                value={currentRecipient.street_number}
                                onChange={(e) => updateCurrentRecipient({ street_number: e.target.value })}
                                placeholder="S/N"
                                className="glass-chat-field"
                              />
                            </div>
                            <div className="sm:col-span-2">
                              <Input
                                label="Complemento"
                                value={currentRecipient.complement}
                                onChange={(e) => updateCurrentRecipient({ complement: e.target.value })}
                                placeholder="Suite / Sala"
                                className="glass-chat-field"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                            <div className="sm:col-span-3">
                              <Input
                                label="Bairro"
                                value={currentRecipient.neighborhood}
                                onChange={(e) => updateCurrentRecipient({ neighborhood: e.target.value })}
                                className="glass-chat-field"
                              />
                            </div>
                            <div className="sm:col-span-3">
                              <Input
                                label="Cidade *"
                                value={currentRecipient.city}
                                onChange={(e) => updateCurrentRecipient({ city: e.target.value })}
                                className="glass-chat-field"
                              />
                            </div>
                            <div className="sm:col-span-3">
                              <Input
                                label="Estado / Província"
                                value={currentRecipient.foreign_state_province}
                                onChange={(e) => updateCurrentRecipient({ foreign_state_province: e.target.value })}
                                placeholder="Ex.: California / Lisboa"
                                className="glass-chat-field"
                              />
                            </div>
                            <div className="sm:col-span-3">
                              <SearchableSelect
                                label="País *"
                                placeholder="Selecione o país..."
                                value={currentRecipient.foreign_country_code}
                                onChange={(code) => {
                                  const found = findCountryByCode(code);
                                  updateCurrentRecipient({
                                    foreign_country_code: code,
                                    foreign_country: found ? found.name : '',
                                  });
                                }}
                                triggerClassName="glass-chat-field"
                                options={NFSE_COUNTRY_SELECT_OPTIONS}
                              />
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                            <div className="sm:col-span-3">
                              <div className="relative">
                                <Input
                                  label="CEP"
                                  value={formatCepDisplay(currentRecipient.zip_code)}
                                  onChange={(e) => {
                                    const rawVal = e.target.value;
                                    updateCurrentRecipient({ zip_code: rawVal });
                                    if (
                                      currentRecipient.document_type === 'CPF' &&
                                      normalizeDocumentDigits(rawVal).length === 8
                                    ) {
                                      void handleSearchRecipientCep(rawVal);
                                    }
                                  }}
                                  placeholder="00000-000"
                                  className="glass-chat-field pr-9"
                                />
                                <div className="absolute right-1.5 bottom-1.5">
                                  <Tooltip content="Buscar endereço e código IBGE por CEP (ViaCEP)" position="top">
                                    <button
                                      type="button"
                                      disabled={isSearchingRecipientCep}
                                      onClick={() => void handleSearchRecipientCep()}
                                      className="p-1.5 rounded-lg text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/15 disabled:opacity-50 transition-colors cursor-pointer"
                                    >
                                      {isSearchingRecipientCep ? (
                                        <Loader2 size={14} className="animate-spin" />
                                      ) : (
                                        <Search size={14} />
                                      )}
                                    </button>
                                  </Tooltip>
                                </div>
                              </div>
                            </div>
                            <div className="sm:col-span-5">
                              <Input
                                label="Logradouro"
                                value={currentRecipient.street}
                                onChange={(e) => updateCurrentRecipient({ street: e.target.value })}
                                placeholder="Rua / Avenida"
                                className="glass-chat-field"
                              />
                            </div>
                            <div className="sm:col-span-2">
                              <Input
                                label="Número"
                                value={currentRecipient.street_number}
                                onChange={(e) => updateCurrentRecipient({ street_number: e.target.value })}
                                placeholder="S/N"
                                className="glass-chat-field"
                              />
                            </div>
                            <div className="sm:col-span-2">
                              <Input
                                label="Complemento"
                                value={currentRecipient.complement}
                                onChange={(e) => updateCurrentRecipient({ complement: e.target.value })}
                                placeholder="Sala / Bloco"
                                className="glass-chat-field"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                            <div className="sm:col-span-4">
                              <Input
                                label="Bairro"
                                value={currentRecipient.neighborhood}
                                onChange={(e) => updateCurrentRecipient({ neighborhood: e.target.value })}
                                placeholder="Bairro"
                                className="glass-chat-field"
                              />
                            </div>
                            <div className="sm:col-span-8">
                              <NfseMunicipalityPicker
                                label="Município / UF / Código IBGE *"
                                city={currentRecipient.city}
                                state={currentRecipient.state}
                                ibge={currentRecipient.ibge_code}
                                hasError={!recipientStatus.hasAddressComplete}
                                placeholder="Buscar município (preenche UF e IBGE automaticamente)..."
                                onSelect={({ city, state, ibge }) =>
                                  updateCurrentRecipient({
                                    city,
                                    state,
                                    ibge_code: ibge,
                                  })
                                }
                                onClear={() =>
                                  updateCurrentRecipient({
                                    city: '',
                                    state: '',
                                    ibge_code: '',
                                  })
                                }
                              />
                            </div>
                          </div>
                        </div>
                      )}
                      </div>

                      {/* Card 4: Condições Fiscais Especiais */}
                      <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 glass-card-inset space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <ShieldCheck size={14} className="text-indigo-500 dark:text-indigo-400" />
                            <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                              Condições Fiscais Especiais
                            </h4>
                          </div>
                          {recipientStatus.activeSpecialConditionsCount > 0 && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-500/30">
                              {recipientStatus.activeSpecialConditionsCount} regra(s) ativa(s)
                            </span>
                          )}
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                          <div
                            className={`p-3 rounded-xl border transition-colors flex flex-col justify-between gap-2.5 ${
                              currentRecipient.is_governmental
                                ? 'bg-indigo-50/70 dark:bg-indigo-500/10 border-indigo-200 dark:border-indigo-500/35'
                                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 glass-chat-item'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                                Governamental
                              </span>
                              <Toggle
                                checked={currentRecipient.is_governmental}
                                onChange={(checked) => updateCurrentRecipient({ is_governmental: checked })}
                              />
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                              Ente ou órgão público da administração direta ou indireta.
                            </p>
                          </div>

                          <div
                            className={`p-3 rounded-xl border transition-colors flex flex-col justify-between gap-2.5 ${
                              currentRecipient.is_service_export
                                ? 'bg-indigo-50/70 dark:bg-indigo-500/10 border-indigo-200 dark:border-indigo-500/35'
                                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 glass-chat-item'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                                Exportação Serviços
                              </span>
                              <Toggle
                                checked={currentRecipient.is_service_export}
                                onChange={(checked) => updateCurrentRecipient({ is_service_export: checked })}
                              />
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                              Tomador domiciliado no exterior / prestação internacional.
                            </p>
                          </div>

                          <div
                            className={`p-3 rounded-xl border transition-colors flex flex-col justify-between gap-2.5 ${
                              currentRecipient.is_use_consumption
                                ? 'bg-indigo-50/70 dark:bg-indigo-500/10 border-indigo-200 dark:border-indigo-500/35'
                                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 glass-chat-item'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                                Uso e Consumo
                              </span>
                              <Toggle
                                checked={currentRecipient.is_use_consumption}
                                onChange={(checked) => updateCurrentRecipient({ is_use_consumption: checked })}
                              />
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                              Serviço adquirido para uso ou consumo próprio do tomador.
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* SUB-ABA 3.2: SERVIÇO PADRÃO (Serviços Vinculados) */}
                  {activeRecipientSubTab === 'fiscal' && (() => {
                    const linkedList = normalizeRecipientLinkedServices(
                      currentRecipient.linked_services,
                      currentRecipient.linked_service_id,
                      currentRecipient.default_amount,
                      currentRecipient.default_due_day
                    );
                    const linkedServiceIds = new Set(linkedList.map((item) => item.service_id));
                    const availableServicesToAdd = form.services.filter((s) => !linkedServiceIds.has(s.id));

                    const syncLinkedServices = (nextList: NfseRecipientLinkedService[]) => {
                      const normalized = nextList.map((item, idx) => ({
                        ...item,
                        is_primary:
                          nextList.some((x) => x.is_primary) ? Boolean(item.is_primary) : idx === 0,
                      }));
                      const primary = normalized.find((x) => x.is_primary) || normalized[0] || null;
                      const primarySvc = primary
                        ? form.services.find((s) => s.id === primary.service_id)
                        : null;
                      updateCurrentRecipient({
                        linked_services: normalized,
                        linked_service_id: primary ? primary.service_id : null,
                        default_amount: primary ? primary.default_amount : null,
                        default_due_day: primary ? primary.default_due_day : null,
                        ...(primarySvc?.iss_operation_nature === 'exportacao'
                          ? { is_service_export: true, supply_type: 'exportacao_servico' }
                          : {}),
                      });
                    };

                    const handleAddLinkedService = () => {
                      const nextSvc = availableServicesToAdd[0];
                      if (!nextSvc) return;
                      syncLinkedServices([
                        ...linkedList,
                        {
                          service_id: nextSvc.id,
                          default_amount: nextSvc.default_amount ?? null,
                          default_due_day: null,
                          is_primary: linkedList.length === 0,
                        },
                      ]);
                    };

                    const handleUpdateLinkedRow = (
                      index: number,
                      patch: Partial<NfseRecipientLinkedService>
                    ) => {
                      const next = linkedList.map((item, idx) =>
                        idx === index ? { ...item, ...patch } : item
                      );
                      syncLinkedServices(next);
                    };

                    const handleSetPrimaryRow = (index: number) => {
                      const next = linkedList.map((item, idx) => ({
                        ...item,
                        is_primary: idx === index,
                      }));
                      syncLinkedServices(next);
                    };

                    const handleRemoveLinkedRow = (index: number) => {
                      const next = linkedList.filter((_, idx) => idx !== index);
                      if (next.length > 0 && !next.some((x) => x.is_primary)) {
                        next[0] = { ...next[0], is_primary: true };
                      }
                      syncLinkedServices(next);
                    };

                    return (
                      <div className="space-y-4">
                        {/* Card: Serviços Vinculados */}
                        <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 glass-card-inset space-y-3.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              <Receipt size={14} className="text-indigo-500 dark:text-indigo-400" />
                              <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                                Serviços Vinculados
                              </h4>
                              {linkedList.length > 0 && (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-500/30">
                                  {linkedList.length} serviço(s)
                                </span>
                              )}
                            </div>

                            <Tooltip
                              content={
                                availableServicesToAdd.length > 0
                                  ? 'Vincular outro código de serviço cadastrado neste padrão a este tomador'
                                  : 'Todos os serviços cadastrados na aba #2 já estão vinculados a este tomador'
                              }
                              position="top"
                            >
                              <button
                                type="button"
                                disabled={availableServicesToAdd.length === 0}
                                onClick={handleAddLinkedService}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-indigo-600 hover:bg-indigo-700 disabled:opacity-45 disabled:cursor-not-allowed text-white transition-colors cursor-pointer"
                              >
                                <Plus size={12} />
                                Vincular Serviço
                              </button>
                            </Tooltip>
                          </div>

                          {linkedList.length === 0 ? (
                            <div className="p-4 rounded-xl bg-white/80 dark:bg-slate-900/60 border border-dashed border-slate-300 dark:border-slate-700 text-center space-y-2">
                              <p className="text-xs text-slate-500 dark:text-slate-400">
                                Nenhum serviço vinculado fixo para este tomador. Na emissão, o usuário poderá escolher livremente qualquer serviço do padrão.
                              </p>
                              {availableServicesToAdd.length > 0 && (
                                <button
                                  type="button"
                                  onClick={handleAddLinkedService}
                                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-500/15 hover:bg-indigo-100 dark:hover:bg-indigo-500/25 transition-colors cursor-pointer"
                                >
                                  <Plus size={13} />
                                  Vincular primeiro serviço
                                </button>
                              )}
                            </div>
                          ) : (
                            <div className="space-y-2.5">
                              {linkedList.map((linkItem, idx) => {
                                const rowOptions = form.services
                                  .filter((s) => s.id === linkItem.service_id || !linkedServiceIds.has(s.id))
                                  .map((s) => ({
                                    value: s.id,
                                    label: `${s.national_code || 'Sem cód.'}${s.service_title ? ` - ${s.service_title}` : ''}`,
                                  }));

                                return (
                                  <div
                                    key={`${linkItem.service_id}-${idx}`}
                                    className={`p-3 rounded-xl border transition-colors space-y-2.5 ${
                                      linkItem.is_primary
                                        ? 'bg-white dark:bg-slate-900 border-indigo-200 dark:border-indigo-500/40 shadow-xs'
                                        : 'bg-white/80 dark:bg-slate-900/70 border-slate-200 dark:border-slate-700/80 glass-chat-item'
                                    }`}
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      <div className="flex items-center gap-1.5">
                                        {linkItem.is_primary ? (
                                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-500/30">
                                            <CheckCircle2 size={10} />
                                            Serviço Principal
                                          </span>
                                        ) : (
                                          <Tooltip
                                            content="Definir como serviço principal (pré-selecionado automaticamente ao escolher este tomador na emissão)"
                                            position="top"
                                          >
                                            <button
                                              type="button"
                                              onClick={() => handleSetPrimaryRow(idx)}
                                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-indigo-50 dark:hover:bg-indigo-500/15 hover:text-indigo-600 dark:hover:text-indigo-300 border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer"
                                            >
                                              Definir como principal
                                            </button>
                                          </Tooltip>
                                        )}
                                      </div>
                                      <Tooltip content="Remover vínculo deste serviço" position="top">
                                        <button
                                          type="button"
                                          onClick={() => handleRemoveLinkedRow(idx)}
                                          className="p-1 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors cursor-pointer"
                                        >
                                          <Trash2 size={13} />
                                        </button>
                                      </Tooltip>
                                    </div>

                                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
                                      <div className="lg:col-span-6">
                                        <Select
                                          label="Serviço Vinculado"
                                          value={linkItem.service_id}
                                          onChange={(e) => {
                                            const nextSid = e.target.value;
                                            const svcObj = form.services.find((s) => s.id === nextSid);
                                            handleUpdateLinkedRow(idx, {
                                              service_id: nextSid,
                                              default_amount:
                                                linkItem.default_amount ?? svcObj?.default_amount ?? null,
                                            });
                                          }}
                                          options={rowOptions}
                                          className="glass-chat-field"
                                        />
                                      </div>
                                      <div className="lg:col-span-3">
                                        <NfseNumericInput
                                          label="Valor Mensal (R$)"
                                          nullable
                                          prefix="R$"
                                          value={linkItem.default_amount}
                                          onChange={(val) =>
                                            handleUpdateLinkedRow(idx, { default_amount: val })
                                          }
                                          placeholder="1.500,00"
                                          className="glass-chat-field"
                                        />
                                      </div>
                                      <div className="lg:col-span-3">
                                        <Input
                                          label="Dia Vencimento"
                                          type="number"
                                          min={1}
                                          max={31}
                                          value={linkItem.default_due_day ?? ''}
                                          onChange={(e) =>
                                            handleUpdateLinkedRow(idx, {
                                              default_due_day:
                                                e.target.value === ''
                                                  ? null
                                                  : Math.min(31, Math.max(1, Number(e.target.value))),
                                            })
                                          }
                                          placeholder="Ex.: 10"
                                          className="glass-chat-field"
                                        />
                                      </div>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}

                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            O serviço marcado como <strong>Principal</strong> é carregado automaticamente ao selecionar este tomador na emissão. Quando houver 2 ou mais serviços vinculados, o emissor exibe atalhos rápidos para alternar entre eles com seus respectivos valores e vencimentos.
                          </p>
                        </div>
                      </div>
                    );
                  })()}

                  {/* SUB-ABA 3.3: FORNECIMENTO (Destinação NT 009 + Intermediário do Serviço) */}
                  {activeRecipientSubTab === 'fornecimento' && (
                    <div className="space-y-4">
                      {/* Card 1: Destinação e Fornecimento */}
                      <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 glass-card-inset space-y-3">
                        <div className="flex items-center gap-1.5">
                          <SlidersHorizontal size={14} className="text-indigo-500 dark:text-indigo-400" />
                          <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                            Destinação & Tipo de Fornecimento (NT 009)
                          </h4>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                          <Select
                            label="Indicador do Destinatário (indDest)"
                            value={currentRecipient.ind_dest || '0'}
                            onChange={(e) => {
                              const nextVal = e.target.value;
                              updateCurrentRecipient({
                                ind_dest: nextVal,
                                ibs_cbs_dest:
                                  nextVal === '1'
                                    ? currentRecipient.ibs_cbs_dest || createEmptyNfsePartyInfo()
                                    : currentRecipient.ibs_cbs_dest,
                              });
                            }}
                            options={IND_DEST_OPTIONS}
                            className="glass-chat-field"
                          />
                          <Select
                            label="Tipo de Fornecimento"
                            value={currentRecipient.supply_type}
                            onChange={(e) => updateCurrentRecipient({ supply_type: e.target.value })}
                            options={SUPPLY_TYPE_OPTIONS}
                            className="glass-chat-field"
                          />
                        </div>

                        {/* Destinatário para apuração do IBS/CBS (<dest>) — visível apenas quando indDest = 1 */}
                        <div
                          aria-hidden={currentRecipient.ind_dest !== '1'}
                          className={`grid transition-[grid-template-rows,opacity] duration-300 ease-in-out ${
                            currentRecipient.ind_dest === '1'
                              ? 'grid-rows-[1fr] opacity-100'
                              : 'grid-rows-[0fr] opacity-0 pointer-events-none'
                          }`}
                        >
                          <div className="overflow-hidden">
                            <div className="pt-3 mt-1 border-t border-slate-200/80 dark:border-slate-700/70 space-y-2.5">
                              <div className="flex items-center justify-between gap-2 flex-wrap">
                                <span className="text-[11px] font-bold uppercase tracking-wider text-purple-600 dark:text-purple-400">
                                  Destinatário para Apuração do IBS / CBS
                                </span>
                                <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                                  Obrigatório quando o destinatário difere do tomador/adquirente
                                </span>
                              </div>
                              <NfsePartyFields
                                entityLabel="Destinatário IBS/CBS"
                                value={currentRecipient.ibs_cbs_dest || createEmptyNfsePartyInfo()}
                                onChange={(nextDest) => updateCurrentRecipient({ ibs_cbs_dest: nextDest })}
                              />
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Card 2: Intermediário do Serviço vinculado a este Tomador (Opcional — <interm>) */}
                      <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 glass-card-inset overflow-hidden">
                        <div className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="p-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 shrink-0">
                              <Users size={14} />
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                                  Intermediário do Serviço (Opcional)
                                </span>
                                {currentRecipient.has_intermediary && currentRecipient.intermediary_data?.legal_name && (
                                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-500/30 truncate max-w-[220px]">
                                    {currentRecipient.intermediary_data.legal_name}
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                Vincule um intermediário específico para este tomador (ex.: plataforma, agência ou corretora).
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                            <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                              {currentRecipient.has_intermediary ? 'Ativado' : 'Não possui'}
                            </span>
                            <Toggle
                              checked={Boolean(currentRecipient.has_intermediary)}
                              onChange={(checked) =>
                                updateCurrentRecipient({
                                  has_intermediary: checked,
                                  intermediary_data: checked
                                    ? currentRecipient.intermediary_data || createEmptyNfsePartyInfo()
                                    : currentRecipient.intermediary_data,
                                })
                              }
                            />
                          </div>
                        </div>

                        <div
                          aria-hidden={!currentRecipient.has_intermediary}
                          className={`grid transition-[grid-template-rows,opacity] duration-300 ease-in-out ${
                            currentRecipient.has_intermediary
                              ? 'grid-rows-[1fr] opacity-100'
                              : 'grid-rows-[0fr] opacity-0 pointer-events-none'
                          }`}
                        >
                          <div className="overflow-hidden">
                            <div className="p-4 border-t border-slate-200/80 dark:border-slate-700/70">
                              <NfsePartyFields
                                entityLabel="Intermediário do Serviço"
                                value={currentRecipient.intermediary_data || createEmptyNfsePartyInfo()}
                                onChange={(nextInterm) =>
                                  updateCurrentRecipient({ intermediary_data: nextInterm })
                                }
                              />
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* #4 CREDENCIAIS */}
        {activeTab === 'credenciais' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {[
                {
                  id: 'contador_procuracao' as const,
                  title: 'Certificado do Contador (Procuração)',
                  desc: 'Assina e transmite via procuração eletrônica concedida ao escritório contábil.',
                  icon: <CopyCheck size={18} />,
                },
                {
                  id: 'certificado_cliente' as const,
                  title: 'Certificado Digital A1 do Cliente',
                  desc: 'Valida o CNPJ interno do .pfx/.p12 garantindo correspondência exata com o Prestador.',
                  icon: <FileKey2 size={18} />,
                },
                {
                  id: 'portal_nacional' as const,
                  title: 'Login Portal NFS-e Nacional',
                  desc: 'Acesso configurado com usuário e senha do Portal Emissor Nacional.',
                  icon: <KeyRound size={18} />,
                },
              ].map((option) => {
                const isSelected = form.credential_mode === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => setForm((p) => ({ ...p, credential_mode: option.id }))}
                    className={`text-left p-4 rounded-xl border transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-indigo-50 dark:bg-indigo-500/15 border-indigo-400 dark:border-indigo-500/50 glass-chat-item-active'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 glass-chat-item'
                    }`}
                  >
                    <div className={`mb-2 ${isSelected ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-500'}`}>
                      {option.icon}
                    </div>
                    <p className="text-xs font-bold text-slate-800 dark:text-slate-100">{option.title}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">{option.desc}</p>
                  </button>
                );
              })}
            </div>

            {form.credential_mode === 'contador_procuracao' && (
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 glass-card-inset space-y-3">
                <div className="flex items-start gap-3">
                  <ShieldCheck size={18} className="text-emerald-500 shrink-0 mt-0.5" />
                  <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1">
                    <p className="font-bold text-slate-800 dark:text-slate-100">
                      Procuração Eletrônica da Contabilidade
                    </p>
                    <p>
                      A transmissão usará o certificado A1 do escritório autenticado para este CNPJ específico. Nenhuma chamada de transmissão aceitará substituição de CNPJ no frontend.
                    </p>
                  </div>
                </div>
                <div className="max-w-xs">
                  <Input
                    label="Validade da Procuração (Opcional)"
                    type="date"
                    value={form.procuracao_valid_until}
                    onChange={(e) => setForm((p) => ({ ...p, procuracao_valid_until: e.target.value }))}
                    className="glass-chat-field"
                  />
                </div>
              </div>
            )}

            {form.credential_mode === 'certificado_cliente' && (
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 glass-card-inset space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
                  <div>
                    <label className="text-xs font-medium text-slate-500 dark:text-slate-400 block mb-1.5">
                      Arquivo Certificado A1 (.pfx / .p12)
                    </label>
                    <input
                      ref={certInputRef}
                      type="file"
                      accept=".pfx,.p12"
                      className="hidden"
                      onChange={(e) => setCertFile(e.target.files?.[0] || null)}
                    />
                    <Button
                      type="button"
                      variant="secondary"
                      className="w-full justify-start truncate"
                      onClick={() => certInputRef.current?.click()}
                      icon={<FileKey2 size={14} />}
                    >
                      {certFile ? certFile.name : 'Selecionar .pfx / .p12'}
                    </Button>
                  </div>
                  <Input
                    label="Senha do Certificado (não exposta após validar)"
                    type="password"
                    value={certPassword}
                    onChange={(e) => setCertPassword(e.target.value)}
                    placeholder="••••••"
                    className="glass-chat-field"
                  />
                  <Button
                    type="button"
                    onClick={handleValidateClientCertificate}
                    loading={isValidatingCert}
                    icon={<ShieldCheck size={15} />}
                  >
                    Validar CNPJ e Validade
                  </Button>
                </div>

                {form.cert_subject && (
                  <div
                    className={`p-3 rounded-lg border text-xs flex items-center justify-between gap-3 ${
                      form.credential_verified
                        ? 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-200'
                        : 'bg-rose-50 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/30 text-rose-800 dark:text-rose-200'
                    }`}
                  >
                    <div>
                      <p className="font-bold">Titular: {form.cert_subject}</p>
                      <p className="text-[11px] opacity-85">
                        Documento no certificado: {formatCpfCnpjDisplay(form.cert_cnpj)} • Validade:{' '}
                        {form.cert_valid_until ? new Date(form.cert_valid_until).toLocaleDateString('pt-BR') : '-'}
                      </p>
                    </div>
                    {form.credential_verified ? <CheckCircle2 size={18} /> : <AlertTriangle size={18} />}
                  </div>
                )}
              </div>
            )}

            {form.credential_mode === 'portal_nacional' && (
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 glass-card-inset space-y-3">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <Input
                    label="Usuário / CNPJ / CPF de Acesso ao Portal Nacional"
                    value={form.portal_username}
                    onChange={(e) => setForm((p) => ({ ...p, portal_username: e.target.value }))}
                    placeholder="Ex.: 00000000000191"
                    className="glass-chat-field"
                  />
                  <Input
                    label="Senha do Portal Nacional"
                    type="password"
                    value={portalPassword}
                    onChange={(e) => setPortalPassword(e.target.value)}
                    placeholder={form.has_secret_configured ? '•••••••• (já configurada)' : 'Digite a senha'}
                    className="glass-chat-field"
                  />
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <Lock size={12} className="text-indigo-500 shrink-0" />
                  Por segurança, senhas nunca são retornadas em consultas do frontend; quando integrarmos o cofre Edge Function, ela será cifrada no servidor.
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
};
