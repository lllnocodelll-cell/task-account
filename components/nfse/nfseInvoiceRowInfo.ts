import {
  NfseClientOption,
  NfseInvoice,
  NfseInvoiceStatus,
  NfsePartyInfo,
  NfsePattern,
  normalizeNfsePartyInfo,
} from './nfseTypes';

/** Aparência (rótulo + classes Tailwind) do badge de status da NFS-e (Light/Dark). */
export const NFSE_STATUS_BADGE_MAP: Record<NfseInvoiceStatus, { label: string; className: string }> = {
  rascunho: {
    label: 'Rascunho',
    className: 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700',
  },
  processando: {
    label: 'Processando',
    className: 'bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-500/30',
  },
  autorizada: {
    label: 'Autorizada',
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

export interface NfseInvoiceRowInfo {
  emitterCityUf: string;
  recipientCityUf: string;
  /** Número da NFS-e com máscara (000000) ou `null` quando ainda não autorizada (rascunho). */
  formattedNfseNum: string | null;
  /** Intermediário vinculado à emissão (snapshot, tomador ou padrão), quando informado. */
  intermediary: NfsePartyInfo | null;
}

/**
 * Deriva os dados de exibição compartilhados entre a visão em Tabela e a visão em Cards
 * (cidade/UF do prestador e do tomador, número formatado e intermediário).
 */
export const resolveNfseInvoiceRowInfo = (
  inv: NfseInvoice,
  patterns: NfsePattern[],
  clients: NfseClientOption[]
): NfseInvoiceRowInfo => {
  const invPattern = patterns.find((p) => p.id === inv.pattern_id);
  const invClient = clients.find((c) => c.id === inv.client_id);
  const emitterCity = invPattern?.emitter_city || invClient?.city || '';
  const emitterState = invPattern?.emitter_state || invClient?.state || '';
  const emitterCityUf = [emitterCity, emitterState].filter(Boolean).join('/');

  const linkedRec = inv.recipient_id
    ? invPattern?.recipients.find((r) => r.id === inv.recipient_id)
    : undefined;
  const manualRec = inv.payload_snapshot?.manual_recipient;
  const recCity = linkedRec?.city || manualRec?.city || '';
  const recState = linkedRec?.state || manualRec?.state || '';
  const recForeignCountry = linkedRec?.foreign_country || manualRec?.foreign_country || '';
  const recIsForeign =
    linkedRec?.document_type === 'NIF' || manualRec?.document_type === 'NIF' || Boolean(recForeignCountry);
  const recipientCityUf = recIsForeign
    ? [recCity, recForeignCountry].filter(Boolean).join(' - ')
    : [recCity, recState].filter(Boolean).join('/');

  const formattedNfseNum = inv.nfse_number
    ? /^\d+$/.test(String(inv.nfse_number).trim())
      ? String(inv.nfse_number).trim().padStart(6, '0')
      : String(inv.nfse_number).trim()
    : null;

  const rawIntermediary =
    inv.payload_snapshot?.intermediary ||
    (linkedRec?.has_intermediary ? linkedRec.intermediary_data : null) ||
    (invPattern?.has_intermediary ? invPattern.intermediary_data : null);
  const intermediary =
    rawIntermediary && String(rawIntermediary.legal_name || '').trim()
      ? normalizeNfsePartyInfo(rawIntermediary)
      : null;

  return { emitterCityUf, recipientCityUf, formattedNfseNum, intermediary };
};
