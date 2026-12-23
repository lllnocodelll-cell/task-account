import React, { useState } from 'react';
import {
  AlertTriangle,
  Building2,
  ChevronDown,
  Copy,
  Eye,
  FileCode,
  FileDown,
  Loader2,
  MapPin,
  Pencil,
  RefreshCw,
  Send,
  Trash2,
  Users,
  XCircle,
} from 'lucide-react';
import { Tooltip } from '../ui/Tooltip';
import { NfseClientOption, NfseInvoice, NfseInvoiceStatus, NfsePartyInfo, NfsePattern } from './nfseTypes';
import { buildNfseDownloadFileName, formatCpfCnpjDisplay, formatCurrencyBRL } from './nfseCalculations';
import { NFSE_STATUS_BADGE_MAP, NfseInvoiceRowInfo, resolveNfseInvoiceRowInfo } from './nfseInvoiceRowInfo';

const STATUS_ACCENT_CLASS: Record<NfseInvoiceStatus, string> = {
  autorizada: 'border-t-emerald-500',
  rascunho: 'border-t-slate-400 dark:border-t-slate-500',
  processando: 'border-t-sky-500',
  rejeitada: 'border-t-rose-500',
  cancelada: 'border-t-amber-500',
};

const STATUS_NET_VALUE_CLASS: Record<NfseInvoiceStatus, string> = {
  autorizada: 'text-emerald-600 dark:text-emerald-400',
  rascunho: 'text-slate-700 dark:text-slate-200',
  processando: 'text-sky-600 dark:text-sky-400',
  rejeitada: 'text-rose-600 dark:text-rose-400',
  cancelada: 'text-amber-600 dark:text-amber-400',
};

export interface NfseInvoiceCardActions {
  transmittingInvoiceId: string | null;
  loadingDanfseId: string | null;
  onQuickTransmit: (inv: NfseInvoice) => void;
  onPreview: (inv: NfseInvoice) => void;
  onDownloadPdf: (inv: NfseInvoice) => void;
  onDownloadXml: (path: string, label: string, fileName: string) => void;
  onEditDraft: (inv: NfseInvoice) => void;
  onClone: (inv: NfseInvoice) => void;
  onDeleteDraft: (inv: NfseInvoice) => void;
  onCancelInvoice: (inv: NfseInvoice) => void;
  onShowIntermediary: (invoiceNumberLabel: string, party: NfsePartyInfo) => void;
}

interface NfseInvoiceCardListProps extends NfseInvoiceCardActions {
  invoices: NfseInvoice[];
  patterns: NfsePattern[];
  clients: NfseClientOption[];
}

interface CardAction {
  key: string;
  label: string;
  tooltip: string;
  icon: React.ReactNode;
  colorClass: string;
  disabled?: boolean;
  onClick: () => void;
}

const NEUTRAL_ACTION_CLASS =
  'text-slate-500 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-slate-100 dark:hover:bg-slate-800';
const DANGER_ACTION_CLASS = 'text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/15';

