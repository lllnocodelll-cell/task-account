import React, { useEffect, useRef, useState } from 'react';
import {
  ShieldCheck,
  Upload,
  KeyRound,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  FileKey2,
} from 'lucide-react';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { ConfirmModal } from '../ui/ConfirmModal';
import { useToast } from '../../contexts/ToastContext';
import { readA1Certificate } from '../../utils/certificateUtils';
import { formatCpfCnpjDisplay } from './nfseCalculations';
import { NfseCertificateRecord } from './nfseTypes';
import {
  deleteOfficeNfseCertificate,
  fetchOfficeNfseCertificate,
  upsertOfficeNfseCertificate,
} from './nfseService';

interface OfficeNfseCertificateCardProps {
  orgId: string;
  userId: string;
}

const formatIsoToBr = (iso?: string | null): string => {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('pt-BR');
};

export const OfficeNfseCertificateCard: React.FC<OfficeNfseCertificateCardProps> = ({
  orgId,
  userId,
}) => {
  const { addToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [certificate, setCertificate] = useState<NfseCertificateRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [password, setPassword] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    if (!orgId) return;
    let active = true;
    setLoading(true);
    fetchOfficeNfseCertificate(orgId)
      .then((res) => {
        if (active) setCertificate(res);
      })
      .catch(() => {
        // Silencioso caso a tabela ainda não exista em algum ambiente
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [orgId]);

  const isExpired = certificate?.valid_until
    ? new Date(certificate.valid_until).getTime() < Date.now()
    : false;

  const handleInstallCertificate = async () => {
    if (!selectedFile) {
      addToast('warning', 'Selecione o arquivo', 'Escolha o arquivo do Certificado A1 (.pfx ou .p12) do escritório.');
      return;
    }
    if (!password.trim()) {
      addToast('warning', 'Informe a senha', 'Digite a senha do certificado A1 para validar e salvar.');
      return;
    }

    try {
      setIsSaving(true);
      const parsed = await readA1Certificate(selectedFile, password);
      const saved = await upsertOfficeNfseCertificate({
        orgId,
        userId,
        holderName: parsed.companyName,
        holderCnpj: parsed.document || '',
        issuerName: parsed.issuer,
        validFrom: parsed.validFrom,
        validUntil: parsed.validTo,
        pfxFile: selectedFile,
        pfxFileName: selectedFile.name,
        certPem: parsed.certPem,
        certChainPem: parsed.certChainPem,
        pkcs8KeyPem: parsed.pkcs8KeyPem,
        password,
      });
      setCertificate(saved);
      setSelectedFile(null);
      setPassword('');
      if (fileInputRef.current) fileInputRef.current.value = '';
      addToast(
        'success',
        'Certificado do escritório salvo',
        'e-CNPJ A1 validado e pronto para emissão de NFS-e por procuração.'
      );
    } catch (err: any) {
      addToast('error', 'Erro no certificado A1', err?.message || 'Não foi possível validar o arquivo .pfx.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    try {
      setIsDeleting(true);
      await deleteOfficeNfseCertificate(orgId);
      setCertificate(null);
      setIsDeleteModalOpen(false);
      addToast('success', 'Certificado removido', 'O certificado A1 do escritório foi removido.');
    } catch (err: any) {
      addToast('error', 'Erro ao remover', err?.message || 'Não foi possível remover o certificado.');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 glass-surface space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200/80 dark:border-slate-800">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border border-indigo-200/80 dark:border-indigo-500/30 flex items-center justify-center shrink-0">
            <ShieldCheck size={17} />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
              Certificado Digital A1 do Escritório (Procuração NFS-e)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Cadastre uma única vez o e-CNPJ A1 do escritório para emitir NFS-e por procuração sem precisar subir o certificado em cada cliente.
            </p>
          </div>
        </div>
        {certificate && (
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border ${
              isExpired
                ? 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/30'
                : 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30'
            }`}
          >
            {isExpired ? <AlertTriangle size={12} /> : <CheckCircle2 size={12} />}
            {isExpired ? 'Certificado Vencido' : 'Certificado Ativo'}
          </span>
        )}
      </div>

      {loading ? (
        <p className="text-xs text-slate-500 dark:text-slate-400 py-3">Carregando certificado do escritório...</p>
      ) : (
        <>
          {certificate && (
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/80 glass-card-inset flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <FileKey2 size={20} className="text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
                <div className="min-w-0 space-y-0.5 text-xs">
                  <p className="font-bold text-slate-800 dark:text-slate-100 truncate">
                    {certificate.holder_name || 'Certificado A1 do Escritório'}
                  </p>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-slate-500 dark:text-slate-400">
                    {certificate.holder_cnpj && (
                      <span className="font-mono text-indigo-600 dark:text-indigo-400">
                        CNPJ: {formatCpfCnpjDisplay(certificate.holder_cnpj)}
                      </span>
                    )}
                    {certificate.issuer_name && <span>Emissor: {certificate.issuer_name}</span>}
                    <span>Validade: {formatIsoToBr(certificate.valid_until)}</span>
                  </div>
                  {certificate.pfx_file_name && (
                    <p className="text-[11px] text-slate-400 font-mono truncate">
                      Arquivo: {certificate.pfx_file_name}
                    </p>
                  )}
                </div>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setIsDeleteModalOpen(true)}
                icon={<Trash2 size={14} />}
                className="text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 shrink-0"
              >
                Remover
              </Button>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-5">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
                {certificate ? 'Substituir Arquivo A1 (.pfx / .p12)' : 'Arquivo do Certificado A1 (.pfx / .p12)'}
              </label>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pfx,.p12"
                onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                className="block w-full text-xs text-slate-600 dark:text-slate-300 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-indigo-50 file:text-indigo-700 dark:file:bg-indigo-500/20 dark:file:text-indigo-300 hover:file:bg-indigo-100 dark:hover:file:bg-indigo-500/30 border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-900 glass-chat-field cursor-pointer"
              />
            </div>
            <div className="md:col-span-4">
              <Input
                label="Senha do Certificado A1"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Digite a senha do .pfx"
                icon={<KeyRound size={14} />}
                className="glass-chat-field"
              />
            </div>
            <div className="md:col-span-3">
              <Button
                type="button"
                loading={isSaving}
                onClick={handleInstallCertificate}
                icon={<Upload size={14} />}
                className="w-full h-10"
              >
                {certificate ? 'Atualizar A1' : 'Validar e Salvar'}
              </Button>
            </div>
          </div>
        </>
      )}

      <ConfirmModal
        isOpen={isDeleteModalOpen}
        onClose={() => setIsDeleteModalOpen(false)}
        onConfirm={handleConfirmDelete}
        title="Remover Certificado A1 do Escritório"
        message="Tem certeza que deseja remover o certificado A1 do escritório? Os padrões configurados para emissão por procuração não conseguirão assinar novas NFS-e até que um novo certificado seja cadastrado."
        confirmText="Sim, remover"
        cancelText="Cancelar"
        type="danger"
        loading={isDeleting}
      />
    </div>
  );
};
