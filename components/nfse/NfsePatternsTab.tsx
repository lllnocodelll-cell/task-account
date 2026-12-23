import React, { useMemo, useState } from 'react';
import {
  Plus,
  Building2,
  AlertTriangle,
  Search,
} from 'lucide-react';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { ConfirmModal } from '../ui/ConfirmModal';
import { useToast } from '../../contexts/ToastContext';
import { TAX_REGIME_LABELS } from '../../types';
import { NfseInvoice, NfsePattern } from './nfseTypes';
import { CredentialHealthInfo, NfsePatternCard } from './NfsePatternCard';
import { formatCpfCnpjDisplay } from './nfseCalculations';

interface NfsePatternsTabProps {
  patterns: NfsePattern[];
  invoices?: NfseInvoice[];
  loading: boolean;
  onCreateNew: () => void;
  onEditPattern: (pattern: NfsePattern) => void;
  onDeletePattern: (patternId: string) => Promise<void>;
  onEmitWithPattern?: (pattern: NfsePattern) => void;
}

type PatternQuickFilter = 'all' | 'producao' | 'homologacao' | 'credencial_alerta';

const CREDENTIAL_SHORT_LABELS: Record<NfsePattern['credential_mode'], string> = {
  contador_procuracao: 'Procuração',
  certificado_cliente: 'Certificado A1',
  portal_nacional: 'Portal Nacional',
};

const normalizeCompetenceYm = (comp: string | null | undefined): string => {
  const raw = String(comp || '').trim();
  if (/^\d{4}-\d{2}/.test(raw)) return raw.slice(0, 7);
  const br = raw.match(/^(\d{2})\/(\d{4})$/);
  if (br) return `${br[2]}-${br[1]}`;
  return raw;
};

const getCompanyInitials = (name: string): string => {
  const ignore = new Set(['DE', 'DA', 'DO', 'DAS', 'DOS', 'E', 'LTDA', 'ME', 'EPP', 'SA', 'S/A', 'EIRELI']);
  const words = String(name || '')
    .trim()
    .toUpperCase()
    .split(/\s+/)
    .map((w) => w.replace(/[^A-Z0-9À-Ú]/g, ''))
    .filter((w) => w.length > 0 && !ignore.has(w));
  if (words.length >= 2) return `${words[0][0]}${words[1][0]}`;
  if (words.length === 1) return words[0].slice(0, 2);
  return 'NF';
};

const resolveRegimePill = (pattern: NfsePattern): { label: string; className: string } => {
  if (pattern.simples_optant === 'mei') {
    return {
      label: 'MEI',
      className:
        'bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-200/80 dark:border-sky-500/30',
    };
  }
  if (pattern.simples_optant === 'me_epp') {
    if (pattern.simples_apuration_regime === '2' || pattern.simples_apuration_regime === '3') {
      return {
        label: 'Simples Híbrido',
        className:
          'bg-violet-50 dark:bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-200/80 dark:border-violet-500/30',
      };
    }
    return {
      label: 'Simples Nacional (DAS)',
      className:
        'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-200/80 dark:border-indigo-500/30',
    };
  }
  const raw = pattern.emitter_tax_regime || '';
  const mapped = (TAX_REGIME_LABELS as Record<string, string>)[raw] || raw || 'Regime Normal';
  return {
    label: mapped,
    className:
      'bg-purple-50 dark:bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-200/80 dark:border-purple-500/30',
  };
};

