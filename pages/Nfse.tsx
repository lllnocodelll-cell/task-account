import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Send, Layers, AlertTriangle, RefreshCw, Plus } from 'lucide-react';
import { supabase } from '../utils/supabaseClient';
import { useToast } from '../contexts/ToastContext';
import { Button } from '../components/ui/Button';
import { NfseEmitterTab } from '../components/nfse/NfseEmitterTab';
import { NfsePatternsTab } from '../components/nfse/NfsePatternsTab';
import { NfsePatternFormModal } from '../components/nfse/NfsePatternFormModal';
import { NfseLucideIcon } from '../components/nfse/NfseLucideIcon';
import { NfseClientOption, NfseInvoice, NfsePattern } from '../components/nfse/nfseTypes';
import {
  deleteNfsePattern,
  fetchNfseInvoices,
  fetchNfsePatterns,
  isMissingNfseTablesError,
} from '../components/nfse/nfseService';

type NfseMainTab = 'emissor' | 'padroes';

interface NfseProps {
  userProfile: {
    id: string;
    org_id: string | null;
    role: string;
  } | null;
}

export const Nfse: React.FC<NfseProps> = ({ userProfile }) => {
  const { addToast } = useToast();
  const [activeTab, setActiveTab] = useState<NfseMainTab>('emissor');
  const [clients, setClients] = useState<NfseClientOption[]>([]);
  const [patterns, setPatterns] = useState<NfsePattern[]>([]);
  const [invoices, setInvoices] = useState<NfseInvoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [needsMigration, setNeedsMigration] = useState(false);

  const [isPatternModalOpen, setIsPatternModalOpen] = useState(false);
  const [editingPattern, setEditingPattern] = useState<NfsePattern | null>(null);
  const [isEmitterFormOpen, setIsEmitterFormOpen] = useState(false);
  const [openSelectEmitterSignal, setOpenSelectEmitterSignal] = useState(0);
  const [preselectPatternId, setPreselectPatternId] = useState<string | null>(null);

  const orgId = userProfile?.org_id || userProfile?.id || '';
  const userId = userProfile?.id || '';

  const loadModuleData = useCallback(async () => {
    if (!orgId) return;
    try {
      setLoading(true);
      setNeedsMigration(false);

      // Busca sempre os dados completos dos prestadores (incluindo IM, histórico de regime e séries DF-e)
      const { data: clientRows, error: clientRowsError } = await supabase
        .from('clients')
        .select('id, code, company_name, trade_name, document, zip_code, city, state, status, client_tax_regime_history(*), client_inscriptions(*), client_dfe_series(*)')
        .eq('org_id', orgId)
        .order('company_name', { ascending: true });

      if (clientRowsError) throw clientRowsError;

      if (clientRows) {
        setClients(
          clientRows.map((c: any) => {
            const history = c.client_tax_regime_history || [];
            const currentRegime =
              history.find((r: any) => !r.end_date) ||
              [...history].sort(
                (a: any, b: any) =>
                  new Date(b.start_date || 0).getTime() - new Date(a.start_date || 0).getTime()
              )[0];

            const inscriptions = c.client_inscriptions || [];
            const municipalInsc = inscriptions.find((i: any) => {
              const label = `${i.type || ''} ${i.custom_name || ''}`.toLowerCase();
              return label.includes('municipal') || label === 'im';
            });

            const dfeList = c.client_dfe_series || [];
            const nfseSeriesRow = dfeList.find((d: any) =>
              (d.dfe_type || '').toLowerCase().replace(/[^a-z]/g, '').includes('nfse')
            );

            return {
              id: c.id,
              code: c.code || '',
              companyName: c.company_name,
              tradeName: c.trade_name || '',
              document: c.document || '',
              contactName: '',
              phoneFixed: '',
              phoneMobile: '',
              email: '',
              status: c.status === 'Inativo' ? 'Inativo' : 'Ativo',
              segment: '',
              zip_code: c.zip_code || '',
              city: c.city || '',
              state: c.state || '',
              tax_regime: currentRegime?.regime || '',
              tax_regime_start_date: currentRegime?.start_date || null,
              tax_regime_end_date: currentRegime?.end_date || null,
              annexes: currentRegime?.annexes || [],
              municipal_registration: municipalInsc?.number || '',
              nfse_series: nfseSeriesRow?.series || '',
            };
          })
        );
      }

      const [loadedPatterns, loadedInvoices] = await Promise.all([
        fetchNfsePatterns(orgId),
        fetchNfseInvoices(orgId),
      ]);

      setPatterns(loadedPatterns);
      setInvoices(loadedInvoices);
    } catch (error: any) {
      if (isMissingNfseTablesError(error)) {
        setNeedsMigration(true);
      } else {
        addToast('error', 'Erro no módulo NFS-e', error?.message || 'Falha ao carregar dados fiscais.');
      }
    } finally {
      setLoading(false);
    }
  }, [orgId, addToast]);

  useEffect(() => {
    loadModuleData();
  }, [loadModuleData]);

  const existingPatternIdsByClient = useMemo(
    () => new Set(patterns.map((p) => p.client_id)),
    [patterns]
  );

  const handleOpenCreatePattern = () => {
    setEditingPattern(null);
    setIsPatternModalOpen(true);
  };

  const handleOpenEditPattern = (pattern: NfsePattern) => {
    setEditingPattern(pattern);
    setIsPatternModalOpen(true);
  };

  const handlePatternSaved = (saved: NfsePattern) => {
    setPatterns((prev) => {
      const exists = prev.some((p) => p.id === saved.id);
      if (exists) {
        return prev.map((p) => (p.id === saved.id ? saved : p));
      }
      return [...prev, saved].sort((a, b) => a.emitter_company_name.localeCompare(b.emitter_company_name));
    });
  };

  const handleDeletePattern = async (patternId: string) => {
    try {
      await deleteNfsePattern(orgId, patternId);
      setPatterns((prev) => prev.filter((p) => p.id !== patternId));
      addToast('success', 'Padrão excluído', 'Padrão NFS-e removido com sucesso.');
    } catch (err: any) {
      addToast('error', 'Não foi possível excluir', err?.message || 'Este padrão pode possuir notas vinculadas.');
      throw err;
    }
  };

  const handleInvoiceCancelled = (invoiceId: string, reason: string) => {
    setInvoices((prev) =>
      prev.map((inv) =>
        inv.id === invoiceId
          ? { ...inv, status: 'cancelada', cancellation_reason: reason, cancelled_at: new Date().toISOString() }
          : inv
      )
    );
  };

  const handleInvoiceDeleted = (invoiceId: string) => {
    setInvoices((prev) => prev.filter((inv) => inv.id !== invoiceId));
  };

  const handleClickHeaderEmitNew = () => {
    if (patterns.length === 0) {
      addToast(
        'warning',
        'Nenhum padrão cadastrado',
        'Cadastre ao menos um Padrão NFS-e antes de iniciar uma emissão.'
      );
      setActiveTab('padroes');
      return;
    }
    setPreselectPatternId(null);
    if (activeTab !== 'emissor') {
      setActiveTab('emissor');
    }
    setOpenSelectEmitterSignal((prev) => prev + 1);
  };

  const handleEmitWithPattern = (pattern: NfsePattern) => {
    setPreselectPatternId(pattern.id);
    setActiveTab('emissor');
    setOpenSelectEmitterSignal((prev) => prev + 1);
  };

  return (
    <div className="space-y-6">
      {/* Cabeçalho padronizado */}
      <div className="flex flex-col md:flex-row justify-between md:items-center gap-4">
        <div className="flex items-center gap-3">
          <div className="px-2.5 py-2 bg-slate-50 dark:bg-slate-800/50 glass-control-pill border border-slate-100 dark:border-slate-700/50 rounded-lg flex items-center justify-center flex-shrink-0 shadow-sm">
            <NfseLucideIcon size={20} />
          </div>
          <div className="flex flex-col">
            <h1 className="text-xs sm:text-sm font-black text-slate-500 dark:text-slate-400 tracking-[0.3em] uppercase leading-none">
              Emissor NFS-e Nacional
            </h1>
            <div className="h-0.5 w-8 bg-indigo-500/30 dark:bg-indigo-400/20 mt-1.5 rounded-full" />
          </div>
        </div>

        {/* Ações do cabeçalho: Botão Emitir Nova NFS-e + Alternador Emissor | Padrões NFS-e */}
        <div className="flex flex-wrap items-center gap-3 self-start md:self-auto">
          {!isEmitterFormOpen && (
            <Button
              size="sm"
              onClick={handleClickHeaderEmitNew}
              icon={<Plus size={15} />}
              className="h-10 px-4 shadow-sm"
            >
              Emitir Nova NFS-e
            </Button>
          )}
          <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/70 glass-chat-tab-bar">
            <button
              type="button"
              onClick={() => setActiveTab('emissor')}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'emissor'
                  ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm glass-chat-tab-active'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Send size={14} />
              <span>Emissor</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('padroes');
                setIsEmitterFormOpen(false);
                setOpenSelectEmitterSignal(0);
              }}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'padroes'
                  ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm glass-chat-tab-active'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Layers size={14} />
              <span>Padrões NFS-e</span>
              <span className="px-1.5 py-0.2 rounded-full text-[10px] font-black bg-indigo-100 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300">
                {patterns.length}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Aviso quando a migration SQL ainda não foi executada no Supabase */}
      {needsMigration && (
        <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <AlertTriangle size={20} className="text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-900 dark:text-amber-200 space-y-1">
              <p className="font-bold">Tabelas do módulo NFS-e ainda não aplicadas no banco Supabase</p>
              <p>
                Execute a migration <code className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 font-mono">supabase/migrations/20261129150000_create_nfse_module.sql</code> no seu projeto Supabase e clique em recarregar.
              </p>
            </div>
          </div>
          <Button size="sm" variant="secondary" onClick={loadModuleData} icon={<RefreshCw size={14} />}>
            Recarregar
          </Button>
        </div>
      )}

      {activeTab === 'emissor' ? (
        <NfseEmitterTab
          orgId={orgId}
          userId={userId}
          clients={clients}
          patterns={patterns}
          invoices={invoices}
          loading={loading}
          openSelectEmitterSignal={openSelectEmitterSignal}
          preselectPatternId={preselectPatternId}
          onEmitterFormOpenChange={setIsEmitterFormOpen}
          onGoToPatterns={() => setActiveTab('padroes')}
          onInvoiceCreated={loadModuleData}
          onInvoiceCancelled={handleInvoiceCancelled}
          onInvoiceDeleted={handleInvoiceDeleted}
        />
      ) : (
        <NfsePatternsTab
          patterns={patterns}
          invoices={invoices}
          loading={loading}
          onCreateNew={handleOpenCreatePattern}
          onEditPattern={handleOpenEditPattern}
          onDeletePattern={handleDeletePattern}
          onEmitWithPattern={handleEmitWithPattern}
        />
      )}

      <NfsePatternFormModal
        isOpen={isPatternModalOpen}
        onClose={() => setIsPatternModalOpen(false)}
        orgId={orgId}
        userId={userId}
        clients={clients}
        existingPatternIdsByClient={existingPatternIdsByClient}
        editingPattern={editingPattern}
        onSaved={handlePatternSaved}
      />
    </div>
  );
};

export default Nfse;
