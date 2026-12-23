import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Send,
  FileText,
  Lock,
  ChevronDown,
  ChevronUp,
  Copy,
  Eye,
  XCircle,
  Search,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Plus,
  Building2,
  Pencil,
  Trash2,
  X,
  Globe,
  ExternalLink,
  Users,
  Briefcase,
  DollarSign,
  Calculator,
  Calendar,
  FileDown,
  FileCode,
  Loader2,
  Save,
  MapPin,
  Layers,
  LayoutList,
  LayoutGrid,
  Table2,
} from 'lucide-react';
import { Button } from '../ui/Button';
import { Input, SearchableSelect, Select, Textarea } from '../ui/Input';
import { Toggle } from '../ui/Toggle';
import { Tooltip } from '../ui/Tooltip';
import { Modal } from '../ui/Modal';
import { ConfirmModal } from '../ui/ConfirmModal';
import { TAX_REGIME_LABELS } from '../../types';
import { toTitleCase } from '../../utils/stringUtils';
import { useToast } from '../../contexts/ToastContext';
import { NfseNumericInput } from './NfseNumericInput';
import { NfseEmissionTagChips } from './NfseDescriptionTagEditor';
import { NFSE_FILTER_INPUT_CLASS, NfseTableColumnFilter } from './NfseTableColumnFilter';
import { NfseCClassTribPicker, NfseCstPicker, NfseIndOpPicker } from './NfseCatalogPickers';
import {
  getSuggestedIndOpForService,
  isIndOpDisallowedForCst,
  NfseCClassTribItem,
} from './nfseNationalCatalog';
import { NfsePartyFields } from './NfsePartyFields';
import { NfseInvoiceActionMenu } from './NfseInvoiceActionMenu';
import { NfseInvoiceCardList } from './NfseInvoiceCardList';
import { NFSE_STATUS_BADGE_MAP, resolveNfseInvoiceRowInfo } from './nfseInvoiceRowInfo';
import { NfseIssLocationsBar } from './NfseIssLocationsBar';
import { NFSE_COUNTRY_SELECT_OPTIONS } from './nfseCountries';
import {
  createEmptyNfsePartyInfo,
  EXPORT_MODE_OPTIONS,
  ISSQN_NATURE_OPTIONS,
  NfseClientOption,
  NfseDocumentType,
  NfseInvoice,
  NfseInvoiceStatus,
  NfseOperationNature,
  NfsePartyInfo,
  NfsePattern,
  NfseServiceItem,
  NO_NIF_REASON_OPTIONS,
  normalizeNfsePartyInfo,
  normalizeRecipientLinkedServices,
  PIS_COFINS_CSLL_OPTIONS,
  PisCofinsCsllRetentionType,
  SEFIN_CANCELLATION_REASON_OPTIONS,
  SUPPLY_TYPE_OPTIONS,
} from './nfseTypes';
import {
  buildNfseDownloadFileName,
  calculateNfseTaxes,
  formatCepDisplay,
  formatCpfCnpjDisplay,
  formatCurrencyBRL,
  normalizeDocumentDigits,
  resolveNfseDescriptionTags,
  shouldAddIbsCbsToInvoiceTotal,
  suggestDueDateFromDay,
} from './nfseCalculations';
import {
  cancelNfseInvoiceRecord,
  cancelNfseOnSefin,
  createNfseInvoiceRecord,
  deleteNfseInvoiceDraft,
  downloadNfseStoredFile,
  getNfseFileSignedUrl,
  lookupAddressByCep,
  transmitNfseToSefin,
  updateNfseInvoiceDraft,
} from './nfseService';
import { downloadDanfsePdf } from './danfseGenerator';

interface NfseEmitterTabProps {
  orgId: string;
  userId: string;
  clients: NfseClientOption[];
  patterns: NfsePattern[];
  invoices: NfseInvoice[];
  loading: boolean;
  openSelectEmitterSignal?: number;
  preselectPatternId?: string | null;
  onEmitterFormOpenChange?: (isOpen: boolean) => void;
  onGoToPatterns: () => void;
  onInvoiceCreated: () => Promise<void>;
  onInvoiceCancelled: (invoiceId: string, reason: string) => void;
  onInvoiceDeleted: (invoiceId: string) => void;
}

const getCurrentCompetence = (): string => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
};

const getTodayIso = (): string => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};

const EMITTER_REGIME_BADGE_LABELS: Record<string, string> = {
  simples: 'Simples Nacional',
  simples_iva: 'Simples Nacional (IVA Dual)',
  presumido: 'Lucro Presumido',
  presumido_imune: 'Lucro Presumido (Imune/Isento)',
  real_trimestral: 'Lucro Real (Trimestral)',
  real_anual: 'Lucro Real (Anual)',
  real_imune: 'Lucro Real (Imune/Isento)',
  arbitrado: 'Lucro Arbitrado',
  mei: 'MEI',
  nanoempreendedor: 'Nanoempreendedor',
  irpf: 'IRPF Progressivo',
  lp: 'Lucro Presumido',
  lr: 'Lucro Real',
};

