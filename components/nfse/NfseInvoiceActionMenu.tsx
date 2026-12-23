import React, { useEffect, useRef, useState } from 'react';
import {
  Copy,
  Eye,
  FileCode,
  FileDown,
  Loader2,
  MoreHorizontal,
  Pencil,
  RefreshCw,
  Send,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { Tooltip } from '../ui/Tooltip';
import { NfseInvoice } from './nfseTypes';
import { buildNfseDownloadFileName } from './nfseCalculations';

interface NfseInvoiceActionMenuProps {
  invoice: NfseInvoice;
  isTransmitting: boolean;
  isAnyTransmitting: boolean;
  isLoadingPdf: boolean;
  onQuickTransmit: (inv: NfseInvoice) => void;
  onPreview: (inv: NfseInvoice) => void;
  onDownloadPdf: (inv: NfseInvoice) => void;
  onDownloadXml: (path: string, label: string, fileName: string) => void;
  onEditDraft: (inv: NfseInvoice) => void;
  onClone: (inv: NfseInvoice) => void;
  onDeleteDraft: (inv: NfseInvoice) => void;
  onCancelInvoice: (inv: NfseInvoice) => void;
}

/**
 * Menu horizontal expansível de ações por linha da tabela de NFS-e
 * (mesmo padrão da tabela de Tarefas), exibindo apenas as ações pertinentes
 * à situação/processo de cada nota fiscal.
 */
export const NfseInvoiceActionMenu: React.FC<NfseInvoiceActionMenuProps> = ({
  invoice,
  isTransmitting,
  isAnyTransmitting,
  isLoadingPdf,
  onQuickTransmit,
  onPreview,
  onDownloadPdf,
  onDownloadXml,
  onEditDraft,
  onClone,
  onDeleteDraft,
  onCancelInvoice,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [isOpen]);

  const isBusy = isTransmitting || isLoadingPdf;
  const hasOfficialPdf = Boolean(invoice.danfse_pdf_path || invoice.access_key);
  const hasXml = Boolean(invoice.xml_nfse_path || invoice.xml_dps_path);
  const isDraft = invoice.status === 'rascunho';
  const isRejected = invoice.status === 'rejeitada';
  const isAuthorized = invoice.status === 'autorizada';
  const isCancelled = invoice.status === 'cancelada';

  const runAndClose = (fn: () => void) => (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsOpen(false);
    fn();
  };

  return (
    <div className="relative flex justify-end items-center" ref={menuRef}>
      {/* Barra horizontal expansível (mesmo padrão da tabela de Tarefas) */}
      <div
        className={`absolute right-full mr-2 z-30 flex items-center gap-1 overflow-hidden transition-all duration-300 ease-out bg-white/95 dark:bg-slate-800/95 backdrop-blur-md border border-slate-200 dark:border-slate-700 rounded-full shadow-lg ${
          isOpen
            ? 'opacity-100 translate-x-0 px-2 py-1.5 max-w-[340px]'
            : 'opacity-0 translate-x-4 max-w-0 pointer-events-none px-0 py-1.5 border-transparent'
        }`}
      >
        {/* 1. AÇÃO PRIMÁRIA DE TRANSMISSÃO (somente Rascunho ou Rejeitada) */}
        {isDraft && (
          <Tooltip content={isTransmitting ? 'Enviando NFS-e...' : 'Enviar NFS-e'} position="top">
            <button
              type="button"
              disabled={isAnyTransmitting}
              onClick={runAndClose(() => onQuickTransmit(invoice))}
              className="p-1.5 rounded-full text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/20 disabled:opacity-50 transition-colors shrink-0 cursor-pointer"
            >
              {isTransmitting ? <Loader2 size={16} className="animate-spin" /> : <Send size={15} />}
            </button>
          </Tooltip>
        )}

        {isRejected && (
          <Tooltip content={isTransmitting ? 'Reenviando NFS-e...' : 'Reenviar NFS-e'} position="top">
            <button
              type="button"
              disabled={isAnyTransmitting}
              onClick={runAndClose(() => onQuickTransmit(invoice))}
              className="p-1.5 rounded-full text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-500/20 disabled:opacity-50 transition-colors shrink-0 cursor-pointer"
            >
              {isTransmitting ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={15} />}
            </button>
          </Tooltip>
        )}

        {/* 2. PDF (DANFSe Oficial para Autorizada/Cancelada; Prévia Rascunho para Rascunho/Rejeitada) */}
        {(isAuthorized || isCancelled) && hasOfficialPdf && (
          <Tooltip content="Baixar DANFSe (PDF Oficial)" position="top">
            <button
              type="button"
              disabled={isLoadingPdf}
              onClick={runAndClose(() => onDownloadPdf(invoice))}
              className="p-1.5 rounded-full text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-500/20 disabled:opacity-50 transition-colors shrink-0 cursor-pointer"
            >
              {isLoadingPdf ? <Loader2 size={15} className="animate-spin" /> : <FileDown size={15} />}
            </button>
          </Tooltip>
        )}

        {(isDraft || isRejected) && (
          <Tooltip content="Baixar Prévia / Rascunho (PDF)" position="top">
            <button
              type="button"
              disabled={isLoadingPdf}
              onClick={runAndClose(() => onDownloadPdf(invoice))}
              className="p-1.5 rounded-full text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-500/20 disabled:opacity-50 transition-colors shrink-0 cursor-pointer"
            >
              {isLoadingPdf ? <Loader2 size={15} className="animate-spin" /> : <FileDown size={15} />}
            </button>
          </Tooltip>
        )}

        {/* 3. XML (somente quando existe arquivo armazenado) */}
        {hasXml && (
          <Tooltip content={invoice.xml_nfse_path ? 'Baixar XML NFS-e' : 'Baixar XML DPS'} position="top">
            <button
              type="button"
              onClick={runAndClose(() =>
                onDownloadXml(
                  (invoice.xml_nfse_path || invoice.xml_dps_path)!,
                  invoice.xml_nfse_path ? 'XML NFS-e' : 'XML DPS',
                  buildNfseDownloadFileName({
                    prefix: invoice.xml_nfse_path ? 'NFSe' : 'DPS',
                    invoiceNumber: invoice.nfse_number || invoice.dps_number || 'rascunho',
                    recipientName: invoice.recipient_name,
                    extension: 'xml',
                  })
                )
              )}
              className="p-1.5 rounded-full text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/20 transition-colors shrink-0 cursor-pointer"
            >
              <FileCode size={15} />
            </button>
          </Tooltip>
        )}

        {/* 4. EDITAR / CORRIGIR (somente Rascunho ou Rejeitada) */}
        {(isDraft || isRejected) && (
          <Tooltip content={isRejected ? 'Corrigir e retransmitir' : 'Editar rascunho'} position="top">
            <button
              type="button"
              onClick={runAndClose(() => onEditDraft(invoice))}
              className="p-1.5 rounded-full text-slate-500 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors shrink-0 cursor-pointer"
            >
              <Pencil size={15} />
            </button>
          </Tooltip>
        )}

        {/* 5. ESPELHO (sempre disponível) */}
        <Tooltip content={isRejected ? 'Visualizar Espelho e Rejeição' : 'Visualizar Espelho'} position="top">
          <button
            type="button"
            onClick={runAndClose(() => onPreview(invoice))}
            className="p-1.5 rounded-full text-slate-500 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors shrink-0 cursor-pointer"
          >
            <Eye size={15} />
          </button>
        </Tooltip>

        {/* 6. CLONAR (apenas para notas já emitidas: Autorizada ou Cancelada) */}
        {(isAuthorized || isCancelled) && (
          <Tooltip content="Clonar para nova nota" position="top">
            <button
              type="button"
              onClick={runAndClose(() => onClone(invoice))}
              className="p-1.5 rounded-full text-slate-500 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors shrink-0 cursor-pointer"
            >
              <Copy size={15} />
            </button>
          </Tooltip>
        )}

        {/* 7. AÇÃO DESTRUTIVA / CANCELAMENTO (separada por divisória) */}
        {(isDraft || isRejected) && (
          <>
            <div className="w-px h-4 bg-slate-200 dark:bg-slate-700 mx-0.5 shrink-0" />
            <Tooltip content={isRejected ? 'Excluir DPS rejeitada' : 'Excluir rascunho'} position="top">
              <button
                type="button"
                onClick={runAndClose(() => onDeleteDraft(invoice))}
                className="p-1.5 rounded-full text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/20 transition-colors shrink-0 cursor-pointer"
              >
                <Trash2 size={15} />
              </button>
            </Tooltip>
          </>
        )}

        {isAuthorized && (
          <>
            <div className="w-px h-4 bg-slate-200 dark:bg-slate-700 mx-0.5 shrink-0" />
            <Tooltip content="Cancelar NFS-e na Sefin" position="top">
              <button
                type="button"
                onClick={runAndClose(() => onCancelInvoice(invoice))}
                className="p-1.5 rounded-full text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/20 transition-colors shrink-0 cursor-pointer"
              >
                <XCircle size={15} />
              </button>
            </Tooltip>
          </>
        )}
      </div>

      {/* Botão Gatilho (expande / recolhe) */}
      <Tooltip content={isOpen ? 'Fechar ações' : 'Ações'} position="bottom">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setIsOpen((prev) => !prev);
          }}
          className={`p-2 transition-all duration-300 rounded-lg cursor-pointer ${
            isOpen
              ? 'bg-indigo-600 text-white rotate-90 shadow-md'
              : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          {isBusy && !isOpen ? (
            <Loader2 size={17} className="animate-spin text-indigo-500" />
          ) : isOpen ? (
            <X size={18} />
          ) : (
            <MoreHorizontal size={18} />
          )}
        </button>
      </Tooltip>
    </div>
  );
};
