-- Bucket privado para armazenamento seguro de certificados A1 (.pfx), XMLs (DPS/NFS-e/Eventos) e PDFs DANFSe
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'nfse-files',
  'nfse-files',
  false,
  10485760, -- 10 MB
  ARRAY[
    'application/x-pkcs12',
    'application/pkcs12',
    'application/octet-stream',
    'application/xml',
    'text/xml',
    'application/pdf'
  ]
)
ON CONFLICT (id) DO NOTHING;

-- Políticas RLS de Storage isoladas por org_id (primeiro segmento do path: {org_id}/...)
DROP POLICY IF EXISTS "nfse_files_org_select" ON storage.objects;
CREATE POLICY "nfse_files_org_select"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'nfse-files'
    AND (storage.foldername(name))[1] IN (
      SELECT COALESCE(p.org_id, p.id)::text FROM public.profiles p WHERE p.id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "nfse_files_org_insert" ON storage.objects;
CREATE POLICY "nfse_files_org_insert"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'nfse-files'
    AND (storage.foldername(name))[1] IN (
      SELECT COALESCE(p.org_id, p.id)::text FROM public.profiles p WHERE p.id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "nfse_files_org_update" ON storage.objects;
CREATE POLICY "nfse_files_org_update"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'nfse-files'
    AND (storage.foldername(name))[1] IN (
      SELECT COALESCE(p.org_id, p.id)::text FROM public.profiles p WHERE p.id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "nfse_files_org_delete" ON storage.objects;
CREATE POLICY "nfse_files_org_delete"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'nfse-files'
    AND (storage.foldername(name))[1] IN (
      SELECT COALESCE(p.org_id, p.id)::text FROM public.profiles p WHERE p.id = auth.uid()
    )
  );
