import React from 'react';
import { AlertTriangle, Copy, Eye, MapPin, Pencil, Send, ShieldCheck, Trash2 } from 'lucide-react';
import { Tooltip } from '../ui/Tooltip';
import { NfsePattern } from './nfseTypes';
import { formatCpfCnpjDisplay } from './nfseCalculations';

export interface CredentialHealthInfo {
  status: 'valid' | 'expiring' | 'expired' | 'pending';
  label: string;
  tooltip: string;
  textClass: string;
}

export interface PatternMonthlyUsage {
  authorized: number;
  cancelled: number;
  used: number;
}

interface NfsePatternCardProps {
  pattern: NfsePattern;
  initials: string;
  regimeLabel: string;
  credentialHealth: CredentialHealthInfo;
  usage: PatternMonthlyUsage;
  currentYmDisplay: string;
  onCopyCnpj: (cnpj: string) => void;
  onEdit: (pattern: NfsePattern) => void;
  onDelete: (pattern: NfsePattern) => void;
  onEmit?: (pattern: NfsePattern) => void;
}

/** Quantidade máxima de itens exibidos nos tooltips de pré-visualização (o restante vira "+N"). */
const PREVIEW_MAX_ITEMS = 8;

const formatRate = (rate: number | null | undefined): string =>
  `${Number(rate || 0).toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}%`;

const PreviewTooltipList: React.FC<{
  title: string;
  total: number;
  children: React.ReactNode;
}> = ({ title, total, children }) => (
  <div className="max-w-[260px] py-0.5 space-y-1 text-left">
    <div className="text-[9px] font-bold uppercase tracking-wider text-slate-400 border-b border-slate-700/70 pb-0.5 mb-1">
      {title} ({total})
    </div>
    {children}
    {total > PREVIEW_MAX_ITEMS && (
      <div className="text-[10px] text-slate-400 pt-0.5">+{total - PREVIEW_MAX_ITEMS} não exibido(s)</div>
    )}
  </div>
);

const KpiCell: React.FC<{
  label: string;
  value: React.ReactNode;
  tooltip: React.ReactNode;
  valueClassName?: string;
}> = ({ label, value, tooltip, valueClassName = 'text-slate-900 dark:text-white' }) => (
  <Tooltip content={tooltip} position="top" className="block min-w-0">
    <div className="group/kpi min-w-0 px-1 cursor-help">
      <div className="flex items-center justify-center gap-1 text-[10px] text-slate-500 dark:text-slate-400">
        <span className="truncate">{label}</span>
        <Eye
          size={10}
          className="shrink-0 opacity-40 group-hover/kpi:opacity-100 group-hover/kpi:text-indigo-500 transition-opacity"
        />
      </div>
      <div className={`text-base font-extrabold tabular-nums leading-tight truncate ${valueClassName}`}>{value}</div>
    </div>
  </Tooltip>
);

const GLASS_PILL_CLASS =
  'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/15 border border-white/25 backdrop-blur-sm text-[11px] font-semibold text-white';

