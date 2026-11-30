-- Adiciona colunas de endereço no exterior (NIF Exterior) em nfse_pattern_recipients
ALTER TABLE public.nfse_pattern_recipients
  ADD COLUMN IF NOT EXISTS foreign_postal_code TEXT,
  ADD COLUMN IF NOT EXISTS foreign_state_province TEXT,
  ADD COLUMN IF NOT EXISTS foreign_country TEXT;
