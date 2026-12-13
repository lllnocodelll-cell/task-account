-- Campos completos de IBS (Estadual + Municipal) e CBS (Federal) com reduções de alíquota e exclusões de base (LC 214/2025 / NT 009)

-- 1. Parâmetros por código de serviço no Padrão NFS-e
ALTER TABLE public.nfse_pattern_services
  ADD COLUMN IF NOT EXISTS ibs_uf_rate NUMERIC(7,4) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS ibs_mun_rate NUMERIC(7,4) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS ibs_uf_reduction_percent NUMERIC(7,4) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS ibs_mun_reduction_percent NUMERIC(7,4) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS cbs_reduction_percent NUMERIC(7,4) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS ibs_cbs_deduction_value NUMERIC(14,2) NOT NULL DEFAULT 0;

COMMENT ON COLUMN public.nfse_pattern_services.ibs_uf_rate IS 'Alíquota nominal do IBS Estadual (%).';
COMMENT ON COLUMN public.nfse_pattern_services.ibs_mun_rate IS 'Alíquota nominal do IBS Municipal (%).';
COMMENT ON COLUMN public.nfse_pattern_services.ibs_uf_reduction_percent IS 'Percentual de redução da alíquota do IBS Estadual (%).';
COMMENT ON COLUMN public.nfse_pattern_services.ibs_mun_reduction_percent IS 'Percentual de redução da alíquota do IBS Municipal (%).';
COMMENT ON COLUMN public.nfse_pattern_services.cbs_reduction_percent IS 'Percentual de redução da alíquota da CBS (%).';
COMMENT ON COLUMN public.nfse_pattern_services.ibs_cbs_deduction_value IS 'Exclusões e deduções da base de cálculo do IBS/CBS (R$).';

-- 2. Valores apurados e base de IBS/CBS em nfse_invoices
ALTER TABLE public.nfse_invoices
  ADD COLUMN IF NOT EXISTS ibs_cbs_base NUMERIC(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS ibs_cbs_deduction_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS ibs_uf_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS ibs_mun_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS ibs_total_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS cbs_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS ibs_cbs_total_amount NUMERIC(14,2) NOT NULL DEFAULT 0;

COMMENT ON COLUMN public.nfse_invoices.ibs_cbs_base IS 'Base de cálculo do IBS e CBS após exclusões/deduções.';
COMMENT ON COLUMN public.nfse_invoices.ibs_cbs_deduction_amount IS 'Valor de exclusões/deduções da base de cálculo do IBS/CBS.';
COMMENT ON COLUMN public.nfse_invoices.ibs_uf_amount IS 'Valor apurado do IBS Estadual.';
COMMENT ON COLUMN public.nfse_invoices.ibs_mun_amount IS 'Valor apurado do IBS Municipal.';
COMMENT ON COLUMN public.nfse_invoices.ibs_total_amount IS 'Valor total apurado do IBS (Estadual + Municipal).';
COMMENT ON COLUMN public.nfse_invoices.cbs_amount IS 'Valor apurado da CBS Federal.';
COMMENT ON COLUMN public.nfse_invoices.ibs_cbs_total_amount IS 'Soma total apurada de IBS + CBS.';
