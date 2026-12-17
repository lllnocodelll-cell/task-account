-- Permite ao cliente arquivar/desarquivar documentos no Portal do Cliente
-- preservando integralmente o status de leitura (Pendente/Lido) e pagamento (is_paid).
ALTER TABLE public.client_documents
  ADD COLUMN IF NOT EXISTS is_archived boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS archived_at timestamptz NULL;

CREATE INDEX IF NOT EXISTS idx_client_documents_client_archived
  ON public.client_documents (client_id, is_archived);