/** Monta as ações pertinentes à situação da nota (mesma regra de visibilidade do menu da tabela). */
const buildCardActions = (inv: NfseInvoice, ctx: NfseInvoiceCardActions): CardAction[] => {
  const isTransmitting = ctx.transmittingInvoiceId === inv.id;
  const isAnyTransmitting = Boolean(ctx.transmittingInvoiceId);
  const isLoadingPdf = ctx.loadingDanfseId === inv.id;
  const hasOfficialPdf = Boolean(inv.danfse_pdf_path || inv.access_key);
  const xmlPath = inv.xml_nfse_path || inv.xml_dps_path;
  const isDraft = inv.status === 'rascunho';
  const isRejected = inv.status === 'rejeitada';
  const isAuthorized = inv.status === 'autorizada';
  const isCancelled = inv.status === 'cancelada';

  const actions: CardAction[] = [];

  if (isDraft || isRejected) {
    actions.push({
      key: 'transmit',
      label: isRejected ? 'Reenviar' : 'Enviar',
      tooltip: isRejected ? 'Reenviar NFS-e' : 'Enviar NFS-e',
      icon: isTransmitting ? (
        <Loader2 size={16} className="animate-spin" />
      ) : isRejected ? (
        <RefreshCw size={16} />
      ) : (
        <Send size={16} />
      ),
      colorClass: isRejected
        ? 'text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-500/15'
        : 'text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/15',
      disabled: isAnyTransmitting,
      onClick: () => ctx.onQuickTransmit(inv),
    });
  }

  if (((isAuthorized || isCancelled) && hasOfficialPdf) || isDraft || isRejected) {
    const isOfficial = isAuthorized || isCancelled;
    actions.push({
      key: 'pdf',
      label: isOfficial ? 'PDF' : 'Prévia',
      tooltip: isOfficial ? 'Baixar DANFSe (PDF Oficial)' : 'Baixar Prévia / Rascunho (PDF)',
      icon: isLoadingPdf ? <Loader2 size={16} className="animate-spin" /> : <FileDown size={16} />,
      colorClass: isOfficial
        ? 'text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-500/15'
        : 'text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-500/15',
      disabled: isLoadingPdf,
      onClick: () => ctx.onDownloadPdf(inv),
    });
  }

  if (xmlPath) {
    actions.push({
      key: 'xml',
      label: 'XML',
      tooltip: inv.xml_nfse_path ? 'Baixar XML NFS-e' : 'Baixar XML DPS',
      icon: <FileCode size={16} />,
      colorClass: 'text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/15',
      onClick: () =>
        ctx.onDownloadXml(
          xmlPath,
          inv.xml_nfse_path ? 'XML NFS-e' : 'XML DPS',
          buildNfseDownloadFileName({
            prefix: inv.xml_nfse_path ? 'NFSe' : 'DPS',
            invoiceNumber: inv.nfse_number || inv.dps_number || 'rascunho',
            recipientName: inv.recipient_name,
            extension: 'xml',
          })
        ),
    });
  }

  if (isDraft || isRejected) {
    actions.push({
      key: 'edit',
      label: isRejected ? 'Corrigir' : 'Editar',
      tooltip: isRejected ? 'Corrigir e retransmitir' : 'Editar rascunho',
      icon: <Pencil size={16} />,
      colorClass: NEUTRAL_ACTION_CLASS,
      onClick: () => ctx.onEditDraft(inv),
    });
  }

  actions.push({
    key: 'preview',
    label: 'Espelho',
    tooltip: isRejected ? 'Visualizar Espelho e Rejeição' : 'Visualizar Espelho',
    icon: <Eye size={16} />,
    colorClass: NEUTRAL_ACTION_CLASS,
    onClick: () => ctx.onPreview(inv),
  });

  if (isAuthorized || isCancelled) {
    actions.push({
      key: 'clone',
      label: 'Clonar',
      tooltip: 'Clonar para nova nota',
      icon: <Copy size={16} />,
      colorClass: NEUTRAL_ACTION_CLASS,
      onClick: () => ctx.onClone(inv),
    });
  }

  if (isDraft || isRejected) {
    actions.push({
      key: 'delete',
      label: 'Excluir',
      tooltip: isRejected ? 'Excluir DPS rejeitada' : 'Excluir rascunho',
      icon: <Trash2 size={16} />,
      colorClass: DANGER_ACTION_CLASS,
      onClick: () => ctx.onDeleteDraft(inv),
    });
  }

  if (isAuthorized) {
    actions.push({
      key: 'cancel',
      label: 'Cancelar',
      tooltip: 'Cancelar NFS-e na Sefin',
      icon: <XCircle size={16} />,
      colorClass: DANGER_ACTION_CLASS,
      onClick: () => ctx.onCancelInvoice(inv),
    });
  }

  return actions;
};

const formatIsoDateBr = (iso?: string | null): string => (iso ? iso.split('-').reverse().join('/') : '-');

const DetailField: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="min-w-0">
    <div className="text-[10px] uppercase tracking-wider font-semibold text-slate-400 dark:text-slate-500">
      {label}
    </div>
    <div className="text-xs font-semibold text-slate-700 dark:text-slate-200 truncate">{children}</div>
  </div>
);

const CityLine: React.FC<{ value: string }> = ({ value }) =>
  value ? (
    <div className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 min-w-0">
      <MapPin size={11} className="shrink-0 text-slate-400 dark:text-slate-500" />
      <span className="truncate">{value}</span>
    </div>
  ) : null;

interface NfseInvoiceCardProps {
  invoice: NfseInvoice;
  info: NfseInvoiceRowInfo;
  ctx: NfseInvoiceCardActions;
}

/** Altura fixa da barra de ações: necessária para alinhar as "cavas" (recortes) do estilo recibo. */
const ACTIONS_BAR_HEIGHT_PX = 62;
const NOTCH_RADIUS_PX = 8;
/** y da divisória tracejada medido a partir da base da borda do card (1px de borda inferior). */
const NOTCH_CENTER_FROM_BOTTOM_PX = ACTIONS_BAR_HEIGHT_PX + 1;

