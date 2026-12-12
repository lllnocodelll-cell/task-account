-- Etapa 1 (Layout DPS Nacional): novos campos obrigatórios/condicionais no Padrão NFS-e

-- 1. nfse_patterns: padronizar simples_apuration_regime para códigos oficiais regApTribSN ('1', '2', '3')
ALTER TABLE public.nfse_patterns
  ALTER COLUMN simples_apuration_regime SET DEFAULT '1';

UPDATE public.nfse_patterns
SET simples_apuration_regime = CASE
  WHEN simples_apuration_regime = 'sn' THEN '1'
  WHEN simples_apuration_regime = 'normal' THEN '3'
  WHEN simples_apuration_regime IN ('1', '2', '3') THEN simples_apuration_regime
  ELSE '1'
END;

-- 2. nfse_pattern_services: Imunidade (tpImunidade), CST PIS/COFINS, alíquotas desdobradas e Info Complementar (xInfComp)
ALTER TABLE public.nfse_pattern_services
  ADD COLUMN IF NOT EXISTS iss_immunity_type TEXT,
  ADD COLUMN IF NOT EXISTS pis_cofins_cst TEXT NOT NULL DEFAULT '00',
  ADD COLUMN IF NOT EXISTS pis_rate NUMERIC(7,4) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS cofins_rate NUMERIC(7,4) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS csll_rate NUMERIC(7,4) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS additional_info TEXT;

-- 3. nfse_pattern_recipients: Código ISO do país (cPais) e motivo de não informação de NIF (cNaoNIF)
ALTER TABLE public.nfse_pattern_recipients
  ADD COLUMN IF NOT EXISTS foreign_country_code TEXT,
  ADD COLUMN IF NOT EXISTS no_nif_reason TEXT;
