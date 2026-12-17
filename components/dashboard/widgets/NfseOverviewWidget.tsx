import React, { useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  DollarSign,
  Eye,
  EyeOff,
  FileCheck2,
  Minus,
  RotateCcw,
  Search,
  TrendingDown,
  TrendingUp,
  Users,
} from 'lucide-react';
import { WidgetContainer } from '../WidgetContainer';
import { NfseLucideIcon } from '../../nfse/NfseLucideIcon';
import { Tooltip } from '../../ui/Tooltip';
import { Input } from '../../ui/Input';
import { supabase } from '../../../utils/supabaseClient';
import { formatCpfCnpjDisplay, formatCurrencyBRL } from '../../nfse/nfseCalculations';

interface Props {
  orgId: string;
  onRemove?: () => void;
}

type PresetPeriod = '1m' | '3m' | '6m' | '12m' | 'ytd' | 'custom';
type InternalTab = 'providers' | 'evolution' | 'summary';
type ProviderQuotaFilter = 'all' | 'exceeded' | 'with_quota';
type EvolutionMetric = 'qty' | 'amount';

interface RawPatternRow {
  id: string;
  emitter_company_name: string;
  emitter_cnpj: string;
  environment: string;
  contracted_monthly_qty: number | null;
  is_active: boolean;
}

interface RawInvoiceRow {
  id: string;
  pattern_id: string;
  emitter_name: string;
  emitter_cnpj: string;
  recipient_name: string;
  recipient_document: string;
  environment: string;
  status: string;
  competence: string;
  issue_date: string | null;
  gross_amount: number | null;
  net_amount: number | null;
  iss_amount: number | null;
  irrf_amount: number | null;
  inss_amount: number | null;
  csrf_amount: number | null;
  ibs_cbs_total_amount: number | null;
}

interface RecipientBreakdown {
  key: string;
  name: string;
  document: string;
  authorizedCount: number;
  cancelledCount: number;
  quotaCount: number;
  grossAmount: number;
}

interface ProviderSummary {
  key: string;
  patternId: string | null;
  name: string;
  cnpj: string;
  contractedMonthlyQty: number | null;
  contractedPeriodQty: number | null;
  authorizedCount: number;
  cancelledCount: number;
  quotaCount: number;
  exceededQty: number;
  usagePercent: number | null;
  grossAmount: number;
  netAmount: number;
  recipients: RecipientBreakdown[];
}

const STORAGE_KEY_SHOW_CARDS = 'widget_nfse_overview_show_cards';

const MONTH_SHORT = [
  'Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun',
  'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez',
];

const MONTH_FULL = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];

const getCurrentMonth = (): string => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

