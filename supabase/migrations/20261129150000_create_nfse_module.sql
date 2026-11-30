-- Migration: Módulo Isolado de Emissão de NFS-e Nacional e Padrões Fiscais
-- Totalmente aditiva: não altera tabelas centrais (clients, tasks, profiles, etc.)

-- 1. Tabela de Padrões / Configurações do Prestador (1 configuração travada por Prestador/org_id)
CREATE TABLE IF NOT EXISTS public.nfse_patterns (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL,
    client_id UUID NOT NULL REFERENCES public.clients(id) ON DELETE CASCADE,
    pattern_name TEXT NOT NULL DEFAULT 'Padrão NFS-e',
    is_active BOOLEAN NOT NULL DEFAULT true,

    -- #1 PRESTADOR (Snapshot validado + configurações DPS/Fiscais)
    emitter_company_name TEXT NOT NULL,
    emitter_cnpj TEXT NOT NULL,
    emitter_city TEXT,
    emitter_state TEXT,
    emitter_ibge_code TEXT,
    emitter_municipal_registration TEXT,
    emitter_tax_regime TEXT,
    simples_optant TEXT NOT NULL DEFAULT 'nao_optante', -- nao_optante | mei | me_epp
    simples_apuration_regime TEXT DEFAULT 'sn', -- sn | normal
    special_tax_regime TEXT DEFAULT '0', -- 0=Nenhum, 1..6 conforme Padrão Nacional
    dps_series TEXT NOT NULL DEFAULT '1',
    dps_next_number INTEGER NOT NULL DEFAULT 1,
    environment TEXT NOT NULL DEFAULT 'homologacao' CHECK (environment IN ('homologacao', 'producao')),
    bank_details TEXT, -- Alimenta a tag {dados_bancarios}

    -- #3 ISSQN (Regras padrão do Prestador)
    iss_supply_city TEXT,
    iss_supply_state TEXT,
    iss_supply_ibge TEXT,
    iss_incidence_city TEXT,
    iss_incidence_state TEXT,
    iss_incidence_ibge TEXT,
    iss_operation_nature TEXT NOT NULL DEFAULT 'tributavel' CHECK (iss_operation_nature IN ('tributavel', 'imune', 'exportacao', 'nao_incidencia')),
    iss_retained BOOLEAN NOT NULL DEFAULT false,
    iss_base_percent NUMERIC(7,4) NOT NULL DEFAULT 100.0000,
    iss_deduction_mode TEXT NOT NULL DEFAULT 'valor' CHECK (iss_deduction_mode IN ('valor', 'percentual')),
    iss_deduction_value NUMERIC(14,2) NOT NULL DEFAULT 0,
    iss_rate NUMERIC(7,4) NOT NULL DEFAULT 0,
    approx_tax_rate NUMERIC(7,4) NOT NULL DEFAULT 0,
    iss_exigibility_note TEXT,

    -- #4 RETENÇÃO FEDERAL (Base %, Alíquota % e regras padrão)
    irrf_base_percent NUMERIC(7,4) NOT NULL DEFAULT 100.0000,
    irrf_rate NUMERIC(7,4) NOT NULL DEFAULT 0,
    inss_base_percent NUMERIC(7,4) NOT NULL DEFAULT 100.0000,
    inss_rate NUMERIC(7,4) NOT NULL DEFAULT 0,
    csrf_base_percent NUMERIC(7,4) NOT NULL DEFAULT 100.0000,
    csrf_rate NUMERIC(7,4) NOT NULL DEFAULT 0,
    pis_cofins_csll_type TEXT NOT NULL DEFAULT '0' CHECK (pis_cofins_csll_type IN ('0', '3', '4', '5', '6', '7', '8', '9')),
    deduct_federal_from_net BOOLEAN NOT NULL DEFAULT true,

    -- #6 CREDENCIAIS (Apenas metadados seguros; segredos nunca são expostos no client)
    credential_mode TEXT NOT NULL DEFAULT 'contador_procuracao' CHECK (credential_mode IN ('certificado_cliente', 'contador_procuracao', 'portal_nacional')),
    cert_subject TEXT,
    cert_cnpj TEXT,
    cert_valid_until TIMESTAMPTZ,
    procuracao_valid_until DATE,
    portal_username TEXT,
    has_secret_configured BOOLEAN NOT NULL DEFAULT false,
    credential_verified BOOLEAN NOT NULL DEFAULT false,

    created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    CONSTRAINT uq_nfse_patterns_org_client UNIQUE (org_id, client_id),
    CONSTRAINT uq_nfse_patterns_org_cnpj UNIQUE (org_id, emitter_cnpj)
);

