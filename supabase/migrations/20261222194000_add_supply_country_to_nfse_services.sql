-- Adiciona o código ISO do País do Fornecimento (padrão 'BR') aos serviços do Padrão NFS-e
-- para suportar prestação de serviços no exterior (<locPrest><cPaisPrestacao> na DPS v1.02).

ALTER TABLE public.nfse_pattern_services
  ADD COLUMN IF NOT EXISTS iss_supply_country_code TEXT NOT NULL DEFAULT 'BR';

COMMENT ON COLUMN public.nfse_pattern_services.iss_supply_country_code IS
  'Código ISO-3166 Alfa-2 do país do local de fornecimento/prestação (BR = Brasil; exterior omite cLocPrestacao e envia cPaisPrestacao).';
