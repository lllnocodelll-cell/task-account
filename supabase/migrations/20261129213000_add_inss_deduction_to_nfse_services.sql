-- Adiciona suporte a dedução por valor ($) ou redução percentual (%) na base do INSS por serviço
ALTER TABLE public.nfse_pattern_services
  ADD COLUMN IF NOT EXISTS inss_deduction_mode TEXT NOT NULL DEFAULT 'valor',
  ADD COLUMN IF NOT EXISTS inss_deduction_value NUMERIC(14,2) NOT NULL DEFAULT 0;

ALTER TABLE public.nfse_pattern_services
  DROP CONSTRAINT IF EXISTS chk_nfse_service_inss_deduction_mode,
  ADD CONSTRAINT chk_nfse_service_inss_deduction_mode CHECK (inss_deduction_mode IN ('valor', 'percentual'));

-- Preserva serviços já existentes que tinham base percentual customizada (< 100%)
UPDATE public.nfse_pattern_services
SET inss_deduction_mode = 'percentual'
WHERE inss_base_percent IS NOT NULL
  AND inss_base_percent <> 100.0000;
