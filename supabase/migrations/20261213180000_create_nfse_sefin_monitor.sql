-- Monitoramento automático de atualizações oficiais da Sefin Nacional (gov.br/nfse)
-- Acompanha: Layout DPS/NFS-e (Anexo I / XSD), Eventos (Anexo II), Serviços + NBS (Anexo B),
-- Leiautes RTC IBS/CBS (Anexo VI), IndOp (Anexo VII / C) e Correlação LC116 x NBS x cIndOp x cClassTrib (Anexo VIII).

CREATE TABLE IF NOT EXISTS public.nfse_sefin_monitor_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category text NOT NULL,
  source_page text NOT NULL,
  file_name text NOT NULL,
  file_url text NOT NULL UNIQUE,
  detected_version text,
  status text NOT NULL DEFAULT 'baseline' CHECK (status IN ('baseline', 'novo_pendente', 'aplicado', 'ignorado')),
  first_seen_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  notified_at timestamptz
);

CREATE INDEX IF NOT EXISTS idx_nfse_sefin_monitor_items_category
  ON public.nfse_sefin_monitor_items (category, status);

CREATE TABLE IF NOT EXISTS public.nfse_sefin_monitor_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  executed_at timestamptz NOT NULL DEFAULT now(),
  trigger_source text NOT NULL DEFAULT 'cron',
  status text NOT NULL DEFAULT 'ok',
  total_files_found integer NOT NULL DEFAULT 0,
  new_files_count integer NOT NULL DEFAULT 0,
  details jsonb,
  error_message text
);

CREATE INDEX IF NOT EXISTS idx_nfse_sefin_monitor_runs_executed_at
  ON public.nfse_sefin_monitor_runs (executed_at DESC);

ALTER TABLE public.nfse_sefin_monitor_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.nfse_sefin_monitor_runs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Gestores podem ler itens monitorados Sefin" ON public.nfse_sefin_monitor_items;
CREATE POLICY "Gestores podem ler itens monitorados Sefin"
  ON public.nfse_sefin_monitor_items
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role = 'gestor'
    )
  );

DROP POLICY IF EXISTS "Gestores podem ler execuções do monitor Sefin" ON public.nfse_sefin_monitor_runs;
CREATE POLICY "Gestores podem ler execuções do monitor Sefin"
  ON public.nfse_sefin_monitor_runs
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role = 'gestor'
    )
  );