export const NfsePatternCard: React.FC<NfsePatternCardProps> = ({
  pattern,
  initials,
  regimeLabel,
  credentialHealth,
  usage,
  currentYmDisplay,
  onCopyCnpj,
  onEdit,
  onDelete,
  onEmit,
}) => {
  const isProd = pattern.environment === 'producao';
  const cityUf = [pattern.emitter_city, pattern.emitter_state].filter(Boolean).join('/');
  const primaryService = pattern.services.find((s) => s.is_default) || pattern.services[0] || null;

  const contracted =
    pattern.contracted_monthly_qty && pattern.contracted_monthly_qty > 0 ? pattern.contracted_monthly_qty : null;
  const quotaPercent = contracted ? Math.round((usage.used / contracted) * 100) : 0;
  const quotaBarWidth = contracted ? Math.min(100, quotaPercent) : 0;
  const quotaTone =
    quotaPercent >= 100
      ? { bar: 'bg-rose-500', text: 'text-rose-600 dark:text-rose-400' }
      : quotaPercent >= 80
        ? { bar: 'bg-amber-500', text: 'text-amber-600 dark:text-amber-400' }
        : { bar: 'bg-indigo-500', text: 'text-slate-800 dark:text-slate-100' };

  const servicesPreview = (
    <PreviewTooltipList title="Serviços cadastrados" total={pattern.services.length}>
      {pattern.services.length === 0 ? (
        <div className="text-slate-300">Nenhum serviço cadastrado</div>
      ) : (
        pattern.services.slice(0, PREVIEW_MAX_ITEMS).map((s, idx) => (
          <div key={s.id || idx} className="flex items-start gap-1.5 leading-snug">
            <span className="font-mono font-bold text-indigo-300 shrink-0">{s.national_code || 'Sem cód.'}</span>
            <span className="text-slate-200 whitespace-normal break-words line-clamp-2 flex-1">
              {s.service_title ? `— ${s.service_title}` : ''}
            </span>
            <span className="font-mono text-slate-400 shrink-0">
              {s.iss_operation_nature === 'exportacao' ? 'Export.' : formatRate(s.iss_rate)}
            </span>
          </div>
        ))
      )}
    </PreviewTooltipList>
  );

  const recipientsPreview = (
    <PreviewTooltipList title="Tomadores vinculados" total={pattern.recipients.length}>
      {pattern.recipients.length === 0 ? (
        <div className="text-slate-300">Nenhum tomador pré-cadastrado</div>
      ) : (
        pattern.recipients.slice(0, PREVIEW_MAX_ITEMS).map((r, idx) => (
          <div key={r.id || idx} className="leading-snug">
            <div className="font-semibold text-slate-100 whitespace-normal break-words line-clamp-1">
              {r.legal_name || 'Sem nome'}
            </div>
            <div className="font-mono text-[10px] text-slate-400">
              {r.document_type === 'NIF' ? `NIF ${r.document_number}` : formatCpfCnpjDisplay(r.document_number)}
            </div>
          </div>
        ))
      )}
    </PreviewTooltipList>
  );

  const principalPreview = primaryService ? (
    <div className="max-w-[240px] whitespace-normal leading-snug text-left">
      <span className="text-slate-400">Serviço principal: </span>
      <span className="font-mono font-bold text-indigo-300">{primaryService.national_code || 'Sem cód.'}</span>
      {primaryService.service_title ? ` — ${primaryService.service_title}` : ''}
    </div>
  ) : (
    'Nenhum serviço principal configurado'
  );

  return (
    <article className="group bg-white dark:bg-slate-900 glass-surface rounded-2xl border border-slate-200 dark:border-slate-800 hover:border-indigo-300 dark:hover:border-indigo-500/40 shadow-sm hover:shadow-lg transition-all duration-200 overflow-hidden flex flex-col">
      {/* CABEÇALHO EM GRADIENTE (por ambiente) */}
      <div
        className={`relative text-white p-4 pb-12 bg-gradient-to-br ${
          isProd
            ? 'from-emerald-600/85 via-teal-600/85 to-indigo-600/85'
            : 'from-amber-600/85 via-orange-600/85 to-rose-600/85'
        }`}
      >
        <div className="pointer-events-none absolute -right-8 -top-8 w-32 h-32 rounded-full bg-white/10" />
        <div className="pointer-events-none absolute right-12 top-14 w-16 h-16 rounded-full bg-white/[0.07]" />

        <div className="relative flex items-start justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-12 h-12 shrink-0 rounded-2xl bg-white/15 border border-white/30 backdrop-blur-sm flex items-center justify-center text-sm font-black">
              {initials}
            </div>
            <div className="min-w-0">
              <Tooltip content={pattern.emitter_company_name} position="top" className="block min-w-0">
                <h3 className="text-sm font-bold leading-snug truncate">{pattern.emitter_company_name}</h3>
              </Tooltip>
              {cityUf && (
                <div className="flex items-center gap-1 text-xs text-white/85 mt-0.5 min-w-0">
                  <MapPin size={11} className="shrink-0" />
                  <span className="truncate">{cityUf}</span>
                </div>
              )}
            </div>
          </div>

          <Tooltip content="Excluir padrão" position="top">
            <button
              type="button"
              onClick={() => onDelete(pattern)}
              className="shrink-0 p-1.5 rounded-lg text-white/75 hover:text-white hover:bg-white/15 transition-colors cursor-pointer"
            >
              <Trash2 size={14} />
            </button>
          </Tooltip>
        </div>

        <div className="relative flex flex-wrap items-center gap-1.5 mt-3">
          <span className={GLASS_PILL_CLASS}>
            <span className="w-1.5 h-1.5 rounded-full bg-white" />
            {isProd ? 'Produção' : 'Homologação'}
          </span>
          <span className={`${GLASS_PILL_CLASS} max-w-[200px]`}>
            <span className="truncate">{regimeLabel}</span>
          </span>
        </div>
      </div>

      {/* KPIs FLUTUANTES (com pré-visualização por tooltip) */}
      <div className="px-3 -mt-8 relative z-10">
        <div className="grid grid-cols-3 divide-x divide-slate-200/80 dark:divide-slate-700/60 text-center py-2.5 rounded-2xl bg-white dark:bg-slate-900 glass-control-pill border border-slate-200 dark:border-slate-800 shadow-lg shadow-slate-900/5 dark:shadow-black/30">
          <KpiCell label="Serviços" value={pattern.services.length} tooltip={servicesPreview} />
          <KpiCell label="Tomadores" value={pattern.recipients.length} tooltip={recipientsPreview} />
          <KpiCell
            label="Principal"
            value={primaryService ? formatRate(primaryService.iss_rate) : '—'}
            tooltip={principalPreview}
            valueClassName="text-indigo-600 dark:text-indigo-400"
          />
        </div>
      </div>

      {/* CORPO: CNPJ, DPS, cota e credencial */}
      <div className="p-4 space-y-3 flex-1">
        <div className="flex items-center justify-between gap-2 text-xs">
          <Tooltip content="Clique para copiar o CNPJ" position="top">
            <button
              type="button"
              onClick={() => onCopyCnpj(pattern.emitter_cnpj)}
              className="inline-flex items-center gap-1.5 font-mono font-semibold text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 transition-colors cursor-pointer"
            >
              <span>{formatCpfCnpjDisplay(pattern.emitter_cnpj)}</span>
              <Copy size={11} className="opacity-60" />
            </button>
          </Tooltip>
          <Tooltip content="Série e próximo número sequencial de DPS" position="top">
            <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums cursor-help">
              DPS {pattern.dps_series}/{pattern.dps_next_number}
            </span>
          </Tooltip>
        </div>

        {contracted ? (
          <Tooltip
            content={`Competência ${currentYmDisplay} (${isProd ? 'Produção' : 'Homologação'}): ${usage.authorized} autorizada(s) + ${usage.cancelled} cancelada(s) de ${contracted} contratada(s)`}
            position="top"
            className="block w-full"
          >
            <div className="w-full space-y-1.5 cursor-help">
              <div className="flex items-center justify-between gap-3 text-[11px]">
                <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400 min-w-0">
                  <span className="font-medium truncate">Cota mensal</span>
                  <span className="px-1.5 py-0.5 rounded bg-slate-100/80 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/70 font-mono text-[10px] font-semibold text-slate-600 dark:text-slate-300 shrink-0 tabular-nums">
                    {currentYmDisplay}
                  </span>
                </span>
                <span className={`font-mono font-bold tabular-nums shrink-0 ${quotaTone.text}`}>
                  {usage.used}/{contracted}
                  <span className="font-sans font-normal text-slate-500 dark:text-slate-400"> • {quotaPercent}%</span>
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-slate-200/70 dark:bg-slate-800/70 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${quotaTone.bar}`}
                  style={{ width: `${quotaBarWidth}%` }}
                />
              </div>
            </div>
          </Tooltip>
        ) : (
          <div className="w-full flex items-center justify-between gap-3 text-[11px]">
            <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400 min-w-0">
              <span className="font-medium truncate">Cota mensal</span>
              <span className="px-1.5 py-0.5 rounded bg-slate-100/80 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/70 font-mono text-[10px] font-semibold text-slate-600 dark:text-slate-300 shrink-0 tabular-nums">
                {currentYmDisplay}
              </span>
            </span>
            <span className="font-semibold text-slate-600 dark:text-slate-300 shrink-0">
              {usage.used > 0 ? `${usage.used} emitida(s) • Livre` : 'Livre (sem limite)'}
            </span>
          </div>
        )}

        <Tooltip content={credentialHealth.tooltip} position="top" className="block min-w-0">
          <span
            className={`inline-flex items-center gap-1.5 text-[11px] font-semibold max-w-full cursor-help ${credentialHealth.textClass}`}
          >
            {credentialHealth.status === 'valid' ? (
              <ShieldCheck size={13} className="shrink-0" />
            ) : (
              <AlertTriangle size={13} className="shrink-0" />
            )}
            <span className="truncate">{credentialHealth.label}</span>
          </span>
        </Tooltip>
      </div>

      {/* RODAPÉ: ações */}
      <div className="px-3 pb-3 flex items-center gap-2">
        {onEmit && (
          <button
            type="button"
            onClick={() => onEmit(pattern)}
            className="flex-1 h-9 rounded-xl inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-white bg-gradient-to-r from-indigo-600 to-indigo-500 hover:brightness-110 shadow-md shadow-indigo-600/25 transition-all cursor-pointer"
          >
            <Send size={14} />
            Emitir NFS-e
          </button>
        )}
        <Tooltip content="Editar padrão" position="top">
          <button
            type="button"
            onClick={() => onEdit(pattern)}
            className="w-9 h-9 rounded-xl inline-flex items-center justify-center text-slate-500 dark:text-slate-300 bg-white/60 dark:bg-slate-900/40 glass-control-pill border border-slate-200 dark:border-slate-700 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <Pencil size={14} />
          </button>
        </Tooltip>
      </div>
    </article>
  );
};