CREATE INDEX IF NOT EXISTS idx_nfse_patterns_org ON public.nfse_patterns(org_id);

-- 2. Serviços vinculados ao Padrão (1 ou + serviços por prestador)
CREATE TABLE IF NOT EXISTS public.nfse_pattern_services (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL,
    pattern_id UUID NOT NULL REFERENCES public.nfse_patterns(id) ON DELETE CASCADE,
    service_title TEXT NOT NULL,
    national_code TEXT NOT NULL, -- cTribNac (6 dígitos)
    municipal_code TEXT,         -- cTribMun
    nbs_code TEXT,               -- NBS
    default_amount NUMERIC(14,2),
    description_template TEXT NOT NULL DEFAULT '',
    -- Seção IBS / CBS
    ibs_cbs_cst TEXT,
    ibs_cbs_cclasstrib TEXT,
    ibs_cbs_indop TEXT,
    ibs_rate NUMERIC(7,4),
    cbs_rate NUMERIC(7,4),
    is_default BOOLEAN NOT NULL DEFAULT false,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_nfse_pattern_services_pattern ON public.nfse_pattern_services(pattern_id, sort_order);

-- 3. Tomadores vinculados ao Padrão (1 ou + tomadores por prestador, associados ao serviço desejado)
CREATE TABLE IF NOT EXISTS public.nfse_pattern_recipients (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL,
    pattern_id UUID NOT NULL REFERENCES public.nfse_patterns(id) ON DELETE CASCADE,
    linked_service_id UUID REFERENCES public.nfse_pattern_services(id) ON DELETE SET NULL,
    document_type TEXT NOT NULL DEFAULT 'CNPJ' CHECK (document_type IN ('CNPJ', 'CPF', 'NIF')),
    document_number TEXT NOT NULL,
    legal_name TEXT NOT NULL,
    email TEXT,
    phone TEXT,
    zip_code TEXT,
    street TEXT,
    street_number TEXT,
    complement TEXT,
    neighborhood TEXT,
    city TEXT,
    state TEXT,
    ibge_code TEXT,
    municipal_registration TEXT,
    is_service_export BOOLEAN NOT NULL DEFAULT false,
    is_governmental BOOLEAN NOT NULL DEFAULT false,
    is_use_consumption BOOLEAN NOT NULL DEFAULT false,
    supply_type TEXT NOT NULL DEFAULT 'prestacao_servico',
    default_amount NUMERIC(14,2),
    default_due_day INTEGER CHECK (default_due_day IS NULL OR (default_due_day BETWEEN 1 AND 31)),
    auto_send_email BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_nfse_pattern_recipients_pattern ON public.nfse_pattern_recipients(pattern_id);

-- 4. Cofre isolado para segredos fiscais (.pfx / senhas) - bloqueado no client (apenas service_role)
CREATE TABLE IF NOT EXISTS public.nfse_emitter_secrets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL,
    pattern_id UUID NOT NULL UNIQUE REFERENCES public.nfse_patterns(id) ON DELETE CASCADE,
    encrypted_cert_base64 TEXT,
    encrypted_cert_password TEXT,
    encrypted_portal_password TEXT,
    encrypted_api_token TEXT,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. Tabela de Notas Fiscais (Rascunhos / Emitidas / Canceladas) exibida no Emissor
CREATE TABLE IF NOT EXISTS public.nfse_invoices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL,
    pattern_id UUID NOT NULL REFERENCES public.nfse_patterns(id) ON DELETE RESTRICT,
    client_id UUID NOT NULL REFERENCES public.clients(id) ON DELETE RESTRICT,
    service_id UUID REFERENCES public.nfse_pattern_services(id) ON DELETE SET NULL,
    recipient_id UUID REFERENCES public.nfse_pattern_recipients(id) ON DELETE SET NULL,

    -- Identificação travada
    emitter_cnpj TEXT NOT NULL,
    emitter_name TEXT NOT NULL,
    recipient_document TEXT NOT NULL,
    recipient_name TEXT NOT NULL,
    service_title TEXT,
    national_code TEXT,
    municipal_code TEXT,
    nbs_code TEXT,

    dps_series TEXT NOT NULL DEFAULT '1',
    dps_number INTEGER,
    nfse_number TEXT,
    access_key TEXT,
    environment TEXT NOT NULL DEFAULT 'homologacao' CHECK (environment IN ('homologacao', 'producao')),
    status TEXT NOT NULL DEFAULT 'rascunho' CHECK (status IN ('rascunho', 'processando', 'autorizada', 'rejeitada', 'cancelada')),

    competence TEXT NOT NULL, -- YYYY-MM ou MM/YYYY
    issue_date DATE NOT NULL DEFAULT CURRENT_DATE,
    due_date DATE,
    service_description TEXT NOT NULL,

    -- Valores e Tributos
    gross_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
    deductions_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
    discount_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
    iss_base NUMERIC(14,2) NOT NULL DEFAULT 0,
    iss_rate NUMERIC(7,4) NOT NULL DEFAULT 0,
    iss_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
    iss_retained BOOLEAN NOT NULL DEFAULT false,
    approx_tax_amount NUMERIC(14,2) NOT NULL DEFAULT 0,

    irrf_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
    inss_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
    csrf_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
    pis_cofins_csll_type TEXT DEFAULT '0',
    net_amount NUMERIC(14,2) NOT NULL DEFAULT 0,

    -- Snapshot completo fiscal (IBS/CBS, natureza, local incidência, dados do tomador)
    payload_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
    error_message TEXT,
    cancellation_reason TEXT,
    cancelled_at TIMESTAMPTZ,

    created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_nfse_invoices_org_created ON public.nfse_invoices(org_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_nfse_invoices_client ON public.nfse_invoices(client_id, created_at DESC);

-- ============================================================================
-- RLS ESTRITO POR ORGANIZAÇÃO (Gestor e Operacional)
-- ============================================================================
ALTER TABLE public.nfse_patterns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nfse_pattern_services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nfse_pattern_recipients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nfse_emitter_secrets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nfse_invoices ENABLE ROW LEVEL SECURITY;

-- Helper inline padrão do projeto: org efetiva = COALESCE(p.org_id, p.id)
CREATE POLICY "nfse_patterns_staff_all" ON public.nfse_patterns
FOR ALL TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.profiles p
        WHERE p.id = auth.uid()
          AND p.role IN ('gestor', 'operacional')
          AND COALESCE(p.org_id, p.id) = nfse_patterns.org_id
    )
)
WITH CHECK (
    EXISTS (
        SELECT 1 FROM public.profiles p
        WHERE p.id = auth.uid()
          AND p.role IN ('gestor', 'operacional')
          AND COALESCE(p.org_id, p.id) = nfse_patterns.org_id
    )
);

CREATE POLICY "nfse_pattern_services_staff_all" ON public.nfse_pattern_services
FOR ALL TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.profiles p
        WHERE p.id = auth.uid()
          AND p.role IN ('gestor', 'operacional')
          AND COALESCE(p.org_id, p.id) = nfse_pattern_services.org_id
    )
)
WITH CHECK (
    EXISTS (
        SELECT 1 FROM public.profiles p
        WHERE p.id = auth.uid()
          AND p.role IN ('gestor', 'operacional')
          AND COALESCE(p.org_id, p.id) = nfse_pattern_services.org_id
    )
);

