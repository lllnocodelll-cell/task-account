-- Adiciona o campo País do Resultado do Serviço (cPaisResult — ISO-2) para operações de Exportação (tribISSQN = 3)
-- Exigido pela Sefin Nacional nos cenários 2, 30, 58, 62, 72 e 76 da planilha EXPORTACAO_EMISSÃO_NFS-e (Rejeição E0590)

ALTER TABLE public.nfse_pattern_services
  ADD COLUMN IF NOT EXISTS iss_result_country_code TEXT;

COMMENT ON COLUMN public.nfse_pattern_services.iss_result_country_code
  IS 'Código ISO-2 do país onde ocorreu o resultado da prestação do serviço (tag XML cPaisResult — obrigatório em Exportação de Serviço, tribISSQN=3).';
