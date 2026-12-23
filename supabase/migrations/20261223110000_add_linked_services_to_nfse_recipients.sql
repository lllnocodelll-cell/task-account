-- Permite vincular múltiplos serviços padrão (com valor mensal e dia de vencimento próprios) por Tomador
-- Mantém as colunas legadas linked_service_id, default_amount e default_due_day sincronizadas com o serviço principal

ALTER TABLE public.nfse_pattern_recipients
  ADD COLUMN IF NOT EXISTS linked_services JSONB NOT NULL DEFAULT '[]'::jsonb;

COMMENT ON COLUMN public.nfse_pattern_recipients.linked_services
  IS 'Lista JSONB de serviços vinculados ao tomador: [{ service_id, default_amount, default_due_day, is_primary }].';