const resolveDpsCompetenceDate = (competenceYYYYMM: string, issueDateYYYYMMDD: string): string => {
  if (/^\d{4}-\d{2}-\d{2}$/.test(issueDateYYYYMMDD) && issueDateYYYYMMDD.startsWith(competenceYYYYMM)) {
    return issueDateYYYYMMDD;
  }
  const match = /^(\d{4})-(\d{2})$/.exec(competenceYYYYMM);
  if (!match) return issueDateYYYYMMDD || getTodayIso();
  const year = parseInt(match[1], 10);
  const month = parseInt(match[2], 10);
  const lastDay = new Date(year, month, 0).getDate();
  return `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
};


interface NfseTableFilters {
  numberOrDps: string;
  environment: '' | 'producao' | 'homologacao';
  emitterName: string;
  emitterCnpj: string;
  recipientName: string;
  recipientDocument: string;
  competence: string;
  competenceFrom: string;
  competenceTo: string;
  issueDateFrom: string;
  issueDateTo: string;
  grossMin: number | null;
  grossMax: number | null;
  netMin: number | null;
  netMax: number | null;
  statuses: string[];
}

const EMPTY_NFSE_TABLE_FILTERS: NfseTableFilters = {
  numberOrDps: '',
  environment: '',
  emitterName: '',
  emitterCnpj: '',
  recipientName: '',
  recipientDocument: '',
  competence: '',
  competenceFrom: '',
  competenceTo: '',
  issueDateFrom: '',
  issueDateTo: '',
  grossMin: null,
  grossMax: null,
  netMin: null,
  netMax: null,
  statuses: [],
};

const normalizeCompetenceToYm = (raw?: string | null): string => {
  const val = String(raw || '').trim();
  if (/^\d{4}-\d{2}$/.test(val)) return val;
  const brMatch = val.match(/^(\d{2})\/(\d{4})$/);
  if (brMatch) return `${brMatch[2]}-${brMatch[1]}`;
  return val;
};

const STATUS_FILTER_OPTIONS = [
  {
    value: 'autorizada',
    label: 'Autorizada',
    activeClass: 'bg-emerald-500/10 border-emerald-300 dark:border-emerald-500/40 text-emerald-700 dark:text-emerald-400',
  },
  {
    value: 'rascunho',
    label: 'Rascunho',
    activeClass: 'bg-slate-500/10 border-slate-300 dark:border-slate-500/40 text-slate-700 dark:text-slate-300',
  },
  {
    value: 'processando',
    label: 'Processando',
    activeClass: 'bg-amber-500/10 border-amber-300 dark:border-amber-500/40 text-amber-700 dark:text-amber-400',
  },
  {
    value: 'rejeitada',
    label: 'Rejeitada',
    activeClass: 'bg-rose-500/10 border-rose-300 dark:border-rose-500/40 text-rose-700 dark:text-rose-400',
  },
  {
    value: 'cancelada',
    label: 'Cancelada',
    activeClass: 'bg-rose-500/10 border-rose-300 dark:border-rose-500/40 text-rose-700 dark:text-rose-400',
  },
] as const;

export const NfseEmitterTab: React.FC<NfseEmitterTabProps> = ({
  orgId,
  userId,
  clients,
  patterns,
  invoices,
  loading,
  openSelectEmitterSignal = 0,
  preselectPatternId = null,
  onEmitterFormOpenChange,
  onGoToPatterns,
  onInvoiceCreated,
  onInvoiceCancelled,
  onInvoiceDeleted,
}) => {
  const { addToast } = useToast();
  const emitterTopRef = useRef<HTMLDivElement>(null);
  const lastHandledSignalRef = useRef(0);

  const [isEmitterFormOpen, setIsEmitterFormOpen] = useState(false);
  const [isSelectEmitterModalOpen, setIsSelectEmitterModalOpen] = useState(false);
  const [editingDraftId, setEditingDraftId] = useState<string | null>(null);
  const [selectedPatternId, setSelectedPatternId] = useState<string>('');
  const [recipientMode, setRecipientMode] = useState<'linked' | 'manual'>('linked');
  const [selectedRecipientId, setSelectedRecipientId] = useState<string>('');
  const [manualRecipientDocType, setManualRecipientDocType] = useState<NfseDocumentType>('CNPJ');
  const [manualRecipientName, setManualRecipientName] = useState('');
  const [manualRecipientDoc, setManualRecipientDoc] = useState('');
  const [manualRecipientEmail, setManualRecipientEmail] = useState('');
  const [manualRecipientPhone, setManualRecipientPhone] = useState('');
  const [manualRecipientZip, setManualRecipientZip] = useState('');
  const [manualRecipientStreet, setManualRecipientStreet] = useState('');
  const [manualRecipientNumber, setManualRecipientNumber] = useState('');
  const [manualRecipientComplement, setManualRecipientComplement] = useState('');
  const [manualRecipientNeighborhood, setManualRecipientNeighborhood] = useState('');
  const [manualRecipientCity, setManualRecipientCity] = useState('');
  const [manualRecipientState, setManualRecipientState] = useState('');
  const [manualRecipientIbge, setManualRecipientIbge] = useState('');
  const [manualRecipientForeignState, setManualRecipientForeignState] = useState('');
  const [manualRecipientNoNifReason, setManualRecipientNoNifReason] = useState('');
  const [manualRecipientCountry, setManualRecipientCountry] = useState('');
  const [manualRecipientCountryCode, setManualRecipientCountryCode] = useState('');
  const [showManualAddress, setShowManualAddress] = useState(false);
  const [showLinkedAddress, setShowLinkedAddress] = useState(false);
  const [isSearchingManualCnpj, setIsSearchingManualCnpj] = useState(false);
  const [isSearchingManualCep, setIsSearchingManualCep] = useState(false);
  const [transmittingInvoiceId, setTransmittingInvoiceId] = useState<string | null>(null);

  // Campos do Tomador e Flags da Operação (preenchidos do padrão e editáveis na nota)
  const [overrideRecipientName, setOverrideRecipientName] = useState('');
  const [overrideRecipientCity, setOverrideRecipientCity] = useState('');
  const [overrideRecipientState, setOverrideRecipientState] = useState('');
  const [overrideIsGovernmental, setOverrideIsGovernmental] = useState(false);
  const [overrideSupplyType, setOverrideSupplyType] = useState('prestacao_servico');
  const [overrideIsServiceExport, setOverrideIsServiceExport] = useState(false);
  const [overrideIsUseConsumption, setOverrideIsUseConsumption] = useState(false);

  // Destinatário IBS/CBS (<dest>, quando indDest = 1) e Intermediário do Serviço (<interm>)
  const [overrideIndDest, setOverrideIndDest] = useState<'0' | '1'>('0');
  const [ibsCbsDest, setIbsCbsDest] = useState<NfsePartyInfo>(() => createEmptyNfsePartyInfo());
  const [hasIntermediary, setHasIntermediary] = useState(false);
  const [intermediaryData, setIntermediaryData] = useState<NfsePartyInfo>(() => createEmptyNfsePartyInfo());

  const [selectedServiceId, setSelectedServiceId] = useState<string>('');
  const [competence, setCompetence] = useState<string>(getCurrentCompetence);
  const [issueDate, setIssueDate] = useState<string>(getTodayIso);
  const [dueDate, setDueDate] = useState<string>('');
  const [grossAmount, setGrossAmount] = useState<number | null>(null);
  const [discountAmount, setDiscountAmount] = useState<number>(0);
  const [conditionalDiscountAmount, setConditionalDiscountAmount] = useState<number>(0);
  const [serviceDescription, setServiceDescription] = useState<string>('');
  const [descriptionTouched, setDescriptionTouched] = useState(false);

  // Bloco condicional de Exportação (comExt) por nota
  const [overrideExportCurrency, setOverrideExportCurrency] = useState<string>('');
  const [overrideExportForeignAmount, setOverrideExportForeignAmount] = useState<number | null>(null);

  // Seção "Cálculos e Impostos" (expandida por padrão) e Modo de Layout do Formulário (Clássico vs Empilhado)
  const [formLayoutMode, setFormLayoutMode] = useState<'classic' | 'stacked'>(() => {
    try {
      return localStorage.getItem('nfse_emitter_form_layout') === 'stacked' ? 'stacked' : 'classic';
    } catch {
      return 'classic';
    }
  });
  const formScrollContainerRef = useRef<HTMLDivElement>(null);

  // Modo de visualização das notas fiscais (Tabela x Cards). Padrão: Cards em telas pequenas (celular).
  const [invoiceViewMode, setInvoiceViewMode] = useState<'table' | 'cards'>(() => {
    try {
      const stored = localStorage.getItem('nfse_invoice_view_mode');
      if (stored === 'table' || stored === 'cards') return stored;
      return window.innerWidth < 768 ? 'cards' : 'table';
    } catch {
      return 'table';
    }
  });

  const handleChangeInvoiceViewMode = (mode: 'table' | 'cards') => {
    setInvoiceViewMode(mode);
    try {
      localStorage.setItem('nfse_invoice_view_mode', mode);
    } catch {
      // ignora indisponibilidade de storage
    }
  };

  const handleChangeFormLayoutMode = (mode: 'classic' | 'stacked') => {
    setFormLayoutMode(mode);
    try {
      localStorage.setItem('nfse_emitter_form_layout', mode);
    } catch {
      // ignora indisponibilidade de storage
    }
  };

  const isStackedLayout = formLayoutMode === 'stacked';
  const getSectionStackProps = (
    index: number,
    baseClass: string,
    options?: { splitScroll?: boolean }
  ) =>
    isStackedLayout
      ? {
          id: `nfse-form-step-${index}`,
          style: { top: `${index * 6}px`, zIndex: 10 + index * 5 } as React.CSSProperties,
          className: `${baseClass} sticky max-h-[calc(100dvh-16.5rem)] ${
            options?.splitScroll
              ? 'flex flex-col overflow-hidden'
              : 'overflow-y-auto custom-scrollbar'
          } !bg-white dark:!bg-slate-900 border-slate-200/95 dark:border-slate-700/90 shadow-[0_-10px_28px_rgba(15,23,42,0.08),0_12px_28px_rgba(15,23,42,0.04)] dark:shadow-[0_-14px_36px_rgba(0,0,0,0.72),0_14px_32px_rgba(0,0,0,0.5)] transition-shadow duration-300`,
        }
      : {
          id: `nfse-form-step-${index}`,
          className: baseClass,
        };

  const [showAdvancedTaxes, setShowAdvancedTaxes] = useState(true);
  const [overrideNature, setOverrideNature] = useState<NfseOperationNature>('tributavel');
  const [overrideIssBase, setOverrideIssBase] = useState<number | null>(null);
  const [overrideIssRate, setOverrideIssRate] = useState<number>(0);
  const [overrideIssRetained, setOverrideIssRetained] = useState<boolean>(false);
  const [overrideIssDeductionValue, setOverrideIssDeductionValue] = useState<number>(0);
  const [overrideInssDeductionValue, setOverrideInssDeductionValue] = useState<number>(0);
  const [overrideSupplyCountryCode, setOverrideSupplyCountryCode] = useState<string>('BR');
  const [overrideResultCountryCode, setOverrideResultCountryCode] = useState<string>('');
  const [overrideSupplyCity, setOverrideSupplyCity] = useState<string>('');
  const [overrideSupplyState, setOverrideSupplyState] = useState<string>('');
  const [overrideSupplyIbge, setOverrideSupplyIbge] = useState<string>('');
  const [overrideIncidenceCity, setOverrideIncidenceCity] = useState<string>('');
  const [overrideIncidenceState, setOverrideIncidenceState] = useState<string>('');
  const [overrideIncidenceIbge, setOverrideIncidenceIbge] = useState<string>('');
  const [overrideAdditionalInfo, setOverrideAdditionalInfo] = useState<string>('');
  const [overrideIrrfBase, setOverrideIrrfBase] = useState<number | null>(null);
  const [overrideIrrfRate, setOverrideIrrfRate] = useState<number>(0);
  const [overrideInssBase, setOverrideInssBase] = useState<number | null>(null);
  const [overrideInssRate, setOverrideInssRate] = useState<number>(0);
  const [overrideCsrfBase, setOverrideCsrfBase] = useState<number | null>(null);
  const [overrideCsrfRate, setOverrideCsrfRate] = useState<number>(0);
  const [overridePisCofinsType, setOverridePisCofinsType] = useState<PisCofinsCsllRetentionType>('0');

  // IBS / CBS (Reforma Tributária)
  const [overrideIbsCbsCst, setOverrideIbsCbsCst] = useState<string>('');
  const [overrideIbsCbsCclasstrib, setOverrideIbsCbsCclasstrib] = useState<string>('');
  const [overrideIbsCbsIndop, setOverrideIbsCbsIndop] = useState<string>('');
  const [overrideIbsCbsDeductionValue, setOverrideIbsCbsDeductionValue] = useState<number>(0);
  const [overrideIbsCbsBase, setOverrideIbsCbsBase] = useState<number | null>(null);
  const [overrideIbsUfRate, setOverrideIbsUfRate] = useState<number>(0);
  const [overrideIbsUfReduction, setOverrideIbsUfReduction] = useState<number>(0);
  const [overrideIbsMunRate, setOverrideIbsMunRate] = useState<number>(0);
  const [overrideIbsMunReduction, setOverrideIbsMunReduction] = useState<number>(0);
  const [overrideCbsRate, setOverrideCbsRate] = useState<number>(0);
  const [overrideCbsReduction, setOverrideCbsReduction] = useState<number>(0);

  // Conferência (Espelho), Visualização, Exclusão de Rascunho e Cancelamento
  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [previewInvoice, setPreviewInvoice] = useState<NfseInvoice | null>(null);
  const [intermediaryPreview, setIntermediaryPreview] = useState<{
    invoiceNumberLabel: string;
    party: NfsePartyInfo;
  } | null>(null);
  const [deleteDraftTarget, setDeleteDraftTarget] = useState<NfseInvoice | null>(null);
  const [isDeletingDraft, setIsDeletingDraft] = useState(false);
  const [loadingDanfseId, setLoadingDanfseId] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<NfseInvoice | null>(null);
  const [cancelCode, setCancelCode] = useState('1');
  const [cancelReason, setCancelReason] = useState('');
  const [isCancelling, setIsCancelling] = useState(false);

  // Filtros da Tabela de Notas
  const [tableSearch, setTableSearch] = useState('');
  const [tableFilters, setTableFilters] = useState<NfseTableFilters>(EMPTY_NFSE_TABLE_FILTERS);
  const [competenceRangeMode, setCompetenceRangeMode] = useState(false);

  const selectedPattern = useMemo(
    () => patterns.find((p) => p.id === selectedPatternId) || null,
    [patterns, selectedPatternId]
  );

  const selectedClient = useMemo(
    () => (selectedPattern ? clients.find((c) => c.id === selectedPattern.client_id) || null : null),
    [clients, selectedPattern]
  );

  const selectedRecipient = useMemo(() => {
    if (!selectedPattern || recipientMode !== 'linked') return null;
    return selectedPattern.recipients.find((r) => r.id === selectedRecipientId) || null;
  }, [selectedPattern, recipientMode, selectedRecipientId]);

  const selectedService = useMemo(() => {
    if (!selectedPattern) return null;
    return selectedPattern.services.find((s) => s.id === selectedServiceId) || selectedPattern.services[0] || null;
  }, [selectedPattern, selectedServiceId]);

  // Controle de franquia mensal (Autorizadas + Canceladas na competência ativa para o ambiente do padrão)
  const selectedPatternMonthlyQuota = useMemo(() => {
    if (!selectedPattern || !selectedPattern.contracted_monthly_qty || selectedPattern.contracted_monthly_qty <= 0) {
      return null;
    }
    const targetComp = normalizeCompetenceToYm(isEmitterFormOpen ? competence : getCurrentCompetence());
    const contracted = selectedPattern.contracted_monthly_qty;
    let authorizedCount = 0;
    let cancelledCount = 0;

    invoices.forEach((inv) => {
      if (inv.pattern_id !== selectedPattern.id) return;
      if (inv.environment !== selectedPattern.environment) return;
      if (normalizeCompetenceToYm(inv.competence) !== targetComp) return;
      if (inv.status === 'autorizada') authorizedCount++;
      else if (inv.status === 'cancelada') cancelledCount++;
    });

    const used = authorizedCount + cancelledCount;
    const exceeded = Math.max(0, used - contracted);
    const percent = Math.round((used / contracted) * 100);
    return { targetComp, contracted, used, authorizedCount, cancelledCount, exceeded, percent };
  }, [selectedPattern, invoices, competence, isEmitterFormOpen]);

  const applyServiceTaxDefaults = (service: NfseServiceItem | null) => {
    if (!service) return;
    setOverrideNature(service.iss_operation_nature || 'tributavel');
    setOverrideIssBase(null);
    setOverrideIssRate(Number(service.iss_rate) || 0);
    setOverrideIssRetained(Boolean(service.iss_retained));
    setOverrideIssDeductionValue(Number(service.iss_deduction_value) || 0);
    setOverrideInssDeductionValue(Number(service.inss_deduction_value) || 0);
    setOverrideSupplyCountryCode(service.iss_supply_country_code || 'BR');
    const inferredResultCountry =
      service.iss_result_country_code ||
      (service.iss_supply_country_code && service.iss_supply_country_code !== 'BR'
        ? service.iss_supply_country_code
        : '');
    setOverrideResultCountryCode(inferredResultCountry);
    setOverrideSupplyCity(service.iss_supply_city || selectedPattern?.emitter_city || '');
    setOverrideSupplyState(service.iss_supply_state || selectedPattern?.emitter_state || '');
    setOverrideSupplyIbge(service.iss_supply_ibge || selectedPattern?.emitter_ibge_code || '');
    setOverrideIncidenceCity(service.iss_incidence_city || service.iss_supply_city || selectedPattern?.emitter_city || '');
    setOverrideIncidenceState(service.iss_incidence_state || service.iss_supply_state || selectedPattern?.emitter_state || '');
    setOverrideIncidenceIbge(service.iss_incidence_ibge || service.iss_supply_ibge || selectedPattern?.emitter_ibge_code || '');
    setOverrideAdditionalInfo(service.additional_info || '');
    setOverrideIrrfBase(null);
    setOverrideIrrfRate(Number(service.irrf_rate) || 0);
    setOverrideInssBase(null);
    setOverrideInssRate(Number(service.inss_rate) || 0);
    setOverrideCsrfBase(null);
    setOverrideCsrfRate(Number(service.csrf_rate) || 0);
    setOverridePisCofinsType(service.pis_cofins_csll_type || '0');
    setOverrideIbsCbsCst(service.ibs_cbs_cst || '');
    setOverrideIbsCbsCclasstrib(service.ibs_cbs_cclasstrib || '');
    setOverrideIbsCbsIndop(service.ibs_cbs_indop || '');
    setOverrideIbsCbsDeductionValue(Number(service.ibs_cbs_deduction_value) || 0);
    setOverrideIbsCbsBase(null);
    setOverrideIbsUfRate(Number(service.ibs_uf_rate) || Number(service.ibs_rate) || 0);
    setOverrideIbsUfReduction(Number(service.ibs_uf_reduction_percent) || 0);
    setOverrideIbsMunRate(Number(service.ibs_mun_rate) || 0);
    setOverrideIbsMunReduction(Number(service.ibs_mun_reduction_percent) || 0);
    setOverrideCbsRate(Number(service.cbs_rate) || 0);
    setOverrideCbsReduction(Number(service.cbs_reduction_percent) || 0);
    setOverrideExportCurrency(service.export_currency_code || '');
    setOverrideExportForeignAmount(
      service.export_foreign_amount !== null && service.export_foreign_amount !== undefined
        ? Number(service.export_foreign_amount)
        : null
    );
  };

  const resetManualRecipientFields = () => {
    setManualRecipientDocType('CNPJ');
    setManualRecipientName('');
    setManualRecipientDoc('');
    setManualRecipientEmail('');
    setManualRecipientPhone('');
    setManualRecipientZip('');
    setManualRecipientStreet('');
    setManualRecipientNumber('');
    setManualRecipientComplement('');
    setManualRecipientNeighborhood('');
    setManualRecipientCity('');
    setManualRecipientState('');
    setManualRecipientIbge('');
    setManualRecipientForeignState('');
    setManualRecipientNoNifReason('');
    setManualRecipientCountry('');
    setManualRecipientCountryCode('');
    setShowManualAddress(false);
  };

  const handleSearchManualCnpj = async () => {
    const cnpj = normalizeDocumentDigits(manualRecipientDoc);
    if (cnpj.length !== 14) {
      addToast('warning', 'CNPJ inválido', 'Digite os 14 dígitos do CNPJ antes de consultar.');
      return;
    }
    try {
      setIsSearchingManualCnpj(true);
      const res = await fetch(`https://brasilapi.com.br/api/cnpj/v1/${cnpj}`);
      if (!res.ok) throw new Error('CNPJ não localizado na Receita Federal.');
      const data = await res.json();
      setManualRecipientDocType('CNPJ');
      setManualRecipientName(toTitleCase(String(data.razao_social || '').trim()) || manualRecipientName);
      setManualRecipientEmail(data.email ? String(data.email).trim().toLowerCase() : manualRecipientEmail);
      setManualRecipientPhone(data.ddd_telefone_1 || manualRecipientPhone);
      setManualRecipientZip(data.cep ? String(data.cep).replace(/\D/g, '') : manualRecipientZip);
      setManualRecipientStreet(toTitleCase(String(data.logradouro || '').trim()) || manualRecipientStreet);
      setManualRecipientNumber(data.numero ? String(data.numero).trim() : manualRecipientNumber);
      setManualRecipientComplement(toTitleCase(String(data.complemento || '').trim()) || manualRecipientComplement);
      setManualRecipientNeighborhood(toTitleCase(String(data.bairro || '').trim()) || manualRecipientNeighborhood);
      setManualRecipientCity(toTitleCase(String(data.municipio || '').trim()) || manualRecipientCity);
      setManualRecipientState(data.uf ? String(data.uf).trim().toUpperCase() : manualRecipientState);
      setManualRecipientIbge(data.codigo_municipio_ibge ? String(data.codigo_municipio_ibge) : manualRecipientIbge);
      setShowManualAddress(true);
      addToast('success', 'CNPJ encontrado', 'Dados do tomador avulso preenchidos automaticamente.');
    } catch (err: any) {
      addToast('error', 'Consulta CNPJ', err?.message || 'Não foi possível consultar o CNPJ.');
    } finally {
      setIsSearchingManualCnpj(false);
    }
  };

  const applyRecipientSelection = (
    pattern: NfsePattern,
    recipientId: string,
    targetCompetence: string
  ) => {
    setSelectedRecipientId(recipientId);
    const recipient = pattern.recipients.find((r) => r.id === recipientId) || null;
    const recipientLinks = recipient
      ? normalizeRecipientLinkedServices(
          recipient.linked_services,
          recipient.linked_service_id,
          recipient.default_amount,
          recipient.default_due_day
        )
      : [];
    const primaryLink = recipientLinks.find((x) => x.is_primary) || recipientLinks[0] || null;
    const defaultService =
      (primaryLink?.service_id && pattern.services.find((s) => s.id === primaryLink.service_id)) ||
      (recipient?.linked_service_id &&
        pattern.services.find((s) => s.id === recipient.linked_service_id)) ||
      pattern.services.find((s) => s.is_default) ||
      pattern.services[0] ||
      null;

    setSelectedServiceId(defaultService?.id || '');
    applyServiceTaxDefaults(defaultService);

    setOverrideRecipientName(recipient?.legal_name || '');
    setOverrideRecipientCity(recipient?.city || '');
    setOverrideRecipientState(recipient?.state || '');
    setOverrideIsGovernmental(Boolean(recipient?.is_governmental));
    setOverrideSupplyType(recipient?.supply_type || 'prestacao_servico');
    setOverrideIsServiceExport(
      Boolean(recipient?.is_service_export) || defaultService?.iss_operation_nature === 'exportacao'
    );
    setOverrideIsUseConsumption(Boolean(recipient?.is_use_consumption));
    setOverrideIndDest(recipient?.ind_dest === '1' ? '1' : '0');
    setIbsCbsDest(normalizeNfsePartyInfo(recipient?.ibs_cbs_dest) || createEmptyNfsePartyInfo());
    const recInterm = recipient?.has_intermediary
      ? normalizeNfsePartyInfo(recipient.intermediary_data)
      : null;
    const legacyPatternInterm =
      !recInterm && pattern.has_intermediary
        ? normalizeNfsePartyInfo(pattern.intermediary_data)
        : null;
    setHasIntermediary(Boolean(recInterm || legacyPatternInterm));
    setIntermediaryData(recInterm || legacyPatternInterm || createEmptyNfsePartyInfo());

    const suggestedValue =
      primaryLink?.default_amount ?? recipient?.default_amount ?? defaultService?.default_amount ?? null;
    setGrossAmount(suggestedValue !== null && suggestedValue !== undefined ? Number(suggestedValue) : null);

    const suggestedDueDay = primaryLink?.default_due_day ?? recipient?.default_due_day ?? null;
    if (suggestedDueDay) {
      setDueDate(suggestDueDateFromDay(targetCompetence, suggestedDueDay));
    } else {
      setDueDate('');
    }
    setDescriptionTouched(false);
  };

  const resetEmissionFormFields = () => {
    setEditingDraftId(null);
    setSelectedRecipientId('');
    setRecipientMode('linked');
    resetManualRecipientFields();
    setOverrideRecipientName('');
    setOverrideRecipientCity('');
    setOverrideRecipientState('');
    setOverrideIsGovernmental(false);
    setOverrideSupplyType('prestacao_servico');
    setOverrideIsServiceExport(false);
    setOverrideIsUseConsumption(false);
    setOverrideIndDest('0');
    setIbsCbsDest(createEmptyNfsePartyInfo());
    setHasIntermediary(false);
    setIntermediaryData(createEmptyNfsePartyInfo());
    setSelectedServiceId('');
    setCompetence(getCurrentCompetence());
    setIssueDate(getTodayIso());
    setDueDate('');
    setGrossAmount(null);
    setDiscountAmount(0);
    setConditionalDiscountAmount(0);
    setServiceDescription('');
    setDescriptionTouched(false);
    setOverrideExportCurrency('');
    setOverrideExportForeignAmount(null);
    setOverrideIssBase(null);
    setOverrideIrrfBase(null);
    setOverrideInssBase(null);
    setOverrideCsrfBase(null);
    setOverrideIbsCbsCst('');
    setOverrideIbsCbsCclasstrib('');
    setOverrideIbsCbsIndop('');
    setOverrideIbsCbsDeductionValue(0);
    setOverrideIbsCbsBase(null);
    setOverrideIbsUfRate(0);
    setOverrideIbsUfReduction(0);
    setOverrideIbsMunRate(0);
    setOverrideIbsMunReduction(0);
    setOverrideCbsRate(0);
    setOverrideCbsReduction(0);
    setOverrideIssDeductionValue(0);
    setOverrideInssDeductionValue(0);
    setOverrideSupplyCountryCode('BR');
    setOverrideResultCountryCode('');
    setOverrideSupplyCity('');
    setOverrideSupplyState('');
    setOverrideSupplyIbge('');
    setOverrideIncidenceCity('');
    setOverrideIncidenceState('');
    setOverrideIncidenceIbge('');
    setOverrideAdditionalInfo('');
    setShowAdvancedTaxes(true);
  };

  useEffect(() => {
    onEmitterFormOpenChange?.(isEmitterFormOpen);
  }, [isEmitterFormOpen, onEmitterFormOpenChange]);

  useEffect(() => {
    if (openSelectEmitterSignal > 0 && openSelectEmitterSignal !== lastHandledSignalRef.current) {
      lastHandledSignalRef.current = openSelectEmitterSignal;
      if (preselectPatternId) {
        setSelectedPatternId(preselectPatternId);
      }
      setIsSelectEmitterModalOpen(true);
    }
  }, [openSelectEmitterSignal, preselectPatternId]);

  const handleStartEmission = () => {
    if (!selectedPattern) {
      addToast('warning', 'Selecione o Prestador', 'Escolha o Prestador antes de iniciar a emissão.');
      return;
    }

    const currentComp = getCurrentCompetence();
    const currentDate = getTodayIso();
    setEditingDraftId(null);
    setCompetence(currentComp);
    setIssueDate(currentDate);
    setDiscountAmount(0);
    setConditionalDiscountAmount(0);
    resetManualRecipientFields();
    setShowAdvancedTaxes(true);

    if (selectedPattern.recipients.length > 0) {
      setRecipientMode('linked');
      applyRecipientSelection(selectedPattern, selectedPattern.recipients[0].id, currentComp);
    } else {
      setRecipientMode('manual');
      const firstSvc = selectedPattern.services.find((s) => s.is_default) || selectedPattern.services[0] || null;
      setSelectedServiceId(firstSvc?.id || '');
      applyServiceTaxDefaults(firstSvc);
      setOverrideRecipientName('');
      setOverrideRecipientCity('');
      setOverrideRecipientState('');
      setOverrideIsGovernmental(false);
      setOverrideSupplyType(firstSvc?.iss_operation_nature === 'exportacao' ? 'exportacao_servico' : 'prestacao_servico');
      setOverrideIsServiceExport(firstSvc?.iss_operation_nature === 'exportacao');
      setOverrideIsUseConsumption(false);
      setOverrideIndDest('0');
      setIbsCbsDest(createEmptyNfsePartyInfo());
      const legacyPatternInterm = selectedPattern.has_intermediary
        ? normalizeNfsePartyInfo(selectedPattern.intermediary_data)
        : null;
      setHasIntermediary(Boolean(legacyPatternInterm));
      setIntermediaryData(legacyPatternInterm || createEmptyNfsePartyInfo());
      setGrossAmount(firstSvc?.default_amount !== null && firstSvc?.default_amount !== undefined ? Number(firstSvc.default_amount) : null);
      setDueDate('');
      setDescriptionTouched(false);
    }

    setIsSelectEmitterModalOpen(false);
    setIsEmitterFormOpen(true);
    emitterTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleCancelEmissionProcess = () => {
    setIsEmitterFormOpen(false);
    resetEmissionFormFields();
  };

  // Atualiza descrição automaticamente enquanto o operador não editou manualmente
  useEffect(() => {
    if (!selectedPattern || !selectedService || descriptionTouched) return;
    const recipientInfo =
      recipientMode === 'linked' && selectedRecipient
        ? selectedRecipient
        : manualRecipientName
          ? { legal_name: manualRecipientName, document_number: manualRecipientDoc }
          : null;

    const resolved = resolveNfseDescriptionTags(selectedService.description_template, {
      competence,
      dueDate,
      recipient: recipientInfo,
      emitterName: selectedPattern.emitter_company_name,
    });
    setServiceDescription(resolved);
  }, [
    selectedPattern,
    selectedService,
    selectedRecipient,
    recipientMode,
    manualRecipientName,
    manualRecipientDoc,
    competence,
    dueDate,
    descriptionTouched,
  ]);

  const addIbsCbsToTotal = useMemo(
    () =>
      shouldAddIbsCbsToInvoiceTotal({
        simplesOptant: selectedPattern?.simples_optant,
        simplesApurationRegime: selectedPattern?.simples_apuration_regime,
      }),
    [selectedPattern?.simples_optant, selectedPattern?.simples_apuration_regime]
  );

  const taxSummary = useMemo(() => {
    const gross = Number(grossAmount) || 0;
    const discount = Number(discountAmount) || 0;
    if (!selectedPattern || !selectedService) {
      return calculateNfseTaxes({
        grossAmount: gross,
        discountAmount: discount,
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
      grossAmount: gross,
      discountAmount: discount,
      issBasePercent: selectedService.iss_base_percent,
      issDeductionMode: selectedService.iss_deduction_mode,
      issDeductionValue: overrideIssDeductionValue,
      issRate: overrideIssRate,
      issRetained: overrideIssRetained,
      issOperationNature: overrideNature,
      approxTaxRate: selectedService.approx_tax_rate,
      irrfBasePercent: 100,
      irrfRate: overrideIrrfRate,
      inssBasePercent: selectedService.inss_base_percent,
      inssDeductionMode: selectedService.inss_deduction_mode,
      inssDeductionValue: overrideInssDeductionValue,
      inssRate: overrideInssRate,
      csrfBasePercent: 100,
      csrfRate: overrideCsrfRate,
      pisRate: selectedService.pis_rate,
      cofinsRate: selectedService.cofins_rate,
      csllRate: selectedService.csll_rate,
      pisCofinsCst: selectedService.pis_cofins_cst,
      pisCofinsCsllType: overridePisCofinsType,
      deductFederalFromNet: selectedService.deduct_federal_from_net,
      recipientDocumentType: recipientMode === 'linked' ? selectedRecipient?.document_type : manualRecipientDocType,
      retainFederalForPf: selectedService.retain_federal_for_pf,
      retainIrrfBelow10: selectedService.retain_irrf_below_10,
      retainCsrfBelow10: selectedService.retain_csrf_below_10,
      issBaseOverride: overrideIssBase,
      irrfBaseOverride: overrideIrrfBase,
      inssBaseOverride: overrideInssBase,
      csrfBaseOverride: overrideCsrfBase,
      ibsUfRate: overrideIbsUfRate,
      ibsMunRate: overrideIbsMunRate,
      ibsUfReductionPercent: overrideIbsUfReduction,
      ibsMunReductionPercent: overrideIbsMunReduction,
      cbsRate: overrideCbsRate,
      cbsReductionPercent: overrideCbsReduction,
      ibsCbsDeductionValue: overrideIbsCbsDeductionValue,
      ibsCbsBaseOverride: overrideIbsCbsBase,
      simplesOptant: selectedPattern.simples_optant,
      simplesApurationRegime: selectedPattern.simples_apuration_regime,
      addIbsCbsToTotal,
    });
  }, [
    selectedPattern,
    selectedService,
    selectedRecipient,
    recipientMode,
    manualRecipientDocType,
    grossAmount,
    discountAmount,
    overrideIssBase,
    overrideIssRate,
    overrideIssRetained,
    overrideIssDeductionValue,
    overrideInssDeductionValue,
    overrideNature,
    overrideIrrfBase,
    overrideIrrfRate,
    overrideInssBase,
    overrideInssRate,
    overrideCsrfBase,
    overrideCsrfRate,
    overridePisCofinsType,
    overrideIbsUfRate,
    overrideIbsMunRate,
    overrideIbsUfReduction,
    overrideIbsMunReduction,
    overrideCbsRate,
    overrideCbsReduction,
    overrideIbsCbsDeductionValue,
    overrideIbsCbsBase,
    addIbsCbsToTotal,
  ]);

  const isExportOperation = useMemo(() => {
    return (
      overrideIsServiceExport ||
      overrideNature === 'exportacao' ||
      (recipientMode === 'manual' && manualRecipientDocType === 'NIF')
    );
  }, [overrideIsServiceExport, overrideNature, recipientMode, manualRecipientDocType]);

  const dpsCompetenceDate = useMemo(
    () => resolveDpsCompetenceDate(competence, issueDate),
    [competence, issueDate]
  );

  const activeRecipientData = useMemo(() => {
    if (recipientMode === 'linked' && selectedRecipient) {
      return {
        id: selectedRecipient.id,
        name: overrideRecipientName.trim() || selectedRecipient.legal_name,
        document: selectedRecipient.document_number,
        documentType: selectedRecipient.document_type,
        snapshot: selectedRecipient,
      };
    }
    return {
      id: null,
      name: manualRecipientName.trim(),
      document:
        manualRecipientDocType === 'NIF'
          ? manualRecipientDoc.trim()
          : normalizeDocumentDigits(manualRecipientDoc),
      documentType: manualRecipientDocType,
      snapshot: null,
    };
  }, [recipientMode, selectedRecipient, overrideRecipientName, manualRecipientName, manualRecipientDoc, manualRecipientDocType]);

  const formatSefinErrorMessage = (rawError?: string | null): string => {
    const msg = String(rawError || '').trim();
    if (/OfflineRevocation|RevocationStatusUnknown|revocation server was offline/i.test(msg)) {
      return 'Instabilidade temporária no servidor de validação de certificados da Receita Federal (ICP-Brasil / LCR offline). Seu certificado está normal; aguarde alguns minutos e clique em Reenviar NFS-e.';
    }
    return msg || 'A Sefin Nacional rejeitou a DPS. Verifique os detalhes na tabela.';
  };

  const handleQuickTransmitInvoice = async (inv: NfseInvoice) => {
    if (transmittingInvoiceId) return;
    const isRetry = inv.status === 'rejeitada';
    try {
      setTransmittingInvoiceId(inv.id);
      const sefinResult = await transmitNfseToSefin({
        invoiceId: inv.id,
        orgId,
      });
      await onInvoiceCreated();

      if (sefinResult.ok) {
        addToast(
          'success',
          `NFS-e #${sefinResult.nfse_number || ''} autorizada`,
          isRetry
            ? 'Nota retransmitida e autorizada na Sefin Nacional com sucesso.'
            : 'Nota enviada e autorizada na Sefin Nacional com sucesso.'
        );
      } else {
        addToast('error', 'Rejeição Sefin Nacional', formatSefinErrorMessage(sefinResult.error));
      }
    } catch (err: any) {
      await onInvoiceCreated();
      addToast(
        'error',
        isRetry ? 'Falha ao reenviar NFS-e' : 'Falha ao enviar NFS-e',
        formatSefinErrorMessage(err?.message || 'Não foi possível contatar a Sefin Nacional.')
      );
    } finally {
      setTransmittingInvoiceId(null);
    }
  };

  const handleSearchManualCep = async (cepOverride?: string) => {
    if (manualRecipientDocType !== 'CPF') return;
    const cepDigits = normalizeDocumentDigits(cepOverride ?? manualRecipientZip);
    if (cepDigits.length !== 8) {
      addToast('warning', 'CEP inválido', 'Informe um CEP válido com 8 dígitos para buscar.');
      return;
    }

    try {
      setIsSearchingManualCep(true);
      const addr = await lookupAddressByCep(cepDigits);
      setManualRecipientZip(addr.zipCode);
      if (addr.street) setManualRecipientStreet(addr.street);
      if (!manualRecipientComplement && addr.complement) setManualRecipientComplement(addr.complement);
      if (addr.neighborhood) setManualRecipientNeighborhood(addr.neighborhood);
      if (addr.city) setManualRecipientCity(addr.city);
      if (addr.state) setManualRecipientState(addr.state);
      if (addr.ibge) setManualRecipientIbge(addr.ibge);
      addToast('success', 'Endereço localizado', `${addr.city}/${addr.state} preenchido automaticamente pelo CEP.`);
    } catch (err: any) {
      addToast('error', 'Consulta CEP', err?.message || 'Não foi possível consultar este CEP.');
    } finally {
      setIsSearchingManualCep(false);
    }
  };

  const validateBeforeSaveOrEmit = (): boolean => {
    if (!selectedPattern || !selectedClient) {
      addToast('warning', 'Prestador obrigatório', 'Selecione o Prestador antes de emitir.');
      return false;
    }
    if (!activeRecipientData.name || !activeRecipientData.document) {
      addToast('warning', 'Tomador obrigatório', 'Selecione um tomador vinculado ou preencha o Tomador avulso.');
      return false;
    }
    if (!selectedService) {
      addToast('warning', 'Serviço obrigatório', 'Selecione o serviço do padrão.');
      return false;
    }
    if ((Number(grossAmount) || 0) <= 0) {
      addToast('warning', 'Valor inválido', 'Informe o valor do serviço maior que zero.');
      return false;
    }
    if (!serviceDescription.trim()) {
      addToast('warning', 'Descrição obrigatória', 'Informe a descrição dos serviços prestados.');
      return false;
    }

    const validateParty = (party: NfsePartyInfo, label: string): boolean => {
      if (!party.legal_name.trim()) {
        addToast('warning', `${label} incompleto`, `Informe o Nome / Razão Social do ${label}.`);
        return false;
      }
      if (party.location_scope === 'brasil') {
        const digits = normalizeDocumentDigits(party.document_number);
        if (digits.length !== 11 && digits.length !== 14) {
          addToast('warning', `${label} incompleto`, `Informe um CPF (11 dígitos) ou CNPJ (14 dígitos) válido para o ${label}.`);
          return false;
        }
      } else {
        if (party.inform_nif && !party.nif.trim()) {
          addToast('warning', `${label} incompleto`, `Informe o NIF do ${label} ou selecione "Não" em "O NIF será informado?".`);
          return false;
        }
        if (!party.foreign_country_code.trim()) {
          addToast('warning', `${label} incompleto`, `Selecione o País do ${label}.`);
          return false;
        }
      }
      return true;
    };

    if (overrideIndDest === '1' && !validateParty(ibsCbsDest, 'Destinatário IBS/CBS')) {
      return false;
    }
    if (hasIntermediary && !validateParty(intermediaryData, 'Intermediário do Serviço')) {
      return false;
    }
    return true;
  };

  const populateFormFromInvoice = (inv: NfseInvoice, mode: 'edit_draft' | 'clone') => {
    const matchedPattern = patterns.find((p) => p.id === inv.pattern_id);
    if (!matchedPattern) {
      addToast('warning', 'Padrão não encontrado', 'O padrão fiscal desta nota não está mais ativo.');
      return;
    }

    setSelectedPatternId(matchedPattern.id);

    const matchedRecipient =
      inv.recipient_id ? matchedPattern.recipients.find((r) => r.id === inv.recipient_id) || null : null;
    const savedRecipientFlags = inv.payload_snapshot?.recipient_flags;
    const savedRecipientLocation = inv.payload_snapshot?.recipient_location;

    if (matchedRecipient) {
      setRecipientMode('linked');
      setSelectedRecipientId(matchedRecipient.id);
      setOverrideRecipientName(inv.recipient_name || matchedRecipient.legal_name || '');
      setOverrideRecipientCity(savedRecipientLocation?.city ?? matchedRecipient.city ?? '');
      setOverrideRecipientState(savedRecipientLocation?.state ?? matchedRecipient.state ?? '');
    } else {
      setRecipientMode('manual');
      setSelectedRecipientId('');
      const savedManual = inv.payload_snapshot?.manual_recipient;
      setManualRecipientDocType(savedManual?.document_type || 'CNPJ');
      setManualRecipientName(inv.recipient_name);
      setManualRecipientDoc(inv.recipient_document);
      setManualRecipientEmail(savedManual?.email || '');
      setManualRecipientPhone(savedManual?.phone || '');
      setManualRecipientZip(savedManual?.zip_code || '');
      setManualRecipientStreet(savedManual?.street || '');
      setManualRecipientNumber(savedManual?.street_number || '');
      setManualRecipientComplement(savedManual?.complement || '');
      setManualRecipientNeighborhood(savedManual?.neighborhood || '');
      setManualRecipientCity(savedManual?.city || savedRecipientLocation?.city || '');
      setManualRecipientState(savedManual?.state || savedRecipientLocation?.state || '');
      setManualRecipientIbge(savedManual?.ibge_code || '');
      setManualRecipientForeignState(savedManual?.foreign_state_province || '');
      setManualRecipientNoNifReason(savedManual?.no_nif_reason || '');
      setManualRecipientCountry(savedManual?.foreign_country || '');
      setManualRecipientCountryCode(savedManual?.foreign_country_code || '');
      setShowManualAddress(Boolean(savedManual?.street || savedManual?.email));
    }

    setOverrideIsGovernmental(
      savedRecipientFlags?.governmental !== undefined
        ? Boolean(savedRecipientFlags.governmental)
        : Boolean(matchedRecipient?.is_governmental)
    );
    setOverrideSupplyType(
      savedRecipientFlags?.supply_type || matchedRecipient?.supply_type || 'prestacao_servico'
    );
    setOverrideIsServiceExport(
      savedRecipientFlags?.export !== undefined
        ? Boolean(savedRecipientFlags.export)
        : Boolean(matchedRecipient?.is_service_export)
    );
    setOverrideIsUseConsumption(
      savedRecipientFlags?.use_consumption !== undefined
        ? Boolean(savedRecipientFlags.use_consumption)
        : Boolean(matchedRecipient?.is_use_consumption)
    );

    const matchedService =
      (inv.service_id && matchedPattern.services.find((s) => s.id === inv.service_id)) ||
      matchedPattern.services[0] ||
      null;

    setSelectedServiceId(matchedService?.id || '');
    setGrossAmount(Number(inv.gross_amount) || null);
    setDiscountAmount(Number(inv.discount_amount) || 0);
    setConditionalDiscountAmount(Number(inv.payload_snapshot?.conditional_discount) || 0);
    setServiceDescription(inv.service_description);
    setDescriptionTouched(true);

    const savedRates = inv.payload_snapshot?.tax_rates_override;
    const savedBases = inv.payload_snapshot?.tax_bases_override;
    const savedDeductions = inv.payload_snapshot?.deductions_override;
    const savedSupply = inv.payload_snapshot?.supply_location;
    const savedExport = inv.payload_snapshot?.export_comex;

    setOverrideNature(inv.payload_snapshot?.iss_operation_nature || matchedService?.iss_operation_nature || 'tributavel');
    setOverrideIssBase(savedBases?.iss_base !== undefined && savedBases?.iss_base !== null ? Number(savedBases.iss_base) : null);
    setOverrideIssRate(Number(inv.iss_rate ?? matchedService?.iss_rate ?? 0));
    setOverrideIssRetained(Boolean(inv.iss_retained));
    setOverrideIssDeductionValue(
      savedDeductions?.iss_deduction_value !== undefined
        ? Number(savedDeductions.iss_deduction_value)
        : Number(matchedService?.iss_deduction_value ?? 0)
    );
    setOverrideInssDeductionValue(
      savedDeductions?.inss_deduction_value !== undefined
        ? Number(savedDeductions.inss_deduction_value)
        : Number(matchedService?.inss_deduction_value ?? 0)
    );
    const savedIncidence = inv.payload_snapshot?.incidence_location;
    setOverrideSupplyCountryCode(
      savedSupply?.country_code || matchedService?.iss_supply_country_code || 'BR'
    );
    setOverrideResultCountryCode(
      inv.payload_snapshot?.iss_result_country_code ||
        matchedService?.iss_result_country_code ||
        (savedSupply?.country_code && savedSupply.country_code !== 'BR' ? savedSupply.country_code : '') ||
        ''
    );
    setOverrideSupplyCity(savedSupply?.city || matchedService?.iss_supply_city || matchedPattern.emitter_city || '');
    setOverrideSupplyState(savedSupply?.state || matchedService?.iss_supply_state || matchedPattern.emitter_state || '');
    setOverrideSupplyIbge(savedSupply?.ibge || matchedService?.iss_supply_ibge || matchedPattern.emitter_ibge_code || '');
    setOverrideIncidenceCity(
      savedIncidence?.city ||
        matchedService?.iss_incidence_city ||
        savedSupply?.city ||
        matchedService?.iss_supply_city ||
        matchedPattern.emitter_city ||
        ''
    );
    setOverrideIncidenceState(
      savedIncidence?.state ||
        matchedService?.iss_incidence_state ||
        savedSupply?.state ||
        matchedService?.iss_supply_state ||
        matchedPattern.emitter_state ||
        ''
    );
    setOverrideIncidenceIbge(
      savedIncidence?.ibge ||
        matchedService?.iss_incidence_ibge ||
        savedSupply?.ibge ||
        matchedService?.iss_supply_ibge ||
        matchedPattern.emitter_ibge_code ||
        ''
    );
    setOverrideAdditionalInfo(inv.payload_snapshot?.additional_info ?? matchedService?.additional_info ?? '');
    setOverrideIrrfBase(savedBases?.irrf_base !== undefined && savedBases?.irrf_base !== null ? Number(savedBases.irrf_base) : null);
    setOverrideIrrfRate(savedRates?.irrf_rate !== undefined ? Number(savedRates.irrf_rate) : (matchedService?.irrf_rate ?? 0));
    setOverrideInssBase(savedBases?.inss_base !== undefined && savedBases?.inss_base !== null ? Number(savedBases.inss_base) : null);
    setOverrideInssRate(savedRates?.inss_rate !== undefined ? Number(savedRates.inss_rate) : (matchedService?.inss_rate ?? 0));
    setOverrideCsrfBase(savedBases?.csrf_base !== undefined && savedBases?.csrf_base !== null ? Number(savedBases.csrf_base) : null);
    setOverrideCsrfRate(savedRates?.csrf_rate !== undefined ? Number(savedRates.csrf_rate) : (matchedService?.csrf_rate ?? 0));
    setOverridePisCofinsType(
      (inv.pis_cofins_csll_type as PisCofinsCsllRetentionType) || matchedService?.pis_cofins_csll_type || '0'
    );
    const savedIbsCbs = inv.payload_snapshot?.ibs_cbs;
    setOverrideIbsCbsCst(savedIbsCbs?.cst ?? matchedService?.ibs_cbs_cst ?? '');
    setOverrideIbsCbsCclasstrib(savedIbsCbs?.cclasstrib ?? matchedService?.ibs_cbs_cclasstrib ?? '');
    setOverrideIbsCbsIndop(savedIbsCbs?.indop ?? matchedService?.ibs_cbs_indop ?? '');
    setOverrideIbsCbsDeductionValue(
      savedIbsCbs?.deduction_value !== undefined
        ? Number(savedIbsCbs.deduction_value)
        : Number(inv.ibs_cbs_deduction_amount ?? matchedService?.ibs_cbs_deduction_value ?? 0)
    );
    setOverrideIbsCbsBase(
      savedBases?.ibs_cbs_base !== undefined && savedBases?.ibs_cbs_base !== null
        ? Number(savedBases.ibs_cbs_base)
        : null
    );
    setOverrideIbsUfRate(
      savedIbsCbs?.ibs_uf_rate !== undefined
        ? Number(savedIbsCbs.ibs_uf_rate)
        : Number(matchedService?.ibs_uf_rate ?? matchedService?.ibs_rate ?? 0)
    );
    setOverrideIbsUfReduction(
      savedIbsCbs?.ibs_uf_reduction !== undefined
        ? Number(savedIbsCbs.ibs_uf_reduction)
        : Number(matchedService?.ibs_uf_reduction_percent ?? 0)
    );
    setOverrideIbsMunRate(
      savedIbsCbs?.ibs_mun_rate !== undefined
        ? Number(savedIbsCbs.ibs_mun_rate)
        : Number(matchedService?.ibs_mun_rate ?? 0)
    );
    setOverrideIbsMunReduction(
      savedIbsCbs?.ibs_mun_reduction !== undefined
        ? Number(savedIbsCbs.ibs_mun_reduction)
        : Number(matchedService?.ibs_mun_reduction_percent ?? 0)
    );
    setOverrideCbsRate(
      savedIbsCbs?.cbs_rate !== undefined
        ? Number(savedIbsCbs.cbs_rate)
        : Number(matchedService?.cbs_rate ?? 0)
    );
    setOverrideCbsReduction(
      savedIbsCbs?.cbs_reduction !== undefined
        ? Number(savedIbsCbs.cbs_reduction)
        : Number(matchedService?.cbs_reduction_percent ?? 0)
    );
    setOverrideExportCurrency(savedExport?.currency_code ?? matchedService?.export_currency_code ?? '');
    setOverrideExportForeignAmount(
      savedExport?.foreign_amount !== undefined && savedExport?.foreign_amount !== null
        ? Number(savedExport.foreign_amount)
        : matchedService?.export_foreign_amount ?? null
    );

    const resolvedIndDest = (inv.ind_dest || matchedRecipient?.ind_dest) === '1' ? '1' : '0';
    setOverrideIndDest(resolvedIndDest);
    setIbsCbsDest(
      normalizeNfsePartyInfo(inv.payload_snapshot?.ibs_cbs_dest) ||
        normalizeNfsePartyInfo(matchedRecipient?.ibs_cbs_dest) ||
        createEmptyNfsePartyInfo()
    );
    const savedInterm = normalizeNfsePartyInfo(inv.payload_snapshot?.intermediary);
    const recipientInterm = matchedRecipient?.has_intermediary
      ? normalizeNfsePartyInfo(matchedRecipient.intermediary_data)
      : null;
    const patternInterm = matchedPattern.has_intermediary
      ? normalizeNfsePartyInfo(matchedPattern.intermediary_data)
      : null;
    setHasIntermediary(Boolean(savedInterm || recipientInterm || patternInterm));
    setIntermediaryData(savedInterm || recipientInterm || patternInterm || createEmptyNfsePartyInfo());

    if (mode === 'edit_draft') {
      setEditingDraftId(inv.id);
      setCompetence(inv.competence || getCurrentCompetence());
      setIssueDate(inv.issue_date || getTodayIso());
      setDueDate(inv.due_date || '');
      addToast('info', 'Editando rascunho', 'Os dados do rascunho foram carregados no formulário acima.');
    } else {
      setEditingDraftId(null);
      setCompetence(getCurrentCompetence());
      setIssueDate(getTodayIso());
      setDueDate('');
      addToast('info', 'Nota clonada no Emissor', 'Dados preenchidos acima para uma nova emissão.');
    }

    setIsEmitterFormOpen(true);
    emitterTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handlePersistInvoice = async (targetStatus: 'rascunho' | 'autorizada') => {
    if (!validateBeforeSaveOrEmit() || !selectedPattern || !selectedClient || !selectedService) return;

    const invoicePayload = {
      service_id: selectedService.id,
      recipient_id: activeRecipientData.id,
      recipient_document: activeRecipientData.document,
      recipient_name: activeRecipientData.name,
      service_title: selectedService.service_title,
      national_code: selectedService.national_code,
      municipal_code: selectedService.municipal_code,
      nbs_code: selectedService.nbs_code,
      dps_series: selectedPattern.dps_series,
      dps_number: selectedPattern.dps_next_number,
      fin_nfse: selectedService.fin_nfse || '0',
      ind_dest: overrideIndDest,
      nfse_number: null,
      access_key: null,
      environment: selectedPattern.environment,
      status: targetStatus,
      competence,
      issue_date: issueDate,
      due_date: dueDate || null,
      service_description: serviceDescription.trim(),
      gross_amount: Number(grossAmount) || 0,
      deductions_amount: taxSummary.deductionsAmount,
      discount_amount: Number(discountAmount) || 0,
      iss_base: taxSummary.issBase,
      iss_rate: overrideIssRate,
      iss_amount: taxSummary.issAmount,
      iss_retained: overrideIssRetained,
      approx_tax_amount: taxSummary.approxTaxAmount,
      irrf_base: taxSummary.irrfBase,
      irrf_amount: taxSummary.irrfAmount,
      inss_base: taxSummary.inssBase,
      inss_amount: taxSummary.inssAmount,
      csrf_base: taxSummary.csrfBase,
      csrf_amount: taxSummary.csrfAmount,
      ibs_cbs_base: taxSummary.ibsCbsBase,
      ibs_cbs_deduction_amount: taxSummary.ibsCbsDeductionAmount,
      ibs_uf_amount: taxSummary.ibsUfAmount,
      ibs_mun_amount: taxSummary.ibsMunAmount,
      ibs_total_amount: taxSummary.ibsTotalAmount,
      cbs_amount: taxSummary.cbsAmount,
      ibs_cbs_total_amount: taxSummary.ibsCbsTotalAmount,
      pis_cofins_csll_type: overridePisCofinsType,
      net_amount: taxSummary.netAmountWithIbsCbs,
      payload_snapshot: {
        dps_competence_date: dpsCompetenceDate,
        net_amount_before_ibs_cbs: taxSummary.netAmount,
        iss_operation_nature: overrideNature,
        iss_result_country_code:
          overrideNature === 'exportacao' &&
          (overrideSupplyCountryCode || 'BR').trim().toUpperCase() === 'BR' &&
          overrideResultCountryCode.trim()
            ? overrideResultCountryCode.trim().toUpperCase().slice(0, 2)
            : null,
        conditional_discount: Number(conditionalDiscountAmount) || 0,
        supply_location: {
          country_code: (overrideSupplyCountryCode || 'BR').trim().toUpperCase().slice(0, 2) || 'BR',
          city: overrideSupplyCity.trim() || selectedPattern.emitter_city || '',
          state: overrideSupplyState.trim().toUpperCase() || selectedPattern.emitter_state || '',
          ibge: overrideSupplyIbge.trim() || selectedService.iss_supply_ibge || selectedPattern.emitter_ibge_code || '',
        },
        incidence_location: {
          city: overrideIncidenceCity.trim() || overrideSupplyCity.trim() || selectedPattern.emitter_city || '',
          state:
            overrideIncidenceState.trim().toUpperCase() ||
            overrideSupplyState.trim().toUpperCase() ||
            selectedPattern.emitter_state ||
            '',
          ibge:
            overrideIncidenceIbge.trim() ||
            overrideSupplyIbge.trim() ||
            selectedService.iss_incidence_ibge ||
            selectedPattern.emitter_ibge_code ||
            '',
        },
        additional_info: overrideAdditionalInfo.trim() || null,
        deductions_override: {
          iss_deduction_value: Number(overrideIssDeductionValue) || 0,
          inss_deduction_value: Number(overrideInssDeductionValue) || 0,
        },
        tax_bases_override: {
          iss_base: overrideIssBase,
          irrf_base: overrideIrrfBase,
          inss_base: overrideInssBase,
          csrf_base: overrideCsrfBase,
          ibs_cbs_base: overrideIbsCbsBase,
        },
        tax_rates_override: {
          irrf_rate: overrideIrrfRate,
          inss_rate: overrideInssRate,
          csrf_rate: overrideCsrfRate,
        },
        tax_split_amounts: {
          pis_amount: taxSummary.pisAmount,
          cofins_amount: taxSummary.cofinsAmount,
          csll_amount: taxSummary.csllAmount,
          pis_cofins_cst: selectedService.pis_cofins_cst || '00',
          pis_own_amount: taxSummary.pisOwnAmount,
          cofins_own_amount: taxSummary.cofinsOwnAmount,
        },
        export_comex: isExportOperation
          ? {
              mode: selectedService.export_mode,
              party_link: selectedService.export_party_link,
              currency_code: overrideExportCurrency.trim(),
              foreign_amount: overrideExportForeignAmount,
              mec_comex_emitter: selectedService.export_mec_comex_emitter,
              mec_comex_recipient: selectedService.export_mec_comex_recipient,
              temp_goods_link: selectedService.export_temp_goods_link,
              mdic_share: selectedService.export_mdic_share,
            }
          : null,
        manual_recipient:
          recipientMode === 'manual'
            ? {
                document_type: manualRecipientDocType,
                email: manualRecipientEmail.trim() || null,
                phone: manualRecipientPhone.trim() || null,
                zip_code: manualRecipientZip.trim() || null,
                street: manualRecipientStreet.trim() || null,
                street_number: manualRecipientNumber.trim() || null,
                complement: manualRecipientComplement.trim() || null,
                neighborhood: manualRecipientNeighborhood.trim() || null,
                city: manualRecipientCity.trim() || null,
                state: manualRecipientState.trim() || null,
                ibge_code: manualRecipientIbge.trim() || null,
                foreign_state_province: manualRecipientForeignState.trim() || null,
                no_nif_reason: manualRecipientNoNifReason.trim() || null,
                foreign_country: manualRecipientCountry.trim() || null,
                foreign_country_code: manualRecipientCountryCode.trim().toUpperCase().slice(0, 2) || null,
              }
            : null,
        ibs_cbs: {
          cst: overrideIbsCbsCst.trim(),
          cclasstrib: overrideIbsCbsCclasstrib.trim(),
          indop: isIndOpDisallowedForCst(overrideIbsCbsCst || overrideIbsCbsCclasstrib)
            ? ''
            : overrideIbsCbsIndop.trim(),
          deduction_value: Number(overrideIbsCbsDeductionValue) || 0,
          base_amount: taxSummary.ibsCbsBase,
          ibs_rate: Number((overrideIbsUfRate + overrideIbsMunRate).toFixed(4)),
          ibs_uf_rate: overrideIbsUfRate,
          ibs_uf_reduction: overrideIbsUfReduction,
          ibs_uf_effective_rate: taxSummary.ibsUfEffectiveRate,
          ibs_uf_amount: taxSummary.ibsUfAmount,
          ibs_mun_rate: overrideIbsMunRate,
          ibs_mun_reduction: overrideIbsMunReduction,
          ibs_mun_effective_rate: taxSummary.ibsMunEffectiveRate,
          ibs_mun_amount: taxSummary.ibsMunAmount,
          ibs_total_amount: taxSummary.ibsTotalAmount,
          cbs_rate: overrideCbsRate,
          cbs_reduction: overrideCbsReduction,
          cbs_effective_rate: taxSummary.cbsEffectiveRate,
          cbs_amount: taxSummary.cbsAmount,
          total_amount: taxSummary.ibsCbsTotalAmount,
          added_to_total: taxSummary.ibsCbsAddedToTotal,
        },
        recipient_flags: {
          export: overrideIsServiceExport,
          governmental: overrideIsGovernmental,
          use_consumption: overrideIsUseConsumption,
          supply_type: overrideSupplyType,
        },
        recipient_location: {
          city: recipientMode === 'linked' ? overrideRecipientCity.trim() : manualRecipientCity.trim(),
          state: (recipientMode === 'linked' ? overrideRecipientState : manualRecipientState).trim().toUpperCase(),
        },
        ibs_cbs_dest: overrideIndDest === '1' ? ibsCbsDest : null,
        intermediary: hasIntermediary ? intermediaryData : null,
        credential_mode: selectedPattern.credential_mode,
      },
      error_message: null,
      cancellation_reason: null,
      cancelled_at: null,
    };

    const shouldTransmitViaSefin =
      targetStatus === 'autorizada' && (selectedPattern.transmission_provider || 'sefin_nacional') === 'sefin_nacional';

    const payloadToPersist = {
      ...invoicePayload,
      // Quando transmitimos via Sefin, salvamos primeiro como rascunho para a Edge Function alocar DPS atomicamente
      status: shouldTransmitViaSefin ? ('rascunho' as const) : targetStatus,
    };

    try {
      setIsSubmitting(true);

      const savedRecord = editingDraftId
        ? await updateNfseInvoiceDraft({
            orgId,
            invoiceId: editingDraftId,
            pattern: selectedPattern,
            officialClient: selectedClient,
            invoice: payloadToPersist,
          })
        : await createNfseInvoiceRecord({
            orgId,
            userId,
            pattern: selectedPattern,
            officialClient: selectedClient,
            invoice: payloadToPersist,
          });

      const wasEditing = Boolean(editingDraftId);

      if (shouldTransmitViaSefin) {
        try {
          const sefinResult = await transmitNfseToSefin({
            invoiceId: savedRecord.id,
            orgId,
          });

          setIsConfirmModalOpen(false);
          setIsEmitterFormOpen(false);
          resetEmissionFormFields();
          await onInvoiceCreated();

          if (sefinResult.ok) {
            addToast(
              'success',
              `NFS-e #${sefinResult.nfse_number || ''} autorizada`,
              'Nota transmitida e autorizada na Sefin Nacional com sucesso.'
            );
          } else {
            addToast(
              'error',
              'Rejeição Sefin Nacional',
              formatSefinErrorMessage(sefinResult.error)
            );
          }
          return;
        } catch (sefinErr: any) {
          setIsConfirmModalOpen(false);
          setIsEmitterFormOpen(false);
          resetEmissionFormFields();
          await onInvoiceCreated();
          addToast(
            'warning',
            'Salvo como rascunho — transmissão pendente',
            sefinErr?.message || 'Não foi possível contatar a Edge Function nfse-sefin.'
          );
          return;
        }
      }

      setIsConfirmModalOpen(false);
      setIsEmitterFormOpen(false);
      resetEmissionFormFields();
      await onInvoiceCreated();
      addToast(
        'success',
        targetStatus === 'rascunho'
          ? wasEditing
            ? 'Rascunho atualizado'
            : 'Rascunho salvo'
          : 'NFS-e registrada',
        targetStatus === 'rascunho'
          ? 'Alterações no rascunho salvas com sucesso.'
          : 'Nota registrada na tabela (padrão configurado para Integrador Externo).'
      );
    } catch (err: any) {
      addToast('error', 'Falha na emissão', err?.message || 'Erro ao registrar a NFS-e.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmDeleteDraft = async () => {
    if (!deleteDraftTarget) return;
    try {
      setIsDeletingDraft(true);
      await deleteNfseInvoiceDraft({ orgId, invoiceId: deleteDraftTarget.id });
      if (editingDraftId === deleteDraftTarget.id) {
        handleCancelEmissionProcess();
      }
      onInvoiceDeleted(deleteDraftTarget.id);
      const isRejectedDel = deleteDraftTarget.status === 'rejeitada';
      addToast(
        'success',
        isRejectedDel ? 'DPS rejeitada excluída' : 'Rascunho excluído',
        isRejectedDel
          ? 'A DPS rejeitada foi removida definitivamente.'
          : 'O rascunho foi removido definitivamente.'
      );
      setDeleteDraftTarget(null);
    } catch (err: any) {
      addToast('error', 'Erro ao excluir rascunho', err?.message || 'Não foi possível excluir o rascunho.');
    } finally {
      setIsDeletingDraft(false);
    }
  };

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return;
    if (cancelReason.trim().length < 15) {
      addToast(
        'warning',
        'Justificativa muito curta',
        'A Sefin Nacional exige uma justificativa com pelo menos 15 caracteres para cancelamento.'
      );
      return;
    }

    try {
      setIsCancelling(true);
      if (cancelTarget.access_key && cancelTarget.transmission_provider !== 'integrador') {
        const res = await cancelNfseOnSefin({
          orgId,
          invoiceId: cancelTarget.id,
          cancellationCode: cancelCode,
          reason: cancelReason,
        });
        if (!res.ok) {
          throw new Error(res.error || 'A Sefin Nacional recusou o evento de cancelamento.');
        }
      } else {
        await cancelNfseInvoiceRecord({
          orgId,
          invoiceId: cancelTarget.id,
          cancellationCode: cancelCode,
          reason: cancelReason,
        });
      }
      onInvoiceCancelled(cancelTarget.id, cancelReason.trim());
      addToast('success', 'Nota cancelada', 'Cancelamento registrado com sucesso.');
      setCancelTarget(null);
      setCancelCode('1');
      setCancelReason('');
    } catch (err: any) {
      addToast('error', 'Erro ao cancelar', err?.message || 'Não foi possível cancelar a nota.');
    } finally {
      setIsCancelling(false);
    }
  };

  const handleOpenStoredFile = async (
    storagePath: string,
    label: string,
    customFileName?: string
  ) => {
    try {
      if (storagePath.toLowerCase().endsWith('.xml')) {
        await downloadNfseStoredFile(storagePath, customFileName);
        addToast('success', `${label} baixado`, 'O arquivo XML foi salvo no seu computador.');
        return;
      }
      const signedUrl = await getNfseFileSignedUrl(storagePath);
      window.open(signedUrl, '_blank', 'noopener,noreferrer');
    } catch (err: any) {
      addToast('error', `Erro ao baixar ${label}`, err?.message || 'Arquivo indisponível no Storage.');
    }
  };

  const handleOpenDanfsePdf = async (inv: NfseInvoice) => {
    try {
      setLoadingDanfseId(inv.id);
      const isDraft = !inv.access_key || inv.status === 'rascunho' || inv.status === 'rejeitada';
      if (inv.danfse_pdf_path && !isDraft) {
        const pdfName = buildNfseDownloadFileName({
          prefix: 'NFSe',
          invoiceNumber: inv.nfse_number || inv.dps_number || 'rascunho',
          recipientName: inv.recipient_name,
          extension: 'pdf',
        });
        await downloadNfseStoredFile(inv.danfse_pdf_path, pdfName);
        addToast('success', 'DANFSe PDF baixado', 'O arquivo PDF da NFS-e foi salvo no seu computador.');
        return;
      }
      const matchedPattern = patterns.find((p) => p.id === inv.pattern_id) || null;
      await downloadDanfsePdf(inv, matchedPattern, { isDraft });
      addToast(
        'success',
        isDraft ? 'Prévia em PDF baixada' : 'DANFSe PDF baixado',
        isDraft
          ? 'PDF de rascunho gerado sem valor fiscal para validação do tomador.'
          : 'O arquivo PDF do DANFSe v2.0 foi salvo no seu computador.'
      );
    } catch (err: any) {
      addToast('error', 'Erro ao gerar PDF', err?.message || 'Não foi possível gerar o PDF.');
    } finally {
      setLoadingDanfseId(null);
    }
  };

  const handleDownloadFormDraftPdf = async () => {
    if (!selectedPattern || !selectedClient || !selectedService) {
      addToast('warning', 'Dados insuficientes', 'Selecione Prestador e Serviço antes de gerar a prévia em PDF.');
      return;
    }
    try {
      setLoadingDanfseId('form-preview');
      const nowIso = new Date().toISOString();
      const previewDraft: NfseInvoice = {
        id: editingDraftId || 'form-preview',
        org_id: orgId,
        pattern_id: selectedPattern.id,
        client_id: selectedClient.id,
        service_id: selectedService.id,
        recipient_id: activeRecipientData.id,
        emitter_cnpj: selectedClient.document,
        emitter_name: selectedClient.companyName,
        recipient_document: activeRecipientData.document || '-',
        recipient_name: activeRecipientData.name || 'TOMADOR A DEFINIR',
        service_title: selectedService.service_title,
        national_code: selectedService.national_code,
        municipal_code: selectedService.municipal_code,
        nbs_code: selectedService.nbs_code,
        dps_series: selectedPattern.dps_series,
        dps_number: selectedPattern.dps_next_number,
        fin_nfse: selectedService.fin_nfse || '0',
        ind_dest: overrideIndDest,
        nfse_number: null,
        access_key: null,
        environment: selectedPattern.environment,
        status: 'rascunho',
        competence,
        issue_date: issueDate,
        due_date: dueDate || null,
        service_description: serviceDescription.trim() || selectedService.description_template || '-',
        gross_amount: Number(grossAmount) || 0,
        deductions_amount: taxSummary.deductionsAmount,
        discount_amount: Number(discountAmount) || 0,
        iss_base: taxSummary.issBase,
        iss_rate: overrideIssRate,
        iss_amount: taxSummary.issAmount,
        iss_retained: overrideIssRetained,
        approx_tax_amount: taxSummary.approxTaxAmount,
        irrf_base: taxSummary.irrfBase,
        irrf_amount: taxSummary.irrfAmount,
        inss_base: taxSummary.inssBase,
        inss_amount: taxSummary.inssAmount,
        csrf_base: taxSummary.csrfBase,
        csrf_amount: taxSummary.csrfAmount,
        ibs_cbs_base: taxSummary.ibsCbsBase,
        ibs_cbs_deduction_amount: taxSummary.ibsCbsDeductionAmount,
        ibs_uf_amount: taxSummary.ibsUfAmount,
        ibs_mun_amount: taxSummary.ibsMunAmount,
        ibs_total_amount: taxSummary.ibsTotalAmount,
        cbs_amount: taxSummary.cbsAmount,
        ibs_cbs_total_amount: taxSummary.ibsCbsTotalAmount,
        pis_cofins_csll_type: overridePisCofinsType,
        net_amount: taxSummary.netAmountWithIbsCbs,
        payload_snapshot: {
          dps_competence_date: dpsCompetenceDate,
          net_amount_before_ibs_cbs: taxSummary.netAmount,
          iss_operation_nature: overrideNature,
          conditional_discount: Number(conditionalDiscountAmount) || 0,
          supply_location: {
            city: overrideSupplyCity.trim() || selectedPattern.emitter_city || '',
            state: overrideSupplyState.trim().toUpperCase() || selectedPattern.emitter_state || '',
            ibge: overrideSupplyIbge.trim() || selectedService.iss_supply_ibge || selectedPattern.emitter_ibge_code || '',
          },
          additional_info: overrideAdditionalInfo.trim() || null,
          tax_split_amounts: {
            pis_amount: taxSummary.pisAmount,
            cofins_amount: taxSummary.cofinsAmount,
            csll_amount: taxSummary.csllAmount,
          },
          manual_recipient:
            recipientMode === 'manual'
              ? {
                  document_type: manualRecipientDocType,
                  email: manualRecipientEmail.trim() || null,
                  phone: manualRecipientPhone.trim() || null,
                  zip_code: manualRecipientZip.trim() || null,
                  street: manualRecipientStreet.trim() || null,
                  street_number: manualRecipientNumber.trim() || null,
                  complement: manualRecipientComplement.trim() || null,
                  neighborhood: manualRecipientNeighborhood.trim() || null,
                  city: manualRecipientCity.trim() || null,
                  state: manualRecipientState.trim() || null,
                  ibge_code: manualRecipientIbge.trim() || null,
                }
              : null,
          ibs_cbs: {
            cst: overrideIbsCbsCst.trim(),
            cclasstrib: overrideIbsCbsCclasstrib.trim(),
            indop: isIndOpDisallowedForCst(overrideIbsCbsCst || overrideIbsCbsCclasstrib)
              ? ''
              : overrideIbsCbsIndop.trim(),
            deduction_value: Number(overrideIbsCbsDeductionValue) || 0,
            base_amount: taxSummary.ibsCbsBase,
            ibs_uf_rate: overrideIbsUfRate,
            ibs_uf_reduction: overrideIbsUfReduction,
            ibs_uf_effective_rate: taxSummary.ibsUfEffectiveRate,
            ibs_uf_amount: taxSummary.ibsUfAmount,
            ibs_mun_rate: overrideIbsMunRate,
            ibs_mun_reduction: overrideIbsMunReduction,
            ibs_mun_effective_rate: taxSummary.ibsMunEffectiveRate,
            ibs_mun_amount: taxSummary.ibsMunAmount,
            ibs_total_amount: taxSummary.ibsTotalAmount,
            cbs_rate: overrideCbsRate,
            cbs_reduction: overrideCbsReduction,
            cbs_effective_rate: taxSummary.cbsEffectiveRate,
            cbs_amount: taxSummary.cbsAmount,
            total_amount: taxSummary.ibsCbsTotalAmount,
            added_to_total: taxSummary.ibsCbsAddedToTotal,
          },
          recipient_location: {
            city: recipientMode === 'linked' ? overrideRecipientCity.trim() : manualRecipientCity.trim(),
            state: (recipientMode === 'linked' ? overrideRecipientState : manualRecipientState).trim().toUpperCase(),
          },
          ibs_cbs_dest: overrideIndDest === '1' ? ibsCbsDest : null,
          intermediary: hasIntermediary ? intermediaryData : null,
        },
        error_message: null,
        cancellation_reason: null,
        cancelled_at: null,
        created_at: nowIso,
      };
      await downloadDanfsePdf(previewDraft, selectedPattern, { isDraft: true });
      addToast('success', 'Prévia em PDF baixada', 'Espelho de rascunho gerado sem valor fiscal para validação do tomador.');
    } catch (err: any) {
      addToast('error', 'Erro ao gerar prévia PDF', err?.message || 'Não foi possível gerar o PDF de rascunho.');
    } finally {
      setLoadingDanfseId(null);
    }
  };

  const updateTableFilter = <K extends keyof NfseTableFilters>(key: K, value: NfseTableFilters[K]) => {
    setTableFilters((prev) => ({ ...prev, [key]: value }));
  };

  const toggleTableStatusFilter = (statusValue: string) => {
    setTableFilters((prev) => {
      const exists = prev.statuses.includes(statusValue);
      return {
        ...prev,
        statuses: exists
          ? prev.statuses.filter((s) => s !== statusValue)
          : [...prev.statuses, statusValue],
      };
    });
  };

  const resetAllTableFilters = () => {
    setTableSearch('');
    setTableFilters(EMPTY_NFSE_TABLE_FILTERS);
  };

  const uniqueEmitterNames = useMemo(() => {
    const set = new Set<string>();
    invoices.forEach((inv) => {
      if (inv.emitter_name) set.add(inv.emitter_name);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [invoices]);

  const totalActiveTableFilters = useMemo(() => {
    let count = 0;
    if (tableSearch.trim()) count++;
    if (tableFilters.numberOrDps.trim()) count++;
    if (tableFilters.environment) count++;
    if (tableFilters.emitterName.trim()) count++;
    if (tableFilters.emitterCnpj.trim()) count++;
    if (tableFilters.recipientName.trim()) count++;
    if (tableFilters.recipientDocument.trim()) count++;
    if (tableFilters.competence || tableFilters.competenceFrom || tableFilters.competenceTo) count++;
    if (tableFilters.issueDateFrom || tableFilters.issueDateTo) count++;
    if (tableFilters.grossMin !== null || tableFilters.grossMax !== null) count++;
    if (tableFilters.netMin !== null || tableFilters.netMax !== null) count++;
    if (tableFilters.statuses.length > 0) count += tableFilters.statuses.length;
    return count;
  }, [tableSearch, tableFilters]);

  const filteredInvoices = useMemo(() => {
    const term = tableSearch.trim().toLowerCase();
    const termDigits = term.replace(/\D/g, '');
    const numFilter = tableFilters.numberOrDps.trim().toLowerCase();
    const emitterNameFilter = tableFilters.emitterName.trim().toLowerCase();
    const emitterCnpjDigits = tableFilters.emitterCnpj.replace(/\D/g, '');
    const recipientNameFilter = tableFilters.recipientName.trim().toLowerCase();
    const recipientDocRaw = tableFilters.recipientDocument.trim().toLowerCase();
    const recipientDocDigits = recipientDocRaw.replace(/\D/g, '');

    return invoices.filter((inv) => {
      if (tableFilters.statuses.length > 0 && !tableFilters.statuses.includes(inv.status)) {
        return false;
      }

      if (tableFilters.environment && inv.environment !== tableFilters.environment) {
        return false;
      }

      if (numFilter) {
        const nfseNum = String(inv.nfse_number || 'rascunho').toLowerCase();
        const dpsRef = `${inv.dps_series || ''}/${inv.dps_number ?? ''}`.toLowerCase();
        const dpsOnly = String(inv.dps_number ?? '').toLowerCase();
        if (!nfseNum.includes(numFilter) && !dpsRef.includes(numFilter) && !dpsOnly.includes(numFilter)) {
          return false;
        }
      }

      if (emitterNameFilter && !inv.emitter_name.toLowerCase().includes(emitterNameFilter)) {
        return false;
      }

      if (emitterCnpjDigits && !inv.emitter_cnpj.replace(/\D/g, '').includes(emitterCnpjDigits)) {
        return false;
      }

      if (recipientNameFilter && !inv.recipient_name.toLowerCase().includes(recipientNameFilter)) {
        return false;
      }

      if (recipientDocRaw) {
        const invDoc = (inv.recipient_document || '').toLowerCase();
        const invDocDigits = invDoc.replace(/\D/g, '');
        const matchRaw = invDoc.includes(recipientDocRaw);
        const matchDigits = recipientDocDigits ? invDocDigits.includes(recipientDocDigits) : false;
        if (!matchRaw && !matchDigits) return false;
      }

      const invCompYm = normalizeCompetenceToYm(inv.competence);
      if (!competenceRangeMode) {
        if (tableFilters.competence && invCompYm !== tableFilters.competence) return false;
      } else {
        if (tableFilters.competenceFrom && (!invCompYm || invCompYm < tableFilters.competenceFrom)) return false;
        if (tableFilters.competenceTo && (!invCompYm || invCompYm > tableFilters.competenceTo)) return false;
      }

      if (tableFilters.issueDateFrom && (!inv.issue_date || inv.issue_date < tableFilters.issueDateFrom)) {
        return false;
      }
      if (tableFilters.issueDateTo && (!inv.issue_date || inv.issue_date > tableFilters.issueDateTo)) {
        return false;
      }

      const grossVal = Number(inv.gross_amount) || 0;
      if (tableFilters.grossMin !== null && grossVal < tableFilters.grossMin) return false;
      if (tableFilters.grossMax !== null && grossVal > tableFilters.grossMax) return false;

      const netVal = Number(inv.net_amount) || 0;
      if (tableFilters.netMin !== null && netVal < tableFilters.netMin) return false;
      if (tableFilters.netMax !== null && netVal > tableFilters.netMax) return false;

      if (!term) return true;
      return (
        inv.emitter_name.toLowerCase().includes(term) ||
        inv.recipient_name.toLowerCase().includes(term) ||
        (termDigits.length > 0 && inv.emitter_cnpj.replace(/\D/g, '').includes(termDigits)) ||
        (termDigits.length > 0 && inv.recipient_document.replace(/\D/g, '').includes(termDigits)) ||
        inv.recipient_document.toLowerCase().includes(term) ||
        (inv.nfse_number || '').toLowerCase().includes(term) ||
        String(inv.dps_number ?? '').includes(term)
      );
    });
  }, [invoices, tableSearch, tableFilters, competenceRangeMode]);

  return (
    <div ref={emitterTopRef} className="space-y-6">
      {/* Aviso compacto apenas quando não há nenhum Padrão NFS-e cadastrado */}
      {!loading && patterns.length === 0 && !isEmitterFormOpen && (
        <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 glass-card-inset flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 shrink-0">
              <Building2 size={18} />
            </div>
            <div>
              <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                Cadastre um Padrão NFS-e antes de emitir
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Os padrões garantem a trava de segurança por Prestador, pré-preenchem os serviços e carregam os tomadores automaticamente.
              </p>
            </div>
          </div>
          <Button size="sm" onClick={onGoToPatterns} icon={<Plus size={14} />} className="shrink-0">
            Ir para Padrões NFS-e
          </Button>
        </div>
      )}

      {/* BLOCO 1: FORMULÁRIO TRAVADO DE EMISSÃO (exibido apenas durante preenchimento / edição) */}
      {isEmitterFormOpen && selectedPattern && (
      <div className="bg-white dark:bg-slate-900 glass-surface border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-sm transition-colors duration-300 flex flex-col h-[calc(100dvh-11.5rem)] md:h-[calc(100dvh-12.5rem)] min-h-[480px]">
        {/* Cabeçalho congelado refinado */}
        <div className="shrink-0 px-5 sm:px-6 py-3.5 border-b border-slate-200/90 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/70 glass-card-inset flex flex-wrap justify-between items-center gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200/70 dark:border-indigo-500/30 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0 shadow-xs">
              {editingDraftId ? <FileText size={15} /> : <Send size={14} />}
            </div>
            <div className="flex flex-col min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="text-[11px] sm:text-xs font-extrabold uppercase tracking-[0.2em] text-slate-700 dark:text-slate-200 leading-none">
                  {editingDraftId ? 'EDITANDO RASCUNHO DE NFS-E' : 'NOVA EMISSÃO DE NFS-E'}
                </h3>
              </div>
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate mt-1 leading-none max-w-[260px] sm:max-w-[380px]">
                {selectedClient?.companyName || selectedPattern.emitter_company_name}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span
              className={`h-7 px-2.5 rounded-lg inline-flex items-center gap-1.5 font-bold uppercase tracking-wider text-[10px] border ${
                selectedPattern.environment === 'producao'
                  ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200/90 dark:border-emerald-500/30'
                  : 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200/90 dark:border-amber-500/30'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  selectedPattern.environment === 'producao' ? 'bg-emerald-500' : 'bg-amber-500'
                }`}
              />
              {selectedPattern.environment === 'producao' ? 'Produção' : 'Homologação'}
            </span>

            <span className="h-7 px-2.5 rounded-lg inline-flex items-center font-mono tabular-nums text-[11px] font-semibold bg-white/80 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 border border-slate-200/90 dark:border-slate-700 glass-control-pill">
              DPS {selectedPattern.dps_series}/{selectedPattern.dps_next_number}
            </span>

            {selectedPatternMonthlyQuota && (
              <Tooltip
                content={`Franquia na competência ${selectedPatternMonthlyQuota.targetComp}: ${selectedPatternMonthlyQuota.authorizedCount} autorizada(s) + ${selectedPatternMonthlyQuota.cancelledCount} cancelada(s) de ${selectedPatternMonthlyQuota.contracted} contratada(s)`}
                position="top"
              >
                <span
                  className={`h-7 px-2.5 rounded-lg inline-flex items-center font-bold text-[10px] border tabular-nums cursor-help ${
                    selectedPatternMonthlyQuota.used >= selectedPatternMonthlyQuota.contracted
                      ? 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-200/90 dark:border-rose-500/30'
                      : selectedPatternMonthlyQuota.percent >= 80
                        ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200/90 dark:border-amber-500/30'
                        : 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-200/90 dark:border-indigo-500/30'
                  }`}
                >
                  Cota: {selectedPatternMonthlyQuota.used}/{selectedPatternMonthlyQuota.contracted}
                  {selectedPatternMonthlyQuota.exceeded > 0 ? ` (+${selectedPatternMonthlyQuota.exceeded})` : ''}
                </span>
              </Tooltip>
            )}

            <span className="hidden sm:block h-4 w-px bg-slate-200 dark:bg-slate-700/80 mx-0.5" />

            <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800/80 border border-slate-200/90 dark:border-slate-700 glass-chat-tab-bar">
              <Tooltip content="Modo Clássico: formulário estático tradicional" position="top">
                <button
                  type="button"
                  onClick={() => handleChangeFormLayoutMode('classic')}
                  className={`h-6 px-2 rounded-md inline-flex items-center gap-1 text-[10px] font-semibold transition-all cursor-pointer ${
                    !isStackedLayout
                      ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs glass-chat-tab-active'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  <LayoutList size={12} />
                  <span className="hidden md:inline">Clássico</span>
                </button>
              </Tooltip>
              <Tooltip content="Modo Empilhado: seções se sobrepõem suavemente ao rolar (Stacking Cards)" position="top">
                <button
                  type="button"
                  onClick={() => handleChangeFormLayoutMode('stacked')}
                  className={`h-6 px-2 rounded-md inline-flex items-center gap-1 text-[10px] font-semibold transition-all cursor-pointer ${
                    isStackedLayout
                      ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs glass-chat-tab-active'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  <Layers size={12} />
                  <span className="hidden md:inline">Empilhado</span>
                </button>
              </Tooltip>
            </div>

            <span className="hidden sm:block h-4 w-px bg-slate-200 dark:bg-slate-700/80 mx-0.5" />

            <button
              type="button"
              onClick={handleCancelEmissionProcess}
              className="h-7 px-2.5 rounded-lg inline-flex items-center gap-1.5 text-[11px] font-semibold text-rose-600 dark:text-rose-400 bg-rose-50/70 dark:bg-rose-500/10 hover:bg-rose-100 dark:hover:bg-rose-500/20 border border-rose-200/80 dark:border-rose-500/25 transition-colors cursor-pointer"
            >
              <X size={13} />
              <span>Cancelar Processo</span>
            </button>
          </div>
        </div>

        {/* Conteúdo rolável abaixo do cabeçalho fixo */}
        <div
          ref={formScrollContainerRef}
          className="relative flex-1 min-h-0 overflow-y-auto custom-scrollbar p-5 sm:p-6"
        >
            <div className={isStackedLayout ? 'space-y-4 pb-6' : 'space-y-5'}>
              {/* 1. PRESTADOR TRAVADO (Somente leitura após abrir o processo) */}
              <div data-step-anchor="0" className="h-0 !mt-0 pointer-events-none" aria-hidden="true" />
              <div {...getSectionStackProps(0, 'p-4 rounded-xl bg-slate-50/90 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 glass-card-inset space-y-3')}>
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200/80 dark:border-slate-700/70">
                  <div className="flex items-center gap-2.5">
                    <span className="w-6 h-6 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border border-indigo-200/80 dark:border-indigo-500/30 flex items-center justify-center shrink-0">
                      <Building2 size={13} />
                    </span>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                      Prestador (Emitente) <span className="text-rose-500">*</span>
                    </h4>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/15 px-2.5 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-500/30">
                    <Lock size={10} />
                    Bloqueado neste processo
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-3 p-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 glass-chat-item text-xs">
                  <Lock size={16} className="text-emerald-500 shrink-0" />
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <span className="font-bold text-sm text-slate-800 dark:text-slate-100 block truncate">
                      {selectedPattern.emitter_company_name}
                    </span>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="font-mono text-xs text-indigo-600 dark:text-indigo-400">
                        CNPJ/CPF: {formatCpfCnpjDisplay(selectedPattern.emitter_cnpj)}
                      </span>
                      {(selectedPattern.emitter_city || selectedClient?.city) && (
                        <>
                          <span className="text-slate-300 dark:text-slate-600">•</span>
                          <span className="text-xs text-slate-500 dark:text-slate-400">
                            {selectedPattern.emitter_city || selectedClient?.city}
                            {(selectedPattern.emitter_state || selectedClient?.state)
                              ? ` / ${(selectedPattern.emitter_state || selectedClient?.state || '').toUpperCase()}`
                              : ''}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                  {(() => {
                    const rawRegime = selectedClient?.tax_regime || selectedPattern.emitter_tax_regime || '';
                    if (!rawRegime) return null;
                    const regimeBadgeLabel =
                      EMITTER_REGIME_BADGE_LABELS[rawRegime] || TAX_REGIME_LABELS[rawRegime] || rawRegime;
                    return (
                      <span className="text-[10px] font-bold px-2.5 py-1 rounded-full border bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-500/30">
                        {regimeBadgeLabel}
                      </span>
                    );
                  })()}
                  <span
                    className={`text-[10px] font-bold px-2.5 py-1 rounded-full border ${
                      selectedPattern.credential_verified
                        ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
                        : 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30'
                    }`}
                  >
                    {selectedPattern.credential_verified ? 'Credencial OK' : 'Credencial Pendente'}
                  </span>
                </div>
              </div>

              {/* 2. SEÇÃO - DATA DE INCIDÊNCIA */}
              <div data-step-anchor="1" className="h-0 !mt-0 pointer-events-none" aria-hidden="true" />
              <div {...getSectionStackProps(1, 'p-4 rounded-xl bg-slate-50/90 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 glass-card-inset space-y-3')}>
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200/80 dark:border-slate-700/70">
                  <div className="flex items-center gap-2.5">
                    <span className="w-6 h-6 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border border-indigo-200/80 dark:border-indigo-500/30 flex items-center justify-center shrink-0">
                      <Calendar size={13} />
                    </span>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                      Data de Incidência
                    </h4>
                  </div>
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Emissão, competência fiscal e vencimento
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <Input
                    label="Data Emissão"
                    type="date"
                    value={issueDate}
                    onChange={(e) => setIssueDate(e.target.value)}
                    className="glass-chat-field"
                  />
                  <Input
                    label="Competência *"
                    type="month"
                    value={competence}
                    onChange={(e) => setCompetence(e.target.value)}
                    className="glass-chat-field"
                  />
                  <Input
                    label="Vencimento (tag {vencimento})"
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="glass-chat-field"
                  />
                </div>
              </div>

              {/* 3. SEÇÃO - TOMADOR (DESTINATÁRIO) */}
              <div data-step-anchor="2" className="h-0 !mt-0 pointer-events-none" aria-hidden="true" />
              <div {...getSectionStackProps(2, 'p-4 rounded-xl bg-slate-50/90 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 glass-card-inset space-y-3.5', { splitScroll: true })}>
                <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200/80 dark:border-slate-700/70">
                  <div className="flex items-center gap-2.5">
                    <span className="w-6 h-6 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border border-indigo-200/80 dark:border-indigo-500/30 flex items-center justify-center shrink-0">
                      <Users size={13} />
                    </span>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                      Tomador (Destinatário) <span className="text-rose-500">*</span>
                    </h4>
                  </div>
                  <div className="inline-flex p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 glass-chat-tab-bar">
                    <button
                      type="button"
                      onClick={() => {
                        setRecipientMode('linked');
                        if (selectedPattern.recipients.length > 0) {
                          const targetId =
                            selectedRecipientId && selectedPattern.recipients.some((r) => r.id === selectedRecipientId)
                              ? selectedRecipientId
                              : selectedPattern.recipients[0].id;
                          applyRecipientSelection(selectedPattern, targetId, competence);
                        }
                      }}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-all cursor-pointer ${
                        recipientMode === 'linked'
                          ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs glass-chat-tab-active'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      Vinculados ({selectedPattern.recipients.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRecipientMode('manual');
                        setDescriptionTouched(false);
                      }}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-all cursor-pointer ${
                        recipientMode === 'manual'
                          ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs glass-chat-tab-active'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      Avulso
                    </button>
                  </div>
                </div>

                <div className={isStackedLayout ? 'flex-1 min-h-0 overflow-y-auto custom-scrollbar space-y-3.5 pr-1' : 'space-y-3.5'}>
                {recipientMode === 'linked' ? (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
                    <div className="lg:col-span-6">
                      <SearchableSelect
                        label="Selecionar Tomador Vinculado *"
                        placeholder="Selecione um tomador vinculado..."
                        value={selectedRecipientId}
                        onChange={(val) => applyRecipientSelection(selectedPattern, val, competence)}
                        triggerClassName="glass-chat-field"
                        options={selectedPattern.recipients.map((r) => {
                          const rLinks = normalizeRecipientLinkedServices(
                            r.linked_services,
                            r.linked_service_id,
                            r.default_amount,
                            r.default_due_day
                          );
                          const primaryLink = rLinks.find((x) => x.is_primary) || rLinks[0];
                          const linkedSvc = primaryLink
                            ? selectedPattern.services.find((s) => s.id === primaryLink.service_id)
                            : undefined;
                          const suffix =
                            rLinks.length > 1
                              ? ` • ${rLinks.length} serviços`
                              : linkedSvc?.national_code
                                ? ` • Cód. ${linkedSvc.national_code}`
                                : '';
                          return {
                            value: r.id,
                            label: `${r.legal_name} (${formatCpfCnpjDisplay(r.document_number)})${suffix}`,
                          };
                        })}
                      />
                    </div>
                    <div className="lg:col-span-6">
                      <Input
                        label="Razão Social / Nome do Cliente *"
                        value={overrideRecipientName}
                        onChange={(e) => setOverrideRecipientName(e.target.value)}
                        placeholder="Razão Social do tomador"
                        className="glass-chat-field"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                    <div className="sm:col-span-2">
                      <Select
                        label="Tipo Doc."
                        value={manualRecipientDocType}
                        onChange={(e) => setManualRecipientDocType(e.target.value as NfseDocumentType)}
                        options={[
                          { value: 'CNPJ', label: 'CNPJ' },
                          { value: 'CPF', label: 'CPF' },
                          { value: 'NIF', label: 'NIF' },
                        ]}
                        className="glass-chat-field"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <Input
                        label="CNPJ / CPF / NIF *"
                        placeholder={
                          manualRecipientDocType === 'NIF'
                            ? 'NIF (Exterior)'
                            : manualRecipientDocType === 'CPF'
                              ? '000.000.000-00'
                              : '00.000.000/0001-00'
                        }
                        value={
                          manualRecipientDocType === 'NIF'
                            ? manualRecipientDoc
                            : formatCpfCnpjDisplay(manualRecipientDoc)
                        }
                        onChange={(e) => setManualRecipientDoc(e.target.value)}
                        className="glass-chat-field"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <Button
                        type="button"
                        variant="secondary"
                        className="w-full h-10 !px-2 text-xs"
                        loading={isSearchingManualCnpj}
                        disabled={manualRecipientDocType !== 'CNPJ'}
                        onClick={handleSearchManualCnpj}
                        icon={<Search size={13} />}
                      >
                        Buscar CNPJ
                      </Button>
                    </div>
                    <div className="sm:col-span-5">
                      <Input
                        label="Razão Social / Nome Completo *"
                        placeholder="Razão Social / Nome Completo"
                        value={manualRecipientName}
                        onChange={(e) => setManualRecipientName(e.target.value)}
                        className="glass-chat-field"
                      />
                    </div>
                  </div>
                )}

                {/* Linha 2 do Tomador: Município, UF, Governamental, Tipo de Fornecimento e Endereço */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
                  <div className="lg:col-span-3">
                    <Input
                      label="Município do Tomador"
                      value={recipientMode === 'linked' ? overrideRecipientCity : manualRecipientCity}
                      onChange={(e) =>
                        recipientMode === 'linked'
                          ? setOverrideRecipientCity(e.target.value)
                          : setManualRecipientCity(e.target.value)
                      }
                      placeholder="Ex.: São Paulo"
                      className="glass-chat-field"
                    />
                  </div>
                  <div className="lg:col-span-1">
                    <Input
                      label="UF"
                      value={recipientMode === 'linked' ? overrideRecipientState : manualRecipientState}
                      onChange={(e) => {
                        const uf = e.target.value.toUpperCase().slice(0, 2);
                        if (recipientMode === 'linked') {
                          setOverrideRecipientState(uf);
                        } else {
                          setManualRecipientState(uf);
                        }
                      }}
                      placeholder="SP"
                      className="glass-chat-field"
                    />
                  </div>
                  <div className="lg:col-span-3">
                    <div className="h-10 flex items-center justify-between px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 glass-chat-item">
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">Governamental</span>
                      <Toggle checked={overrideIsGovernmental} onChange={setOverrideIsGovernmental} />
                    </div>
                  </div>
                  <div className="lg:col-span-3">
                    <Select
                      label="Tipo de Fornecimento"
                      value={overrideSupplyType}
                      onChange={(e) => setOverrideSupplyType(e.target.value)}
                      options={SUPPLY_TYPE_OPTIONS}
                      className="glass-chat-field"
                    />
                  </div>
                  <div className="lg:col-span-2">
                    {recipientMode === 'manual' ? (
                      <Tooltip content="Preencher e-mail e endereço completo do tomador avulso" position="top">
                        <button
                          type="button"
                          onClick={() => setShowManualAddress((prev) => !prev)}
                          className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-slate-50 dark:hover:bg-slate-800 glass-control-pill flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <span>Endereço</span>
                          {showManualAddress ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                        </button>
                      </Tooltip>
                    ) : (
                      <Tooltip content="Conferir contato e endereço cadastrado no Padrão NFS-e para este tomador" position="top">
                        <button
                          type="button"
                          disabled={!selectedRecipient}
                          onClick={() => setShowLinkedAddress((prev) => !prev)}
                          className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 disabled:cursor-not-allowed glass-control-pill flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <span>Endereço</span>
                          {showLinkedAddress ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                        </button>
                      </Tooltip>
                    )}
                  </div>
                </div>

                {/* Dados complementares do Tomador Vinculado (herdados do Padrão NFS-e) */}
                {recipientMode === 'linked' && showLinkedAddress && selectedRecipient && (
                  <div className="p-3.5 rounded-xl bg-white/80 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700/80 glass-chat-item space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                          {selectedRecipient.document_type === 'NIF'
                            ? 'Contato e Endereço no Exterior (Padrão NFS-e)'
                            : 'Contato e Endereço do Tomador (Padrão NFS-e)'}
                        </span>
                        <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200/80 dark:border-slate-700">
                          Somente conferência
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowLinkedAddress(false)}
                        className="text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                      >
                        Recolher
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <Input
                        label="E-mail"
                        value={selectedRecipient.email || '-'}
                        readOnly
                        className="glass-chat-field opacity-85"
                      />
                      <Input
                        label="Telefone"
                        value={selectedRecipient.phone || '-'}
                        readOnly
                        className="glass-chat-field opacity-85"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                      <div className="sm:col-span-3">
                        <Input
                          label={selectedRecipient.document_type === 'NIF' ? 'Cód. Postal' : 'CEP'}
                          value={
                            selectedRecipient.document_type === 'NIF'
                              ? selectedRecipient.foreign_postal_code || '-'
                              : selectedRecipient.zip_code
                                ? formatCepDisplay(selectedRecipient.zip_code)
                                : '-'
                          }
                          readOnly
                          className="glass-chat-field opacity-85"
                        />
                      </div>
                      <div className="sm:col-span-5">
                        <Input
                          label="Logradouro"
                          value={selectedRecipient.street || '-'}
                          readOnly
                          className="glass-chat-field opacity-85"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <Input
                          label="Número"
                          value={selectedRecipient.street_number || '-'}
                          readOnly
                          className="glass-chat-field opacity-85"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <Input
                          label="Complemento"
                          value={selectedRecipient.complement || '-'}
                          readOnly
                          className="glass-chat-field opacity-85"
                        />
                      </div>
                    </div>

                    {selectedRecipient.document_type === 'NIF' ? (
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                        <div className="sm:col-span-4">
                          <Input
                            label="Bairro"
                            value={selectedRecipient.neighborhood || '-'}
                            readOnly
                            className="glass-chat-field opacity-85"
                          />
                        </div>
                        <div className="sm:col-span-4">
                          <Input
                            label="Estado / Província / Região"
                            value={selectedRecipient.foreign_state_province || '-'}
                            readOnly
                            className="glass-chat-field opacity-85"
                          />
                        </div>
                        <div className="sm:col-span-4">
                          <Input
                            label="País"
                            value={
                              selectedRecipient.foreign_country
                                ? `${selectedRecipient.foreign_country}${selectedRecipient.foreign_country_code ? ` (${selectedRecipient.foreign_country_code})` : ''}`
                                : '-'
                            }
                            readOnly
                            className="glass-chat-field opacity-85"
                          />
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                        <div className="sm:col-span-4">
                          <Input
                            label="Bairro"
                            value={selectedRecipient.neighborhood || '-'}
                            readOnly
                            className="glass-chat-field opacity-85"
                          />
                        </div>
                        <div className="sm:col-span-4">
                          <Input
                            label="Município / UF"
                            value={
                              [selectedRecipient.city, selectedRecipient.state].filter(Boolean).join('/') || '-'
                            }
                            readOnly
                            className="glass-chat-field opacity-85"
                          />
                        </div>
                        <div className="sm:col-span-4">
                          <Input
                            label="Código IBGE"
                            value={selectedRecipient.ibge_code || '-'}
                            readOnly
                            className="glass-chat-field opacity-85 font-mono"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Dados complementares do Tomador Avulso (Contato + Endereço) */}
                {recipientMode === 'manual' && showManualAddress && (
                  <div className="p-3.5 rounded-xl bg-white/80 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700/80 glass-chat-item space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                        Contato e Endereço Completo do Tomador Avulso
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowManualAddress(false)}
                        className="text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                      >
                        Recolher
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <Input
                        label="E-mail"
                        type="email"
                        value={manualRecipientEmail}
                        onChange={(e) => setManualRecipientEmail(e.target.value)}
                        placeholder="financeiro@tomador.com.br"
                        className="glass-chat-field"
                      />
                      <Input
                        label="Telefone"
                        value={manualRecipientPhone}
                        onChange={(e) => setManualRecipientPhone(e.target.value)}
                        placeholder="(11) 99999-9999"
                        className="glass-chat-field"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                      <div className="sm:col-span-3">
                        <div className="relative">
                          <Input
                            label={manualRecipientDocType === 'NIF' ? 'Cód. Postal' : 'CEP'}
                            value={manualRecipientDocType === 'NIF' ? manualRecipientZip : formatCepDisplay(manualRecipientZip)}
                            onChange={(e) => {
                              const rawVal = e.target.value;
                              setManualRecipientZip(rawVal);
                              if (
                                manualRecipientDocType === 'CPF' &&
                                normalizeDocumentDigits(rawVal).length === 8
                              ) {
                                void handleSearchManualCep(rawVal);
                              }
                            }}
                            placeholder={manualRecipientDocType === 'NIF' ? '10001' : '00000-000'}
                            className={`glass-chat-field ${manualRecipientDocType === 'CPF' ? 'pr-9' : ''}`}
                          />
                          {manualRecipientDocType === 'CPF' && (
                            <div className="absolute right-1.5 bottom-1.5">
                              <Tooltip content="Buscar endereço por CEP (ViaCEP)" position="top">
                                <button
                                  type="button"
                                  disabled={isSearchingManualCep}
                                  onClick={() => void handleSearchManualCep()}
                                  className="p-1.5 rounded-lg text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/15 disabled:opacity-50 transition-colors cursor-pointer"
                                >
                                  {isSearchingManualCep ? (
                                    <Loader2 size={14} className="animate-spin" />
                                  ) : (
                                    <Search size={14} />
                                  )}
                                </button>
                              </Tooltip>
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="sm:col-span-5">
                        <Input
                          label="Logradouro"
                          value={manualRecipientStreet}
                          onChange={(e) => setManualRecipientStreet(e.target.value)}
                          className="glass-chat-field"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <Input
                          label="Número"
                          value={manualRecipientNumber}
                          onChange={(e) => setManualRecipientNumber(e.target.value)}
                          placeholder="S/N"
                          className="glass-chat-field"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <Input
                          label="Complemento"
                          value={manualRecipientComplement}
                          onChange={(e) => setManualRecipientComplement(e.target.value)}
                          className="glass-chat-field"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                      <div className="sm:col-span-4">
                        <Input
                          label="Bairro"
                          value={manualRecipientNeighborhood}
                          onChange={(e) => setManualRecipientNeighborhood(e.target.value)}
                          className="glass-chat-field"
                        />
                      </div>
                      {manualRecipientDocType === 'NIF' ? (
                        <>
                          <div className="sm:col-span-4">
                            <Input
                              label="Estado / Província / Região"
                              value={manualRecipientForeignState}
                              onChange={(e) => setManualRecipientForeignState(e.target.value)}
                              placeholder="Ex.: Florida / Ontario"
                              className="glass-chat-field"
                            />
                          </div>
                          <div className="sm:col-span-4">
                            <Input
                              label="País"
                              value={manualRecipientCountry}
                              onChange={(e) => setManualRecipientCountry(e.target.value)}
                              placeholder="Estados Unidos"
                              className="glass-chat-field"
                            />
                          </div>
                          <div className="sm:col-span-4">
                            <Input
                              label="ISO País (cPais)"
                              value={manualRecipientCountryCode}
                              onChange={(e) =>
                                setManualRecipientCountryCode(e.target.value.replace(/[^a-zA-Z]/g, '').toUpperCase().slice(0, 2))
                              }
                              placeholder="US"
                              className="glass-chat-field font-mono uppercase"
                            />
                          </div>
                          <div className="sm:col-span-8">
                            <Select
                              label="Motivo de Não Informação do NIF (cNaoNIF)"
                              value={manualRecipientNoNifReason}
                              onChange={(e) => setManualRecipientNoNifReason(e.target.value)}
                              options={NO_NIF_REASON_OPTIONS}
                              className="glass-chat-field"
                            />
                          </div>
                        </>
                      ) : (
                        <div className="sm:col-span-4">
                          <Input
                            label="Cód. IBGE"
                            value={manualRecipientIbge}
                            onChange={(e) => setManualRecipientIbge(e.target.value.replace(/\D/g, '').slice(0, 7))}
                            className="glass-chat-field font-mono"
                          />
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Destinatário IBS/CBS (indDest) + Intermediário do Serviço (<interm>) */}
                <div className="pt-3 border-t border-slate-200/80 dark:border-slate-700/70 space-y-3">
                  {/* Pergunta oficial: Destinatário IBS/CBS */}
                  <div className="rounded-xl bg-white/70 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700/80 glass-chat-item overflow-hidden">
                    <div className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <div className="min-w-0">
                        <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 block">
                          Para fins de apuração do IBS/CBS, o destinatário é o próprio adquirente?
                        </span>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          {overrideIndDest === '0'
                            ? 'Sim — o destinatário é o mesmo Tomador identificado acima (indDest = 0).'
                            : 'Não — informe abaixo os dados do destinatário efetivo do serviço (indDest = 1).'}
                        </span>
                      </div>
                      <div className="h-9 w-full sm:w-40 shrink-0 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 glass-chat-tab-bar grid grid-cols-2 gap-1">
                        <button
                          type="button"
                          onClick={() => setOverrideIndDest('0')}
                          className={`rounded-md text-xs font-semibold transition-all cursor-pointer ${
                            overrideIndDest === '0'
                              ? 'bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-sm glass-chat-tab-active'
                              : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                          }`}
                        >
                          Sim
                        </button>
                        <button
                          type="button"
                          onClick={() => setOverrideIndDest('1')}
                          className={`rounded-md text-xs font-semibold transition-all cursor-pointer ${
                            overrideIndDest === '1'
                              ? 'bg-white dark:bg-slate-900 text-purple-600 dark:text-purple-400 shadow-sm glass-chat-tab-active'
                              : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                          }`}
                        >
                          Não
                        </button>
                      </div>
                    </div>

                    <div
                      aria-hidden={overrideIndDest !== '1'}
                      className={`grid transition-[grid-template-rows,opacity] duration-300 ease-in-out ${
                        overrideIndDest === '1'
                          ? 'grid-rows-[1fr] opacity-100'
                          : 'grid-rows-[0fr] opacity-0 pointer-events-none'
                      }`}
                    >
                      <div className="overflow-hidden">
                        <div className="p-3.5 border-t border-slate-200/80 dark:border-slate-700/70 space-y-2.5 bg-slate-50/70 dark:bg-slate-900/35">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-purple-600 dark:text-purple-400 block">
                            Destinatário para Incidência do IBS e CBS
                          </span>
                          <NfsePartyFields
                            entityLabel="Destinatário IBS/CBS"
                            value={ibsCbsDest}
                            onChange={setIbsCbsDest}
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Seção opcional: Intermediário do Serviço */}
                  <div className="rounded-xl bg-white/70 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700/80 glass-chat-item overflow-hidden">
                    <div className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                            Intermediário do Serviço
                          </span>
                          {hasIntermediary && intermediaryData.legal_name && (
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-500/30 truncate max-w-[220px]">
                              {intermediaryData.legal_name}
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          {hasIntermediary
                            ? 'Ativo — os dados do intermediário serão enviados na tag <interm> da DPS.'
                            : 'Opcional — ative apenas se houver pessoa física ou jurídica intermediando o serviço.'}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                        <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                          {hasIntermediary ? 'Possui intermediário' : 'Não possui'}
                        </span>
                        <Toggle
                          checked={hasIntermediary}
                          onChange={(checked) => setHasIntermediary(checked)}
                        />
                      </div>
                    </div>

                    <div
                      aria-hidden={!hasIntermediary}
                      className={`grid transition-[grid-template-rows,opacity] duration-300 ease-in-out ${
                        hasIntermediary
                          ? 'grid-rows-[1fr] opacity-100'
                          : 'grid-rows-[0fr] opacity-0 pointer-events-none'
                      }`}
                    >
                      <div className="overflow-hidden">
                        <div className="p-3.5 border-t border-slate-200/80 dark:border-slate-700/70 space-y-2.5 bg-slate-50/70 dark:bg-slate-900/35">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 block">
                            Dados do Intermediário do Serviço
                          </span>
                          <NfsePartyFields
                            entityLabel="Intermediário do Serviço"
                            value={intermediaryData}
                            onChange={setIntermediaryData}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
                </div>
              </div>

              {/* 4. SEÇÃO - SERVIÇO */}
              <div data-step-anchor="3" className="h-0 !mt-0 pointer-events-none" aria-hidden="true" />
              <div {...getSectionStackProps(3, 'p-4 rounded-xl bg-slate-50/90 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 glass-card-inset space-y-3.5')}>
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200/80 dark:border-slate-700/70">
                  <div className="flex items-center gap-2.5">
                    <span className="w-6 h-6 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border border-indigo-200/80 dark:border-indigo-500/30 flex items-center justify-center shrink-0">
                      <Briefcase size={13} />
                    </span>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                      Serviço <span className="text-rose-500">*</span>
                    </h4>
                  </div>
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Código do padrão e enquadramento da operação
                  </span>
                </div>

                {(() => {
                  const activeRecLinks =
                    recipientMode === 'linked' && selectedRecipient
                      ? normalizeRecipientLinkedServices(
                          selectedRecipient.linked_services,
                          selectedRecipient.linked_service_id,
                          selectedRecipient.default_amount,
                          selectedRecipient.default_due_day
                        )
                      : [];

                  const handleSelectEmissionService = (newServiceId: string) => {
                    setSelectedServiceId(newServiceId);
                    setDescriptionTouched(false);
                    const chosenSvc = selectedPattern.services.find((s) => s.id === newServiceId) || null;
                    applyServiceTaxDefaults(chosenSvc);
                    if (chosenSvc?.iss_operation_nature === 'exportacao') {
                      setOverrideIsServiceExport(true);
                    }
                    const matchedLink = activeRecLinks.find((l) => l.service_id === newServiceId);
                    if (matchedLink) {
                      if (matchedLink.default_amount !== null && matchedLink.default_amount !== undefined) {
                        setGrossAmount(Number(matchedLink.default_amount));
                      } else if (chosenSvc?.default_amount !== null && chosenSvc?.default_amount !== undefined) {
                        setGrossAmount(Number(chosenSvc.default_amount));
                      }
                      if (matchedLink.default_due_day) {
                        setDueDate(suggestDueDateFromDay(competence, matchedLink.default_due_day));
                      }
                    } else if (
                      chosenSvc?.default_amount !== null &&
                      chosenSvc?.default_amount !== undefined &&
                      (grossAmount === null || grossAmount === 0)
                    ) {
                      setGrossAmount(Number(chosenSvc.default_amount));
                    }
                  };

                  return (
                    <>
                      {activeRecLinks.length > 1 && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mr-1">
                            Vinculados ao tomador:
                          </span>
                          {activeRecLinks.map((lnk) => {
                            const svcObj = selectedPattern.services.find((s) => s.id === lnk.service_id);
                            if (!svcObj) return null;
                            const isCurrent = selectedServiceId === lnk.service_id;
                            return (
                              <button
                                key={lnk.service_id}
                                type="button"
                                onClick={() => handleSelectEmissionService(lnk.service_id)}
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-all cursor-pointer ${
                                  isCurrent
                                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-indigo-300 dark:hover:border-indigo-500/50 hover:bg-indigo-50/60 dark:hover:bg-indigo-500/10'
                                }`}
                              >
                                <span className="font-mono text-[10px] opacity-85">{svcObj.national_code}</span>
                                <span className="truncate max-w-[160px]">{svcObj.service_title}</span>
                                {lnk.default_amount !== null && lnk.default_amount !== undefined && (
                                  <span
                                    className={`text-[10px] font-mono ${
                                      isCurrent ? 'text-indigo-100' : 'text-emerald-600 dark:text-emerald-400'
                                    }`}
                                  >
                                    {formatCurrencyBRL(lnk.default_amount)}
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      )}

                      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
                        <div className="lg:col-span-6">
                          <Select
                            label="Serviço do Padrão *"
                            value={selectedServiceId}
                            className="glass-chat-field"
                            onChange={(e) => handleSelectEmissionService(e.target.value)}
                            options={selectedPattern.services.map((s) => {
                              const isLinkedToRec = activeRecLinks.some((l) => l.service_id === s.id);
                              return {
                                value: s.id,
                                label: `${s.national_code || 'Sem cód.'}${s.service_title ? ` - ${s.service_title}` : ''}${
                                  isLinkedToRec && activeRecLinks.length > 1 ? ' ★' : ''
                                }`,
                              };
                            })}
                          />
                        </div>
                        <div className="lg:col-span-3">
                          <div className="h-10 flex items-center justify-between px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 glass-chat-item">
                            <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">Exportação Serviço</span>
                            <Toggle checked={overrideIsServiceExport} onChange={setOverrideIsServiceExport} />
                          </div>
                        </div>
                        <div className="lg:col-span-3">
                          <div className="h-10 flex items-center justify-between px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 glass-chat-item">
                            <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">Uso e Consumo</span>
                            <Toggle checked={overrideIsUseConsumption} onChange={setOverrideIsUseConsumption} />
                          </div>
                        </div>
                      </div>
                    </>
                  );
                })()}

                {/* Bloco Condicional: Exportação de Serviços (comExt) */}
                {isExportOperation && selectedService && (
                  <div className="p-3.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 glass-chat-item space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                        <Globe size={15} />
                        <span>Exportação de Serviços (Comércio Exterior)</span>
                      </div>
                      {selectedService.export_mode && (
                        <span className="text-[11px] font-medium text-emerald-700/80 dark:text-emerald-300/80">
                          Modo:{' '}
                          <strong>
                            {EXPORT_MODE_OPTIONS.find((o) => o.value === selectedService.export_mode)?.label ||
                              selectedService.export_mode}
                          </strong>
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                      <div className="sm:col-span-5 flex flex-col gap-1.5">
                        <div className="flex items-center justify-between gap-2 h-5">
                          <label
                            htmlFor="nfse-emitter-export-currency"
                            className="text-xs font-medium text-slate-600 dark:text-slate-300 leading-none"
                          >
                            Moeda (Código)
                          </label>
                          <Tooltip content="Consultar tabela de códigos de moeda (pt.iban.com)" position="top">
                            <a
                              href="https://pt.iban.com/currency-codes"
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline leading-none"
                            >
                              <span>Códigos</span>
                              <ExternalLink size={11} />
                            </a>
                          </Tooltip>
                        </div>
                        <Input
                          id="nfse-emitter-export-currency"
                          value={overrideExportCurrency}
                          onChange={(e) =>
                            setOverrideExportCurrency(e.target.value.replace(/[^0-9A-Za-z]/g, '').toUpperCase().slice(0, 5))
                          }
                          placeholder="818"
                          className="glass-chat-field font-mono tabular-nums"
                        />
                      </div>
                      <div className="sm:col-span-7">
                        <NfseNumericInput
                          label="Valor do serviço em moeda estrangeira"
                          nullable
                          value={overrideExportForeignAmount}
                          onChange={(val) => setOverrideExportForeignAmount(val)}
                          placeholder="0,00"
                          className="glass-chat-field"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>

                {/* Seção: Valores */}
                <div data-step-anchor="4" className="h-0 !mt-0 pointer-events-none" aria-hidden="true" />
                <div {...getSectionStackProps(4, 'p-4 rounded-xl bg-slate-50/90 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 glass-card-inset space-y-3')}>
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200/80 dark:border-slate-700/70">
                    <div className="flex items-center gap-2.5">
                      <span className="w-6 h-6 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-200/80 dark:border-emerald-500/30 flex items-center justify-center shrink-0">
                        <DollarSign size={13} />
                      </span>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                        Valores
                      </h4>
                    </div>
                    <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      Base bruta e descontos da NFS-e
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <NfseNumericInput
                      label="Valor do Serviço (R$) *"
                      nullable
                      prefix="R$"
                      value={grossAmount}
                      onChange={(val) => {
                        setGrossAmount(val);
                        setOverrideIssBase(null);
                        setOverrideIrrfBase(null);
                        setOverrideCsrfBase(null);
                        setOverrideInssBase(null);
                        setOverrideIbsCbsBase(null);
                      }}
                      placeholder="0,00"
                      className="glass-chat-field"
                    />
                    <NfseNumericInput
                      label="Desconto Incondicionado (R$)"
                      prefix="R$"
                      value={discountAmount}
                      onChange={(val) => {
                        setDiscountAmount(val ?? 0);
                        setOverrideIssBase(null);
                        setOverrideIrrfBase(null);
                        setOverrideCsrfBase(null);
                        setOverrideInssBase(null);
                        setOverrideIbsCbsBase(null);
                      }}
                      className="glass-chat-field"
                    />
                    <NfseNumericInput
                      label="Desconto Condicionado (R$)"
                      prefix="R$"
                      value={conditionalDiscountAmount}
                      onChange={(val) => setConditionalDiscountAmount(val ?? 0)}
                      className="glass-chat-field"
                    />
                  </div>
                </div>

                {/* Descrição com tags já resolvidas + Informações Complementares */}
                <div data-step-anchor="5" className="h-0 !mt-0 pointer-events-none" aria-hidden="true" />
                <div {...getSectionStackProps(5, 'p-4 rounded-xl bg-slate-50/90 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 glass-card-inset space-y-3')}>
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200/80 dark:border-slate-700/70">
                    <div className="flex items-center gap-2.5">
                      <span className="w-6 h-6 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border border-indigo-200/80 dark:border-indigo-500/30 flex items-center justify-center shrink-0">
                        <FileText size={13} />
                      </span>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100">
                        Descrição do Serviço na NFS-e
                      </h4>
                    </div>
                    {descriptionTouched && (
                      <button
                        type="button"
                        onClick={() => setDescriptionTouched(false)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                      >
                        <RefreshCw size={11} />
                        Reaplicar texto padrão com tags
                      </button>
                    )}
                  </div>
                  {selectedService && (
                    <NfseEmissionTagChips
                      template={selectedService.description_template}
                      competence={competence}
                      dueDate={dueDate}
                      emitterName={selectedPattern.emitter_company_name}
                      onChangeCompetence={(nextIsoMonth) => {
                        setCompetence(nextIsoMonth);
                        setDescriptionTouched(false);
                      }}
                      onChangeDueDate={(nextIsoDate) => {
                        setDueDate(nextIsoDate);
                        setDescriptionTouched(false);
                      }}
                    />
                  )}
                  <Textarea
                    value={serviceDescription}
                    onChange={(e) => {
                      setDescriptionTouched(true);
                      setServiceDescription(e.target.value);
                    }}
                    className="min-h-[90px] glass-chat-field"
                    placeholder="Descrição que sairá no corpo da NFS-e..."
                  />
                  <Input
                    label="Informações Complementares / Nº do Pedido (xInfComp - Opcional)"
                    value={overrideAdditionalInfo}
                    onChange={(e) => setOverrideAdditionalInfo(e.target.value)}
                    placeholder="Ex.: Pedido nº 4521 • Documento emitido por ME ou EPP optante pelo Simples Nacional."
                    className="glass-chat-field"
                  />
                </div>

                {/* Seção: Cálculos e Impostos (folha empilhada com cabeçalho congelado e conteúdo rolante no modo Empilhado) */}
                <div data-step-anchor="6" className="h-0 !mt-0 pointer-events-none" aria-hidden="true" />
                <div
                  {...getSectionStackProps(
                    6,
                    isStackedLayout
                      ? 'rounded-xl border border-slate-200 dark:border-slate-800 h-[calc(100dvh-16.5rem)]'
                      : 'rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-white dark:bg-slate-900/60 glass-card-inset',
                    { splitScroll: true }
                  )}
                >
                  {isStackedLayout ? (
                    <div className="shrink-0 w-full px-4 py-3 flex items-center justify-between gap-3 bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-800">
                      <div className="flex items-center gap-2.5 text-left">
                        <span className="w-7 h-7 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border border-indigo-200/80 dark:border-indigo-500/30 flex items-center justify-center shrink-0">
                          <Calculator size={14} />
                        </span>
                        <div>
                          <span className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100 block">
                            Cálculos e Impostos
                          </span>
                          <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
                            ISSQN, IRRF, CSRF, INSS e IBS/CBS — bases, alíquotas e valores calculados
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-500/30">
                          ISSQN: {formatCurrencyBRL(taxSummary.issAmount)}
                        </span>
                        <span className="hidden md:inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-200/70 dark:border-rose-500/30">
                          Retenções: {formatCurrencyBRL(taxSummary.totalFederalRetained)}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      aria-expanded={showAdvancedTaxes}
                      onClick={() => setShowAdvancedTaxes(!showAdvancedTaxes)}
                      className="w-full px-4 py-3 flex items-center justify-between gap-3 bg-slate-50/95 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 text-left">
                        <span className="w-7 h-7 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border border-indigo-200/80 dark:border-indigo-500/30 flex items-center justify-center shrink-0">
                          <Calculator size={14} />
                        </span>
                        <div>
                          <span className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100 block">
                            Cálculos e Impostos
                          </span>
                          <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
                            ISSQN, IRRF, CSRF, INSS e IBS/CBS — bases, alíquotas e valores calculados
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-500/30">
                          ISSQN: {formatCurrencyBRL(taxSummary.issAmount)}
                        </span>
                        <span className="hidden md:inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-200/70 dark:border-rose-500/30">
                          Retenções: {formatCurrencyBRL(taxSummary.totalFederalRetained)}
                        </span>
                        <span className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-500 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                          <ChevronDown
                            size={15}
                            className={`transition-transform duration-300 ease-in-out ${
                              showAdvancedTaxes ? 'rotate-180' : 'rotate-0'
                            }`}
                          />
                        </span>
                      </div>
                    </button>
                  )}

                  <div
                    aria-hidden={!isStackedLayout && !showAdvancedTaxes}
                    className={
                      isStackedLayout
                        ? 'flex-1 min-h-0 overflow-y-auto custom-scrollbar'
                        : `grid transition-[grid-template-rows,opacity] duration-300 ease-in-out ${
                            showAdvancedTaxes
                              ? 'grid-rows-[1fr] opacity-100'
                              : 'grid-rows-[0fr] opacity-0 pointer-events-none'
                          }`
                    }
                  >
                    <div className={isStackedLayout ? '' : 'overflow-hidden'}>
                      <div className={`p-4 space-y-4 ${isStackedLayout ? 'pb-32' : 'border-t border-slate-200 dark:border-slate-800'}`}>
                      {/* SUBCARD 1: ISSQN */}
                      <div className="p-3.5 rounded-xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 glass-card-inset space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200/80 dark:border-slate-700/70">
                          <div className="flex items-center gap-2">
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider bg-indigo-100 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-500/30">
                              ISSQN
                            </span>
                            <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                              Imposto Sobre Serviços
                            </span>
                          </div>
                          <span className="text-xs font-bold text-indigo-700 dark:text-indigo-300 tabular-nums">
                            {formatCurrencyBRL(taxSummary.issAmount)}
                            {overrideIssRetained ? ' (Retido)' : ''}
                          </span>
                        </div>

                        {/* Faixa Resumo Minimalista: Local do Fornecimento e Incidência do ISSQN */}
                        <NfseIssLocationsBar
                          contextKey={`${selectedPattern.id}:${selectedService?.id || ''}:${editingDraftId || 'new'}`}
                          supplyCountryCode={overrideSupplyCountryCode}
                          supply={{
                            city: overrideSupplyCity,
                            state: overrideSupplyState,
                            ibge: overrideSupplyIbge,
                          }}
                          incidence={{
                            city: overrideIncidenceCity,
                            state: overrideIncidenceState,
                            ibge: overrideIncidenceIbge,
                          }}
                          emitterLocation={{
                            city: selectedPattern.emitter_city || '',
                            state: selectedPattern.emitter_state || '',
                            ibge: selectedPattern.emitter_ibge_code || '',
                          }}
                          recipientLocation={
                            recipientMode === 'linked' && selectedRecipient
                              ? {
                                  city: overrideRecipientCity || selectedRecipient.city || '',
                                  state: overrideRecipientState || selectedRecipient.state || '',
                                  ibge: selectedRecipient.ibge_code || '',
                                }
                              : manualRecipientCity || manualRecipientIbge
                                ? {
                                    city: manualRecipientCity,
                                    state: manualRecipientState,
                                    ibge: manualRecipientIbge,
                                  }
                                : null
                          }
                          onChangeSupplyCountryCode={(code) => setOverrideSupplyCountryCode(code || 'BR')}
                          onChangeSupply={({ city, state, ibge }) => {
                            setOverrideSupplyCity(city);
                            setOverrideSupplyState(state);
                            setOverrideSupplyIbge(ibge);
                          }}
                          onChangeIncidence={({ city, state, ibge }) => {
                            setOverrideIncidenceCity(city);
                            setOverrideIncidenceState(state);
                            setOverrideIncidenceIbge(ibge);
                          }}
                        />

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
                          <div className="lg:col-span-8">
                            <Select
                              label="Natureza Operação ISSQN"
                              value={overrideNature}
                              onChange={(e) => {
                                const nextNature = e.target.value as NfseOperationNature;
                                setOverrideNature(nextNature);
                                if (nextNature === 'exportacao' && !overrideResultCountryCode) {
                                  const suggested =
                                    (recipientMode === 'manual'
                                      ? manualRecipientCountryCode
                                      : selectedRecipient?.foreign_country_code) ||
                                    (overrideSupplyCountryCode && overrideSupplyCountryCode !== 'BR'
                                      ? overrideSupplyCountryCode
                                      : '');
                                  if (suggested) setOverrideResultCountryCode(suggested.trim().toUpperCase().slice(0, 2));
                                }
                              }}
                              options={ISSQN_NATURE_OPTIONS}
                              className="glass-chat-field"
                            />
                          </div>
                          <div className="lg:col-span-4">
                            <div className="h-10 flex items-center justify-between px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 glass-chat-item">
                              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">ISS Retido</span>
                              <Toggle
                                checked={overrideIssRetained}
                                onChange={(checked) => {
                                  setOverrideIssRetained(checked);
                                  setOverrideIssBase(null);
                                }}
                              />
                            </div>
                          </div>
                        </div>

                        {overrideNature === 'exportacao' && (
                          (overrideSupplyCountryCode || 'BR').trim().toUpperCase() === 'BR' ? (
                            <div className="p-3 rounded-xl border border-indigo-200/80 dark:border-indigo-500/30 bg-indigo-50/50 dark:bg-indigo-500/10 space-y-2">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5">
                                  <Globe size={13} className="text-indigo-600 dark:text-indigo-400 shrink-0" />
                                  <span className="text-[11px] font-semibold text-indigo-800 dark:text-indigo-300">
                                    País do Resultado do Serviço (cPaisResult) *
                                  </span>
                                </div>
                                {!overrideResultCountryCode && (
                                  <Tooltip
                                    content="Obrigatório na Sefin Nacional (E0590) para Exportação de Serviço com fornecimento no Brasil (tribISSQN = 3). Se vazio, o sistema tentará usar o país do tomador estrangeiro."
                                    position="top"
                                  >
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 cursor-help">
                                      <AlertTriangle size={10} />
                                      Obrigatório (E0590)
                                    </span>
                                  </Tooltip>
                                )}
                              </div>
                              <SearchableSelect
                                value={overrideResultCountryCode}
                                onChange={(val) =>
                                  setOverrideResultCountryCode((val || '').trim().toUpperCase().slice(0, 2))
                                }
                                options={NFSE_COUNTRY_SELECT_OPTIONS}
                                placeholder="Selecione o país onde ocorreu o resultado do serviço (ISO-2)..."
                                className="glass-chat-field"
                              />
                            </div>
                          ) : (
                            <div className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50/80 dark:bg-slate-800/40 flex items-center gap-2 text-[11px] text-slate-600 dark:text-slate-400">
                              <Globe size={13} className="text-indigo-500 dark:text-indigo-400 shrink-0" />
                              <span>
                                <strong className="text-slate-700 dark:text-slate-200">cPaisResult omitido automaticamente:</strong> com fornecimento no exterior (<code className="font-mono text-[10px]">&lt;cPaisPrestacao&gt;</code>), a Sefin proíbe enviar <code className="font-mono text-[10px]">&lt;cPaisResult&gt;</code> (regra E0591).
                              </span>
                            </div>
                          )
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
                          <NfseNumericInput
                            label="Base ISSQN (R$)"
                            labelAction={
                              !taxSummary.issBaseApplicable ? (
                                <Tooltip
                                  content={
                                    overrideNature !== 'tributavel'
                                      ? 'Operação não tributável pelo ISSQN: base mantida zerada.'
                                      : 'Simples Nacional no DAS / MEI sem retenção de ISS: conforme padrão da Sefin Nacional, a base e o destaque de ISSQN ficam zerados na nota.'
                                  }
                                  position="top"
                                >
                                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-slate-200/80 dark:bg-slate-700/80 text-slate-600 dark:text-slate-300 cursor-help">
                                    {overrideNature !== 'tributavel' ? 'Não trib.' : 'No DAS'}
                                  </span>
                                </Tooltip>
                              ) : undefined
                            }
                            prefix="R$"
                            value={taxSummary.issBase}
                            onChange={(val) => setOverrideIssBase(val ?? 0)}
                            className="glass-chat-field"
                          />
                          <NfseNumericInput
                            label={selectedService?.iss_deduction_mode === 'percentual' ? 'Dedução ISSQN (%)' : 'Dedução ISSQN (R$)'}
                            prefix={selectedService?.iss_deduction_mode !== 'percentual' ? 'R$' : undefined}
                            suffix={selectedService?.iss_deduction_mode === 'percentual' ? '%' : undefined}
                            value={overrideIssDeductionValue}
                            onChange={(val) => {
                              setOverrideIssDeductionValue(val ?? 0);
                              setOverrideIssBase(null);
                            }}
                            className="glass-chat-field"
                          />
                          <NfseNumericInput
                            label="Alíq. ISSQN (%)"
                            suffix="%"
                            max={10}
                            value={overrideIssRate}
                            onChange={(val) => setOverrideIssRate(val ?? 0)}
                            className="glass-chat-field"
                          />
                          <NfseNumericInput
                            label="Valor ISSQN (R$)"
                            prefix="R$"
                            value={taxSummary.issAmount}
                            onChange={(val) => {
                              const nextAmt = val ?? 0;
                              if (taxSummary.issBase > 0) {
                                setOverrideIssRate(Number(Math.min(10, (nextAmt / taxSummary.issBase) * 100).toFixed(4)));
                              }
                            }}
                            className="glass-chat-field"
                          />
                        </div>
                      </div>

                      {/* SUBCARD 2: IRRF */}
                      <div className="p-3.5 rounded-xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 glass-card-inset space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200/80 dark:border-slate-700/70">
                          <div className="flex items-center gap-2">
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30">
                              IRRF
                            </span>
                            <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                              Imposto de Renda Retido na Fonte
                            </span>
                          </div>
                          <span className="text-xs font-bold text-slate-700 dark:text-slate-200 tabular-nums">
                            {formatCurrencyBRL(taxSummary.irrfAmount)}
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                          <NfseNumericInput
                            label="Base IRRF (R$)"
                            prefix="R$"
                            value={taxSummary.irrfBase}
                            onChange={(val) => setOverrideIrrfBase(val ?? 0)}
                            className="glass-chat-field"
                          />
                          <NfseNumericInput
                            label="IRRF (%)"
                            suffix="%"
                            max={100}
                            value={overrideIrrfRate}
                            onChange={(val) => setOverrideIrrfRate(val ?? 0)}
                            className="glass-chat-field"
                          />
                          <NfseNumericInput
                            label="Valor IRRF (R$)"
                            prefix="R$"
                            value={taxSummary.irrfAmount}
                            onChange={(val) => {
                              const nextAmt = val ?? 0;
                              if (taxSummary.irrfBase > 0) {
                                setOverrideIrrfRate(Number(Math.min(100, (nextAmt / taxSummary.irrfBase) * 100).toFixed(4)));
                              }
                            }}
                            className="glass-chat-field"
                          />
                        </div>
                      </div>

                      {/* SUBCARD 3: CSRF */}
                      <div className="p-3.5 rounded-xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 glass-card-inset space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200/80 dark:border-slate-700/70">
                          <div className="flex items-center gap-2">
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider bg-violet-100 dark:bg-violet-500/20 text-violet-700 dark:text-violet-300 border border-violet-200 dark:border-violet-500/30">
                              CSRF
                            </span>
                            <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                              Contribuições Sociais Retidas (PIS / COFINS / CSLL)
                            </span>
                          </div>
                          <span className="text-xs font-bold text-slate-700 dark:text-slate-200 tabular-nums">
                            {formatCurrencyBRL(taxSummary.csrfAmount)}
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
                          <div className="lg:col-span-5">
                            <Select
                              label="PIS / COFINS / CSLL"
                              value={overridePisCofinsType}
                              onChange={(e) =>
                                setOverridePisCofinsType(e.target.value as PisCofinsCsllRetentionType)
                              }
                              options={PIS_COFINS_CSLL_OPTIONS}
                              className="glass-chat-field"
                            />
                          </div>
                          <div className="lg:col-span-3">
                            <NfseNumericInput
                              label="Base CSRF (R$)"
                              prefix="R$"
                              value={taxSummary.csrfBase}
                              onChange={(val) => setOverrideCsrfBase(val ?? 0)}
                              className="glass-chat-field"
                            />
                          </div>
                          <div className="lg:col-span-2">
                            <NfseNumericInput
                              label="CSRF (%)"
                              suffix="%"
                              max={100}
                              value={overrideCsrfRate}
                              onChange={(val) => setOverrideCsrfRate(val ?? 0)}
                              className="glass-chat-field"
                            />
                          </div>
                          <div className="lg:col-span-2">
                            <NfseNumericInput
                              label="Valor CSRF (R$)"
                              prefix="R$"
                              value={taxSummary.csrfAmount}
                              onChange={(val) => {
                                const nextAmt = val ?? 0;
                                if (taxSummary.csrfBase > 0) {
                                  setOverrideCsrfRate(Number(Math.min(100, (nextAmt / taxSummary.csrfBase) * 100).toFixed(4)));
                                }
                              }}
                              className="glass-chat-field"
                            />
                          </div>
                        </div>
                      </div>

                      {/* SUBCARD 4: INSS */}
                      <div className="p-3.5 rounded-xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 glass-card-inset space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200/80 dark:border-slate-700/70">
                          <div className="flex items-center gap-2">
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider bg-sky-100 dark:bg-sky-500/20 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-500/30">
                              INSS
                            </span>
                            <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                              Previdência Social Retida
                            </span>
                          </div>
                          <span className="text-xs font-bold text-slate-700 dark:text-slate-200 tabular-nums">
                            {formatCurrencyBRL(taxSummary.inssAmount)}
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
                          <NfseNumericInput
                            label="Base INSS (R$)"
                            prefix="R$"
                            value={taxSummary.inssBase}
                            onChange={(val) => setOverrideInssBase(val ?? 0)}
                            className="glass-chat-field"
                          />
                          <NfseNumericInput
                            label="Dedução Base INSS (R$)"
                            prefix="R$"
                            value={overrideInssDeductionValue}
                            onChange={(val) => {
                              setOverrideInssDeductionValue(val ?? 0);
                              setOverrideInssBase(null);
                            }}
                            className="glass-chat-field"
                          />
                          <NfseNumericInput
                            label="INSS (%)"
                            suffix="%"
                            max={100}
                            value={overrideInssRate}
                            onChange={(val) => setOverrideInssRate(val ?? 0)}
                            className="glass-chat-field"
                          />
                          <NfseNumericInput
                            label="Valor INSS (R$)"
                            prefix="R$"
                            value={taxSummary.inssAmount}
                            onChange={(val) => {
                              const nextAmt = val ?? 0;
                              if (taxSummary.inssBase > 0) {
                                setOverrideInssRate(Number(Math.min(100, (nextAmt / taxSummary.inssBase) * 100).toFixed(4)));
                              }
                            }}
                            className="glass-chat-field"
                          />
                        </div>
                      </div>

                      {/* SUBCARD 5: IBS / CBS (REFORMA TRIBUTÁRIA) */}
                      <div className="p-3.5 rounded-xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 glass-card-inset space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200/80 dark:border-slate-700/70">
                          <div className="flex items-center gap-2">
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider bg-purple-100 dark:bg-purple-500/20 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-500/30">
                              IBS / CBS
                            </span>
                            <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                              Reforma Tributária (IBS Estadual, IBS Municipal e CBS Federal)
                            </span>
                          </div>
                          <span className="text-xs font-bold text-purple-700 dark:text-purple-300 tabular-nums">
                            Total IBS/CBS: {formatCurrencyBRL(taxSummary.ibsCbsTotalAmount)}
                          </span>
                        </div>

                        {/* Linha 1A: Códigos Tributários IBS / CBS (Listas Oficiais Sefin com Correlação) */}
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-start">
                          <NfseCstPicker
                            label="CST IBS/CBS"
                            cTribNac={selectedService?.national_code}
                            nbsCode={selectedService?.nbs_code}
                            value={overrideIbsCbsCst}
                            onChange={(val) => {
                              setOverrideIbsCbsCst(val);
                              if (isIndOpDisallowedForCst(val)) {
                                setOverrideIbsCbsIndop('');
                              } else if (!overrideIbsCbsIndop) {
                                const suggested = getSuggestedIndOpForService(
                                  selectedService?.national_code,
                                  selectedService?.nbs_code,
                                  val
                                );
                                if (suggested) setOverrideIbsCbsIndop(suggested);
                              }
                            }}
                            placeholder="Ex.: 000 / 200"
                          />
                          <NfseCClassTribPicker
                            label="Classificação (cClassTrib)"
                            cTribNac={selectedService?.national_code}
                            nbsCode={selectedService?.nbs_code}
                            cst={overrideIbsCbsCst}
                            value={overrideIbsCbsCclasstrib}
                            onChange={(val) => {
                              setOverrideIbsCbsCclasstrib(val);
                              if (isIndOpDisallowedForCst(val)) {
                                setOverrideIbsCbsIndop('');
                              }
                            }}
                            onSelectCClassTrib={(item: NfseCClassTribItem) => {
                              setOverrideIbsCbsCclasstrib(item.code);
                              setOverrideIbsCbsCst(item.cst);
                              if (isIndOpDisallowedForCst(item.cst)) {
                                setOverrideIbsCbsIndop('');
                              } else if (!overrideIbsCbsIndop) {
                                const suggested = getSuggestedIndOpForService(
                                  selectedService?.national_code,
                                  selectedService?.nbs_code,
                                  item.cst
                                );
                                if (suggested) setOverrideIbsCbsIndop(suggested);
                              }
                            }}
                            placeholder="Ex.: 200051"
                          />
                          <NfseIndOpPicker
                            label="Indicador Oper. (cIndOp)"
                            cTribNac={selectedService?.national_code}
                            nbsCode={selectedService?.nbs_code}
                            cstCode={overrideIbsCbsCst || overrideIbsCbsCclasstrib}
                            value={overrideIbsCbsIndop}
                            onChange={(val) => setOverrideIbsCbsIndop(val)}
                            placeholder="Ex.: 100301"
                          />
                        </div>

                        {/* Linha 1B: Base + Dedução / Exclusão */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                          <NfseNumericInput
                            label="Base IBS / CBS (R$)"
                            prefix="R$"
                            value={taxSummary.ibsCbsBase}
                            onChange={(val) => setOverrideIbsCbsBase(val ?? 0)}
                            className="glass-chat-field"
                          />
                          <NfseNumericInput
                            label="Dedução / Exclusão Base (R$)"
                            prefix="R$"
                            value={overrideIbsCbsDeductionValue}
                            onChange={(val) => {
                              setOverrideIbsCbsDeductionValue(val ?? 0);
                              setOverrideIbsCbsBase(null);
                            }}
                            className="glass-chat-field"
                          />
                        </div>

                        {/* Linha 2: IBS Estadual */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
                          <NfseNumericInput
                            label="IBS Estadual (%)"
                            suffix="%"
                            max={100}
                            value={overrideIbsUfRate}
                            onChange={(val) => setOverrideIbsUfRate(val ?? 0)}
                            className="glass-chat-field"
                          />
                          <NfseNumericInput
                            label="Redução IBS Estadual (%)"
                            suffix="%"
                            max={100}
                            value={overrideIbsUfReduction}
                            onChange={(val) => setOverrideIbsUfReduction(val ?? 0)}
                            className="glass-chat-field"
                          />
                          <div className="h-10 flex items-center justify-between px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white/70 dark:bg-slate-900/60 glass-chat-item">
                            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Alíq. Efetiva Est.</span>
                            <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">
                              {taxSummary.ibsUfEffectiveRate.toFixed(2).replace('.', ',')}%
                            </span>
                          </div>
                          <NfseNumericInput
                            label="Valor IBS Estadual (R$)"
                            prefix="R$"
                            value={taxSummary.ibsUfAmount}
                            onChange={(val) => {
                              const nextAmt = val ?? 0;
                              const factor = 1 - Math.min(100, Math.max(0, overrideIbsUfReduction)) / 100;
                              if (taxSummary.ibsCbsBase > 0 && factor > 0) {
                                const nominal = (nextAmt / taxSummary.ibsCbsBase) * 100 / factor;
                                setOverrideIbsUfRate(Number(Math.min(100, nominal).toFixed(4)));
                              }
                            }}
                            className="glass-chat-field"
                          />
                        </div>

                        {/* Linha 3: IBS Municipal */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
                          <NfseNumericInput
                            label="IBS Municipal (%)"
                            suffix="%"
                            max={100}
                            value={overrideIbsMunRate}
                            onChange={(val) => setOverrideIbsMunRate(val ?? 0)}
                            className="glass-chat-field"
                          />
                          <NfseNumericInput
                            label="Redução IBS Municipal (%)"
                            suffix="%"
                            max={100}
                            value={overrideIbsMunReduction}
                            onChange={(val) => setOverrideIbsMunReduction(val ?? 0)}
                            className="glass-chat-field"
                          />
                          <div className="h-10 flex items-center justify-between px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white/70 dark:bg-slate-900/60 glass-chat-item">
                            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Alíq. Efetiva Mun.</span>
                            <span className="text-xs font-bold text-sky-600 dark:text-sky-400 tabular-nums">
                              {taxSummary.ibsMunEffectiveRate.toFixed(2).replace('.', ',')}%
                            </span>
                          </div>
                          <NfseNumericInput
                            label="Valor IBS Municipal (R$)"
                            prefix="R$"
                            value={taxSummary.ibsMunAmount}
                            onChange={(val) => {
                              const nextAmt = val ?? 0;
                              const factor = 1 - Math.min(100, Math.max(0, overrideIbsMunReduction)) / 100;
                              if (taxSummary.ibsCbsBase > 0 && factor > 0) {
                                const nominal = (nextAmt / taxSummary.ibsCbsBase) * 100 / factor;
                                setOverrideIbsMunRate(Number(Math.min(100, nominal).toFixed(4)));
                              }
                            }}
                            className="glass-chat-field"
                          />
                        </div>

                        {/* Linha 4: CBS Federal */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
                          <NfseNumericInput
                            label="CBS Federal (%)"
                            suffix="%"
                            max={100}
                            value={overrideCbsRate}
                            onChange={(val) => setOverrideCbsRate(val ?? 0)}
                            className="glass-chat-field"
                          />
                          <NfseNumericInput
                            label="Redução CBS (%)"
                            suffix="%"
                            max={100}
                            value={overrideCbsReduction}
                            onChange={(val) => setOverrideCbsReduction(val ?? 0)}
                            className="glass-chat-field"
                          />
                          <div className="h-10 flex items-center justify-between px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white/70 dark:bg-slate-900/60 glass-chat-item">
                            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Alíq. Efetiva CBS</span>
                            <span className="text-xs font-bold text-purple-600 dark:text-purple-400 tabular-nums">
                              {taxSummary.cbsEffectiveRate.toFixed(2).replace('.', ',')}%
                            </span>
                          </div>
                          <NfseNumericInput
                            label="Valor CBS (R$)"
                            prefix="R$"
                            value={taxSummary.cbsAmount}
                            onChange={(val) => {
                              const nextAmt = val ?? 0;
                              const factor = 1 - Math.min(100, Math.max(0, overrideCbsReduction)) / 100;
                              if (taxSummary.ibsCbsBase > 0 && factor > 0) {
                                const nominal = (nextAmt / taxSummary.ibsCbsBase) * 100 / factor;
                                setOverrideCbsRate(Number(Math.min(100, nominal).toFixed(4)));
                              }
                            }}
                            className="glass-chat-field"
                          />
                        </div>
                      </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Resumo de Totais + Ações (100% opaco e posicionado mais abaixo no modo Empilhado) */}
                <div
                  className={
                    isStackedLayout
                      ? 'relative z-[45] !mt-24 p-4 rounded-xl !bg-white dark:!bg-slate-900 border border-slate-200/95 dark:border-slate-700/90 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-[0_-10px_28px_rgba(15,23,42,0.08),0_12px_28px_rgba(15,23,42,0.04)] dark:shadow-[0_-14px_36px_rgba(0,0,0,0.72),0_14px_32px_rgba(0,0,0,0.5)]'
                      : 'p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 glass-card-inset flex flex-col lg:flex-row lg:items-center justify-between gap-4'
                  }
                >
                  <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-4 text-xs flex-1">
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 block">Valor Bruto</span>
                      <strong className="text-sm text-slate-900 dark:text-white tabular-nums">
                        {formatCurrencyBRL(Number(grossAmount) || 0)}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 block">
                        ISSQN ({overrideIssRate}%{overrideIssRetained ? ' Retido' : ''})
                      </span>
                      <strong className="text-sm text-slate-900 dark:text-white tabular-nums">
                        {formatCurrencyBRL(taxSummary.issAmount)}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 block">Retenções Federais</span>
                      <strong className="text-sm text-rose-600 dark:text-rose-400 tabular-nums">
                        {formatCurrencyBRL(taxSummary.totalFederalRetained)}
                      </strong>
                    </div>
                    <div>
                      <Tooltip
                        content={
                          taxSummary.ibsCbsAddedToTotal
                            ? 'Regime Normal / Simples Híbrido: IBS e CBS incidem por fora e somam no total líquido da nota.'
                            : 'Simples Nacional Tradicional (DAS) / MEI: IBS e CBS não somam no total da nota.'
                        }
                        position="top"
                      >
                        <span className="text-slate-500 dark:text-slate-400 inline-flex items-center gap-1 cursor-help">
                          <span>IBS / CBS</span>
                          <span
                            className={`text-[9px] font-bold px-1.5 py-0.2 rounded ${
                              taxSummary.ibsCbsAddedToTotal
                                ? 'bg-purple-100 dark:bg-purple-500/20 text-purple-700 dark:text-purple-300'
                                : 'bg-slate-200/80 dark:bg-slate-700/80 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {taxSummary.ibsCbsAddedToTotal ? '+ Total' : 'No DAS'}
                          </span>
                        </span>
                      </Tooltip>
                      <strong className="text-sm text-purple-600 dark:text-purple-400 block tabular-nums">
                        {formatCurrencyBRL(taxSummary.ibsCbsTotalAmount)}
                      </strong>
                    </div>
                    <div>
                      <Tooltip
                        content={
                          taxSummary.ibsCbsAddedToTotal && taxSummary.ibsCbsTotalAmount > 0
                            ? `Serviço líquido (${formatCurrencyBRL(taxSummary.netAmount)}) + IBS/CBS (${formatCurrencyBRL(taxSummary.ibsCbsTotalAmount)})`
                            : 'Valor líquido final da NFS-e (IBS/CBS não somado neste regime)'
                        }
                        position="top"
                      >
                        <span className="text-slate-500 dark:text-slate-400 inline-flex items-center gap-1 cursor-help">
                          <span>Valor Líquido</span>
                          {taxSummary.ibsCbsAddedToTotal && taxSummary.ibsCbsTotalAmount > 0 && (
                            <span className="text-[9px] font-bold text-emerald-700 dark:text-emerald-300">
                              c/ IBS/CBS
                            </span>
                          )}
                        </span>
                      </Tooltip>
                      <strong className="text-base text-emerald-600 dark:text-emerald-400 block tabular-nums">
                        {formatCurrencyBRL(taxSummary.netAmountWithIbsCbs)}
                      </strong>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 justify-end">
                    <Tooltip content="Cancelar emissão" position="top">
                      <button
                        type="button"
                        disabled={isSubmitting}
                        onClick={handleCancelEmissionProcess}
                        aria-label="Cancelar emissão"
                        className="w-10 h-10 rounded-xl inline-flex items-center justify-center bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-500/30 hover:bg-rose-100 dark:hover:bg-rose-500/25 hover:text-rose-700 dark:hover:text-rose-300 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <X size={17} />
                      </button>
                    </Tooltip>

                    <Tooltip content="Baixar prévia / rascunho em PDF (para validação do tomador)" position="top">
                      <button
                        type="button"
                        disabled={isSubmitting || loadingDanfseId === 'form-preview'}
                        onClick={() => void handleDownloadFormDraftPdf()}
                        aria-label="Baixar prévia em PDF"
                        className="w-10 h-10 rounded-xl inline-flex items-center justify-center bg-sky-50 dark:bg-sky-500/15 text-sky-600 dark:text-sky-400 border border-sky-200 dark:border-sky-500/30 hover:bg-sky-100 dark:hover:bg-sky-500/25 hover:text-sky-700 dark:hover:text-sky-300 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {loadingDanfseId === 'form-preview' ? (
                          <Loader2 size={16} className="animate-spin" />
                        ) : (
                          <FileDown size={17} />
                        )}
                      </button>
                    </Tooltip>

                    <Tooltip content={editingDraftId ? 'Atualizar rascunho' : 'Salvar rascunho'} position="top">
                      <button
                        type="button"
                        disabled={isSubmitting}
                        onClick={() => handlePersistInvoice('rascunho')}
                        aria-label={editingDraftId ? 'Atualizar rascunho' : 'Salvar rascunho'}
                        className="w-10 h-10 rounded-xl inline-flex items-center justify-center bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-200 dark:border-amber-500/30 hover:bg-amber-100 dark:hover:bg-amber-500/25 hover:text-amber-700 dark:hover:text-amber-300 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <Save size={17} />
                      </button>
                    </Tooltip>

                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => {
                        if (validateBeforeSaveOrEmit()) setIsConfirmModalOpen(true);
                      }}
                      className="h-10 px-4 rounded-xl inline-flex items-center justify-center gap-2 text-sm font-semibold bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white shadow-sm shadow-emerald-600/20 transition-all cursor-pointer disabled:opacity-50"
                    >
                      <Send size={15} />
                      <span>Emitir NFS-e</span>
                    </button>
                  </div>
                </div>
              </div>
        </div>
      </div>
      )}

      {/* BLOCO 2: TABELA DE NOTAS EMITIDAS / RASCUNHOS (estilo flutuante padrão Tarefas, oculta durante preenchimento) */}
      {!isEmitterFormOpen && (
        <div className="space-y-3 bg-transparent border-0 shadow-none">
          {/* Barra superior da relação de notas */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-1">
            <div className="flex items-center gap-2.5">
              <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                Notas Fiscais Emitidas &amp; Rascunhos
              </h2>
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums px-2 py-0.5 rounded-full bg-white/80 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-700/70 glass-control-pill">
                {filteredInvoices.length} de {invoices.length}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {totalActiveTableFilters > 0 && (
                <Tooltip content="Limpar todos os filtros ativos da tabela" position="top">
                  <button
                    type="button"
                    onClick={resetAllTableFilters}
                    className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg text-[11px] font-bold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-500/10 border border-rose-200/80 dark:border-rose-500/30 hover:bg-rose-100 dark:hover:bg-rose-500/20 transition-colors cursor-pointer"
                  >
                    <X size={12} />
                    <span>Limpar filtros ({totalActiveTableFilters})</span>
                  </button>
                </Tooltip>
              )}
              <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800/80 border border-slate-200/90 dark:border-slate-700 glass-chat-tab-bar">
                <Tooltip content="Visualizar em tabela" position="top">
                  <button
                    type="button"
                    aria-label="Visualizar em tabela"
                    onClick={() => handleChangeInvoiceViewMode('table')}
                    className={`w-7 h-7 rounded-md inline-flex items-center justify-center transition-all cursor-pointer ${
                      invoiceViewMode === 'table'
                        ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs glass-chat-tab-active'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    <Table2 size={14} />
                  </button>
                </Tooltip>
                <Tooltip content="Visualizar em cards" position="top">
                  <button
                    type="button"
                    aria-label="Visualizar em cards"
                    onClick={() => handleChangeInvoiceViewMode('cards')}
                    className={`w-7 h-7 rounded-md inline-flex items-center justify-center transition-all cursor-pointer ${
                      invoiceViewMode === 'cards'
                        ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs glass-chat-tab-active'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    <LayoutGrid size={14} />
                  </button>
                </Tooltip>
              </div>
              <div className="w-full sm:w-64">
                <Input
                  placeholder="Buscar tomador, CNPJ, nota..."
                  value={tableSearch}
                  onChange={(e) => setTableSearch(e.target.value)}
                  icon={<Search size={14} />}
                  className="!h-8 text-xs glass-chat-field"
                />
              </div>
            </div>
          </div>

          {loading ? (
            <div className="px-6 py-12 text-center text-xs text-slate-500 dark:text-slate-400 rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 glass-table-empty shadow-sm">
              Carregando notas fiscais...
            </div>
          ) : invoices.length === 0 ? (
            <div className="px-6 py-12 text-center text-xs text-slate-500 dark:text-slate-400 rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 glass-table-empty shadow-sm">
              Nenhuma NFS-e registrada ainda. Clique em <strong>Emitir Nova NFS-e</strong> no cabeçalho para começar.
            </div>
          ) : invoiceViewMode === 'cards' ? (
            <div className="space-y-3">
              {/* Filtro rápido por status (a tabela usa os filtros por coluna) */}
              <div className="flex items-center gap-1.5 overflow-x-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none] pb-0.5">
                {STATUS_FILTER_OPTIONS.map((opt) => {
                  const isActive = tableFilters.statuses.includes(opt.value);
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() =>
                        setTableFilters((prev) => ({
                          ...prev,
                          statuses: isActive
                            ? prev.statuses.filter((s) => s !== opt.value)
                            : [...prev.statuses, opt.value],
                        }))
                      }
                      className={`shrink-0 h-7 px-3 rounded-full border text-[11px] font-semibold transition-colors cursor-pointer ${
                        isActive
                          ? opt.activeClass
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              {filteredInvoices.length === 0 ? (
                <div className="px-6 py-12 text-center text-xs text-slate-500 dark:text-slate-400 rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 glass-table-empty shadow-sm space-y-2">
                  <p>Nenhuma NFS-e encontrada para os filtros selecionados.</p>
                  {totalActiveTableFilters > 0 && (
                    <button
                      type="button"
                      onClick={resetAllTableFilters}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-500/15 hover:bg-indigo-100 dark:hover:bg-indigo-500/25 transition-colors cursor-pointer"
                    >
                      Limpar todos os filtros
                    </button>
                  )}
                </div>
              ) : (
                <NfseInvoiceCardList
                  invoices={filteredInvoices}
                  patterns={patterns}
                  clients={clients}
                  transmittingInvoiceId={transmittingInvoiceId}
                  loadingDanfseId={loadingDanfseId}
                  onQuickTransmit={(item) => void handleQuickTransmitInvoice(item)}
                  onPreview={setPreviewInvoice}
                  onDownloadPdf={(item) => void handleOpenDanfsePdf(item)}
                  onDownloadXml={(path, label, fileName) => void handleOpenStoredFile(path, label, fileName)}
                  onEditDraft={(item) => populateFormFromInvoice(item, 'edit_draft')}
                  onClone={(item) => populateFormFromInvoice(item, 'clone')}
                  onDeleteDraft={setDeleteDraftTarget}
                  onCancelInvoice={setCancelTarget}
                  onShowIntermediary={(invoiceNumberLabel, party) =>
                    setIntermediaryPreview({ invoiceNumberLabel, party })
                  }
                />
              )}
            </div>
          ) : (
            <div className="overflow-auto [&::-webkit-scrollbar]:hidden [&::-webkit-scrollbar]:w-0 [&::-webkit-scrollbar]:h-0 [-ms-overflow-style:none] [scrollbar-width:none] max-h-[calc(100dvh-16.5rem)] md:max-h-[calc(100dvh-17.5rem)] min-h-[320px] pb-4">
              <table className="w-full text-left border-separate border-spacing-y-2">
                <thead className="bg-slate-50/95 dark:bg-slate-900/95 backdrop-blur-md glass-table-head text-slate-800 dark:text-slate-100 uppercase font-medium text-xs sticky top-0 z-[40] shadow-sm">
                  <tr>
                    {/* == NFS-e / DPS == */}
                    {(() => {
                      const numCount = [tableFilters.numberOrDps.trim(), tableFilters.environment].filter(Boolean).length;
                      const numActive = numCount > 0;
                      return (
                        <th className={`px-4 py-3.5 align-middle whitespace-nowrap rounded-tl-2xl border-t-[3px] border-l border-slate-300/90 dark:border-slate-800 border-t-slate-400 dark:border-t-slate-600 ${numActive ? 'relative z-50' : 'relative z-10'}`}>
                          <div className="flex items-center justify-between gap-2 h-6">
                            <span className="truncate text-[10px] font-black text-slate-700 dark:text-slate-200 uppercase tracking-[0.1em]">NFS-e / DPS</span>
                          <NfseTableColumnFilter label="NFS-e / DPS" isActive={numActive} activeCount={numCount} widthClass="w-64" widthPx={256}>
                            <div>
                              <label className="block text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-1">
                                Número NFS-e ou DPS
                              </label>
                              <input
                                type="text"
                                placeholder="Ex.: 12, 1/5, rascunho..."
                                className={NFSE_FILTER_INPUT_CLASS}
                                value={tableFilters.numberOrDps}
                                onChange={(e) => updateTableFilter('numberOrDps', e.target.value)}
                                autoFocus
                              />
                            </div>
                            <div>
                              <label className="block text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-1">
                                Ambiente
                              </label>
                              <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 glass-chat-tab-bar">
                                {(
                                  [
                                    { value: '', label: 'Todos' },
                                    { value: 'producao', label: 'PROD' },
                                    { value: 'homologacao', label: 'HOM' },
                                  ] as const
                                ).map((env) => (
                                  <button
                                    key={env.label}
                                    type="button"
                                    onClick={() => updateTableFilter('environment', env.value)}
                                    className={`text-[10px] font-bold py-1.5 rounded-md transition-all cursor-pointer ${
                                      tableFilters.environment === env.value
                                        ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm glass-chat-tab-active'
                                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                                    }`}
                                  >
                                    {env.label}
                                  </button>
                                ))}
                              </div>
                            </div>
                            {numActive && (
                              <button
                                type="button"
                                onClick={() => {
                                  updateTableFilter('numberOrDps', '');
                                  updateTableFilter('environment', '');
                                }}
                                className="w-full text-center text-[10px] font-semibold text-rose-500 dark:text-rose-400 hover:text-rose-700 pt-1 cursor-pointer"
                              >
                                Limpar filtros
                              </button>
                            )}
                          </NfseTableColumnFilter>
                        </div>
                      </th>
                    );
                  })()}

                  {/* == PRESTADOR == */}
                  {(() => {
                    const emitterCount = [tableFilters.emitterName.trim(), tableFilters.emitterCnpj.trim()].filter(Boolean).length;
                    const emitterActive = emitterCount > 0;
                    return (
                      <th className={`px-4 py-3.5 align-middle whitespace-nowrap border-t-[3px] border-slate-300/90 dark:border-slate-800 border-t-slate-400 dark:border-t-slate-600 ${emitterActive ? 'relative z-50' : 'relative z-10'}`}>
                        <div className="flex items-center justify-between gap-2 h-6">
                          <span className="truncate text-[10px] font-black text-slate-700 dark:text-slate-200 uppercase tracking-[0.1em]">Prestador</span>
                          <NfseTableColumnFilter label="Prestador" isActive={emitterActive} activeCount={emitterCount}>
                            <div>
                              <label className="block text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-1">
                                Razão Social / Nome
                              </label>
                              <input
                                type="text"
                                placeholder="Buscar prestador..."
                                className={NFSE_FILTER_INPUT_CLASS}
                                value={tableFilters.emitterName}
                                onChange={(e) => updateTableFilter('emitterName', e.target.value)}
                                autoFocus
                              />
                            </div>
                            <div>
                              <label className="block text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-1">
                                CNPJ do Prestador
                              </label>
                              <input
                                type="text"
                                placeholder="Digite o CNPJ..."
                                className={NFSE_FILTER_INPUT_CLASS}
                                value={tableFilters.emitterCnpj}
                                onChange={(e) => updateTableFilter('emitterCnpj', e.target.value)}
                              />
                            </div>
                            {uniqueEmitterNames.length > 1 && (
                              <div>
                                <label className="block text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-1">
                                  Seleção rápida
                                </label>
                                <div className="max-h-32 overflow-y-auto custom-scrollbar space-y-1">
                                  {uniqueEmitterNames.map((name) => {
                                    const selected = tableFilters.emitterName.toLowerCase() === name.toLowerCase();
                                    return (
                                      <button
                                        key={name}
                                        type="button"
                                        onClick={() => updateTableFilter('emitterName', selected ? '' : name)}
                                        className={`w-full text-left px-2.5 py-1.5 rounded-lg text-[11px] font-medium truncate transition-colors cursor-pointer ${
                                          selected
                                            ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 font-semibold'
                                            : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                                        }`}
                                      >
                                        {name}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            )}
                            {emitterActive && (
                              <button
                                type="button"
                                onClick={() => {
                                  updateTableFilter('emitterName', '');
                                  updateTableFilter('emitterCnpj', '');
                                }}
                                className="w-full text-center text-[10px] font-semibold text-rose-500 dark:text-rose-400 hover:text-rose-700 pt-1 cursor-pointer"
                              >
                                Limpar filtros
                              </button>
                            )}
                          </NfseTableColumnFilter>
                        </div>
                      </th>
                    );
                  })()}

                  {/* == TOMADOR == */}
                  {(() => {
                    const recCount = [tableFilters.recipientName.trim(), tableFilters.recipientDocument.trim()].filter(Boolean).length;
                    const recActive = recCount > 0;
                    return (
                      <th className={`px-4 py-3.5 align-middle whitespace-nowrap border-t-[3px] border-slate-300/90 dark:border-slate-800 border-t-slate-400 dark:border-t-slate-600 ${recActive ? 'relative z-50' : 'relative z-10'}`}>
                        <div className="flex items-center justify-between gap-2 h-6">
                          <span className="truncate text-[10px] font-black text-slate-700 dark:text-slate-200 uppercase tracking-[0.1em]">Tomador</span>
                          <NfseTableColumnFilter label="Tomador" isActive={recActive} activeCount={recCount}>
                            <div>
                              <label className="block text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-1">
                                Razão Social / Nome
                              </label>
                              <input
                                type="text"
                                placeholder="Buscar tomador..."
                                className={NFSE_FILTER_INPUT_CLASS}
                                value={tableFilters.recipientName}
                                onChange={(e) => updateTableFilter('recipientName', e.target.value)}
                                autoFocus
                              />
                            </div>
                            <div>
                              <label className="block text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-1">
                                CNPJ / CPF / NIF
                              </label>
                              <input
                                type="text"
                                placeholder="Digite o documento..."
                                className={NFSE_FILTER_INPUT_CLASS}
                                value={tableFilters.recipientDocument}
                                onChange={(e) => updateTableFilter('recipientDocument', e.target.value)}
                              />
                            </div>
                            {recActive && (
                              <button
                                type="button"
                                onClick={() => {
                                  updateTableFilter('recipientName', '');
                                  updateTableFilter('recipientDocument', '');
                                }}
                                className="w-full text-center text-[10px] font-semibold text-rose-500 dark:text-rose-400 hover:text-rose-700 pt-1 cursor-pointer"
                              >
                                Limpar filtros
                              </button>
                            )}
                          </NfseTableColumnFilter>
                        </div>
                      </th>
                    );
                  })()}

                  {/* == COMPETÊNCIA / EMISSÃO == */}
                  {(() => {
                    const hasComp = competenceRangeMode
                      ? Boolean(tableFilters.competenceFrom || tableFilters.competenceTo)
                      : Boolean(tableFilters.competence);
                    const hasIssue = Boolean(tableFilters.issueDateFrom || tableFilters.issueDateTo);
                    const periodCount = [hasComp, hasIssue].filter(Boolean).length;
                    const periodActive = periodCount > 0;
                    return (
                      <th className={`px-4 py-3.5 align-middle whitespace-nowrap border-t-[3px] border-slate-300/90 dark:border-slate-800 border-t-slate-400 dark:border-t-slate-600 ${periodActive ? 'relative z-50' : 'relative z-10'}`}>
                        <div className="flex items-center justify-between gap-2 h-6">
                          <span className="truncate text-[10px] font-black text-slate-700 dark:text-slate-200 uppercase tracking-[0.1em]">Competência</span>
                          <NfseTableColumnFilter
                            label="Competência / Emissão"
                            isActive={periodActive}
                            activeCount={periodCount}
                            widthClass="w-80"
                            widthPx={320}
                            bodyClassName="space-y-3.5"
                          >
                            <div>
                              <div className="flex items-center gap-1 mb-2 p-1 bg-slate-100 dark:bg-slate-800 glass-chat-tab-bar rounded-lg">
                                <button
                                  type="button"
                                  onClick={() => setCompetenceRangeMode(false)}
                                  className={`flex-1 text-[10px] font-bold py-1 rounded-md transition-all cursor-pointer ${
                                    !competenceRangeMode
                                      ? 'bg-white dark:bg-slate-900 glass-chat-tab-active text-slate-800 dark:text-slate-100 shadow-sm'
                                      : 'text-slate-400 dark:text-slate-500'
                                  }`}
                                >
                                  Mês único
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setCompetenceRangeMode(true)}
                                  className={`flex-1 text-[10px] font-bold py-1 rounded-md transition-all cursor-pointer ${
                                    competenceRangeMode
                                      ? 'bg-white dark:bg-slate-900 glass-chat-tab-active text-slate-800 dark:text-slate-100 shadow-sm'
                                      : 'text-slate-400 dark:text-slate-500'
                                  }`}
                                >
                                  Intervalo
                                </button>
                              </div>
                              {!competenceRangeMode ? (
                                <Input
                                  label="Competência"
                                  type="month"
                                  value={tableFilters.competence}
                                  onChange={(e) => updateTableFilter('competence', e.target.value)}
                                  className="!h-8 text-xs glass-chat-field"
                                />
                              ) : (
                                <div className="grid grid-cols-2 gap-2">
                                  <Input
                                    label="De"
                                    type="month"
                                    value={tableFilters.competenceFrom}
                                    onChange={(e) => updateTableFilter('competenceFrom', e.target.value)}
                                    className="!h-8 text-xs glass-chat-field"
                                  />
                                  <Input
                                    label="Até"
                                    type="month"
                                    value={tableFilters.competenceTo}
                                    onChange={(e) => updateTableFilter('competenceTo', e.target.value)}
                                    className="!h-8 text-xs glass-chat-field"
                                  />
                                </div>
                              )}
                            </div>

                            <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                              <span className="block text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-1.5">
                                Data de Emissão
                              </span>
                              <div className="grid grid-cols-2 gap-2">
                                <Input
                                  label="De"
                                  type="date"
                                  value={tableFilters.issueDateFrom}
                                  onChange={(e) => updateTableFilter('issueDateFrom', e.target.value)}
                                  className="!h-8 text-xs glass-chat-field"
                                />
                                <Input
                                  label="Até"
                                  type="date"
                                  value={tableFilters.issueDateTo}
                                  onChange={(e) => updateTableFilter('issueDateTo', e.target.value)}
                                  className="!h-8 text-xs glass-chat-field"
                                />
                              </div>
                            </div>

                            {periodActive && (
                              <button
                                type="button"
                                onClick={() => {
                                  updateTableFilter('competence', '');
                                  updateTableFilter('competenceFrom', '');
                                  updateTableFilter('competenceTo', '');
                                  updateTableFilter('issueDateFrom', '');
                                  updateTableFilter('issueDateTo', '');
                                }}
                                className="w-full text-center text-[10px] font-semibold text-rose-500 dark:text-rose-400 hover:text-rose-700 pt-1 cursor-pointer"
                              >
                                Limpar filtros
                              </button>
                            )}
                          </NfseTableColumnFilter>
                        </div>
                      </th>
                    );
                  })()}

                  {/* == BRUTO == */}
                  {(() => {
                    const grossCount = [tableFilters.grossMin !== null, tableFilters.grossMax !== null].filter(Boolean).length;
                    const grossActive = grossCount > 0;
                    return (
                      <th className={`px-4 py-3.5 align-middle whitespace-nowrap text-right border-t-[3px] border-slate-300/90 dark:border-slate-800 border-t-slate-400 dark:border-t-slate-600 ${grossActive ? 'relative z-50' : 'relative z-10'}`}>
                        <div className="flex items-center justify-end gap-2 h-6">
                          <span className="truncate text-[10px] font-black text-slate-700 dark:text-slate-200 uppercase tracking-[0.1em]">Bruto</span>
                          <NfseTableColumnFilter label="Valor Bruto" isActive={grossActive} activeCount={grossCount} widthClass="w-64" widthPx={256}>
                            <div className="grid grid-cols-2 gap-2 text-left">
                              <NfseNumericInput
                                label="Mínimo"
                                nullable
                                prefix="R$"
                                value={tableFilters.grossMin}
                                onChange={(val) => updateTableFilter('grossMin', val)}
                                placeholder="0,00"
                                className="!h-8 text-xs glass-chat-field"
                              />
                              <NfseNumericInput
                                label="Máximo"
                                nullable
                                prefix="R$"
                                value={tableFilters.grossMax}
                                onChange={(val) => updateTableFilter('grossMax', val)}
                                placeholder="0,00"
                                className="!h-8 text-xs glass-chat-field"
                              />
                            </div>
                            {grossActive && (
                              <button
                                type="button"
                                onClick={() => {
                                  updateTableFilter('grossMin', null);
                                  updateTableFilter('grossMax', null);
                                }}
                                className="w-full text-center text-[10px] font-semibold text-rose-500 dark:text-rose-400 hover:text-rose-700 pt-1 cursor-pointer"
                              >
                                Limpar filtro
                              </button>
                            )}
                          </NfseTableColumnFilter>
                        </div>
                      </th>
                    );
                  })()}

                  {/* == LÍQUIDO == */}
                  {(() => {
                    const netCount = [tableFilters.netMin !== null, tableFilters.netMax !== null].filter(Boolean).length;
                    const netActive = netCount > 0;
                    return (
                      <th className={`px-4 py-3.5 align-middle whitespace-nowrap text-right border-t-[3px] border-slate-300/90 dark:border-slate-800 border-t-slate-400 dark:border-t-slate-600 ${netActive ? 'relative z-50' : 'relative z-10'}`}>
                        <div className="flex items-center justify-end gap-2 h-6">
                          <span className="truncate text-[10px] font-black text-slate-700 dark:text-slate-200 uppercase tracking-[0.1em]">Líquido</span>
                          <NfseTableColumnFilter label="Valor Líquido" isActive={netActive} activeCount={netCount} widthClass="w-64" widthPx={256}>
                            <div className="grid grid-cols-2 gap-2 text-left">
                              <NfseNumericInput
                                label="Mínimo"
                                nullable
                                prefix="R$"
                                value={tableFilters.netMin}
                                onChange={(val) => updateTableFilter('netMin', val)}
                                placeholder="0,00"
                                className="!h-8 text-xs glass-chat-field"
                              />
                              <NfseNumericInput
                                label="Máximo"
                                nullable
                                prefix="R$"
                                value={tableFilters.netMax}
                                onChange={(val) => updateTableFilter('netMax', val)}
                                placeholder="0,00"
                                className="!h-8 text-xs glass-chat-field"
                              />
                            </div>
                            {netActive && (
                              <button
                                type="button"
                                onClick={() => {
                                  updateTableFilter('netMin', null);
                                  updateTableFilter('netMax', null);
                                }}
                                className="w-full text-center text-[10px] font-semibold text-rose-500 dark:text-rose-400 hover:text-rose-700 pt-1 cursor-pointer"
                              >
                                Limpar filtro
                              </button>
                            )}
                          </NfseTableColumnFilter>
                        </div>
                      </th>
                    );
                  })()}

                  {/* == STATUS == */}
                  {(() => {
                    const statCount = tableFilters.statuses.length;
                    const statActive = statCount > 0;
                    return (
                      <th className={`px-4 py-3.5 align-middle whitespace-nowrap border-t-[3px] border-slate-300/90 dark:border-slate-800 border-t-slate-400 dark:border-t-slate-600 ${statActive ? 'relative z-50' : 'relative z-10'}`}>
                        <div className="flex items-center justify-between gap-2 h-6">
                          <span className="truncate text-[10px] font-black text-slate-700 dark:text-slate-200 uppercase tracking-[0.1em]">Status</span>
                          <NfseTableColumnFilter label="Status" isActive={statActive} activeCount={statCount} widthClass="w-60" widthPx={240}>
                            <div className="space-y-1.5">
                              {STATUS_FILTER_OPTIONS.map((opt) => {
                                const isSelected = tableFilters.statuses.includes(opt.value);
                                return (
                                  <button
                                    key={opt.value}
                                    type="button"
                                    onClick={() => toggleTableStatusFilter(opt.value)}
                                    className={`w-full flex items-center justify-between px-3 py-2 rounded-lg border transition-all text-[11px] font-semibold cursor-pointer ${
                                      isSelected
                                        ? opt.activeClass
                                        : 'bg-slate-50 dark:bg-slate-800/50 glass-control-pill border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                                    }`}
                                  >
                                    <span>{opt.label}</span>
                                    <span
                                      className={`w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-black transition-all ${
                                        isSelected
                                          ? 'bg-current text-white opacity-85'
                                          : 'bg-slate-200 dark:bg-slate-700'
                                      }`}
                                    >
                                      {isSelected ? '✓' : ''}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                            {statActive && (
                              <button
                                type="button"
                                onClick={() => updateTableFilter('statuses', [])}
                                className="w-full text-center text-[10px] font-semibold text-rose-500 dark:text-rose-400 hover:text-rose-700 pt-1 cursor-pointer"
                              >
                                Limpar filtro
                              </button>
                            )}
                          </NfseTableColumnFilter>
                        </div>
                      </th>
                    );
                  })()}

                  <th className="px-4 py-3.5 text-right whitespace-nowrap rounded-tr-2xl border-t-[3px] border-r border-slate-300/90 dark:border-slate-800 border-t-slate-400 dark:border-t-slate-600">
                    <span className="text-[10px] font-black text-slate-700 dark:text-slate-200 uppercase tracking-[0.1em]">Ações</span>
                  </th>
                </tr>
              </thead>
              <tbody className="text-xs">
                {filteredInvoices.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-6 py-12 text-center text-xs text-slate-500 dark:text-slate-400 rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 glass-table-empty shadow-sm">
                      <div className="space-y-2">
                        <p>Nenhuma NFS-e encontrada para os filtros selecionados.</p>
                        {totalActiveTableFilters > 0 && (
                          <button
                            type="button"
                            onClick={resetAllTableFilters}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-500/15 hover:bg-indigo-100 dark:hover:bg-indigo-500/25 transition-colors cursor-pointer"
                          >
                            Limpar todos os filtros
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredInvoices.map((inv) => {
                  const statusCfg = NFSE_STATUS_BADGE_MAP[inv.status] || NFSE_STATUS_BADGE_MAP.rascunho;
                  const {
                    emitterCityUf,
                    recipientCityUf,
                    formattedNfseNum,
                    intermediary: rowIntermediary,
                  } = resolveNfseInvoiceRowInfo(inv, patterns, clients);

                  return (
                    <tr
                      key={inv.id}
                      className="group relative bg-white dark:bg-slate-900 hover:bg-slate-50/90 dark:hover:bg-slate-800/80 glass-table-row transition-all shadow-[0_1px_3px_rgba(0,0,0,0.02)] dark:shadow-none hover:shadow-sm"
                    >
                      <td className="px-4 py-3.5 whitespace-nowrap rounded-l-xl border-y border-l border-slate-200/80 dark:border-slate-800/80 group-hover:border-slate-300 dark:group-hover:border-slate-700/80 transition-colors">
                        <div>
                          {formattedNfseNum ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50/90 dark:bg-indigo-500/15 border border-indigo-200/80 dark:border-indigo-500/30 text-indigo-700 dark:text-indigo-300 font-mono text-xs font-bold tracking-wider tabular-nums">
                              <span className="text-[10px] font-semibold opacity-60">Nº</span>
                              {formattedNfseNum}
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-[11px] font-semibold">
                              Rascunho
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] font-mono text-slate-400 mt-1">
                          DPS {inv.dps_series}/{inv.dps_number ?? '-'} • {inv.environment === 'producao' ? 'PROD' : 'HOM'}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 max-w-[220px] border-y border-slate-200/80 dark:border-slate-800/80 group-hover:border-slate-300 dark:group-hover:border-slate-700/80 transition-colors">
                        <div className="font-semibold text-slate-800 dark:text-slate-100 truncate">{inv.emitter_name}</div>
                        <div className="text-[11px] font-mono text-slate-400">{formatCpfCnpjDisplay(inv.emitter_cnpj)}</div>
                        {emitterCityUf && (
                          <div className="text-[10px] text-slate-500 dark:text-slate-400 flex items-center gap-1 mt-0.5 truncate">
                            <MapPin size={10} className="shrink-0 text-slate-400 dark:text-slate-500" />
                            <span className="truncate">{emitterCityUf}</span>
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 max-w-[220px] border-y border-slate-200/80 dark:border-slate-800/80 group-hover:border-slate-300 dark:group-hover:border-slate-700/80 transition-colors">
                        <div className="font-semibold text-slate-800 dark:text-slate-100 truncate">{inv.recipient_name}</div>
                        <div className="text-[11px] font-mono text-slate-400">{formatCpfCnpjDisplay(inv.recipient_document)}</div>
                        {recipientCityUf && (
                          <div className="text-[10px] text-slate-500 dark:text-slate-400 flex items-center gap-1 mt-0.5 truncate">
                            <MapPin size={10} className="shrink-0 text-slate-400 dark:text-slate-500" />
                            <span className="truncate">{recipientCityUf}</span>
                          </div>
                        )}
                        {rowIntermediary && (
                          <div className="mt-1">
                            <Tooltip
                              content={`Intermediário: ${rowIntermediary.legal_name} — clique para ver os detalhes`}
                              position="top"
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  setIntermediaryPreview({
                                    invoiceNumberLabel: formattedNfseNum
                                      ? `NFS-e nº ${formattedNfseNum}`
                                      : `DPS ${inv.dps_series}/${inv.dps_number ?? '-'}`,
                                    party: rowIntermediary,
                                  })
                                }
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-violet-50 dark:bg-violet-500/15 border border-violet-200/80 dark:border-violet-500/30 text-violet-700 dark:text-violet-300 text-[10px] font-semibold hover:bg-violet-100 dark:hover:bg-violet-500/25 transition-colors cursor-pointer"
                              >
                                <Users size={10} className="shrink-0" />
                                <span>Intermediário</span>
                              </button>
                            </Tooltip>
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap text-slate-600 dark:text-slate-300 border-y border-slate-200/80 dark:border-slate-800/80 group-hover:border-slate-300 dark:group-hover:border-slate-700/80 transition-colors">
                        <div>{inv.competence}</div>
                        <div className="text-[10px] text-slate-400">
                          Emissão: {inv.issue_date ? inv.issue_date.split('-').reverse().join('/') : '-'}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap text-right font-semibold text-slate-800 dark:text-slate-100 border-y border-slate-200/80 dark:border-slate-800/80 group-hover:border-slate-300 dark:group-hover:border-slate-700/80 transition-colors">
                        {formatCurrencyBRL(inv.gross_amount)}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap text-right font-bold text-emerald-600 dark:text-emerald-400 border-y border-slate-200/80 dark:border-slate-800/80 group-hover:border-slate-300 dark:group-hover:border-slate-700/80 transition-colors">
                        {formatCurrencyBRL(inv.net_amount)}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap border-y border-slate-200/80 dark:border-slate-800/80 group-hover:border-slate-300 dark:group-hover:border-slate-700/80 transition-colors">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${statusCfg.className}`}>
                          {inv.status === 'rejeitada' && <AlertTriangle size={11} />}
                          {statusCfg.label}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap text-right rounded-r-xl border-y border-r border-slate-200/80 dark:border-slate-800/80 group-hover:border-slate-300 dark:group-hover:border-slate-700/80 transition-colors">
                        <NfseInvoiceActionMenu
                          invoice={inv}
                          isTransmitting={transmittingInvoiceId === inv.id}
                          isAnyTransmitting={Boolean(transmittingInvoiceId)}
                          isLoadingPdf={loadingDanfseId === inv.id}
                          onQuickTransmit={(item) => void handleQuickTransmitInvoice(item)}
                          onPreview={setPreviewInvoice}
                          onDownloadPdf={(item) => void handleOpenDanfsePdf(item)}
                          onDownloadXml={(path, label, fileName) => void handleOpenStoredFile(path, label, fileName)}
                          onEditDraft={(item) => populateFormFromInvoice(item, 'edit_draft')}
                          onClone={(item) => populateFormFromInvoice(item, 'clone')}
                          onDeleteDraft={setDeleteDraftTarget}
                          onCancelInvoice={setCancelTarget}
                        />
                      </td>
                    </tr>
                  );
                })
                )}
              </tbody>
            </table>
          </div>
          )}
        </div>
      )}

      {/* MODAL DE SELEÇÃO DE PRESTADOR (PROTEÇÃO ANTI-TROCA ANTES DE ABRIR O FORMULÁRIO) */}
      <Modal
        isOpen={isSelectEmitterModalOpen}
        onClose={() => setIsSelectEmitterModalOpen(false)}
        size="md"
        backdropClassName="bg-slate-950/15 dark:bg-slate-950/35 backdrop-blur-sm"
        footerClassName="glass-card-inset"
        title={
          <div className="flex items-center gap-3">
            <div className="p-2 bg-slate-50 dark:bg-slate-800/50 glass-control-pill border border-slate-100 dark:border-slate-700/50 rounded-lg flex-shrink-0 shadow-sm">
              <Building2 size={18} className="text-slate-500 dark:text-slate-400" />
            </div>
            <div className="flex flex-col">
              <h1 className="text-xs sm:text-sm font-black text-slate-500 dark:text-slate-400 tracking-[0.3em] uppercase leading-none">
                Emitir Nova NFS-e
              </h1>
              <div className="h-0.5 w-6 bg-indigo-500/30 dark:bg-indigo-400/20 mt-1.5 rounded-full" />
              <span className="text-[11px] text-slate-400 dark:text-slate-400 font-medium mt-1 tracking-tight">
                Selecione e confira o Prestador (Emitente) antes de iniciar
              </span>
            </div>
          </div>
        }
        footer={
          <div className="flex justify-end gap-2.5 w-full">
            <Button
              variant="ghost"
              onClick={() => setIsSelectEmitterModalOpen(false)}
              className="glass-control-pill"
            >
              Cancelar
            </Button>
            <Button
              disabled={!selectedPattern}
              onClick={handleStartEmission}
              icon={<Send size={14} />}
            >
              Iniciar Emissão
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <SearchableSelect
            label="Prestador (Emitente) *"
            placeholder="Busque por razão social ou CNPJ..."
            value={selectedPatternId}
            onChange={(val) => setSelectedPatternId(val)}
            triggerClassName="glass-chat-field"
            options={patterns.map((p) => ({
              value: p.id,
              label: `${p.emitter_company_name} (${formatCpfCnpjDisplay(p.emitter_cnpj)})`,
            }))}
          />

          {selectedPattern ? (
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/80 glass-card-inset space-y-2.5 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 block">
                    Emitente selecionado
                  </span>
                  <p className="font-bold text-sm text-slate-900 dark:text-white truncate mt-0.5">
                    {selectedPattern.emitter_company_name}
                  </p>
                  <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    {formatCpfCnpjDisplay(selectedPattern.emitter_cnpj)}
                    {(selectedPattern.emitter_city || selectedClient?.city) && (
                      <>
                        {' • '}
                        {selectedPattern.emitter_city || selectedClient?.city}
                        {(selectedPattern.emitter_state || selectedClient?.state)
                          ? ` / ${selectedPattern.emitter_state || selectedClient?.state}`
                          : ''}
                      </>
                    )}
                  </p>
                </div>
                <span
                  className={`shrink-0 px-2.5 py-0.5 rounded-full font-bold uppercase text-[10px] border ${
                    selectedPattern.environment === 'producao'
                      ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
                      : 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30'
                  }`}
                >
                  {selectedPattern.environment === 'producao' ? 'Produção' : 'Homologação'}
                </span>
              </div>

              <div className="pt-2 border-t border-slate-200/80 dark:border-slate-700/70 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                <span>
                  Próxima DPS:{' '}
                  <strong className="font-mono text-slate-900 dark:text-white">
                    {selectedPattern.dps_series}/{selectedPattern.dps_next_number}
                  </strong>
                </span>
                <span>
                  Serviços:{' '}
                  <strong className="text-slate-900 dark:text-white">{selectedPattern.services.length}</strong>
                </span>
                <span>
                  Tomadores:{' '}
                  <strong className="text-slate-900 dark:text-white">{selectedPattern.recipients.length}</strong>
                </span>
                {(selectedClient?.tax_regime || selectedPattern.emitter_tax_regime) && (
                  <span className="px-2 py-0.2 rounded-full text-[10px] font-semibold bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-500/30">
                    {TAX_REGIME_LABELS[(selectedClient?.tax_regime || selectedPattern.emitter_tax_regime) as keyof typeof TAX_REGIME_LABELS] ||
                      selectedClient?.tax_regime ||
                      selectedPattern.emitter_tax_regime}
                  </span>
                )}
              </div>

              {selectedPatternMonthlyQuota && (
                <div className="pt-2 border-t border-slate-200/80 dark:border-slate-700/70 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-semibold text-slate-600 dark:text-slate-300">
                      Franquia mensal ({selectedPatternMonthlyQuota.targetComp.split('-').reverse().join('/')})
                    </span>
                    <span
                      className={`font-bold tabular-nums ${
                        selectedPatternMonthlyQuota.used >= selectedPatternMonthlyQuota.contracted
                          ? 'text-rose-600 dark:text-rose-400'
                          : selectedPatternMonthlyQuota.percent >= 80
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {selectedPatternMonthlyQuota.used} / {selectedPatternMonthlyQuota.contracted} notas
                      {selectedPatternMonthlyQuota.exceeded > 0 && ` (+${selectedPatternMonthlyQuota.exceeded} excedente)`}
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        selectedPatternMonthlyQuota.used >= selectedPatternMonthlyQuota.contracted
                          ? 'bg-rose-500'
                          : selectedPatternMonthlyQuota.percent >= 80
                            ? 'bg-amber-500'
                            : 'bg-emerald-500'
                      }`}
                      style={{ width: `${Math.min(100, selectedPatternMonthlyQuota.percent)}%` }}
                    />
                  </div>
                  <p className="text-[10px] text-slate-400 dark:text-slate-500">
                    Contabiliza Autorizadas ({selectedPatternMonthlyQuota.authorizedCount}) + Canceladas ({selectedPatternMonthlyQuota.cancelledCount}).
                  </p>
                </div>
              )}
            </div>
          ) : (
            <div className="p-3 rounded-xl bg-slate-50/70 dark:bg-slate-800/30 border border-dashed border-slate-200 dark:border-slate-700 text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-2">
              <Lock size={14} className="text-slate-400 shrink-0" />
              <span>
                Após confirmar, o Prestador ficará travado durante todo o preenchimento para evitar emissão pela empresa errada.
              </span>
            </div>
          )}
        </div>
      </Modal>

      {/* MODAL DE CONFERÊNCIA ANTI-TROCA ANTES DA EMISSÃO */}
      <Modal
        isOpen={isConfirmModalOpen}
        onClose={() => setIsConfirmModalOpen(false)}
        size="lg"
        backdropClassName="bg-slate-950/15 dark:bg-slate-950/35 backdrop-blur-sm"
        footerClassName="glass-card-inset"
        title={
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 glass-control-pill">
              <CheckCircle2 size={18} />
            </div>
            <span>Conferência antes da Emissão</span>
          </div>
        }
        footer={
          <div className="flex justify-end gap-2.5 w-full">
            <Button variant="ghost" onClick={() => setIsConfirmModalOpen(false)} disabled={isSubmitting} className="glass-control-pill">
              Revisar Dados
            </Button>
            <Button onClick={() => handlePersistInvoice('autorizada')} loading={isSubmitting} icon={<Send size={15} />}>
              Confirmar Registro / Emissão
            </Button>
          </div>
        }
      >
        {selectedPattern && (
          <div className="space-y-4 text-xs">
            <div
              className={`p-3 rounded-xl border flex items-center gap-2.5 ${
                selectedPattern.environment === 'producao'
                  ? 'bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-200'
                  : 'bg-amber-50 dark:bg-amber-500/10 border-amber-200 dark:border-amber-500/30 text-amber-800 dark:text-amber-200'
              }`}
            >
              <AlertTriangle size={16} className="shrink-0" />
              <span>
                Ambiente configurado: <strong>{selectedPattern.environment === 'producao' ? 'PRODUÇÃO' : 'HOMOLOGAÇÃO'}</strong> • Nesta etapa inicial a nota é gravada no sistema; a transmissão real Sefin/Focus entra na etapa de integração fiscal.
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 glass-card-inset space-y-1">
                <span className="text-[10px] font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                  Prestador (Emitente Travado)
                </span>
                <p className="font-bold text-slate-900 dark:text-white">{selectedPattern.emitter_company_name}</p>
                <p className="font-mono text-slate-600 dark:text-slate-300">{formatCpfCnpjDisplay(selectedPattern.emitter_cnpj)}</p>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 glass-card-inset space-y-1">
                <span className="text-[10px] font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                  Tomador (Destinatário)
                </span>
                <p className="font-bold text-slate-900 dark:text-white">{activeRecipientData.name}</p>
                <p className="font-mono text-slate-600 dark:text-slate-300">{formatCpfCnpjDisplay(activeRecipientData.document)}</p>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 glass-card-inset grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <span className="text-slate-400 block">Série / DPS</span>
                <strong className="text-slate-900 dark:text-white font-mono">
                  {selectedPattern.dps_series} / #{selectedPattern.dps_next_number}
                </strong>
              </div>
              <div>
                <span className="text-slate-400 block">Competência (dCompet)</span>
                <strong className="text-slate-900 dark:text-white font-mono">
                  {dpsCompetenceDate.split('-').reverse().join('/')}
                </strong>
              </div>
              <div>
                <span className="text-slate-400 block">Local Prestação</span>
                <strong className="text-slate-900 dark:text-white truncate block">
                  {overrideSupplyCity || selectedPattern.emitter_city || '-'}
                  {overrideSupplyState || selectedPattern.emitter_state ? `/${overrideSupplyState || selectedPattern.emitter_state}` : ''}
                </strong>
              </div>
              <div>
                <span className="text-slate-400 block">Código Serviço</span>
                <strong className="text-slate-900 dark:text-white font-mono">
                  {selectedService?.national_code || '-'}
                </strong>
              </div>
            </div>

            {isExportOperation && (
              <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-200 font-semibold">
                  <Globe size={14} />
                  <span>Exportação • Moeda: {overrideExportCurrency || 'Não informada'}</span>
                </div>
                <strong className="font-mono text-emerald-700 dark:text-emerald-300">
                  Valor Estrangeiro:{' '}
                  {overrideExportForeignAmount !== null
                    ? overrideExportForeignAmount.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                    : '-'}
                </strong>
              </div>
            )}

            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 glass-card-inset grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div>
                <span className="text-slate-400 block">Valor Bruto</span>
                <strong className="text-slate-900 dark:text-white tabular-nums">{formatCurrencyBRL(Number(grossAmount) || 0)}</strong>
              </div>
              <div>
                <span className="text-slate-400 block">ISSQN</span>
                <strong className="text-slate-900 dark:text-white tabular-nums">{formatCurrencyBRL(taxSummary.issAmount)}</strong>
              </div>
              <div>
                <span className="text-slate-400 block">Ret. Federais</span>
                <strong className="text-rose-600 dark:text-rose-400 tabular-nums">{formatCurrencyBRL(taxSummary.totalFederalRetained)}</strong>
              </div>
              <div>
                <span className="text-slate-400 block">
                  IBS / CBS ({taxSummary.ibsCbsAddedToTotal ? '+ Total' : 'DAS'})
                </span>
                <strong className="text-purple-600 dark:text-purple-400 tabular-nums">{formatCurrencyBRL(taxSummary.ibsCbsTotalAmount)}</strong>
              </div>
              <div>
                <span className="text-slate-400 block">Valor Líquido</span>
                <strong className="text-emerald-600 dark:text-emerald-400 tabular-nums">{formatCurrencyBRL(taxSummary.netAmountWithIbsCbs)}</strong>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 glass-chat-item space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Discriminação dos Serviços</span>
              <p className="text-slate-700 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">{serviceDescription}</p>
            </div>
          </div>
        )}
      </Modal>

      {/* MODAL DE ESPELHO / DETALHES DA NOTA */}
      <Modal
        isOpen={Boolean(previewInvoice)}
        onClose={() => setPreviewInvoice(null)}
        size="lg"
        backdropClassName="bg-slate-950/15 dark:bg-slate-950/35 backdrop-blur-sm"
        footerClassName="glass-card-inset"
        title={
          <div className="flex items-center gap-3">
            <div className="p-2 bg-slate-50 dark:bg-slate-800/50 glass-control-pill border border-slate-100 dark:border-slate-700/50 rounded-lg flex-shrink-0 shadow-sm">
              <FileText size={18} className="text-slate-500 dark:text-slate-400" />
            </div>
            <div className="flex flex-col">
              <h1 className="text-xs sm:text-sm font-black text-slate-500 dark:text-slate-400 tracking-[0.3em] uppercase leading-none">
                Espelho da NFS-e
              </h1>
              <div className="h-0.5 w-6 bg-indigo-500/30 dark:bg-indigo-400/20 mt-1.5 rounded-full" />
              <span className="text-[11px] text-slate-400 dark:text-slate-400 font-medium mt-1 tracking-tight">
                {previewInvoice
                  ? previewInvoice.nfse_number
                    ? `NFS-e nº ${/^\d+$/.test(String(previewInvoice.nfse_number).trim()) ? String(previewInvoice.nfse_number).trim().padStart(6, '0') : previewInvoice.nfse_number} • Competência ${previewInvoice.competence}`
                    : `Rascunho • DPS ${previewInvoice.dps_series}/${previewInvoice.dps_number ?? '-'} • Competência ${previewInvoice.competence}`
                  : 'Conferência completa de dados fiscais, tributos e retorno da Sefin Nacional.'}
              </span>
            </div>
          </div>
        }
        footer={
          <div className="flex justify-end w-full">
            <div className="flex flex-wrap items-center justify-end gap-2 w-full">
              {previewInvoice && (previewInvoice.xml_nfse_path || previewInvoice.xml_dps_path) && (
                <Button
                  variant="secondary"
                  icon={<FileCode size={14} />}
                  onClick={() =>
                    handleOpenStoredFile(
                      (previewInvoice.xml_nfse_path || previewInvoice.xml_dps_path)!,
                      previewInvoice.xml_nfse_path ? 'XML NFS-e' : 'XML DPS',
                      buildNfseDownloadFileName({
                        prefix: previewInvoice.xml_nfse_path ? 'NFSe' : 'DPS',
                        invoiceNumber: previewInvoice.nfse_number || previewInvoice.dps_number || 'rascunho',
                        recipientName: previewInvoice.recipient_name,
                        extension: 'xml',
                      })
                    )
                  }
                >
                  {previewInvoice.xml_nfse_path ? 'Baixar XML NFS-e' : 'Baixar XML DPS'}
                </Button>
              )}
              {previewInvoice && (
                (previewInvoice.danfse_pdf_path || previewInvoice.access_key) ? (
                  <Button
                    variant="primary"
                    loading={loadingDanfseId === previewInvoice.id}
                    icon={<FileDown size={14} />}
                    onClick={() => handleOpenDanfsePdf(previewInvoice)}
                  >
                    Baixar DANFSe (PDF)
                  </Button>
                ) : (
                  <Button
                    variant="secondary"
                    loading={loadingDanfseId === previewInvoice.id}
                    icon={<FileDown size={14} />}
                    onClick={() => handleOpenDanfsePdf(previewInvoice)}
                    className="!bg-amber-50 dark:!bg-amber-500/15 !text-amber-700 dark:!text-amber-300 !border-amber-200 dark:!border-amber-500/35 hover:!bg-amber-100 dark:hover:!bg-amber-500/25"
                  >
                    Baixar Rascunho (PDF)
                  </Button>
                )
              )}
              <Button variant="secondary" onClick={() => setPreviewInvoice(null)}>
                Fechar
              </Button>
            </div>
          </div>
        }
      >
        {previewInvoice && (() => {
          const previewPattern = patterns.find((p) => p.id === previewInvoice.pattern_id);
          const previewIbsSnap = previewInvoice.payload_snapshot?.ibs_cbs;
          const previewIbsCbsTotal =
            Number(previewInvoice.ibs_cbs_total_amount ?? previewIbsSnap?.total_amount ?? 0) || 0;
          const previewIbsCbsAdded =
            typeof previewIbsSnap?.added_to_total === 'boolean'
              ? previewIbsSnap.added_to_total
              : shouldAddIbsCbsToInvoiceTotal({
                  simplesOptant: previewPattern?.simples_optant,
                  simplesApurationRegime: previewPattern?.simples_apuration_regime,
                });
          const previewServiceNet =
            previewInvoice.payload_snapshot?.net_amount_before_ibs_cbs !== undefined &&
            previewInvoice.payload_snapshot?.net_amount_before_ibs_cbs !== null
              ? Number(previewInvoice.payload_snapshot.net_amount_before_ibs_cbs)
              : Number(previewInvoice.net_amount) || 0;
          const previewFinalNet = previewIbsCbsAdded
            ? Math.round((previewServiceNet + previewIbsCbsTotal) * 100) / 100
            : previewServiceNet;
          const previewDest = previewInvoice.payload_snapshot?.ibs_cbs_dest;
          const previewInterm = previewInvoice.payload_snapshot?.intermediary;

          return (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 glass-card-inset">
                <span className="text-[10px] font-bold uppercase text-slate-400 block">Prestador</span>
                <p className="font-bold text-slate-900 dark:text-white mt-0.5">{previewInvoice.emitter_name}</p>
                <p className="font-mono text-slate-500 dark:text-slate-300">{formatCpfCnpjDisplay(previewInvoice.emitter_cnpj)}</p>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 glass-card-inset">
                <span className="text-[10px] font-bold uppercase text-slate-400 block">Tomador</span>
                <p className="font-bold text-slate-900 dark:text-white mt-0.5">{previewInvoice.recipient_name}</p>
                <p className="font-mono text-slate-500 dark:text-slate-300">{formatCpfCnpjDisplay(previewInvoice.recipient_document)}</p>
              </div>
            </div>

            {(previewDest?.legal_name || previewInterm?.legal_name) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {previewDest?.legal_name && (
                  <div className="p-3 rounded-xl bg-purple-50/60 dark:bg-purple-500/10 border border-purple-200/80 dark:border-purple-500/30 glass-card-inset">
                    <span className="text-[10px] font-bold uppercase text-purple-600 dark:text-purple-400 block">
                      Destinatário IBS/CBS
                    </span>
                    <p className="font-bold text-slate-900 dark:text-white mt-0.5">{previewDest.legal_name}</p>
                    <p className="font-mono text-slate-500 dark:text-slate-300">
                      {previewDest.location_scope === 'exterior'
                        ? previewDest.nif
                          ? `NIF ${previewDest.nif}`
                          : `Exterior (${previewDest.foreign_country || previewDest.foreign_country_code || 'Sem NIF'})`
                        : formatCpfCnpjDisplay(previewDest.document_number)}
                    </p>
                  </div>
                )}
                {previewInterm?.legal_name && (
                  <div className="p-3 rounded-xl bg-indigo-50/60 dark:bg-indigo-500/10 border border-indigo-200/80 dark:border-indigo-500/30 glass-card-inset">
                    <span className="text-[10px] font-bold uppercase text-indigo-600 dark:text-indigo-400 block">
                      Intermediário do Serviço
                    </span>
                    <p className="font-bold text-slate-900 dark:text-white mt-0.5">{previewInterm.legal_name}</p>
                    <p className="font-mono text-slate-500 dark:text-slate-300">
                      {previewInterm.location_scope === 'exterior'
                        ? previewInterm.nif
                          ? `NIF ${previewInterm.nif}`
                          : `Exterior (${previewInterm.foreign_country || previewInterm.foreign_country_code || 'Sem NIF'})`
                        : formatCpfCnpjDisplay(previewInterm.document_number)}
                    </p>
                  </div>
                )}
              </div>
            )}

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 glass-card-inset grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div>
                <span className="text-slate-400 block">Bruto</span>
                <strong className="tabular-nums text-slate-900 dark:text-white">{formatCurrencyBRL(previewInvoice.gross_amount)}</strong>
              </div>
              <div>
                <span className="text-slate-400 block">ISSQN ({previewInvoice.iss_rate}%)</span>
                <strong className="tabular-nums text-slate-900 dark:text-white">{formatCurrencyBRL(previewInvoice.iss_amount)}</strong>
              </div>
              <div>
                <span className="text-slate-400 block">IRRF / INSS / CSRF</span>
                <strong className="tabular-nums text-rose-600 dark:text-rose-400">
                  {formatCurrencyBRL(previewInvoice.irrf_amount + previewInvoice.inss_amount + previewInvoice.csrf_amount)}
                </strong>
              </div>
              <div>
                <Tooltip
                  content={
                    previewIbsCbsAdded
                      ? 'Regime Normal / Simples Híbrido: IBS e CBS incidem por fora e somam no total líquido.'
                      : 'Simples Nacional Tradicional (DAS) / MEI: IBS e CBS não somam no total da nota.'
                  }
                  position="top"
                >
                  <span className="text-slate-400 inline-flex items-center gap-1 cursor-help">
                    <span>IBS / CBS</span>
                    <span
                      className={`text-[9px] font-bold px-1 py-0.2 rounded ${
                        previewIbsCbsAdded
                          ? 'bg-purple-100 dark:bg-purple-500/20 text-purple-700 dark:text-purple-300'
                          : 'bg-slate-200/80 dark:bg-slate-700/80 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {previewIbsCbsAdded ? '+ Total' : 'DAS'}
                    </span>
                  </span>
                </Tooltip>
                <strong className="block tabular-nums text-purple-600 dark:text-purple-400">
                  {formatCurrencyBRL(previewIbsCbsTotal)}
                </strong>
              </div>
              <div>
                <Tooltip
                  content={
                    previewIbsCbsAdded && previewIbsCbsTotal > 0
                      ? `Serviço líquido (${formatCurrencyBRL(previewServiceNet)}) + IBS/CBS (${formatCurrencyBRL(previewIbsCbsTotal)})`
                      : 'Valor líquido final da NFS-e'
                  }
                  position="top"
                >
                  <span className="text-slate-400 inline-flex items-center gap-1 cursor-help">
                    <span>Líquido</span>
                    {previewIbsCbsAdded && previewIbsCbsTotal > 0 && (
                      <span className="text-[9px] font-bold text-emerald-700 dark:text-emerald-300">c/ IBS/CBS</span>
                    )}
                  </span>
                </Tooltip>
                <strong className="block tabular-nums text-emerald-600 dark:text-emerald-400">
                  {formatCurrencyBRL(previewFinalNet)}
                </strong>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 glass-chat-item">
              <span className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Descrição</span>
              <p className="whitespace-pre-wrap text-slate-700 dark:text-slate-200">{previewInvoice.service_description}</p>
            </div>

            {(previewInvoice.error_message || previewInvoice.sefin_response_raw?.erros) && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 font-bold">
                    <AlertTriangle size={14} />
                    <span>Retorno / Rejeição da Sefin Nacional</span>
                  </div>
                  <Tooltip content="Copiar texto da rejeição" position="top">
                    <button
                      type="button"
                      onClick={() => {
                        const rawErrors = previewInvoice.sefin_response_raw?.erros;
                        const textToCopy =
                          Array.isArray(rawErrors) && rawErrors.length > 0
                            ? rawErrors
                                .map((errItem: any) => {
                                  const code = errItem.Codigo || errItem.codigo || 'ERR';
                                  const desc = errItem.Descricao || errItem.descricao || '';
                                  const comp = errItem.Complemento || errItem.complemento || '';
                                  return comp ? `${code}: ${desc} (${comp})` : `${code}: ${desc}`;
                                })
                                .join('\n')
                            : String(previewInvoice.error_message || '');
                        if (textToCopy) {
                          navigator.clipboard?.writeText(textToCopy);
                          addToast('success', 'Rejeição copiada', 'Texto copiado para a área de transferência.');
                        }
                      }}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/80 dark:bg-rose-500/20 border border-rose-200/80 dark:border-rose-500/35 text-[10px] font-semibold text-rose-700 dark:text-rose-200 hover:bg-rose-100 dark:hover:bg-rose-500/30 transition-colors cursor-pointer shrink-0"
                    >
                      <Copy size={11} />
                      Copiar
                    </button>
                  </Tooltip>
                </div>
                {Array.isArray(previewInvoice.sefin_response_raw?.erros) && previewInvoice.sefin_response_raw.erros.length > 0 ? (
                  <ul className="space-y-1 list-disc list-inside">
                    {previewInvoice.sefin_response_raw.erros.map((errItem: any, idx: number) => (
                      <li key={idx}>
                        <strong>{errItem.Codigo || errItem.codigo || 'ERR'}:</strong>{' '}
                        {errItem.Descricao || errItem.descricao}
                        {(errItem.Complemento || errItem.complemento) && (
                          <span className="block text-[11px] opacity-90 pl-4 mt-0.5 font-mono break-words">
                            {errItem.Complemento || errItem.complemento}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="break-words">{previewInvoice.error_message}</p>
                )}
              </div>
            )}

            {previewInvoice.cancellation_reason && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300">
                <strong>Motivo do Cancelamento:</strong> {previewInvoice.cancellation_reason}
              </div>
            )}
          </div>
          );
        })()}
      </Modal>

      {/* MODAL DE DETALHES DO INTERMEDIÁRIO */}
      <Modal
        isOpen={Boolean(intermediaryPreview)}
        onClose={() => setIntermediaryPreview(null)}
        size="md"
        backdropClassName="bg-slate-950/15 dark:bg-slate-950/35 backdrop-blur-sm"
        footerClassName="glass-card-inset"
        title={
          <div className="flex items-center gap-3">
            <div className="p-2 bg-slate-50 dark:bg-slate-800/50 glass-control-pill border border-slate-100 dark:border-slate-700/50 rounded-lg flex-shrink-0 shadow-sm">
              <Users size={18} className="text-slate-500 dark:text-slate-400" />
            </div>
            <div className="flex flex-col">
              <h1 className="text-xs sm:text-sm font-black text-slate-500 dark:text-slate-400 tracking-[0.3em] uppercase leading-none">
                Intermediário do Serviço
              </h1>
              <div className="h-0.5 w-6 bg-indigo-500/30 dark:bg-indigo-400/20 mt-1.5 rounded-full" />
              <span className="text-[11px] text-slate-400 dark:text-slate-400 font-medium mt-1 tracking-tight">
                {intermediaryPreview?.invoiceNumberLabel || 'Dados cadastrados para a emissão'}
              </span>
            </div>
          </div>
        }
        footer={
          <div className="flex justify-end w-full">
            <Button variant="secondary" onClick={() => setIntermediaryPreview(null)}>
              Fechar
            </Button>
          </div>
        }
      >
        {intermediaryPreview && (() => {
          const p = intermediaryPreview.party;
          const isExt = p.location_scope === 'exterior';
          const docLabel = isExt
            ? p.inform_nif && p.nif
              ? `NIF: ${p.nif}`
              : `Sem NIF (${p.no_nif_reason === '2' ? 'Não exigência do NIF' : 'Dispensado do NIF'})`
            : formatCpfCnpjDisplay(p.document_number);
          const addressLine1 = [p.street, p.street_number, p.complement].filter(Boolean).join(', ');
          const addressLine2 = isExt
            ? [p.neighborhood, p.city, p.foreign_state_province, p.foreign_country, p.zip_code]
                .filter(Boolean)
                .join(' • ')
            : [
                p.neighborhood,
                [p.city, p.state].filter(Boolean).join('/'),
                p.zip_code ? `CEP ${formatCepDisplay(p.zip_code)}` : '',
              ]
                .filter(Boolean)
                .join(' • ');

          return (
            <div className="space-y-3 text-xs">
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/80 glass-card-inset space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-violet-600 dark:text-violet-400">
                    Identificação
                  </span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                    {isExt ? <Globe size={10} /> : <MapPin size={10} />}
                    {isExt ? 'Exterior' : 'Brasil'}
                  </span>
                </div>
                <p className="text-sm font-bold text-slate-900 dark:text-white">{p.legal_name}</p>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] text-slate-500 dark:text-slate-300">
                  {docLabel && <span>{docLabel}</span>}
                  {!isExt && p.municipal_registration && <span>IM: {p.municipal_registration}</span>}
                </div>
              </div>

              {(addressLine1 || addressLine2) && (
                <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 glass-chat-item space-y-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                    <MapPin size={11} />
                    Endereço
                  </span>
                  {addressLine1 && <p className="text-slate-800 dark:text-slate-100 font-medium">{addressLine1}</p>}
                  {addressLine2 && <p className="text-slate-500 dark:text-slate-400">{addressLine2}</p>}
                </div>
              )}

              {(p.phone || p.email) && (
                <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700/80 glass-chat-item grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Telefone</span>
                    <span className="text-slate-700 dark:text-slate-200 font-mono">{p.phone || '-'}</span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">E-mail</span>
                    <span className="text-slate-700 dark:text-slate-200 break-all">{p.email || '-'}</span>
                  </div>
                </div>
              )}
            </div>
          );
        })()}
      </Modal>

      {/* MODAL DE CANCELAMENTO */}
      <Modal
        isOpen={Boolean(cancelTarget)}
        onClose={() => {
          setCancelTarget(null);
          setCancelReason('');
        }}
        size="md"
        backdropClassName="bg-slate-950/15 dark:bg-slate-950/35 backdrop-blur-sm"
        footerClassName="glass-card-inset"
        title={
          <div className="flex items-center gap-3">
            <div className="p-2 bg-slate-50 dark:bg-slate-800/50 glass-control-pill border border-slate-100 dark:border-slate-700/50 rounded-lg flex-shrink-0 shadow-sm">
              <XCircle size={18} className="text-rose-500 dark:text-rose-400" />
            </div>
            <div className="flex flex-col">
              <h1 className="text-xs sm:text-sm font-black text-slate-500 dark:text-slate-400 tracking-[0.3em] uppercase leading-none">
                Cancelar NFS-e
              </h1>
              <div className="h-0.5 w-6 bg-rose-500/30 dark:bg-rose-400/20 mt-1.5 rounded-full" />
              <span className="text-[11px] text-slate-400 dark:text-slate-400 font-medium mt-1 tracking-tight">
                {cancelTarget
                  ? cancelTarget.nfse_number
                    ? `NFS-e nº ${/^\d+$/.test(String(cancelTarget.nfse_number).trim()) ? String(cancelTarget.nfse_number).trim().padStart(6, '0') : cancelTarget.nfse_number} • Competência ${cancelTarget.competence}`
                    : `DPS ${cancelTarget.dps_series}/${cancelTarget.dps_number ?? '-'} • Competência ${cancelTarget.competence}`
                  : 'Registro de evento de cancelamento (e101101) na Sefin Nacional.'}
              </span>
            </div>
          </div>
        }
        footer={
          <div className="flex justify-end gap-2 w-full">
            <Button
              variant="ghost"
              disabled={isCancelling}
              onClick={() => {
                setCancelTarget(null);
                setCancelReason('');
              }}
              className="glass-control-pill"
            >
              Voltar
            </Button>
            <Button variant="danger" loading={isCancelling} onClick={handleConfirmCancel}>
              Confirmar Cancelamento
            </Button>
          </div>
        }
      >
        <div className="space-y-3 text-xs">
          <p className="text-slate-600 dark:text-slate-300">
            Informe o motivo do cancelamento da nota de <strong>{cancelTarget?.recipient_name}</strong> ({formatCurrencyBRL(cancelTarget?.gross_amount || 0)}):
          </p>
          <Select
            label="Código do Motivo (Sefin Nacional - e101101) *"
            value={cancelCode}
            onChange={(e) => setCancelCode(e.target.value)}
            options={SEFIN_CANCELLATION_REASON_OPTIONS}
            className="glass-chat-field"
          />
          <Textarea
            label="Justificativa do Cancelamento (mín. 15 caracteres) *"
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            placeholder="Ex.: Erro na emissão dos dados do serviço prestado ao tomador."
            className="glass-chat-field"
          />
        </div>
      </Modal>
      {/* MODAL DE EXCLUSÃO DE RASCUNHO / DPS REJEITADA */}
      <ConfirmModal
        isOpen={Boolean(deleteDraftTarget)}
        onClose={() => setDeleteDraftTarget(null)}
        onConfirm={handleConfirmDeleteDraft}
        loading={isDeletingDraft}
        title={deleteDraftTarget?.status === 'rejeitada' ? 'Excluir DPS Rejeitada' : 'Excluir Rascunho de NFS-e'}
        message={`Deseja excluir permanentemente ${deleteDraftTarget?.status === 'rejeitada' ? 'a DPS rejeitada' : 'o rascunho'} para "${deleteDraftTarget?.recipient_name || ''}" no valor de ${formatCurrencyBRL(deleteDraftTarget?.gross_amount || 0)}?`}
        confirmText={deleteDraftTarget?.status === 'rejeitada' ? 'Excluir DPS' : 'Excluir Rascunho'}
        type="danger"
      />
    </div>
  );
};