const getPastMonth = (monthsAgo: number): string => {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() - monthsAgo + 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

const shiftYearMonth = (ym: string, deltaMonths: number): string => {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, (m || 1) - 1 + deltaMonths, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

const normalizeYm = (raw?: string | null): string => {
  const val = String(raw || '').trim();
  if (/^\d{4}-\d{2}$/.test(val)) return val;
  const br = val.match(/^(\d{2})\/(\d{4})$/);
  if (br) return `${br[2]}-${br[1]}`;
  if (/^\d{4}-\d{2}-\d{2}/.test(val)) return val.slice(0, 7);
  return '';
};

const formatMonthShort = (ym: string): string => {
  if (!ym || !ym.includes('-')) return ym;
  const [year, month] = ym.split('-');
  const idx = parseInt(month, 10) - 1;
  return `${MONTH_SHORT[idx] || month}/${year.slice(-2)}`;
};

const formatFullMonthLabel = (ym: string): string => {
  if (!ym || !ym.includes('-')) return ym;
  const [year, month] = ym.split('-');
  const idx = parseInt(month, 10) - 1;
  return `${MONTH_FULL[idx] || month} de ${year}`;
};

const generateMonthSequence = (startYM: string, endYM: string): string[] => {
  if (!startYM || !endYM) return [];
  const [sYear, sMonth] = startYM.split('-').map(Number);
  const [eYear, eMonth] = endYM.split('-').map(Number);

  const list: string[] = [];
  const cur = new Date(sYear, sMonth - 1, 1);
  const target = new Date(eYear, eMonth - 1, 1);

  let guard = 0;
  while (cur <= target && guard < 60) {
    list.push(`${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}`);
    cur.setMonth(cur.getMonth() + 1);
    guard++;
  }
  return list;
};

const CustomChartTooltip = ({ active, payload, metric }: any) => {
  if (!active || !payload || !payload.length) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 rounded-xl shadow-lg min-w-[185px]">
      <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-2 flex items-center gap-1.5 border-b border-slate-100 dark:border-slate-800 pb-1.5">
        <Calendar size={12} className="text-indigo-500 dark:text-indigo-400 shrink-0" />
        <span>{row.fullLabel}</span>
      </p>
      <div className="space-y-1.5 text-xs tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
            <span className="w-2 h-2 rounded-full bg-indigo-500 shrink-0" />
            Na Cota
          </span>
          <span className="font-bold text-indigo-600 dark:text-indigo-400">{row.quotaCount}</span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
            <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
            Autorizadas
          </span>
          <span className="font-bold text-emerald-600 dark:text-emerald-400">{row.authorizedCount}</span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
            <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0" />
            Canceladas
          </span>
          <span className="font-bold text-rose-600 dark:text-rose-400">{row.cancelledCount}</span>
        </div>
        <div className="flex items-center justify-between gap-4 pt-1.5 border-t border-slate-100 dark:border-slate-800 font-bold">
          <span className="text-slate-700 dark:text-slate-200">
            {metric === 'amount' ? 'Faturamento' : 'Bruto Aut.'}
          </span>
          <span className="text-slate-900 dark:text-white">{formatCurrencyBRL(row.grossAmount)}</span>
        </div>
      </div>
    </div>
  );
};

export const NfseOverviewWidget: React.FC<Props> = ({ orgId, onRemove }) => {
  const [showCards, setShowCards] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_SHOW_CARDS);
      return saved !== null ? saved === 'true' : true;
    } catch {
      return true;
    }
  });

  const [preset, setPreset] = useState<PresetPeriod>('1m');
  const [startMonth, setStartMonth] = useState<string>(getCurrentMonth);
  const [endMonth, setEndMonth] = useState<string>(getCurrentMonth);
  const [isFilterExpanded, setIsFilterExpanded] = useState(false);

  const [activeTab, setActiveTab] = useState<InternalTab>('providers');
  const [providerSearch, setProviderSearch] = useState('');
  const [providerFilter, setProviderFilter] = useState<ProviderQuotaFilter>('all');
  const [expandedProviders, setExpandedProviders] = useState<Record<string, boolean>>({});
  const [evolutionMetric, setEvolutionMetric] = useState<EvolutionMetric>('qty');

  const [patterns, setPatterns] = useState<RawPatternRow[]>([]);
  const [invoices, setInvoices] = useState<RawInvoiceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const toggleShowCards = () => {
    setShowCards((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(STORAGE_KEY_SHOW_CARDS, String(next));
      } catch {
        // Ignora erro de quota
      }
      return next;
    });
  };

  const applyPreset = (newPreset: PresetPeriod) => {
    setPreset(newPreset);
    const now = getCurrentMonth();
    setEndMonth(now);

    if (newPreset === '1m') {
      setStartMonth(now);
      setIsFilterExpanded(false);
    } else if (newPreset === '3m') {
      setStartMonth(getPastMonth(3));
      setIsFilterExpanded(false);
    } else if (newPreset === '6m') {
      setStartMonth(getPastMonth(6));
      setIsFilterExpanded(false);
    } else if (newPreset === '12m') {
      setStartMonth(getPastMonth(12));
      setIsFilterExpanded(false);
    } else if (newPreset === 'ytd') {
      const year = new Date().getFullYear();
      setStartMonth(`${year}-01`);
      setIsFilterExpanded(false);
    } else {
      setIsFilterExpanded(true);
    }
  };

  useEffect(() => {
    if (!orgId) return;
    let active = true;

    const loadData = async () => {
      setLoading(true);
      setError(null);
      try {
        const db = supabase as any;
        const [patternsRes, invoicesRes] = await Promise.all([
          db
            .from('nfse_patterns')
            .select('id, emitter_company_name, emitter_cnpj, environment, contracted_monthly_qty, is_active')
            .eq('org_id', orgId)
            .order('emitter_company_name', { ascending: true }),
          db
            .from('nfse_invoices')
            .select(
              'id, pattern_id, emitter_name, emitter_cnpj, recipient_name, recipient_document, environment, status, competence, issue_date, gross_amount, net_amount, iss_amount, irrf_amount, inss_amount, csrf_amount, ibs_cbs_total_amount'
            )
            .eq('org_id', orgId)
            .eq('environment', 'producao')
            .in('status', ['autorizada', 'cancelada']),
        ]);

        if (patternsRes.error) throw patternsRes.error;
        if (invoicesRes.error) throw invoicesRes.error;

        if (!active) return;
        setPatterns((patternsRes.data || []) as RawPatternRow[]);
        setInvoices((invoicesRes.data || []) as RawInvoiceRow[]);
      } catch (err: any) {
        if (!active) return;
        setError(err?.message || 'Não foi possível carregar os indicadores de NFS-e.');
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadData();
    return () => {
      active = false;
    };
  }, [orgId]);

  const {
    effectiveStart,
    effectiveEnd,
    monthsSeq,
    selectedMonths,
    previousMonths,
    monthsCount,
    periodLabel,
  } = useMemo(() => {
    let s = normalizeYm(startMonth) || getCurrentMonth();
    let e = normalizeYm(endMonth) || getCurrentMonth();
    if (s > e) {
      const tmp = s;
      s = e;
      e = tmp;
    }
    const seq = generateMonthSequence(s, e);
    const count = Math.max(1, seq.length);
    const prevEnd = shiftYearMonth(s, -1);
    const prevStart = shiftYearMonth(prevEnd, -(count - 1));
    const prevSeq = generateMonthSequence(prevStart, prevEnd);

    return {
      effectiveStart: s,
      effectiveEnd: e,
      monthsSeq: seq,
      selectedMonths: new Set(seq),
      previousMonths: new Set(prevSeq),
      monthsCount: count,
      periodLabel: s === e ? formatMonthShort(s) : `${formatMonthShort(s)} – ${formatMonthShort(e)}`,
    };
  }, [startMonth, endMonth]);

  const analytics = useMemo(() => {
    const periodInvoices = invoices.filter((inv) => {
      const ym = normalizeYm(inv.competence || inv.issue_date);
      return ym && selectedMonths.has(ym);
    });

    const prevPeriodInvoices = invoices.filter((inv) => {
      const ym = normalizeYm(inv.competence || inv.issue_date);
      return ym && previousMonths.has(ym);
    });

    const patternById = new Map<string, RawPatternRow>();
    const patternByCnpj = new Map<string, RawPatternRow>();
    patterns.forEach((p) => {
      patternById.set(p.id, p);
      if (p.emitter_cnpj) patternByCnpj.set(p.emitter_cnpj.replace(/\D/g, ''), p);
    });

    const providersMap = new Map<string, ProviderSummary>();

    patterns.forEach((p) => {
      if (p.environment !== 'producao') return;
      const monthlyQty = p.contracted_monthly_qty && p.contracted_monthly_qty > 0 ? p.contracted_monthly_qty : null;
      providersMap.set(p.id, {
        key: p.id,
        patternId: p.id,
        name: p.emitter_company_name,
        cnpj: p.emitter_cnpj,
        contractedMonthlyQty: monthlyQty,
        contractedPeriodQty: monthlyQty ? monthlyQty * monthsCount : null,
        authorizedCount: 0,
        cancelledCount: 0,
        quotaCount: 0,
        exceededQty: 0,
        usagePercent: monthlyQty ? 0 : null,
        grossAmount: 0,
        netAmount: 0,
        recipients: [],
      });
    });

    const providerRecipientsMap = new Map<string, Map<string, RecipientBreakdown>>();
    const globalRecipientsMap = new Map<
      string,
      RecipientBreakdown & { providers: Set<string> }
    >();

    let totalAuthorized = 0;
    let totalCancelled = 0;
    let totalGross = 0;
    let totalNet = 0;
    let totalIss = 0;
    let totalIrrf = 0;
    let totalInss = 0;
    let totalCsrf = 0;
    let totalIbsCbs = 0;

    periodInvoices.forEach((inv) => {
      const cleanCnpj = (inv.emitter_cnpj || '').replace(/\D/g, '');
      const matchedPattern =
        patternById.get(inv.pattern_id) || patternByCnpj.get(cleanCnpj) || null;
      const providerKey = matchedPattern?.id || cleanCnpj || inv.emitter_name;

      if (!providersMap.has(providerKey)) {
        const monthlyQty =
          matchedPattern?.contracted_monthly_qty && matchedPattern.contracted_monthly_qty > 0
            ? matchedPattern.contracted_monthly_qty
            : null;
        providersMap.set(providerKey, {
          key: providerKey,
          patternId: matchedPattern?.id || null,
          name: matchedPattern?.emitter_company_name || inv.emitter_name || 'Prestador',
          cnpj: matchedPattern?.emitter_cnpj || inv.emitter_cnpj || '',
          contractedMonthlyQty: monthlyQty,
          contractedPeriodQty: monthlyQty ? monthlyQty * monthsCount : null,
          authorizedCount: 0,
          cancelledCount: 0,
          quotaCount: 0,
          exceededQty: 0,
          usagePercent: monthlyQty ? 0 : null,
          grossAmount: 0,
          netAmount: 0,
          recipients: [],
        });
      }

      const provider = providersMap.get(providerKey)!;
      const isAuth = inv.status === 'autorizada';
      const isCanc = inv.status === 'cancelada';
      const gross = isAuth ? Number(inv.gross_amount) || 0 : 0;
      const net = isAuth ? Number(inv.net_amount) || 0 : 0;

      if (isAuth) {
        provider.authorizedCount += 1;
        totalAuthorized += 1;
        totalGross += gross;
        totalNet += net;
        totalIss += Number(inv.iss_amount) || 0;
        totalIrrf += Number(inv.irrf_amount) || 0;
        totalInss += Number(inv.inss_amount) || 0;
        totalCsrf += Number(inv.csrf_amount) || 0;
        totalIbsCbs += Number(inv.ibs_cbs_total_amount) || 0;
      } else if (isCanc) {
        provider.cancelledCount += 1;
        totalCancelled += 1;
      }

      provider.quotaCount = provider.authorizedCount + provider.cancelledCount;
      provider.grossAmount += gross;
      provider.netAmount += net;

      const recDocClean = (inv.recipient_document || '').replace(/\D/g, '');
      const recKey = recDocClean || (inv.recipient_name || 'Tomador').toLowerCase();
      if (!providerRecipientsMap.has(providerKey)) {
        providerRecipientsMap.set(providerKey, new Map());
      }
      const pRecMap = providerRecipientsMap.get(providerKey)!;
      if (!pRecMap.has(recKey)) {
        pRecMap.set(recKey, {
          key: recKey,
          name: inv.recipient_name || 'Tomador não informado',
          document: inv.recipient_document || '',
          authorizedCount: 0,
          cancelledCount: 0,
          quotaCount: 0,
          grossAmount: 0,
        });
      }
      const pRec = pRecMap.get(recKey)!;
      if (isAuth) pRec.authorizedCount += 1;
      if (isCanc) pRec.cancelledCount += 1;
      pRec.quotaCount = pRec.authorizedCount + pRec.cancelledCount;
      pRec.grossAmount += gross;

      if (!globalRecipientsMap.has(recKey)) {
        globalRecipientsMap.set(recKey, {
          key: recKey,
          name: inv.recipient_name || 'Tomador não informado',
          document: inv.recipient_document || '',
          authorizedCount: 0,
          cancelledCount: 0,
          quotaCount: 0,
          grossAmount: 0,
          providers: new Set(),
        });
      }
      const gRec = globalRecipientsMap.get(recKey)!;
      if (isAuth) gRec.authorizedCount += 1;
      if (isCanc) gRec.cancelledCount += 1;
      gRec.quotaCount = gRec.authorizedCount + gRec.cancelledCount;
      gRec.grossAmount += gross;
      gRec.providers.add(provider.name);
    });

    let providersExceededCount = 0;
    let totalExceededNotes = 0;
    let totalContractedCapacity = 0;

    const providersList: ProviderSummary[] = Array.from(providersMap.values())
      .map((p) => {
        const recList = Array.from(providerRecipientsMap.get(p.key)?.values() || []).sort(
          (a, b) => b.quotaCount - a.quotaCount || b.grossAmount - a.grossAmount
        );
        const contracted = p.contractedPeriodQty;
        const exceeded = contracted ? Math.max(0, p.quotaCount - contracted) : 0;
        const usagePercent = contracted ? Math.round((p.quotaCount / contracted) * 100) : null;

        if (contracted) totalContractedCapacity += contracted;
        if (exceeded > 0) {
          providersExceededCount += 1;
          totalExceededNotes += exceeded;
        }

        return {
          ...p,
          exceededQty: exceeded,
          usagePercent,
          recipients: recList,
        };
      })
      .sort((a, b) => {
        if (b.exceededQty !== a.exceededQty) return b.exceededQty - a.exceededQty;
        if (b.quotaCount !== a.quotaCount) return b.quotaCount - a.quotaCount;
        return a.name.localeCompare(b.name, 'pt-BR');
      });

    const topRecipients = Array.from(globalRecipientsMap.values())
      .map((r) => ({ ...r, providerCount: r.providers.size }))
      .sort((a, b) => b.quotaCount - a.quotaCount || b.grossAmount - a.grossAmount);

    const totalQuotaNotes = totalAuthorized + totalCancelled;
    const prevQuotaNotes = prevPeriodInvoices.length;
    const prevGross = prevPeriodInvoices.reduce(
      (acc, inv) => acc + (inv.status === 'autorizada' ? Number(inv.gross_amount) || 0 : 0),
      0
    );

    const qtyTrendPercent =
      prevQuotaNotes > 0
        ? Math.round(((totalQuotaNotes - prevQuotaNotes) / prevQuotaNotes) * 100)
        : totalQuotaNotes > 0
          ? 100
          : 0;

    const grossTrendPercent =
      prevGross > 0
        ? Math.round(((totalGross - prevGross) / prevGross) * 100)
        : totalGross > 0
          ? 100
          : 0;

    const avgTicket = totalAuthorized > 0 ? totalGross / totalAuthorized : 0;
    const authRate = totalQuotaNotes > 0 ? Math.round((totalAuthorized / totalQuotaNotes) * 100) : 0;
    const cancRate = totalQuotaNotes > 0 ? Math.max(0, 100 - authRate) : 0;
    const activeProvidersInPeriod = providersList.filter((p) => p.quotaCount > 0).length;

    return {
      totalAuthorized,
      totalCancelled,
      totalQuotaNotes,
      prevQuotaNotes,
      qtyTrendPercent,
      totalGross,
      totalNet,
      grossTrendPercent,
      avgTicket,
      authRate,
      cancRate,
      providersExceededCount,
      totalExceededNotes,
      totalContractedCapacity,
      activeProvidersInPeriod,
      uniqueRecipientsCount: topRecipients.length,
      providersList,
      topRecipients,
      taxes: {
        iss: totalIss,
        irrf: totalIrrf,
        inss: totalInss,
        csrf: totalCsrf,
        ibsCbs: totalIbsCbs,
      },
    };
  }, [invoices, patterns, selectedMonths, previousMonths, monthsCount]);

  // Gráfico de evolução: usa o intervalo selecionado (ou janela mínima de 6 meses terminando em effectiveEnd quando 1M)
  const evolutionData = useMemo(() => {
    const timeline =
      monthsSeq.length >= 2
        ? monthsSeq
        : generateMonthSequence(shiftYearMonth(effectiveEnd, -5), effectiveEnd);

    const grouped = new Map<
      string,
      { authorizedCount: number; cancelledCount: number; grossAmount: number }
    >();
    timeline.forEach((ym) =>
      grouped.set(ym, { authorizedCount: 0, cancelledCount: 0, grossAmount: 0 })
    );

    invoices.forEach((inv) => {
      const ym = normalizeYm(inv.competence || inv.issue_date);
      const bucket = grouped.get(ym);
      if (!bucket) return;
      if (inv.status === 'autorizada') {
        bucket.authorizedCount += 1;
        bucket.grossAmount += Number(inv.gross_amount) || 0;
      } else if (inv.status === 'cancelada') {
        bucket.cancelledCount += 1;
      }
    });

    return timeline.map((ym) => {
      const b = grouped.get(ym)!;
      return {
        ym,
        shortLabel: formatMonthShort(ym),
        fullLabel: formatFullMonthLabel(ym),
        authorizedCount: b.authorizedCount,
        cancelledCount: b.cancelledCount,
        quotaCount: b.authorizedCount + b.cancelledCount,
        grossAmount: Number(b.grossAmount.toFixed(2)),
      };
    });
  }, [invoices, monthsSeq, effectiveEnd]);

  const filteredProviders = useMemo(() => {
    const q = providerSearch.trim().toLowerCase();
    const qDigits = q.replace(/\D/g, '');
    return analytics.providersList.filter((p) => {
      if (providerFilter === 'exceeded' && p.exceededQty <= 0) return false;
      if (providerFilter === 'with_quota' && !p.contractedPeriodQty) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (qDigits.length > 0 && p.cnpj.replace(/\D/g, '').includes(qDigits)) ||
        p.recipients.some((r) => r.name.toLowerCase().includes(q))
      );
    });
  }, [analytics.providersList, providerSearch, providerFilter]);

  const toggleExpandProvider = (key: string) => {
    setExpandedProviders((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const headerActionsNode = (
    <div
      className="flex items-center gap-1.5 no-drag"
      onMouseDown={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <Tooltip content="Exibe exclusivamente notas emitidas em ambiente de Produção" position="top">
        <span className="hidden md:inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[9px] font-bold uppercase tracking-wider bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-200/80 dark:border-emerald-500/30 cursor-help">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
          Produção
        </span>
      </Tooltip>

      <Tooltip
        content={showCards ? 'Ocultar resumo de métricas' : 'Exibir resumo de métricas'}
        position="top"
      >
        <button
          type="button"
          onClick={toggleShowCards}
          className={`h-6 w-6 flex items-center justify-center rounded-md transition-colors shrink-0 cursor-pointer ${
            showCards
              ? 'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400'
              : 'text-slate-400 hover:text-slate-700 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
          aria-label={showCards ? 'Ocultar métricas' : 'Exibir métricas'}
        >
          {showCards ? <Eye size={13} strokeWidth={2.2} /> : <EyeOff size={13} strokeWidth={2.2} />}
        </button>
      </Tooltip>

      <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg border border-slate-200 dark:border-slate-700">
        {(
          [
            { id: '1m', label: '1M' },
            { id: '3m', label: '3M' },
            { id: '6m', label: '6M' },
            { id: '12m', label: '12M' },
            { id: 'ytd', label: 'Ano' },
          ] as const
        ).map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => applyPreset(opt.id)}
            className={`px-1.5 sm:px-2 py-0.5 text-[10px] font-bold rounded-md transition-all cursor-pointer ${
              preset === opt.id
                ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      <Tooltip
        content={isFilterExpanded ? 'Ocultar intervalo de competência' : 'Definir intervalo de competência'}
        position="top"
      >
        <button
          type="button"
          onClick={() => setIsFilterExpanded((prev) => !prev)}
          className={`h-6 px-2 rounded-lg border text-[10px] font-bold transition-all inline-flex items-center gap-1 shadow-xs shrink-0 cursor-pointer ${
            isFilterExpanded || preset === 'custom'
              ? 'bg-indigo-50 dark:bg-indigo-500/20 border-indigo-300 dark:border-indigo-500/50 text-indigo-700 dark:text-indigo-300'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-indigo-300 dark:hover:border-indigo-500/50 hover:text-indigo-600 dark:hover:text-indigo-300 hover:bg-indigo-50/40 dark:hover:bg-indigo-500/10'
          }`}
          aria-label="Definir intervalo de competência"
        >
          <Calendar size={11} className="text-indigo-500 dark:text-indigo-400 shrink-0" />
          <span className="hidden sm:inline">Período</span>
        </button>
      </Tooltip>
    </div>
  );

  return (
    <WidgetContainer
      title="CONTROLE DE NFS-e & FRANQUIAS"
      icon={<NfseLucideIcon size={18} />}
      onRemove={onRemove}
      headerActions={headerActionsNode}
    >
      <div className="flex-1 flex flex-col min-h-0 space-y-2.5 overflow-hidden">
        {/* Filtro de intervalo de competência (mesmo padrão da Carteira de Clientes) */}
        {isFilterExpanded && (
          <div className="flex flex-wrap items-center gap-2 p-2 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-800 animate-in fade-in slide-in-from-top-1 duration-200 shrink-0">
            <div className="flex items-center gap-1.5 flex-1 min-w-[130px]">
              <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase shrink-0">
                De:
              </span>
              <Input
                type="month"
                value={startMonth}
                onChange={(e) => {
                  setStartMonth(e.target.value);
                  setPreset('custom');
                }}
                containerClassName="flex-1 min-w-0"
                className="!h-8 !py-1 !text-xs font-semibold"
                aria-label="Competência inicial"
              />
            </div>
            <div className="flex items-center gap-1.5 flex-1 min-w-[130px]">
              <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase shrink-0">
                Até:
              </span>
              <Input
                type="month"
                value={endMonth}
                onChange={(e) => {
                  setEndMonth(e.target.value);
                  setPreset('custom');
                }}
                containerClassName="flex-1 min-w-0"
                className="!h-8 !py-1 !text-xs font-semibold"
                aria-label="Competência final"
              />
            </div>
            <Tooltip content="Redefinir para competência atual (1M)" position="top">
              <button
                type="button"
                onClick={() => applyPreset('1m')}
                className="h-8 w-8 flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-500 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0 cursor-pointer"
                aria-label="Redefinir competência"
              >
                <RotateCcw size={13} />
              </button>
            </Tooltip>
          </div>
        )}

        {loading ? (
          <div className="flex-1 flex flex-col justify-center animate-pulse space-y-2.5">
            <div className="grid grid-cols-[repeat(auto-fit,minmax(140px,1fr))] gap-2">
              <div className="h-16 bg-slate-100 dark:bg-slate-800 rounded-xl" />
              <div className="h-16 bg-slate-100 dark:bg-slate-800 rounded-xl" />
              <div className="h-16 bg-slate-100 dark:bg-slate-800 rounded-xl" />
              <div className="h-16 bg-slate-100 dark:bg-slate-800 rounded-xl" />
            </div>
            <div className="h-10 bg-slate-100 dark:bg-slate-800 rounded-xl" />
            <div className="flex-1 min-h-[150px] bg-slate-100 dark:bg-slate-800 rounded-xl" />
          </div>
        ) : error ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
            <AlertTriangle size={18} className="text-rose-500 mb-1" />
            <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{error}</p>
          </div>
        ) : (
          <>
            {/* 1. RESUMO MACRO COMPACTO (ESTILO CARTEIRA DE CLIENTES — OCULTÁVEL PELO OLHO) */}
            {showCards && (
              <div className="space-y-2 animate-in fade-in duration-200 shrink-0">
                <div className="grid grid-cols-[repeat(auto-fit,minmax(145px,1fr))] gap-2">
                  {/* Card 1: Notas na Cota */}
                  <button
                    type="button"
                    onClick={() => {
                      setEvolutionMetric('qty');
                      setActiveTab('evolution');
                    }}
                    className="group text-left p-2.5 sm:p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-300 dark:hover:border-indigo-500/50 hover:shadow-sm rounded-xl flex flex-col justify-between min-w-0 transition-all cursor-pointer focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                  >
                    <div className="flex items-center justify-between gap-1.5 w-full">
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate flex items-center gap-1">
                        <FileCheck2 size={12} className="text-indigo-500 shrink-0" />
                        Notas na Cota
                      </span>
                      <Tooltip
                        content={`Comparado ao período anterior (${analytics.prevQuotaNotes} notas). Autorizadas: ${analytics.totalAuthorized} • Canceladas: ${analytics.totalCancelled}`}
                        position="top"
                      >
                        <span
                          className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md text-[10px] font-semibold tabular-nums shrink-0 ${
                            analytics.qtyTrendPercent > 0
                              ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                              : analytics.qtyTrendPercent < 0
                                ? 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-400'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {analytics.qtyTrendPercent > 0 ? (
                            <TrendingUp size={10} />
                          ) : analytics.qtyTrendPercent < 0 ? (
                            <TrendingDown size={10} />
                          ) : (
                            <Minus size={10} />
                          )}
                          {analytics.qtyTrendPercent > 0 ? `+${analytics.qtyTrendPercent}%` : `${analytics.qtyTrendPercent}%`}
                        </span>
                      </Tooltip>
                    </div>
                    <div className="mt-1 flex items-baseline justify-between gap-1.5 w-full">
                      <span className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100 tabular-nums">
                        {analytics.totalQuotaNotes}
                      </span>
                      <span className="text-[10px] text-slate-400 dark:text-slate-500 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 truncate tabular-nums inline-flex items-center gap-0.5 transition-colors">
                        {analytics.totalAuthorized} aut · {analytics.totalCancelled} canc
                        <ChevronRight size={10} className="opacity-60 group-hover:translate-x-0.5 transition-transform shrink-0" />
                      </span>
                    </div>
                  </button>

                  {/* Card 2: Volume Emitido */}
                  <button
                    type="button"
                    onClick={() => {
                      setEvolutionMetric('amount');
                      setActiveTab('evolution');
                    }}
                    className="group text-left p-2.5 sm:p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-emerald-300 dark:hover:border-emerald-500/50 hover:shadow-sm rounded-xl flex flex-col justify-between min-w-0 transition-all cursor-pointer focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                  >
                    <div className="flex items-center justify-between gap-1.5 w-full">
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate flex items-center gap-1">
                        <DollarSign size={12} className="text-emerald-500 shrink-0" />
                        Volume Emitido
                      </span>
                      <Tooltip
                        content={`Líquido autorizado: ${formatCurrencyBRL(analytics.totalNet)} • Ticket médio: ${formatCurrencyBRL(analytics.avgTicket)}`}
                        position="top"
                      >
                        <span className="px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 tabular-nums shrink-0">
                          {analytics.grossTrendPercent > 0 ? `+${analytics.grossTrendPercent}%` : `${analytics.grossTrendPercent}%`}
                        </span>
                      </Tooltip>
                    </div>
                    <div className="mt-1 flex items-baseline justify-between gap-1.5 w-full">
                      <span className="text-base sm:text-lg font-bold tracking-tight text-emerald-600 dark:text-emerald-400 tabular-nums truncate">
                        {formatCurrencyBRL(analytics.totalGross)}
                      </span>
                      <span className="text-[10px] text-slate-400 dark:text-slate-500 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 truncate inline-flex items-center gap-0.5 transition-colors shrink-0">
                        evolução
                        <ChevronRight size={10} className="opacity-60 group-hover:translate-x-0.5 transition-transform shrink-0" />
                      </span>
                    </div>
                  </button>

                  {/* Card 3: Excedentes da Franquia */}
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('providers');
                      setProviderFilter(analytics.totalExceededNotes > 0 ? 'exceeded' : 'with_quota');
                    }}
                    className={`group text-left p-2.5 sm:p-3 bg-white dark:bg-slate-900 border hover:shadow-sm rounded-xl flex flex-col justify-between min-w-0 transition-all cursor-pointer focus:outline-none focus:ring-2 focus:ring-indigo-500/40 ${
                      analytics.totalExceededNotes > 0
                        ? 'border-rose-200 dark:border-rose-500/40 hover:border-rose-400 dark:hover:border-rose-400'
                        : 'border-slate-200 dark:border-slate-800 hover:border-emerald-300 dark:hover:border-emerald-500/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5 w-full">
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate flex items-center gap-1">
                        {analytics.totalExceededNotes > 0 ? (
                          <AlertTriangle size={12} className="text-rose-500 shrink-0" />
                        ) : (
                          <CheckCircle2 size={12} className="text-emerald-500 shrink-0" />
                        )}
                        Excedentes
                      </span>
                      <Tooltip
                        content={
                          analytics.totalContractedCapacity > 0
                            ? `Capacidade contratada no período (${periodLabel}): ${analytics.totalContractedCapacity} notas`
                            : 'Configure Qtde. Contratada nos Padrões NFS-e'
                        }
                        position="top"
                      >
                        <span
                          className={`px-1.5 py-0.5 rounded-md text-[10px] font-semibold tabular-nums shrink-0 ${
                            analytics.totalExceededNotes > 0
                              ? 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-400'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {analytics.providersExceededCount > 0
                            ? `${analytics.providersExceededCount} emp.`
                            : 'OK'}
                        </span>
                      </Tooltip>
                    </div>
                    <div className="mt-1 flex items-baseline justify-between gap-1.5 w-full">
                      <span
                        className={`text-lg sm:text-xl font-bold tracking-tight tabular-nums ${
                          analytics.totalExceededNotes > 0
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {analytics.totalExceededNotes > 0 ? `+${analytics.totalExceededNotes}` : '0'}
                      </span>
                      <span className="text-[10px] text-slate-400 dark:text-slate-500 group-hover:text-rose-600 dark:group-hover:text-rose-400 truncate inline-flex items-center gap-0.5 transition-colors">
                        {analytics.totalExceededNotes > 0 ? 'filtrar' : 'ver cotas'}
                        <ChevronRight size={10} className="opacity-60 group-hover:translate-x-0.5 transition-transform shrink-0" />
                      </span>
                    </div>
                  </button>

                  {/* Card 4: Tomadores Únicos */}
                  <button
                    type="button"
                    onClick={() => setActiveTab('summary')}
                    className="group text-left p-2.5 sm:p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-sky-300 dark:hover:border-sky-500/50 hover:shadow-sm rounded-xl flex flex-col justify-between min-w-0 transition-all cursor-pointer focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                  >
                    <div className="flex items-center justify-between gap-1.5 w-full">
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate flex items-center gap-1">
                        <Users size={12} className="text-sky-500 shrink-0" />
                        Tomadores
                      </span>
                      <Tooltip
                        content={`${analytics.activeProvidersInPeriod} prestador(es) emitiram no período (${periodLabel})`}
                        position="top"
                      >
                        <span className="px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-400 tabular-nums shrink-0">
                          {analytics.activeProvidersInPeriod} prest.
                        </span>
                      </Tooltip>
                    </div>
                    <div className="mt-1 flex items-baseline justify-between gap-1.5 w-full">
                      <span className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100 tabular-nums">
                        {analytics.uniqueRecipientsCount}
                      </span>
                      <span className="text-[10px] text-slate-400 dark:text-slate-500 group-hover:text-sky-600 dark:group-hover:text-sky-400 truncate inline-flex items-center gap-0.5 transition-colors">
                        ranking
                        <ChevronRight size={10} className="opacity-60 group-hover:translate-x-0.5 transition-transform shrink-0" />
                      </span>
                    </div>
                  </button>
                </div>

                {/* Barra compacta de Composição (Autorizadas vs Canceladas) — estilo Saúde da Carteira */}
                <div className="p-2.5 sm:px-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 mb-1.5">
                    <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                      Composição das Emissões ({periodLabel})
                    </span>
                    <div className="flex items-center gap-3 text-[10px] font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                      <span className="flex items-center gap-1">
                        <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                        Autorizadas: <strong className="text-slate-800 dark:text-slate-200">{analytics.totalAuthorized}</strong> ({analytics.authRate}%)
                      </span>
                      <span className="flex items-center gap-1">
                        <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0" />
                        Canceladas: <strong className="text-slate-800 dark:text-slate-200">{analytics.totalCancelled}</strong> ({analytics.cancRate}%)
                      </span>
                    </div>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex">
                    {analytics.totalQuotaNotes > 0 ? (
                      <>
                        <div
                          className="h-full bg-emerald-500 transition-all"
                          style={{ width: `${analytics.authRate}%` }}
                        />
                        {analytics.cancRate > 0 && (
                          <div
                            className="h-full bg-rose-500 transition-all"
                            style={{ width: `${analytics.cancRate}%` }}
                          />
                        )}
                      </>
                    ) : (
                      <div className="h-full w-full bg-slate-200/70 dark:bg-slate-700/60" />
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* 2. ABAS INTERNAS DO WIDGET */}
            <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/70 glass-chat-tab-bar">
                {(
                  [
                    { id: 'providers', label: 'Prestadores & Franquia' },
                    { id: 'evolution', label: 'Evolução Mensal' },
                    { id: 'summary', label: 'Tomadores & Tributos' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer ${
                      activeTab === tab.id
                        ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs glass-chat-tab-active'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {activeTab === 'providers' && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <div className="relative">
                    <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                    <input
                      type="text"
                      value={providerSearch}
                      onChange={(e) => setProviderSearch(e.target.value)}
                      placeholder="Buscar prestador ou tomador..."
                      className="h-7 w-44 sm:w-52 pl-7 pr-2.5 rounded-lg text-[11px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 placeholder:text-slate-400 glass-chat-field focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800/80 border border-slate-200/70 dark:border-slate-700/70 text-[10px] font-bold">
                    {(
                      [
                        { id: 'all', label: 'Todos' },
                        { id: 'exceeded', label: 'Excedidos' },
                        { id: 'with_quota', label: 'Com Cota' },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setProviderFilter(f.id)}
                        className={`px-2 py-1 rounded-md transition-colors cursor-pointer ${
                          providerFilter === f.id
                            ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                            : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {activeTab === 'evolution' && (
                <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800/80 border border-slate-200/70 dark:border-slate-700/70 text-[10px] font-bold">
                  <button
                    type="button"
                    onClick={() => setEvolutionMetric('qty')}
                    className={`px-2 py-1 rounded-md cursor-pointer ${
                      evolutionMetric === 'qty'
                        ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    Qtde. NFS-e
                  </button>
                  <button
                    type="button"
                    onClick={() => setEvolutionMetric('amount')}
                    className={`px-2 py-1 rounded-md cursor-pointer ${
                      evolutionMetric === 'amount'
                        ? 'bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-xs'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    Faturamento (R$)
                  </button>
                </div>
              )}
            </div>

            {/* 3. CONTEÚDO DA ABA ATIVA */}
            <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar pr-0.5">
              {/* ABA 1: PRESTADORES & FRANQUIA (COM DRILL-DOWN DE TOMADORES) */}
              {activeTab === 'providers' && (
                <div className="space-y-2">
                  {filteredProviders.length === 0 ? (
                    <div className="py-10 text-center space-y-1.5 text-xs text-slate-500 dark:text-slate-400 rounded-xl border border-dashed border-slate-200 dark:border-slate-700 bg-white/60 dark:bg-slate-900/40">
                      <Building2 size={22} className="mx-auto text-slate-400" />
                      <p className="font-semibold text-slate-700 dark:text-slate-200">
                        Nenhuma nota de produção encontrada em {periodLabel}
                      </p>
                      <p className="text-[11px]">
                        Exibe exclusivamente notas emitidas em ambiente de Produção (Autorizadas + Canceladas).
                      </p>
                    </div>
                  ) : (
                    filteredProviders.map((prov) => {
                      const isExpanded = Boolean(expandedProviders[prov.key]);
                      const hasQuota = Boolean(prov.contractedPeriodQty && prov.contractedPeriodQty > 0);
                      const isExceeded = prov.exceededQty > 0;
                      const isNearLimit = !isExceeded && (prov.usagePercent ?? 0) >= 80;
                      const barColor = isExceeded
                        ? 'bg-rose-500'
                        : isNearLimit
                          ? 'bg-amber-500'
                          : 'bg-emerald-500';

                      return (
                        <div
                          key={prov.key}
                          className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 glass-chat-item overflow-hidden transition-all"
                        >
                          <button
                            type="button"
                            onClick={() => toggleExpandProvider(prov.key)}
                            className="w-full text-left p-2.5 sm:p-3 hover:bg-slate-50/90 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
                          >
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                              <div className="flex items-start sm:items-center gap-2 min-w-0">
                                <span className="mt-0.5 sm:mt-0 text-slate-400 shrink-0">
                                  {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                                </span>
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                      {prov.name}
                                    </span>
                                    {isExceeded && (
                                      <span className="px-1.5 py-0.5 rounded-md text-[9px] font-black uppercase bg-rose-50 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30">
                                        +{prov.exceededQty} excedente{prov.exceededQty > 1 ? 's' : ''}
                                      </span>
                                    )}
                                  </div>
                                  <div className="flex flex-wrap items-center gap-x-2 text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                                    <span className="font-mono">{formatCpfCnpjDisplay(prov.cnpj)}</span>
                                    <span>•</span>
                                    <span>
                                      {prov.authorizedCount} aut. / {prov.cancelledCount} canc.
                                    </span>
                                    <span>•</span>
                                    <span>{prov.recipients.length} tomador(es)</span>
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center justify-between sm:justify-end gap-4 pl-5 sm:pl-0 shrink-0">
                                <div className="text-left sm:text-right">
                                  <div className="text-xs font-bold text-slate-900 dark:text-white tabular-nums">
                                    {hasQuota
                                      ? `${prov.quotaCount} / ${prov.contractedPeriodQty}`
                                      : `${prov.quotaCount} nota(s)`}
                                  </div>
                                  <div className="text-[10px] text-slate-400 dark:text-slate-500">
                                    {hasQuota ? `${prov.usagePercent}% da cota` : 'Sem cota fixa'}
                                  </div>
                                </div>
                                <div className="text-right min-w-[92px]">
                                  <div className="text-xs font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                                    {formatCurrencyBRL(prov.grossAmount)}
                                  </div>
                                  <div className="text-[10px] text-slate-400 dark:text-slate-500">Bruto aut.</div>
                                </div>
                              </div>
                            </div>

                            {hasQuota && (
                              <div className="mt-2 pl-5">
                                <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                                  <div
                                    className={`h-full rounded-full transition-all ${barColor}`}
                                    style={{ width: `${Math.min(100, prov.usagePercent || 0)}%` }}
                                  />
                                </div>
                              </div>
                            )}
                          </button>

                          {isExpanded && (
                            <div className="px-4 py-2.5 bg-slate-50/90 dark:bg-slate-950/40 border-t border-slate-200/70 dark:border-slate-800 space-y-1.5">
                              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                                Resumo de Tomadores ({prov.recipients.length})
                              </div>
                              {prov.recipients.length === 0 ? (
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 py-1">
                                  Nenhuma emissão de produção neste período.
                                </p>
                              ) : (
                                <div className="divide-y divide-slate-200/60 dark:divide-slate-800/70">
                                  {prov.recipients.map((rec) => (
                                    <div
                                      key={rec.key}
                                      className="py-1.5 flex items-center justify-between gap-2 text-[11px]"
                                    >
                                      <div className="min-w-0">
                                        <p className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                                          {rec.name}
                                        </p>
                                        {rec.document && (
                                          <p className="text-[10px] font-mono text-slate-400">
                                            {formatCpfCnpjDisplay(rec.document)}
                                          </p>
                                        )}
                                      </div>
                                      <div className="flex items-center gap-3 shrink-0 tabular-nums">
                                        <span className="px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 font-bold text-[10px]">
                                          {rec.quotaCount} {rec.quotaCount === 1 ? 'nota' : 'notas'}
                                          {rec.cancelledCount > 0 ? ` (${rec.cancelledCount} canc.)` : ''}
                                        </span>
                                        <span className="font-semibold text-slate-700 dark:text-slate-200 min-w-[80px] text-right">
                                          {formatCurrencyBRL(rec.grossAmount)}
                                        </span>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              {/* ABA 2: EVOLUÇÃO MENSAL */}
              {activeTab === 'evolution' && (
                <div className="h-full min-h-[210px] flex flex-col gap-1.5 p-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
                  <div className="flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400 px-1">
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      {evolutionMetric === 'qty'
                        ? 'Evolução Mensal — Quantidade de NFS-e (Aut. + Canc.)'
                        : 'Evolução Mensal — Faturamento Bruto Autorizado (R$)'}
                    </span>
                    <span className="tabular-nums">
                      {evolutionData[0]?.shortLabel} – {evolutionData[evolutionData.length - 1]?.shortLabel}
                    </span>
                  </div>
                  <div className="flex-1 min-h-[175px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={evolutionData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                        <defs>
                          <linearGradient id="nfseWidgetGradMain" x1="0" y1="0" x2="0" y2="1">
                            <stop
                              offset="5%"
                              stopColor={evolutionMetric === 'qty' ? '#6366f1' : '#10b981'}
                              stopOpacity={0.32}
                            />
                            <stop
                              offset="95%"
                              stopColor={evolutionMetric === 'qty' ? '#6366f1' : '#10b981'}
                              stopOpacity={0}
                            />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.18)" vertical={false} />
                        <XAxis
                          dataKey="shortLabel"
                          tick={{ fontSize: 10, fill: '#94a3b8' }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <YAxis
                          tick={{ fontSize: 10, fill: '#94a3b8' }}
                          axisLine={false}
                          tickLine={false}
                          allowDecimals={false}
                          tickFormatter={(v) =>
                            evolutionMetric === 'amount'
                              ? v >= 1000
                                ? `${(v / 1000).toFixed(0)}k`
                                : String(v)
                              : String(v)
                          }
                        />
                        <RechartsTooltip content={<CustomChartTooltip metric={evolutionMetric} />} />
                        <Area
                          type="monotone"
                          dataKey={evolutionMetric === 'qty' ? 'quotaCount' : 'grossAmount'}
                          stroke={evolutionMetric === 'qty' ? '#6366f1' : '#10b981'}
                          strokeWidth={2.5}
                          fill="url(#nfseWidgetGradMain)"
                          activeDot={{ r: 5 }}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}

              {/* ABA 3: PRINCIPAIS TOMADORES & RESUMO FISCAL */}
              {activeTab === 'summary' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5">
                  <div className="lg:col-span-7 p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 glass-chat-item space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                        Principais Tomadores ({periodLabel})
                      </span>
                      <span className="text-[10px] text-slate-400">Top 10</span>
                    </div>
                    {analytics.topRecipients.length === 0 ? (
                      <p className="text-xs text-slate-500 dark:text-slate-400 py-6 text-center">
                        Sem tomadores registrados em produção neste período.
                      </p>
                    ) : (
                      <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                        {analytics.topRecipients.slice(0, 10).map((rec, idx) => (
                          <div key={rec.key} className="py-1.5 flex items-center justify-between gap-2 text-xs">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="w-5 h-5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold text-[10px] flex items-center justify-center shrink-0">
                                {idx + 1}
                              </span>
                              <div className="min-w-0">
                                <p className="font-semibold text-slate-800 dark:text-slate-100 truncate">{rec.name}</p>
                                <p className="text-[10px] text-slate-400 truncate">
                                  {rec.document ? formatCpfCnpjDisplay(rec.document) : 'Sem doc.'} • {rec.providerCount} prestador(es)
                                </p>
                              </div>
                            </div>
                            <div className="text-right shrink-0 tabular-nums">
                              <div className="font-bold text-slate-900 dark:text-white">
                                {rec.quotaCount} {rec.quotaCount === 1 ? 'nota' : 'notas'}
                              </div>
                              <div className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold">
                                {formatCurrencyBRL(rec.grossAmount)}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="lg:col-span-5 p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 glass-chat-item space-y-2">
                    <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 block">
                      Resumo Tributário (Autorizadas)
                    </span>
                    <div className="space-y-1.5 text-xs">
                      {[
                        { label: 'ISSQN Total', value: analytics.taxes.iss, tone: 'text-indigo-600 dark:text-indigo-400' },
                        { label: 'IRRF Retido', value: analytics.taxes.irrf, tone: 'text-slate-800 dark:text-slate-100' },
                        { label: 'INSS Retido', value: analytics.taxes.inss, tone: 'text-slate-800 dark:text-slate-100' },
                        { label: 'CSRF (PIS/COFINS/CSLL)', value: analytics.taxes.csrf, tone: 'text-slate-800 dark:text-slate-100' },
                        { label: 'IBS / CBS (Reforma)', value: analytics.taxes.ibsCbs, tone: 'text-violet-600 dark:text-violet-400' },
                      ].map((row) => (
                        <div
                          key={row.label}
                          className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-slate-800/80 last:border-0"
                        >
                          <span className="text-slate-600 dark:text-slate-300">{row.label}</span>
                          <strong className={`tabular-nums ${row.tone}`}>{formatCurrencyBRL(row.value)}</strong>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </WidgetContainer>
  );
};
