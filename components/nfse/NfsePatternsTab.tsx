import React, { useMemo, useState } from 'react';
import {
  Plus,
  Pencil,
  Trash2,
  Building2,
  Users,
  Briefcase,
  ShieldCheck,
  Search,
  Lock,
  MapPin,
} from 'lucide-react';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Tooltip } from '../ui/Tooltip';
import { ConfirmModal } from '../ui/ConfirmModal';
import { NfsePattern } from './nfseTypes';
import { formatCpfCnpjDisplay } from './nfseCalculations';

interface NfsePatternsTabProps {
  patterns: NfsePattern[];
  loading: boolean;
  onCreateNew: () => void;
  onEditPattern: (pattern: NfsePattern) => void;
  onDeletePattern: (patternId: string) => Promise<void>;
}

const CREDENTIAL_LABELS: Record<NfsePattern['credential_mode'], string> = {
  contador_procuracao: 'Procuração do Contador',
  certificado_cliente: 'Certificado A1 do Cliente',
  portal_nacional: 'Login Portal Nacional',
};

export const NfsePatternsTab: React.FC<NfsePatternsTabProps> = ({
  patterns,
  loading,
  onCreateNew,
  onEditPattern,
  onDeletePattern,
}) => {
  const [search, setSearch] = useState('');
  const [patternToDelete, setPatternToDelete] = useState<NfsePattern | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return patterns;
    return patterns.filter(
      (p) =>
        p.emitter_company_name.toLowerCase().includes(term) ||
        p.pattern_name.toLowerCase().includes(term) ||
        p.emitter_cnpj.includes(term.replace(/\D/g, ''))
    );
  }, [patterns, search]);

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

  return (
    <div className="space-y-4">
      <Card>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Input
              placeholder="Buscar padrão por prestador, CNPJ ou nome..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              icon={<Search size={16} />}
              className="glass-chat-field"
            />
          </div>
          <Button onClick={onCreateNew} icon={<Plus size={16} />}>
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
                {search ? 'Nenhum padrão encontrado para essa busca' : 'Nenhum padrão NFS-e cadastrado ainda'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto mt-1">
                Cadastre um padrão para o prestador definindo serviços, tributação ISSQN, retenções federais, tomadores vinculados e credencial de assinatura.
              </p>
            </div>
            {!search && (
              <Button onClick={onCreateNew} icon={<Plus size={16} />}>
                Criar Primeiro Padrão
              </Button>
            )}
          </div>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((pattern) => (
            <Card key={pattern.id} className="flex flex-col justify-between">
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border ${
                          pattern.environment === 'producao'
                            ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
                            : 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30'
                        }`}
                      >
                        {pattern.environment === 'producao' ? 'Produção' : 'Homologação'}
                      </span>
                      <span className="text-[10px] font-mono text-slate-400">
                        DPS {pattern.dps_series}/{pattern.dps_next_number}
                      </span>
                      {pattern.contracted_monthly_qty && pattern.contracted_monthly_qty > 0 && (
                        <Tooltip content="Quantidade mensal contratada (Autorizadas + Canceladas)" position="top">
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-500/30 cursor-help">
                            Cota: {pattern.contracted_monthly_qty}/mês
                          </span>
                        </Tooltip>
                      )}
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate mt-2">
                      {pattern.emitter_company_name}
                    </h3>
                    <p className="text-xs font-mono text-indigo-600 dark:text-indigo-400 flex items-center gap-1 mt-0.5">
                      <Lock size={11} />
                      {formatCpfCnpjDisplay(pattern.emitter_cnpj)}
                    </p>
                    {(pattern.emitter_city || pattern.emitter_state) && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1 mt-0.5 truncate">
                        <MapPin size={11} className="shrink-0 text-slate-400 dark:text-slate-500" />
                        <span className="truncate">
                          {[pattern.emitter_city, pattern.emitter_state].filter(Boolean).join('/')}
                        </span>
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <Tooltip content="Editar padrão" position="top">
                      <button
                        type="button"
                        onClick={() => onEditPattern(pattern)}
                        className="p-1.5 rounded-lg text-slate-500 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                      >
                        <Pencil size={15} />
                      </button>
                    </Tooltip>
                    <Tooltip content="Excluir padrão" position="top">
                      <button
                        type="button"
                        onClick={() => setPatternToDelete(pattern)}
                        className="p-1.5 rounded-lg text-slate-500 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors cursor-pointer"
                      >
                        <Trash2 size={15} />
                      </button>
                    </Tooltip>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/60 glass-card-inset text-xs">
                  <div className="flex items-center gap-2">
                    <Briefcase size={14} className="text-indigo-500 shrink-0" />
                    <span className="text-slate-600 dark:text-slate-300">
                      <strong>{pattern.services.length}</strong> serviço(s)
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Users size={14} className="text-emerald-500 shrink-0" />
                    <span className="text-slate-600 dark:text-slate-300">
                      <strong>{pattern.recipients.length}</strong> tomador(es)
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 pt-1">
                  <span className="inline-flex items-center gap-1.5 truncate">
                    <ShieldCheck size={13} className={pattern.credential_verified ? 'text-emerald-500' : 'text-amber-500'} />
                    {CREDENTIAL_LABELS[pattern.credential_mode]}
                  </span>
                  <span>
                    {pattern.services.length > 0
                      ? `ISS ${pattern.services[0].iss_rate.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`
                      : 'Sem serviços'}
                  </span>
                </div>
              </div>
            </Card>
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
