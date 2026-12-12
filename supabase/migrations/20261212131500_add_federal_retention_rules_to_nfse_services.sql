-- Adiciona regras recorrentes de retenções federais por serviço em nfse_pattern_services
ALTER TABLE public.nfse_pattern_services
  ADD COLUMN IF NOT EXISTS retain_federal_for_pf BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS retain_irrf_below_10 BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS retain_csrf_below_10 BOOLEAN NOT NULL DEFAULT false;
