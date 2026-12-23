-- Move o vínculo principal de Intermediário do Serviço (<interm>) para o nível de Tomador (nfse_pattern_recipients)
-- permitindo múltiplos intermediários diferentes dentro do mesmo Padrão de NFS-e.

ALTER TABLE public.nfse_pattern_recipients
  ADD COLUMN IF NOT EXISTS has_intermediary BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS intermediary_data JSONB DEFAULT NULL;

COMMENT ON COLUMN public.nfse_pattern_recipients.has_intermediary IS
  'Indica se este tomador possui Intermediário do Serviço (<interm>) pré-configurado.';

COMMENT ON COLUMN public.nfse_pattern_recipients.intermediary_data IS
  'Dados do Intermediário do Serviço (<interm> na DPS v1.02) vinculado a este tomador.';