const evaluateCredentialHealth = (pattern: NfsePattern): CredentialHealthInfo => {
  const modeLabel = CREDENTIAL_SHORT_LABELS[pattern.credential_mode];
  const rawDate =
    pattern.credential_mode === 'certificado_cliente'
      ? pattern.cert_valid_until
      : pattern.credential_mode === 'contador_procuracao'
        ? pattern.procuracao_valid_until || pattern.cert_valid_until
        : '';

  if (rawDate) {
    const isoPart = String(rawDate).slice(0, 10);
    const parsed = new Date(`${isoPart}T23:59:59`);
    if (!Number.isNaN(parsed.getTime())) {
      const brDate = isoPart.split('-').reverse().join('/');
      const diffDays = Math.ceil((parsed.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
      if (diffDays < 0) {
        return {
          status: 'expired',
          label: `${modeLabel} • Vencido (${brDate})`,
          tooltip: `Credencial vencida há ${Math.abs(diffDays)} dia(s) (${brDate}). Renove para evitar bloqueio na transmissão.`,
          textClass: 'text-rose-600 dark:text-rose-400',
        };
      }
      if (diffDays <= 30) {
        return {
          status: 'expiring',
          label: `${modeLabel} • Vence em ${diffDays}d`,
          tooltip: `Atenção: vence em ${diffDays} dia(s) (${brDate}). Programe a renovação.`,
          textClass: 'text-amber-600 dark:text-amber-400',
        };
      }
      if (pattern.credential_verified) {
        return {
          status: 'valid',
          label: `${modeLabel} • Válido (${brDate})`,
          tooltip: `${modeLabel} verificado e válido até ${brDate}.`,
          textClass: 'text-emerald-600 dark:text-emerald-400',
        };
      }
    }
  }

  if (pattern.credential_verified) {
    return {
      status: 'valid',
      label: `${modeLabel} • Verificado`,
      tooltip: `${modeLabel} configurado e pronto para transmissão.`,
      textClass: 'text-emerald-600 dark:text-emerald-400',
    };
  }

  return {
    status: 'pending',
    label: `${modeLabel} • Pendente`,
    tooltip: 'Credencial pendente de configuração ou verificação na aba #4 do padrão.',
    textClass: 'text-amber-600 dark:text-amber-400',
  };
};

export const NfsePatternsTab: React.FC<NfsePatternsTabProps> = ({
  patterns,
  invoices = [],
  loading,
  onCreateNew,
  onEditPattern,
  onDeletePattern,
  onEmitWithPattern,
}) => {
  const { addToast } = useToast();
  const [search, setSearch] = useState('');
  const [quickFilter, setQuickFilter] = useState<PatternQuickFilter>('all');
  const [patternToDelete, setPatternToDelete] = useState<NfsePattern | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const currentYm = useMemo(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  }, []);

  const currentYmDisplay = useMemo(() => {
    const [y, m] = currentYm.split('-');
    return `${m}/${y}`;
  }, [currentYm]);

  // Calcula uso mensal por padrão (Autorizadas + Canceladas no mês atual e mesmo ambiente do padrão)
  const monthlyUsageByPattern = useMemo(() => {
    const map = new Map<string, { authorized: number; cancelled: number; used: number }>();
    invoices.forEach((inv) => {
      if (!inv.pattern_id) return;
      if (normalizeCompetenceYm(inv.competence) !== currentYm) return;
      const pat = patterns.find((p) => p.id === inv.pattern_id);
      if (pat && inv.environment !== pat.environment) return;
      if (inv.status !== 'autorizada' && inv.status !== 'cancelada') return;

      const cur = map.get(inv.pattern_id) || { authorized: 0, cancelled: 0, used: 0 };
      if (inv.status === 'autorizada') cur.authorized += 1;
      else cur.cancelled += 1;
      cur.used = cur.authorized + cur.cancelled;
      map.set(inv.pattern_id, cur);
    });
    return map;
  }, [invoices, patterns, currentYm]);

  const healthByPattern = useMemo(() => {
    const map = new Map<string, CredentialHealthInfo>();
    patterns.forEach((p) => map.set(p.id, evaluateCredentialHealth(p)));
    return map;
  }, [patterns]);

  const filterCounts = useMemo(() => {
    let producao = 0;
    let homologacao = 0;
    let alerta = 0;
    patterns.forEach((p) => {
      if (p.environment === 'producao') producao += 1;
      else homologacao += 1;
      const h = healthByPattern.get(p.id);
      if (h && h.status !== 'valid') alerta += 1;
    });
    return { all: patterns.length, producao, homologacao, alerta };
  }, [patterns, healthByPattern]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    const digitsTerm = term.replace(/\D/g, '');
    return patterns.filter((p) => {
      if (quickFilter === 'producao' && p.environment !== 'producao') return false;
      if (quickFilter === 'homologacao' && p.environment !== 'homologacao') return false;
      if (quickFilter === 'credencial_alerta') {
        const h = healthByPattern.get(p.id);
        if (!h || h.status === 'valid') return false;
      }

      if (!term) return true;
      const cityUf = `${p.emitter_city || ''} ${p.emitter_state || ''}`.toLowerCase();
      return (
        p.emitter_company_name.toLowerCase().includes(term) ||
        p.pattern_name.toLowerCase().includes(term) ||
        cityUf.includes(term) ||
        (digitsTerm.length > 0 && p.emitter_cnpj.includes(digitsTerm))
      );
    });
  }, [patterns, search, quickFilter, healthByPattern]);

  const handleConfirmDelete = async () => {
    if (!patternToDelete) return;
    try {
      setIsDeleting(true);
      await onDeletePattern(patternToDelete.id);
      setPatternToDelete(null);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleCopyCnpj = (cnpj: string) => {
    const formatted = formatCpfCnpjDisplay(cnpj);
    navigator.clipboard?.writeText(formatted);
    addToast('success', 'CNPJ copiado', `${formatted} copiado para a área de transferência.`);
  };

  return (
    <div className="space-y-4">
      {/* Barra superior: Busca + Filtros Rápidos + Novo Padrão */}
      <Card>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1 min-w-0">
            <div className="relative flex-1 max-w-md">
              <Input
                placeholder="Buscar por prestador, CNPJ ou cidade..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                icon={<Search size={16} />}
                className="glass-chat-field"
              />
            </div>

            {patterns.length > 0 && (
              <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/70 glass-chat-tab-bar self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => setQuickFilter('all')}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-all cursor-pointer ${
                    quickFilter === 'all'
                      ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs glass-chat-tab-active'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Todos ({filterCounts.all})
                </button>
                <button
                  type="button"
                  onClick={() => setQuickFilter('producao')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-all cursor-pointer ${
                    quickFilter === 'producao'
                      ? 'bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-xs glass-chat-tab-active'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  Produção ({filterCounts.producao})
                </button>
                <button
                  type="button"
                  onClick={() => setQuickFilter('homologacao')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-all cursor-pointer ${
                    quickFilter === 'homologacao'
                      ? 'bg-white dark:bg-slate-900 text-amber-600 dark:text-amber-400 shadow-xs glass-chat-tab-active'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                  Homologação ({filterCounts.homologacao})
                </button>
                {filterCounts.alerta > 0 && (
                  <button
                    type="button"
                    onClick={() => setQuickFilter('credencial_alerta')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-all cursor-pointer ${
                      quickFilter === 'credencial_alerta'
                        ? 'bg-white dark:bg-slate-900 text-rose-600 dark:text-rose-400 shadow-xs glass-chat-tab-active'
                        : 'text-amber-600 dark:text-amber-400 hover:text-amber-700 dark:hover:text-amber-300'
                    }`}
                  >
                    <AlertTriangle size={12} />
                    Credencial ({filterCounts.alerta})
                  </button>
                )}
              </div>
            )}
          </div>

          <Button onClick={onCreateNew} icon={<Plus size={16} />} className="shrink-0 self-start lg:self-auto">
            Novo Padrão NFS-e
          </Button>
        </div>
      </Card>

      {loading ? (
        <Card>
          <p className="text-xs text-slate-500 dark:text-slate-400 py-8 text-center">Carregando padrões NFS-e...</p>
        </Card>
      ) : filtered.length === 0 ? (
        <Card>
          <div className="py-10 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mx-auto glass-control-pill">
              <Building2 size={22} />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                {search || quickFilter !== 'all'
                  ? 'Nenhum padrão encontrado para os filtros aplicados'
                  : 'Nenhum padrão NFS-e cadastrado ainda'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto mt-1">
                {search || quickFilter !== 'all'
                  ? 'Altere o termo de busca ou limpe o filtro rápido para visualizar todos os padrões cadastrados.'
                  : 'Cadastre um padrão para o prestador definindo serviços, tributação ISSQN, retenções federais, tomadores vinculados e credencial de assinatura.'}
              </p>
            </div>
            {search || quickFilter !== 'all' ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setSearch('');
                  setQuickFilter('all');
                }}
              >
                Limpar filtros
              </Button>
            ) : (
              <Button onClick={onCreateNew} icon={<Plus size={16} />}>
                Criar Primeiro Padrão
              </Button>
            )}
          </div>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((pattern) => (
            <NfsePatternCard
              key={pattern.id}
              pattern={pattern}
              initials={getCompanyInitials(pattern.emitter_company_name)}
              regimeLabel={resolveRegimePill(pattern).label}
              credentialHealth={healthByPattern.get(pattern.id) || evaluateCredentialHealth(pattern)}
              usage={monthlyUsageByPattern.get(pattern.id) || { authorized: 0, cancelled: 0, used: 0 }}
              currentYmDisplay={currentYmDisplay}
              onCopyCnpj={handleCopyCnpj}
              onEdit={onEditPattern}
              onDelete={setPatternToDelete}
              onEmit={onEmitWithPattern}
            />
          ))}
        </div>
      )}

      <ConfirmModal
        isOpen={Boolean(patternToDelete)}
        onClose={() => setPatternToDelete(null)}
        onConfirm={handleConfirmDelete}
        loading={isDeleting}
        title="Excluir Padrão NFS-e"
        message={`Deseja excluir o padrão fiscal de "${patternToDelete?.emitter_company_name || ''}"? Notas já registradas no Emissor permanecem protegidas pelo vínculo.`}
        confirmText="Excluir"
        type="danger"
      />
    </div>
  );
};
