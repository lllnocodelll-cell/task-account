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
} from 'lucide-react';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { Input, SearchableSelect, Select, Textarea } from '../ui/Input';
import { Toggle } from '../ui/Toggle';
import { Tooltip } from '../ui/Tooltip';
import { Modal } from '../ui/Modal';
import { ConfirmModal } from '../ui/ConfirmModal';
import { Client } from '../../types';
import { useToast } from '../../contexts/ToastContext';
import { NfseNumericInput } from './NfseNumericInput';
import { NfseEmissionTagChips } from './NfseDescriptionTagEditor';
import {
  ISSQN_NATURE_OPTIONS,
  NfseInvoice,
  NfseInvoiceStatus,
  NfseOperationNature,
  NfsePattern,
  NfseServiceItem,
  PIS_COFINS_CSLL_OPTIONS,
  PisCofinsCsllRetentionType,
} from './nfseTypes';
import {
  calculateNfseTaxes,
  formatCpfCnpjDisplay,
  formatCurrencyBRL,
  normalizeDocumentDigits,
  resolveNfseDescriptionTags,
  suggestDueDateFromDay,
} from './nfseCalculations';
import {
  cancelNfseInvoiceRecord,
  createNfseInvoiceRecord,
  deleteNfseInvoiceDraft,
  updateNfseInvoiceDraft,
} from './nfseService';