const buildNotchMask = (): React.CSSProperties => {
  const cut = (x: '0' | '100%') =>
    `radial-gradient(circle at ${x} calc(100% - ${NOTCH_CENTER_FROM_BOTTOM_PX}px), transparent ${
      NOTCH_RADIUS_PX - 1
    }px, #000 ${NOTCH_RADIUS_PX - 0.5}px)`;
  const image = `${cut('0')}, ${cut('100%')}`;
  return {
    maskImage: image,
    WebkitMaskImage: image,
    maskComposite: 'intersect',
    WebkitMaskComposite: 'source-in',
  };
};

const NOTCH_MASK_STYLE = buildNotchMask();
const NOTCH_RING_CLASS =
  'absolute w-4 h-4 rounded-full border border-slate-200 dark:border-slate-800 pointer-events-none';

const NfseInvoiceCard: React.FC<NfseInvoiceCardProps> = ({ invoice: inv, info, ctx }) => {
  const [expanded, setExpanded] = useState(false);
  const statusCfg = NFSE_STATUS_BADGE_MAP[inv.status] || NFSE_STATUS_BADGE_MAP.rascunho;
  const actions = buildCardActions(inv, ctx);
  const dpsLabel = `DPS ${inv.dps_series}/${inv.dps_number ?? '-'}`;
  const envLabel = inv.environment === 'producao' ? 'PROD' : 'HOM';

  return (
    // O drop-shadow fica no wrapper porque a máscara (cavas) do <article> recortaria um box-shadow.
    <div className="drop-shadow-sm">
    <article
      style={NOTCH_MASK_STYLE}
      className={`relative bg-white dark:bg-slate-900 glass-surface rounded-2xl border border-slate-200 dark:border-slate-800 border-t-[3px] ${
        STATUS_ACCENT_CLASS[inv.status] || STATUS_ACCENT_CLASS.rascunho
      } overflow-hidden`}
    >
      <div className="p-3.5 space-y-2.5">
        {/* Cabeçalho: número + ambiente | status */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {info.formattedNfseNum ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50/90 dark:bg-indigo-500/15 border border-indigo-200/80 dark:border-indigo-500/30 text-indigo-700 dark:text-indigo-300 font-mono text-xs font-bold tracking-wider tabular-nums">
                <span className="text-[10px] font-semibold opacity-60">Nº</span>
                {info.formattedNfseNum}
              </span>
            ) : (
              <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-[11px] font-semibold">
                Rascunho
              </span>
            )}
            <span className="font-mono text-[10px] text-slate-400 dark:text-slate-500">{envLabel}</span>
          </div>
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${statusCfg.className}`}
          >
            {inv.status === 'rejeitada' && <AlertTriangle size={11} />}
            {statusCfg.label}
          </span>
        </div>

        {/* Tomador + valor líquido */}
        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[10px] uppercase tracking-wider font-semibold text-slate-400 dark:text-slate-500">
              Tomador
            </div>
            <div className="text-[13px] font-bold text-slate-900 dark:text-white leading-snug truncate">
              {inv.recipient_name}
            </div>
            <Tooltip content={`Prestador: ${inv.emitter_name}`} position="bottom" className="block min-w-0">
              <div className="flex items-center gap-1 mt-0.5 text-[11px] text-slate-400 dark:text-slate-500 min-w-0">
                <Building2 size={11} className="shrink-0" />
                <span className="truncate">{inv.emitter_name}</span>
              </div>
            </Tooltip>
          </div>
          <div className="text-right shrink-0">
            <div className="text-[10px] uppercase tracking-wider font-semibold text-slate-400 dark:text-slate-500">
              Líquido
            </div>
            <div
              className={`text-sm font-bold tabular-nums leading-snug ${
                STATUS_NET_VALUE_CLASS[inv.status] || STATUS_NET_VALUE_CLASS.rascunho
              }`}
            >
              {formatCurrencyBRL(inv.net_amount)}
            </div>
          </div>
        </div>

        {/* Detalhes expansíveis */}
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          className="w-full flex items-center justify-between py-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer"
        >
          <span>{expanded ? 'Ocultar detalhes' : 'Ver detalhes'}</span>
          <ChevronDown size={14} className={`transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`} />
        </button>

        <div
          className={`grid transition-[grid-template-rows] duration-300 ease-out ${
            expanded ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
          }`}
        >
          <div className="overflow-hidden">
            <div className="space-y-3 pb-1">
              <div className="grid grid-cols-2 gap-x-3 gap-y-2.5">
                <DetailField label="Competência">{inv.competence}</DetailField>
                <DetailField label="Emissão">{formatIsoDateBr(inv.issue_date)}</DetailField>
                <DetailField label="Valor bruto">{formatCurrencyBRL(inv.gross_amount)}</DetailField>
                <DetailField label="DPS">
                  <span className="font-mono">{dpsLabel.replace('DPS ', '')}</span>
                </DetailField>
              </div>

              <div className="space-y-1 pt-2.5 border-t border-slate-200/80 dark:border-slate-800">
                <div className="text-[10px] uppercase tracking-wider font-semibold text-slate-400 dark:text-slate-500">
                  Documento do tomador
                </div>
                <div className="font-mono text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {formatCpfCnpjDisplay(inv.recipient_document)}
                </div>
                <CityLine value={info.recipientCityUf} />
                {info.intermediary && (
                  <button
                    type="button"
                    onClick={() =>
                      ctx.onShowIntermediary(
                        info.formattedNfseNum ? `NFS-e nº ${info.formattedNfseNum}` : dpsLabel,
                        info.intermediary as NfsePartyInfo
                      )
                    }
                    className="mt-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-violet-50 dark:bg-violet-500/15 border border-violet-200/80 dark:border-violet-500/30 text-violet-700 dark:text-violet-300 text-[10px] font-semibold hover:bg-violet-100 dark:hover:bg-violet-500/25 transition-colors cursor-pointer"
                  >
                    <Users size={10} className="shrink-0" />
                    <span>Intermediário</span>
                  </button>
                )}
              </div>

              <div className="space-y-1 pt-2.5 border-t border-slate-200/80 dark:border-slate-800">
                <div className="text-[10px] uppercase tracking-wider font-semibold text-slate-400 dark:text-slate-500">
                  Prestador
                </div>
                <div className="text-xs font-semibold text-slate-700 dark:text-slate-200 leading-snug">
                  {inv.emitter_name}
                </div>
                <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  {formatCpfCnpjDisplay(inv.emitter_cnpj)}
                </div>
                <CityLine value={info.emitterCityUf} />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Cavas laterais (recortes reais na máscara, funcionam sobre qualquer fundo/tema) */}
      <span
        aria-hidden
        className={NOTCH_RING_CLASS}
        style={{ left: -(NOTCH_RADIUS_PX + 1), bottom: ACTIONS_BAR_HEIGHT_PX - NOTCH_RADIUS_PX }}
      />
      <span
        aria-hidden
        className={NOTCH_RING_CLASS}
        style={{ right: -(NOTCH_RADIUS_PX + 1), bottom: ACTIONS_BAR_HEIGHT_PX - NOTCH_RADIUS_PX }}
      />

      {/* Barra de ações (divisória tracejada estilo recibo) */}
      <div
        className="px-1.5 grid gap-0.5 border-t border-dashed border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-950/30"
        style={{
          height: ACTIONS_BAR_HEIGHT_PX,
          gridTemplateColumns: `repeat(${actions.length}, minmax(0, 1fr))`,
        }}
      >
        {actions.map((action) => (
          <Tooltip key={action.key} content={action.tooltip} position="top" className="block min-w-0 h-full py-1.5">
            <button
              type="button"
              disabled={action.disabled}
              onClick={action.onClick}
              className={`w-full h-full flex flex-col items-center justify-center gap-1 rounded-lg disabled:opacity-50 transition-colors cursor-pointer ${action.colorClass}`}
            >
              {action.icon}
              <span className="text-[10px] font-medium leading-none truncate max-w-full">{action.label}</span>
            </button>
          </Tooltip>
        ))}
      </div>
    </article>
    </div>
  );
};

/**
 * Visão em Cards das notas fiscais (alternativa mobile-friendly à tabela).
 */
export const NfseInvoiceCardList: React.FC<NfseInvoiceCardListProps> = ({
  invoices,
  patterns,
  clients,
  ...actions
}) => (
  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3 pb-4">
    {invoices.map((inv) => (
      <NfseInvoiceCard
        key={inv.id}
        invoice={inv}
        info={resolveNfseInvoiceRowInfo(inv, patterns, clients)}
        ctx={actions}
      />
    ))}
  </div>
);
