-- Adiciona suporte opcional ao Destinatário IBS/CBS (quando ind_dest = '1') nos Tomadores do Padrão
-- e ao Intermediário do Serviço (interm) fixo opcional nos Padrões de NFS-e (NT 009 v1.02)

ALTER TABLE public.nfse_pattern_recipients
  ADD COLUMN IF NOT EXISTS ibs_cbs_dest JSONB DEFAULT NULL;

ALTER TABLE public.nfse_patterns
  ADD COLUMN IF NOT EXISTS has_intermediary BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS intermediary_data JSONB DEFAULT NULL;

COMMENT ON COLUMN public.nfse_pattern_recipients.ibs_cbs_dest IS
  'Dados do Destinatário para apuração de IBS/CBS (<dest> na DPS v1.02) quando ind_dest = 1.';

COMMENT ON COLUMN public.nfse_patterns.has_intermediary IS
  'Indica se o padrão possui Intermediário do Serviço (<interm>) pré-configurado.';

COMMENT ON COLUMN public.nfse_patterns.intermediary_data IS
  'Dados do Intermediário do Serviço (<interm> na DPS v1.02) pré-configurado no padrão.';