interface NfseEmitterTabProps {
  orgId: string;
  userId: string;
  clients: Client[];
  patterns: NfsePattern[];
  invoices: NfseInvoice[];
  loading: boolean;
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

const STATUS_BADGE_MAP: Record<NfseInvoiceStatus, { label: string; className: string }> = {
  rascunho: {
    label: 'Rascunho',
    className: 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700',
  },
  processando: {
    label: 'Processando',
    className: 'bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-500/30',
  },
  autorizada: {
    label: 'Autorizada (Simulada)',
    className: 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30',
  },
  rejeitada: {
    label: 'Rejeitada',
    className: 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/30',
  },
  cancelada: {
    label: 'Cancelada',
    className: 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30',
  },
};

export const NfseEmitterTab: React.FC<NfseEmitterTabProps> = ({
  orgId,
  userId,
  clients,
  patterns,
  invoices,
  loading,
  onGoToPatterns,
  onInvoiceCreated,
  onInvoiceCancelled,
  onInvoiceDeleted,
}) => {
  const { addToast } = useToast();
  const emitterTopRef = useRef<HTMLDivElement>(null);

  const [isEmitterFormOpen, setIsEmitterFormOpen] = useState(false);
  const [editingDraftId, setEditingDraftId] = useState<string | null>(null);
  const [selectedPatternId, setSelectedPatternId] = useState<string>('');
  const [recipientMode, setRecipientMode] = useState<'linked' | 'manual'>('linked');
  const [selectedRecipientId, setSelectedRecipientId] = useState<string>('');
  const [manualRecipientName, setManualRecipientName] = useState('');
  const [manualRecipientDoc, setManualRecipientDoc] = useState('');

  const [selectedServiceId, setSelectedServiceId] = useState<string>('');
  const [competence, setCompetence] = useState<string>(getCurrentCompetence);
  const [issueDate, setIssueDate] = useState<string>(getTodayIso);
  const [dueDate, setDueDate] = useState<string>('');
  const [grossAmount, setGrossAmount] = useState<number | null>(null);
  const [discountAmount, setDiscountAmount] = useState<number>(0);
  const [serviceDescription, setServiceDescription] = useState<string>('');
  const [descriptionTouched, setDescriptionTouched] = useState(false);

  // Acordeão opcional ("quando necessário preencher mais dados")
  const [showAdvancedTaxes, setShowAdvancedTaxes] = useState(false);
  const [overrideNature, setOverrideNature] = useState<NfseOperationNature>('tributavel');
  const [overrideIssRate, setOverrideIssRate] = useState<number>(0);
  const [overrideIssRetained, setOverrideIssRetained] = useState<boolean>(false);
  const [overrideIrrfRate, setOverrideIrrfRate] = useState<number>(0);
  const [overrideInssRate, setOverrideInssRate] = useState<number>(0);
  const [overrideCsrfRate, setOverrideCsrfRate] = useState<number>(0);
  const [overridePisCofinsType, setOverridePisCofinsType] = useState<PisCofinsCsllRetentionType>('0');

  // Conferência (Espelho), Visualização, Exclusão de Rascunho e Cancelamento
  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [previewInvoice, setPreviewInvoice] = useState<NfseInvoice | null>(null);
  const [deleteDraftTarget, setDeleteDraftTarget] = useState<NfseInvoice | null>(null);
  const [isDeletingDraft, setIsDeletingDraft] = useState(false);
  const [cancelTarget, setCancelTarget] = useState<NfseInvoice | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [isCancelling, setIsCancelling] = useState(false);

  // Filtros da Tabela de Notas
  const [tableSearch, setTableSearch] = useState('');
  const [tableStatusFilter, setTableStatusFilter] = useState<string>('');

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

  const applyServiceTaxDefaults = (service: NfseServiceItem | null) => {
    if (!service) return;
    setOverrideNature(service.iss_operation_nature || 'tributavel');
    setOverrideIssRate(Number(service.iss_rate) || 0);
    setOverrideIssRetained(Boolean(service.iss_retained));
    setOverrideIrrfRate(Number(service.irrf_rate) || 0);
    setOverrideInssRate(Number(service.inss_rate) || 0);
    setOverrideCsrfRate(Number(service.csrf_rate) || 0);
    setOverridePisCofinsType(service.pis_cofins_csll_type || '0');
  };

  const applyRecipientSelection = (
    pattern: NfsePattern,
    recipientId: string,
    targetCompetence: string
  ) => {
    setSelectedRecipientId(recipientId);
    const recipient = pattern.recipients.find((r) => r.id === recipientId) || null;
    const defaultService =
      (recipient?.linked_service_id &&
        pattern.services.find((s) => s.id === recipient.linked_service_id)) ||
      pattern.services.find((s) => s.is_default) ||
      pattern.services[0] ||
      null;

    setSelectedServiceId(defaultService?.id || '');
    applyServiceTaxDefaults(defaultService);

    const suggestedValue = recipient?.default_amount ?? defaultService?.default_amount ?? null;
    setGrossAmount(suggestedValue !== null && suggestedValue !== undefined ? Number(suggestedValue) : null);

    if (recipient?.default_due_day) {
      setDueDate(suggestDueDateFromDay(targetCompetence, recipient.default_due_day));
    } else {
      setDueDate('');
    }
    setDescriptionTouched(false);
  };

  const resetEmissionFormFields = () => {
    setEditingDraftId(null);
    setSelectedRecipientId('');
    setRecipientMode('linked');
    setManualRecipientName('');
    setManualRecipientDoc('');
    setSelectedServiceId('');
    setCompetence(getCurrentCompetence());
    setIssueDate(getTodayIso());
    setDueDate('');
    setGrossAmount(null);
    setDiscountAmount(0);
    setServiceDescription('');
    setDescriptionTouched(false);
    setShowAdvancedTaxes(false);
  };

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
    setManualRecipientName('');
    setManualRecipientDoc('');
    setShowAdvancedTaxes(false);

    if (selectedPattern.recipients.length > 0) {
      setRecipientMode('linked');
      applyRecipientSelection(selectedPattern, selectedPattern.recipients[0].id, currentComp);
    } else {
      setRecipientMode('manual');
      const firstSvc = selectedPattern.services.find((s) => s.is_default) || selectedPattern.services[0] || null;
      setSelectedServiceId(firstSvc?.id || '');
      applyServiceTaxDefaults(firstSvc);
      setGrossAmount(firstSvc?.default_amount !== null && firstSvc?.default_amount !== undefined ? Number(firstSvc.default_amount) : null);
      setDueDate('');
      setDescriptionTouched(false);
    }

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
      issDeductionValue: selectedService.iss_deduction_value,
      issRate: overrideIssRate,
      issRetained: overrideIssRetained,
      issOperationNature: overrideNature,
      approxTaxRate: selectedService.approx_tax_rate,
      irrfBasePercent: 100,
      irrfRate: overrideIrrfRate,
      inssBasePercent: selectedService.inss_base_percent,
      inssDeductionMode: selectedService.inss_deduction_mode,
      inssDeductionValue: selectedService.inss_deduction_value,
      inssRate: overrideInssRate,
      csrfBasePercent: 100,
      csrfRate: overrideCsrfRate,
      pisCofinsCsllType: overridePisCofinsType,
      deductFederalFromNet: selectedService.deduct_federal_from_net,
    });
  }, [
    selectedPattern,
    selectedService,
    grossAmount,
    discountAmount,
    overrideIssRate,
    overrideIssRetained,
    overrideNature,
    overrideIrrfRate,
    overrideInssRate,
    overrideCsrfRate,
    overridePisCofinsType,
  ]);

  const activeRecipientData = useMemo(() => {
    if (recipientMode === 'linked' && selectedRecipient) {
      return {
        id: selectedRecipient.id,
        name: selectedRecipient.legal_name,
        document: selectedRecipient.document_number,
        snapshot: selectedRecipient,
      };
    }
    return {
      id: null,
      name: manualRecipientName.trim(),
      document: normalizeDocumentDigits(manualRecipientDoc),
      snapshot: null,
    };
  }, [recipientMode, selectedRecipient, manualRecipientName, manualRecipientDoc]);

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
    return true;
  };

  const populateFormFromInvoice = (inv: NfseInvoice, mode: 'edit_draft' | 'clone') => {
    const matchedPattern = patterns.find((p) => p.id === inv.pattern_id);
    if (!matchedPattern) {
      addToast('warning', 'Padrão não encontrado', 'O padrão fiscal desta nota não está mais ativo.');
      return;
    }

    setSelectedPatternId(matchedPattern.id);

    if (inv.recipient_id && matchedPattern.recipients.some((r) => r.id === inv.recipient_id)) {
      setRecipientMode('linked');
      setSelectedRecipientId(inv.recipient_id);
    } else {
      setRecipientMode('manual');
      setSelectedRecipientId('');
      setManualRecipientName(inv.recipient_name);
      setManualRecipientDoc(inv.recipient_document);
    }

    const matchedService =
      (inv.service_id && matchedPattern.services.find((s) => s.id === inv.service_id)) ||
      matchedPattern.services[0] ||
      null;

    setSelectedServiceId(matchedService?.id || '');
    setGrossAmount(Number(inv.gross_amount) || null);
    setDiscountAmount(Number(inv.discount_amount) || 0);
    setServiceDescription(inv.service_description);
    setDescriptionTouched(true);

    const savedRates = inv.payload_snapshot?.tax_rates_override;
    setOverrideNature(inv.payload_snapshot?.iss_operation_nature || matchedService?.iss_operation_nature || 'tributavel');
    setOverrideIssRate(Number(inv.iss_rate ?? matchedService?.iss_rate ?? 0));
    setOverrideIssRetained(Boolean(inv.iss_retained));
    setOverrideIrrfRate(savedRates?.irrf_rate !== undefined ? Number(savedRates.irrf_rate) : (matchedService?.irrf_rate ?? 0));
    setOverrideInssRate(savedRates?.inss_rate !== undefined ? Number(savedRates.inss_rate) : (matchedService?.inss_rate ?? 0));
    setOverrideCsrfRate(savedRates?.csrf_rate !== undefined ? Number(savedRates.csrf_rate) : (matchedService?.csrf_rate ?? 0));
    setOverridePisCofinsType(
      (inv.pis_cofins_csll_type as PisCofinsCsllRetentionType) || matchedService?.pis_cofins_csll_type || '0'
    );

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
      irrf_amount: taxSummary.irrfAmount,
      inss_amount: taxSummary.inssAmount,
      csrf_amount: taxSummary.csrfAmount,
      pis_cofins_csll_type: overridePisCofinsType,
      net_amount: taxSummary.netAmount,
      payload_snapshot: {
        iss_operation_nature: overrideNature,
        tax_rates_override: {
          irrf_rate: overrideIrrfRate,
          inss_rate: overrideInssRate,
          csrf_rate: overrideCsrfRate,
        },
        ibs_cbs: {
          cst: selectedService.ibs_cbs_cst,
          cclasstrib: selectedService.ibs_cbs_cclasstrib,
          indop: selectedService.ibs_cbs_indop,
          ibs_rate: selectedService.ibs_rate,
          cbs_rate: selectedService.cbs_rate,
        },
        recipient_flags: activeRecipientData.snapshot
          ? {
              export: activeRecipientData.snapshot.is_service_export,
              governmental: activeRecipientData.snapshot.is_governmental,
              use_consumption: activeRecipientData.snapshot.is_use_consumption,
              supply_type: activeRecipientData.snapshot.supply_type,
            }
          : null,
        credential_mode: selectedPattern.credential_mode,
      },
      error_message: null,
      cancellation_reason: null,
      cancelled_at: null,
    };

    try {
      setIsSubmitting(true);

      if (editingDraftId) {
        await updateNfseInvoiceDraft({
          orgId,
          invoiceId: editingDraftId,
          pattern: selectedPattern,
          officialClient: selectedClient,
          invoice: invoicePayload,
        });
      } else {
        await createNfseInvoiceRecord({
          orgId,
          userId,
          pattern: selectedPattern,
          officialClient: selectedClient,
          invoice: invoicePayload,
        });
      }

      const wasEditing = Boolean(editingDraftId);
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
          : 'Nota registrada na tabela em modo de simulação/emissão local (pronta para integrar o transmissor Sefin/Focus).'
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
      addToast('success', 'Rascunho excluído', 'O rascunho foi removido definitivamente.');
      setDeleteDraftTarget(null);
    } catch (err: any) {
      addToast('error', 'Erro ao excluir rascunho', err?.message || 'Não foi possível excluir o rascunho.');
    } finally {
      setIsDeletingDraft(false);
    }
  };

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return;
    if (!cancelReason.trim()) {
      addToast('warning', 'Motivo obrigatório', 'Informe o motivo do cancelamento.');
      return;
    }

    try {
      setIsCancelling(true);
      await cancelNfseInvoiceRecord({
        orgId,
        invoiceId: cancelTarget.id,
        reason: cancelReason,
      });
      onInvoiceCancelled(cancelTarget.id, cancelReason.trim());
      addToast('success', 'Nota cancelada', 'Cancelamento registrado na tabela de notas.');
      setCancelTarget(null);
      setCancelReason('');
    } catch (err: any) {
      addToast('error', 'Erro ao cancelar', err?.message || 'Não foi possível cancelar a nota.');
    } finally {
      setIsCancelling(false);
    }
  };

  const filteredInvoices = useMemo(() => {
    const term = tableSearch.trim().toLowerCase();
    return invoices.filter((inv) => {
      if (tableStatusFilter && inv.status !== tableStatusFilter) return false;
      if (!term) return true;
      return (
        inv.emitter_name.toLowerCase().includes(term) ||
        inv.recipient_name.toLowerCase().includes(term) ||
        inv.emitter_cnpj.includes(term.replace(/\D/g, '')) ||
        inv.recipient_document.includes(term.replace(/\D/g, '')) ||
        (inv.nfse_number || '').includes(term)
      );
    });
  }, [invoices, tableSearch, tableStatusFilter]);

  return (
    <div ref={emitterTopRef} className="space-y-6">
      {/* BLOCO 1: SELEÇÃO DE PRESTADOR OU FORMULÁRIO TRAVADO DE EMISSÃO */}
      <Card
        title={
          !isEmitterFormOpen
            ? 'Emissor de NFS-e'
            : editingDraftId
              ? 'Editando Rascunho de NFS-e'
              : 'Nova Emissão de NFS-e'
        }
        action={
          isEmitterFormOpen && selectedPattern ? (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span
                className={`px-2.5 py-1 rounded-full font-bold uppercase text-[10px] border ${
                  selectedPattern.environment === 'producao'
                    ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
                    : 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30'
                }`}
              >
                {selectedPattern.environment === 'producao' ? 'Produção' : 'Homologação'}
              </span>
              <span className="px-2.5 py-1 rounded-full font-mono text-[11px] bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 glass-control-pill">
                DPS {selectedPattern.dps_series}/{selectedPattern.dps_next_number}
              </span>
              <Button
                size="sm"
                variant="ghost"
                onClick={handleCancelEmissionProcess}
                icon={<X size={14} />}
                className="text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 glass-control-pill"
              >
                Cancelar Processo
              </Button>
            </div>
          ) : undefined
        }
      >
        {patterns.length === 0 ? (
          <div className="py-8 text-center space-y-3">
            <Building2 size={28} className="text-slate-400 mx-auto" />
            <div>
              <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                Cadastre um Padrão NFS-e antes de emitir
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto mt-1">
                Os padrões garantem a trava de segurança por Prestador, pré-preenchem os serviços e carregam os tomadores com poucos cliques.
              </p>
            </div>
            <Button onClick={onGoToPatterns} icon={<Plus size={16} />}>
              Ir para Padrões NFS-e
            </Button>
          </div>
        ) : !isEmitterFormOpen ? (
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 glass-card-inset flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div className="flex-1 max-w-2xl">
              <SearchableSelect
                label="Selecione o Prestador (Emitente) para iniciar a emissão *"
                placeholder="Escolha o cliente prestador com padrão configurado..."
                value={selectedPatternId}
                onChange={(val) => setSelectedPatternId(val)}
                triggerClassName="glass-chat-field"
                options={patterns.map((p) => ({
                  value: p.id,
                  label: `${p.emitter_company_name} (${formatCpfCnpjDisplay(p.emitter_cnpj)})`,
                }))}
              />
            </div>
            <Button
              disabled={!selectedPattern}
              onClick={handleStartEmission}
              icon={<Plus size={16} />}
            >
              Emitir Nova NFS-e
            </Button>
          </div>
        ) : (
          selectedPattern && (
            <div className="space-y-5">
              {/* 1. PRESTADOR TRAVADO (Somente leitura após abrir o processo) */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 glass-card-inset space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    1. Prestador (Emitente) *
                  </span>
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/15 px-2 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-500/30">
                    <Lock size={10} />
                    Bloqueado neste processo
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-3 p-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 glass-chat-item text-xs">
                  <Lock size={16} className="text-emerald-500 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <span className="font-bold text-sm text-slate-800 dark:text-slate-100 block truncate">
                      {selectedPattern.emitter_company_name}
                    </span>
                    <span className="font-mono text-xs text-indigo-600 dark:text-indigo-400">
                      CNPJ/CPF: {formatCpfCnpjDisplay(selectedPattern.emitter_cnpj)}
                    </span>
                  </div>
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

              {/* 2. TOMADOR & 3. SERVIÇO DO PADRÃO (Sincronizados) */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
                <div className="lg:col-span-6 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      2. Tomador (Destinatário) *
                    </span>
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
                        className={`px-2 py-0.5 rounded-md text-[11px] font-semibold transition-all cursor-pointer ${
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
                        className={`px-2 py-0.5 rounded-md text-[11px] font-semibold transition-all cursor-pointer ${
                          recipientMode === 'manual'
                            ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs glass-chat-tab-active'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        Avulso
                      </button>
                    </div>
                  </div>

                  {recipientMode === 'linked' ? (
                    <SearchableSelect
                      placeholder="Selecione um tomador vinculado..."
                      value={selectedRecipientId}
                      onChange={(val) => applyRecipientSelection(selectedPattern, val, competence)}
                      triggerClassName="glass-chat-field"
                      options={selectedPattern.recipients.map((r) => {
                        const linkedSvc = selectedPattern.services.find((s) => s.id === r.linked_service_id);
                        return {
                          value: r.id,
                          label: `${r.legal_name} (${formatCpfCnpjDisplay(r.document_number)})${linkedSvc?.national_code ? ` • Cód. ${linkedSvc.national_code}` : ''}`,
                        };
                      })}
                    />
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <Input
                        placeholder="Razão Social / Nome"
                        value={manualRecipientName}
                        onChange={(e) => setManualRecipientName(e.target.value)}
                        className="glass-chat-field"
                      />
                      <Input
                        placeholder="CPF ou CNPJ"
                        value={formatCpfCnpjDisplay(manualRecipientDoc)}
                        onChange={(e) => setManualRecipientDoc(e.target.value)}
                        className="glass-chat-field"
                      />
                    </div>
                  )}
                </div>

                <div className="lg:col-span-6">
                  <Select
                    label="3. Serviço do Padrão *"
                    value={selectedServiceId}
                    className="glass-chat-field"
                    onChange={(e) => {
                      const newServiceId = e.target.value;
                      setSelectedServiceId(newServiceId);
                      setDescriptionTouched(false);
                      const chosenSvc = selectedPattern.services.find((s) => s.id === newServiceId) || null;
                      applyServiceTaxDefaults(chosenSvc);
                      if (
                        chosenSvc?.default_amount !== null &&
                        chosenSvc?.default_amount !== undefined &&
                        (grossAmount === null || grossAmount === 0)
                      ) {
                        setGrossAmount(Number(chosenSvc.default_amount));
                      }
                    }}
                    options={selectedPattern.services.map((s) => ({
                      value: s.id,
                      label: `${s.service_title} — Cód. Nac. ${s.national_code}`,
                    }))}
                  />
                </div>
              </div>

                {/* Campos Principais (Poucos cliques) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <Input
                    label="Competência *"
                    type="month"
                    value={competence}
                    onChange={(e) => setCompetence(e.target.value)}
                    className="glass-chat-field"
                  />
                  <Input
                    label="Data Emissão"
                    type="date"
                    value={issueDate}
                    onChange={(e) => setIssueDate(e.target.value)}
                    className="glass-chat-field"
                  />
                  <Input
                    label="Vencimento (tag {vencimento})"
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="glass-chat-field"
                  />
                  <NfseNumericInput
                    label="Valor do Serviço (R$) *"
                    nullable
                    prefix="R$"
                    value={grossAmount}
                    onChange={(val) => setGrossAmount(val)}
                    placeholder="0,00"
                    className="glass-chat-field"
                  />
                </div>

                {/* Descrição com tags já resolvidas */}
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      Descrição do Serviço na NFS-e
                    </span>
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
                </div>

                {/* Acordeão de Exceções (recolhido por padrão) */}
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setShowAdvancedTaxes(!showAdvancedTaxes)}
                    className="w-full px-4 py-2.5 flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800/50 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors glass-card-inset cursor-pointer"
                  >
                    <span>Mais detalhes fiscais (Descontos, ISSQN e Retenções — ajuste opcional para esta nota)</span>
                    {showAdvancedTaxes ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                  </button>

                  {showAdvancedTaxes && (
                    <div className="p-4 space-y-4 border-t border-slate-200 dark:border-slate-800">
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
                        <NfseNumericInput
                          label="Desconto Incondicionado (R$)"
                          prefix="R$"
                          value={discountAmount}
                          onChange={(val) => setDiscountAmount(val ?? 0)}
                          className="glass-chat-field"
                        />
                        <Select
                          label="Natureza Operação ISSQN"
                          value={overrideNature}
                          onChange={(e) => setOverrideNature(e.target.value as NfseOperationNature)}
                          options={ISSQN_NATURE_OPTIONS}
                          className="glass-chat-field"
                        />
                        <NfseNumericInput
                          label="Alíquota ISSQN (%)"
                          suffix="%"
                          max={10}
                          value={overrideIssRate}
                          onChange={(val) => setOverrideIssRate(val ?? 0)}
                          className="glass-chat-field"
                        />
                        <div className="flex items-center justify-between p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 glass-chat-item">
                          <span className="text-xs font-medium text-slate-700 dark:text-slate-200">ISS Retido</span>
                          <Toggle checked={overrideIssRetained} onChange={setOverrideIssRetained} />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        <NfseNumericInput
                          label="Alíquota IRRF (%)"
                          suffix="%"
                          max={100}
                          value={overrideIrrfRate}
                          onChange={(val) => setOverrideIrrfRate(val ?? 0)}
                          className="glass-chat-field"
                        />
                        <NfseNumericInput
                          label="Alíquota INSS (%)"
                          suffix="%"
                          max={100}
                          value={overrideInssRate}
                          onChange={(val) => setOverrideInssRate(val ?? 0)}
                          className="glass-chat-field"
                        />
                        <NfseNumericInput
                          label="Alíquota CSRF (%)"
                          suffix="%"
                          max={100}
                          value={overrideCsrfRate}
                          onChange={(val) => setOverrideCsrfRate(val ?? 0)}
                          className="glass-chat-field"
                        />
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
                    </div>
                  )}
                </div>

                {/* Resumo de Totais + Ações */}
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 glass-card-inset flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs flex-1">
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 block">Valor Bruto</span>
                      <strong className="text-sm text-slate-900 dark:text-white">
                        {formatCurrencyBRL(Number(grossAmount) || 0)}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 block">
                        ISSQN ({overrideIssRate}%{overrideIssRetained ? ' Retido' : ''})
                      </span>
                      <strong className="text-sm text-slate-900 dark:text-white">
                        {formatCurrencyBRL(taxSummary.issAmount)}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 block">Retenções Federais</span>
                      <strong className="text-sm text-rose-600 dark:text-rose-400">
                        {formatCurrencyBRL(taxSummary.totalFederalRetained)}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400 block">Valor Líquido</span>
                      <strong className="text-base text-emerald-600 dark:text-emerald-400">
                        {formatCurrencyBRL(taxSummary.netAmount)}
                      </strong>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 justify-end">
                    <Button
                      variant="ghost"
                      disabled={isSubmitting}
                      onClick={handleCancelEmissionProcess}
                      icon={<X size={15} />}
                      className="glass-control-pill"
                    >
                      Cancelar Processo
                    </Button>
                    <Button
                      variant="secondary"
                      disabled={isSubmitting}
                      onClick={() => handlePersistInvoice('rascunho')}
                      icon={<FileText size={15} />}
                    >
                      {editingDraftId ? 'Atualizar Rascunho' : 'Salvar Rascunho'}
                    </Button>
                    <Button
                      disabled={isSubmitting}
                      onClick={() => {
                        if (validateBeforeSaveOrEmit()) setIsConfirmModalOpen(true);
                      }}
                      icon={<Send size={15} />}
                    >
                      Conferir & Emitir NFS-e
                    </Button>
                  </div>
                </div>
              </div>
          )
        )}
      </Card>

      {/* BLOCO 2: TABELA DE NOTAS EMITIDAS / RASCUNHOS */}
      <Card
        title="Notas Fiscais Emitidas & Rascunhos"
        action={
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <div className="w-full sm:w-56">
              <Input
                placeholder="Buscar tomador, CNPJ, nota..."
                value={tableSearch}
                onChange={(e) => setTableSearch(e.target.value)}
                icon={<Search size={14} />}
                className="!h-8 text-xs glass-chat-field"
              />
            </div>
            <div className="w-full sm:w-44">
              <Select
                className="!h-8 !text-xs glass-chat-field"
                value={tableStatusFilter}
                onChange={(e) => setTableStatusFilter(e.target.value)}
                options={[
                  { value: '', label: 'Todos os Status' },
                  { value: 'autorizada', label: 'Autorizada' },
                  { value: 'rascunho', label: 'Rascunho' },
                  { value: 'processando', label: 'Processando' },
                  { value: 'rejeitada', label: 'Rejeitada' },
                  { value: 'cancelada', label: 'Cancelada' },
                ]}
              />
            </div>
          </div>
        }
      >
        {loading ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 py-8 text-center">Carregando notas fiscais...</p>
        ) : filteredInvoices.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
            Nenhuma NFS-e encontrada para os filtros atuais.
          </div>
        ) : (
          <div className="overflow-x-auto custom-scrollbar">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[10px] font-black uppercase tracking-wider text-slate-400">
                  <th className="py-3 px-3">NFS-e / DPS</th>
                  <th className="py-3 px-3">Prestador</th>
                  <th className="py-3 px-3">Tomador</th>
                  <th className="py-3 px-3">Competência</th>
                  <th className="py-3 px-3 text-right">Bruto</th>
                  <th className="py-3 px-3 text-right">Líquido</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-xs">
                {filteredInvoices.map((inv) => {
                  const statusCfg = STATUS_BADGE_MAP[inv.status] || STATUS_BADGE_MAP.rascunho;
                  return (
                    <tr key={inv.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                      <td className="py-3 px-3 whitespace-nowrap font-mono">
                        <div className="font-bold text-slate-800 dark:text-slate-100">
                          {inv.nfse_number ? `#${inv.nfse_number}` : 'Rascunho'}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          DPS {inv.dps_series}/{inv.dps_number ?? '-'} • {inv.environment === 'producao' ? 'PROD' : 'HOM'}
                        </div>
                      </td>
                      <td className="py-3 px-3 max-w-[200px]">
                        <div className="font-semibold text-slate-800 dark:text-slate-100 truncate">{inv.emitter_name}</div>
                        <div className="text-[11px] font-mono text-slate-400">{formatCpfCnpjDisplay(inv.emitter_cnpj)}</div>
                      </td>
                      <td className="py-3 px-3 max-w-[200px]">
                        <div className="font-semibold text-slate-800 dark:text-slate-100 truncate">{inv.recipient_name}</div>
                        <div className="text-[11px] font-mono text-slate-400">{formatCpfCnpjDisplay(inv.recipient_document)}</div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap text-slate-600 dark:text-slate-300">
                        <div>{inv.competence}</div>
                        <div className="text-[10px] text-slate-400">
                          Emissão: {inv.issue_date ? inv.issue_date.split('-').reverse().join('/') : '-'}
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap text-right font-semibold text-slate-800 dark:text-slate-100">
                        {formatCurrencyBRL(inv.gross_amount)}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap text-right font-bold text-emerald-600 dark:text-emerald-400">
                        {formatCurrencyBRL(inv.net_amount)}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${statusCfg.className}`}>
                          {statusCfg.label}
                        </span>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap text-right">
                        <div className="inline-flex items-center gap-1">
                          <Tooltip content="Visualizar Espelho" position="top">
                            <button
                              type="button"
                              onClick={() => setPreviewInvoice(inv)}
                              className="p-1.5 rounded-lg text-slate-500 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                            >
                              <Eye size={15} />
                            </button>
                          </Tooltip>
                          {inv.status === 'rascunho' && (
                            <Tooltip content="Editar rascunho" position="top">
                              <button
                                type="button"
                                onClick={() => populateFormFromInvoice(inv, 'edit_draft')}
                                className="p-1.5 rounded-lg text-slate-500 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                              >
                                <Pencil size={15} />
                              </button>
                            </Tooltip>
                          )}
                          <Tooltip content="Clonar para nova nota" position="top">
                            <button
                              type="button"
                              onClick={() => populateFormFromInvoice(inv, 'clone')}
                              className="p-1.5 rounded-lg text-slate-500 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                            >
                              <Copy size={15} />
                            </button>
                          </Tooltip>
                          {inv.status === 'rascunho' ? (
                            <Tooltip content="Excluir rascunho" position="top">
                              <button
                                type="button"
                                onClick={() => setDeleteDraftTarget(inv)}
                                className="p-1.5 rounded-lg text-slate-500 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors cursor-pointer"
                              >
                                <Trash2 size={15} />
                              </button>
                            </Tooltip>
                          ) : (
                            inv.status !== 'cancelada' && (
                              <Tooltip content="Cancelar nota" position="top">
                                <button
                                  type="button"
                                  onClick={() => setCancelTarget(inv)}
                                  className="p-1.5 rounded-lg text-slate-500 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors cursor-pointer"
                                >
                                  <XCircle size={15} />
                                </button>
                              </Tooltip>
                            )
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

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

            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 glass-card-inset grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <span className="text-slate-400 block">Valor Bruto</span>
                <strong className="text-slate-900 dark:text-white">{formatCurrencyBRL(Number(grossAmount) || 0)}</strong>
              </div>
              <div>
                <span className="text-slate-400 block">ISSQN</span>
                <strong className="text-slate-900 dark:text-white">{formatCurrencyBRL(taxSummary.issAmount)}</strong>
              </div>
              <div>
                <span className="text-slate-400 block">Ret. Federais</span>
                <strong className="text-rose-600 dark:text-rose-400">{formatCurrencyBRL(taxSummary.totalFederalRetained)}</strong>
              </div>
              <div>
                <span className="text-slate-400 block">Valor Líquido</span>
                <strong className="text-emerald-600 dark:text-emerald-400">{formatCurrencyBRL(taxSummary.netAmount)}</strong>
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
        title="Espelho da NFS-e"
        footer={
          <div className="flex justify-end w-full">
            <Button variant="secondary" onClick={() => setPreviewInvoice(null)}>
              Fechar
            </Button>
          </div>
        }
      >
        {previewInvoice && (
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

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 glass-card-inset grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <span className="text-slate-400 block">Bruto</span>
                <strong>{formatCurrencyBRL(previewInvoice.gross_amount)}</strong>
              </div>
              <div>
                <span className="text-slate-400 block">ISSQN ({previewInvoice.iss_rate}%)</span>
                <strong>{formatCurrencyBRL(previewInvoice.iss_amount)}</strong>
              </div>
              <div>
                <span className="text-slate-400 block">IRRF / INSS / CSRF</span>
                <strong>
                  {formatCurrencyBRL(previewInvoice.irrf_amount + previewInvoice.inss_amount + previewInvoice.csrf_amount)}
                </strong>
              </div>
              <div>
                <span className="text-slate-400 block">Líquido</span>
                <strong className="text-emerald-600 dark:text-emerald-400">{formatCurrencyBRL(previewInvoice.net_amount)}</strong>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 glass-chat-item">
              <span className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Descrição</span>
              <p className="whitespace-pre-wrap text-slate-700 dark:text-slate-200">{previewInvoice.service_description}</p>
            </div>

            {previewInvoice.cancellation_reason && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300">
                <strong>Motivo do Cancelamento:</strong> {previewInvoice.cancellation_reason}
              </div>
            )}
          </div>
        )}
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
        title="Cancelar NFS-e"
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
          <Textarea
            label="Motivo do Cancelamento *"
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            placeholder="Ex.: Erro na emissão / Serviço não prestado / Duplicidade"
            className="glass-chat-field"
          />
        </div>
      </Modal>
      {/* MODAL DE EXCLUSÃO DE RASCUNHO */}
      <ConfirmModal
        isOpen={Boolean(deleteDraftTarget)}
        onClose={() => setDeleteDraftTarget(null)}
        onConfirm={handleConfirmDeleteDraft}
        loading={isDeletingDraft}
        title="Excluir Rascunho de NFS-e"
        message={`Deseja excluir permanentemente o rascunho para "${deleteDraftTarget?.recipient_name || ''}" no valor de ${formatCurrencyBRL(deleteDraftTarget?.gross_amount || 0)}?`}
        confirmText="Excluir Rascunho"
        type="danger"
      />
    </div>
  );
};
