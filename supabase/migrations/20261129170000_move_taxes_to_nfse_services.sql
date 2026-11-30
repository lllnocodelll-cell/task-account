-- Migration: Move parâmetros de ISSQN e Retenção Federal do cabeçalho do Padrão (nfse_patterns)
-- para cada Serviço (nfse_pattern_services), permitindo tributação específica por código de serviço.

-- 1. Adicionar colunas de ISSQN e Retenção Federal em nfse_pattern_services
ALTER TABLE public.nfse_pattern_services
    ADD COLUMN IF NOT EXISTS iss_supply_city TEXT,
    ADD COLUMN IF NOT EXISTS iss_supply_state TEXT,
    ADD COLUMN IF NOT EXISTS iss_supply_ibge TEXT,
    ADD COLUMN IF NOT EXISTS iss_incidence_city TEXT,
    ADD COLUMN IF NOT EXISTS iss_incidence_state TEXT,
    ADD COLUMN IF NOT EXISTS iss_incidence_ibge TEXT,
    ADD COLUMN IF NOT EXISTS iss_operation_nature TEXT NOT NULL DEFAULT 'tributavel',
    ADD COLUMN IF NOT EXISTS iss_retained BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS iss_base_percent NUMERIC(7,4) NOT NULL DEFAULT 100.0000,
    ADD COLUMN IF NOT EXISTS iss_deduction_mode TEXT NOT NULL DEFAULT 'valor',
    ADD COLUMN IF NOT EXISTS iss_deduction_value NUMERIC(14,2) NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS iss_rate NUMERIC(7,4) NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS approx_tax_rate NUMERIC(7,4) NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS iss_exigibility_note TEXT,
    ADD COLUMN IF NOT EXISTS irrf_base_percent NUMERIC(7,4) NOT NULL DEFAULT 100.0000,
    ADD COLUMN IF NOT EXISTS irrf_rate NUMERIC(7,4) NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS inss_base_percent NUMERIC(7,4) NOT NULL DEFAULT 100.0000,
    ADD COLUMN IF NOT EXISTS inss_rate NUMERIC(7,4) NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS csrf_base_percent NUMERIC(7,4) NOT NULL DEFAULT 100.0000,
    ADD COLUMN IF NOT EXISTS csrf_rate NUMERIC(7,4) NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS pis_cofins_csll_type TEXT NOT NULL DEFAULT '0',
    ADD COLUMN IF NOT EXISTS deduct_federal_from_net BOOLEAN NOT NULL DEFAULT true;

-- 2. Constraints equivalentes nas colunas de serviço
ALTER TABLE public.nfse_pattern_services
    DROP CONSTRAINT IF EXISTS chk_nfse_service_iss_nature,
    ADD CONSTRAINT chk_nfse_service_iss_nature CHECK (iss_operation_nature IN ('tributavel', 'imune', 'exportacao', 'nao_incidencia'));

ALTER TABLE public.nfse_pattern_services
    DROP CONSTRAINT IF EXISTS chk_nfse_service_deduction_mode,
    ADD CONSTRAINT chk_nfse_service_deduction_mode CHECK (iss_deduction_mode IN ('valor', 'percentual'));

ALTER TABLE public.nfse_pattern_services
    DROP CONSTRAINT IF EXISTS chk_nfse_service_pis_cofins_csll,
    ADD CONSTRAINT chk_nfse_service_pis_cofins_csll CHECK (pis_cofins_csll_type IN ('0', '3', '4', '5', '6', '7', '8', '9'));

-- 3. Migrar dados eventualmente já salvos em nfse_patterns para seus serviços vinculados
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'nfse_patterns' AND column_name = 'iss_rate'
    ) THEN
        UPDATE public.nfse_pattern_services s
        SET
            iss_supply_city = COALESCE(s.iss_supply_city, p.iss_supply_city),
            iss_supply_state = COALESCE(s.iss_supply_state, p.iss_supply_state),
            iss_supply_ibge = COALESCE(s.iss_supply_ibge, p.iss_supply_ibge),
            iss_incidence_city = COALESCE(s.iss_incidence_city, p.iss_incidence_city),
            iss_incidence_state = COALESCE(s.iss_incidence_state, p.iss_incidence_state),
            iss_incidence_ibge = COALESCE(s.iss_incidence_ibge, p.iss_incidence_ibge),
            iss_operation_nature = COALESCE(p.iss_operation_nature, 'tributavel'),
            iss_retained = COALESCE(p.iss_retained, false),
            iss_base_percent = COALESCE(p.iss_base_percent, 100.0000),
            iss_deduction_mode = COALESCE(p.iss_deduction_mode, 'valor'),
            iss_deduction_value = COALESCE(p.iss_deduction_value, 0),
            iss_rate = COALESCE(p.iss_rate, 0),
            approx_tax_rate = COALESCE(p.approx_tax_rate, 0),
            iss_exigibility_note = COALESCE(s.iss_exigibility_note, p.iss_exigibility_note),
            irrf_base_percent = COALESCE(p.irrf_base_percent, 100.0000),
            irrf_rate = COALESCE(p.irrf_rate, 0),
            inss_base_percent = COALESCE(p.inss_base_percent, 100.0000),
            inss_rate = COALESCE(p.inss_rate, 0),
            csrf_base_percent = COALESCE(p.csrf_base_percent, 100.0000),
            csrf_rate = COALESCE(p.csrf_rate, 0),
            pis_cofins_csll_type = COALESCE(p.pis_cofins_csll_type, '0'),
            deduct_federal_from_net = COALESCE(p.deduct_federal_from_net, true)
        FROM public.nfse_patterns p
        WHERE s.pattern_id = p.id;
    END IF;
END $$;

-- 4. Remover colunas de ISSQN e Retenção Federal do cabeçalho nfse_patterns
ALTER TABLE public.nfse_patterns
    DROP COLUMN IF EXISTS iss_supply_city,
    DROP COLUMN IF EXISTS iss_supply_state,
    DROP COLUMN IF EXISTS iss_supply_ibge,
    DROP COLUMN IF EXISTS iss_incidence_city,
    DROP COLUMN IF EXISTS iss_incidence_state,
    DROP COLUMN IF EXISTS iss_incidence_ibge,
    DROP COLUMN IF EXISTS iss_operation_nature,
    DROP COLUMN IF EXISTS iss_retained,
    DROP COLUMN IF EXISTS iss_base_percent,
    DROP COLUMN IF EXISTS iss_deduction_mode,
    DROP COLUMN IF EXISTS iss_deduction_value,
    DROP COLUMN IF EXISTS iss_rate,
    DROP COLUMN IF EXISTS approx_tax_rate,
    DROP COLUMN IF EXISTS iss_exigibility_note,
    DROP COLUMN IF EXISTS irrf_base_percent,
    DROP COLUMN IF EXISTS irrf_rate,
    DROP COLUMN IF EXISTS inss_base_percent,
    DROP COLUMN IF EXISTS inss_rate,
    DROP COLUMN IF EXISTS csrf_base_percent,
    DROP COLUMN IF EXISTS csrf_rate,
    DROP COLUMN IF EXISTS pis_cofins_csll_type,
    DROP COLUMN IF EXISTS deduct_federal_from_net;