CREATE POLICY "nfse_pattern_recipients_staff_all" ON public.nfse_pattern_recipients
FOR ALL TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.profiles p
        WHERE p.id = auth.uid()
          AND p.role IN ('gestor', 'operacional')
          AND COALESCE(p.org_id, p.id) = nfse_pattern_recipients.org_id
    )
)
WITH CHECK (
    EXISTS (
        SELECT 1 FROM public.profiles p
        WHERE p.id = auth.uid()
          AND p.role IN ('gestor', 'operacional')
          AND COALESCE(p.org_id, p.id) = nfse_pattern_recipients.org_id
    )
);

-- Bloqueio total de leitura/escrita direta no cofre via API client (somente Edge Function service_role)
CREATE POLICY "nfse_emitter_secrets_deny_client" ON public.nfse_emitter_secrets
FOR ALL TO authenticated
USING (false)
WITH CHECK (false);

CREATE POLICY "nfse_invoices_staff_all" ON public.nfse_invoices
FOR ALL TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.profiles p
        WHERE p.id = auth.uid()
          AND p.role IN ('gestor', 'operacional')
          AND COALESCE(p.org_id, p.id) = nfse_invoices.org_id
    )
)
WITH CHECK (
    EXISTS (
        SELECT 1 FROM public.profiles p
        WHERE p.id = auth.uid()
          AND p.role IN ('gestor', 'operacional')
          AND COALESCE(p.org_id, p.id) = nfse_invoices.org_id
    )
);
