-- Adiciona colunas de base de cálculo individuais (IRRF, CSRF e INSS) em nfse_invoices
ALTER TABLE public.nfse_invoices
  ADD COLUMN IF NOT EXISTS irrf_base NUMERIC(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS csrf_base NUMERIC(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS inss_base NUMERIC(14,2) NOT NULL DEFAULT 0;

COMMENT ON COLUMN public.nfse_invoices.irrf_base IS 'Base de cálculo do IRRF retido na NFS-e.';
COMMENT ON COLUMN public.nfse_invoices.csrf_base IS 'Base de cálculo da CSRF (PIS/COFINS/CSLL) retida na NFS-e.';
COMMENT ON COLUMN public.nfse_invoices.inss_base IS 'Base de cálculo do INSS retido na NFS-e.';
