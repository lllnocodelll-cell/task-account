-- Campos da Nota Técnica 009 (v1.02 — Sefin Nacional):
-- fin_nfse (Finalidade da NFS-e: 0=Regular, 1=Crédito, 2=Débito)
-- ind_dest (Indicador do Destinatário: 0=Próprio Tomador, 1=Diferente do Tomador)

ALTER TABLE public.nfse_pattern_services
  ADD COLUMN IF NOT EXISTS fin_nfse TEXT NOT NULL DEFAULT '0';

ALTER TABLE public.nfse_pattern_recipients
  ADD COLUMN IF NOT EXISTS ind_dest TEXT NOT NULL DEFAULT '0';

ALTER TABLE public.nfse_invoices
  ADD COLUMN IF NOT EXISTS fin_nfse TEXT NOT NULL DEFAULT '0',
  ADD COLUMN IF NOT EXISTS ind_dest TEXT NOT NULL DEFAULT '0';

COMMENT ON COLUMN public.nfse_pattern_services.fin_nfse IS 'Finalidade da NFS-e (NT 009): 0=Regular, 1=Crédito, 2=Débito.';
COMMENT ON COLUMN public.nfse_pattern_recipients.ind_dest IS 'Indicador do destinatário (NT 009): 0=Próprio Tomador/Adquirente, 1=Diferente do Tomador.';
COMMENT ON COLUMN public.nfse_invoices.fin_nfse IS 'Finalidade da NFS-e transmitida na DPS (NT 009).';
COMMENT ON COLUMN public.nfse_invoices.ind_dest IS 'Indicador do destinatário transmitido na DPS (NT 009).';
