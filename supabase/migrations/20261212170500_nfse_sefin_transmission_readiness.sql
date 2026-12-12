-- Preparação completa do banco de dados para transmissão real na API Sefin Nacional
-- e arquitetura híbrida (Sefin Nacional Direta + Integrador Externo)

-- 1. Provedor de transmissão no Padrão NFS-e
ALTER TABLE public.nfse_patterns
  ADD COLUMN IF NOT EXISTS transmission_provider TEXT NOT NULL DEFAULT 'sefin_nacional';

COMMENT ON COLUMN public.nfse_patterns.transmission_provider IS 'Provedor de transmissão da NFS-e: sefin_nacional (API direta RFB/SERPRO) ou integrador (API externa).';

-- 2. Colunas de protocolo, XML/PDF, eventos de cancelamento e log Sefin em nfse_invoices
ALTER TABLE public.nfse_invoices
  ADD COLUMN IF NOT EXISTS dps_id TEXT,
  ADD COLUMN IF NOT EXISTS transmission_provider TEXT NOT NULL DEFAULT 'sefin_nacional',
  ADD COLUMN IF NOT EXISTS protocol_number TEXT,
  ADD COLUMN IF NOT EXISTS authorized_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS xml_dps_path TEXT,
  ADD COLUMN IF NOT EXISTS xml_nfse_path TEXT,
  ADD COLUMN IF NOT EXISTS danfse_pdf_path TEXT,
  ADD COLUMN IF NOT EXISTS cancellation_code TEXT,
  ADD COLUMN IF NOT EXISTS cancellation_protocol TEXT,
  ADD COLUMN IF NOT EXISTS cancellation_xml_path TEXT,
  ADD COLUMN IF NOT EXISTS sefin_response_raw JSONB;

COMMENT ON COLUMN public.nfse_invoices.dps_id IS 'Identificador oficial de 45 caracteres da DPS (DPS + cLocEmi + tpInsc + nInsc + serie + nDPS).';
COMMENT ON COLUMN public.nfse_invoices.transmission_provider IS 'Provedor utilizado na transmissão desta NFS-e.';
COMMENT ON COLUMN public.nfse_invoices.protocol_number IS 'Número de protocolo retornado pela Sefin ou integrador.';
COMMENT ON COLUMN public.nfse_invoices.authorized_at IS 'Data/hora oficial de autorização da NFS-e.';
COMMENT ON COLUMN public.nfse_invoices.xml_dps_path IS 'Caminho no Storage do XML da DPS assinado.';
COMMENT ON COLUMN public.nfse_invoices.xml_nfse_path IS 'Caminho no Storage do XML oficial da NFS-e autorizada.';
COMMENT ON COLUMN public.nfse_invoices.danfse_pdf_path IS 'Caminho no Storage do PDF oficial do DANFSe.';
COMMENT ON COLUMN public.nfse_invoices.cancellation_code IS 'Código do motivo do cancelamento Sefin (1=Erro emissão, 2=Serviço não prestado, 9=Outros).';
COMMENT ON COLUMN public.nfse_invoices.cancellation_protocol IS 'Protocolo do evento de cancelamento (e101101).';
COMMENT ON COLUMN public.nfse_invoices.cancellation_xml_path IS 'Caminho no Storage do XML do evento de cancelamento.';
COMMENT ON COLUMN public.nfse_invoices.sefin_response_raw IS 'Payload bruto/erros retornados pela Sefin ou integrador para auditoria.';

CREATE INDEX IF NOT EXISTS idx_nfse_invoices_dps_id ON public.nfse_invoices(org_id, dps_id) WHERE dps_id IS NOT NULL;

-- 3. Tabela dedicada para Certificados Digitais A1 (Escritório p/ Procuração e Clientes)
CREATE TABLE IF NOT EXISTS public.nfse_certificates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL,
  owner_type TEXT NOT NULL CHECK (owner_type IN ('escritorio', 'cliente')),
  client_id UUID REFERENCES public.clients(id) ON DELETE CASCADE,
  holder_name TEXT NOT NULL DEFAULT '',
  holder_cnpj TEXT NOT NULL DEFAULT '',
  issuer_name TEXT,
  serial_number TEXT,
  valid_from TIMESTAMPTZ,
  valid_until TIMESTAMPTZ,
  pfx_storage_path TEXT,
  pfx_file_name TEXT,
  password_encrypted TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  uploaded_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_nfse_cert_owner CHECK (
    (owner_type = 'escritorio' AND client_id IS NULL)
    OR (owner_type = 'cliente' AND client_id IS NOT NULL)
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_nfse_cert_office_active
  ON public.nfse_certificates(org_id)
  WHERE owner_type = 'escritorio' AND is_active = true;

CREATE UNIQUE INDEX IF NOT EXISTS uq_nfse_cert_client_active
  ON public.nfse_certificates(org_id, client_id)
  WHERE owner_type = 'cliente' AND is_active = true;

ALTER TABLE public.nfse_certificates ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "nfse_certificates_org_select" ON public.nfse_certificates;
CREATE POLICY "nfse_certificates_org_select"
  ON public.nfse_certificates FOR SELECT
  USING (
    org_id IN (
      SELECT COALESCE(p.org_id, p.id) FROM public.profiles p WHERE p.id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "nfse_certificates_org_insert" ON public.nfse_certificates;
CREATE POLICY "nfse_certificates_org_insert"
  ON public.nfse_certificates FOR INSERT
  WITH CHECK (
    org_id IN (
      SELECT COALESCE(p.org_id, p.id) FROM public.profiles p WHERE p.id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "nfse_certificates_org_update" ON public.nfse_certificates;
CREATE POLICY "nfse_certificates_org_update"
  ON public.nfse_certificates FOR UPDATE
  USING (
    org_id IN (
      SELECT COALESCE(p.org_id, p.id) FROM public.profiles p WHERE p.id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "nfse_certificates_org_delete" ON public.nfse_certificates;
CREATE POLICY "nfse_certificates_org_delete"
  ON public.nfse_certificates FOR DELETE
  USING (
    org_id IN (
      SELECT COALESCE(p.org_id, p.id) FROM public.profiles p WHERE p.id = auth.uid()
    )
  );

-- 4. Função atômica para consumir o próximo número de DPS sem colisão em concorrência
CREATE OR REPLACE FUNCTION public.consume_next_dps_number(p_pattern_id UUID, p_org_id UUID)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_allocated INTEGER;
BEGIN
  UPDATE public.nfse_patterns
     SET dps_next_number = COALESCE(dps_next_number, 1) + 1,
         updated_at = now()
   WHERE id = p_pattern_id
     AND org_id = p_org_id
  RETURNING dps_next_number - 1 INTO v_allocated;

  RETURN v_allocated;
END;
$$;
