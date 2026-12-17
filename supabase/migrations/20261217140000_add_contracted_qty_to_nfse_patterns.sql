-- Adiciona controle de quantidade mensal contratada de NFS-e por padrão (prestador)
ALTER TABLE public.nfse_patterns
  ADD COLUMN IF NOT EXISTS contracted_monthly_qty integer;

COMMENT ON COLUMN public.nfse_patterns.contracted_monthly_qty IS
  'Quantidade mensal de NFS-e contratada pelo cliente com o escritório (NULL ou <= 0 = sem limite/sob demanda).';
