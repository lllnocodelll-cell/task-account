-- Adiciona colunas de Exportação / Comércio Exterior (comExt) por serviço em nfse_pattern_services
ALTER TABLE public.nfse_pattern_services
  ADD COLUMN IF NOT EXISTS export_mode TEXT,
  ADD COLUMN IF NOT EXISTS export_party_link TEXT,
  ADD COLUMN IF NOT EXISTS export_currency_code TEXT,
  ADD COLUMN IF NOT EXISTS export_foreign_amount NUMERIC(14,2),
  ADD COLUMN IF NOT EXISTS export_mec_comex_emitter TEXT NOT NULL DEFAULT '00',
  ADD COLUMN IF NOT EXISTS export_mec_comex_recipient TEXT NOT NULL DEFAULT '00',
  ADD COLUMN IF NOT EXISTS export_temp_goods_link TEXT NOT NULL DEFAULT '0',
  ADD COLUMN IF NOT EXISTS export_mdic_share BOOLEAN NOT NULL DEFAULT false;
