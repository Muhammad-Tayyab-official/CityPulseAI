-- CityPulse AI: repair citizen report submission privileges without disabling RLS.
-- Safe to run more than once.

GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT, INSERT ON TABLE public.issues TO authenticated;
GRANT SELECT, INSERT ON TABLE public.issue_media TO authenticated;

-- Reassert the intended row-level rules. Table grants alone do not bypass RLS.
DROP POLICY IF EXISTS citizens_create_own_report ON public.issues;
CREATE POLICY citizens_create_own_report
ON public.issues
FOR INSERT
TO authenticated
WITH CHECK (
  reported_by = (SELECT auth.uid())
  AND status = 'reported'
  AND severity IN ('unassessed','low','medium','high')
  AND assigned_department_id IS NULL
  AND ai_category IS NULL
  AND ai_confidence IS NULL
  AND is_verified = false
);

DROP POLICY IF EXISTS media_upload_own_or_staff_repair ON public.issue_media;
CREATE POLICY media_upload_own_or_staff_repair
ON public.issue_media
FOR INSERT
TO authenticated
WITH CHECK (
  uploaded_by = (SELECT auth.uid())
  AND (
    EXISTS (
      SELECT 1 FROM public.issues i
      WHERE i.id = issue_id
        AND i.reported_by = (SELECT auth.uid())
        AND media_stage = 'report'
    )
    OR (
      public.is_city_staff()
      AND media_stage IN ('inspection','before_repair','after_repair')
    )
  )
);

-- Ensure the private evidence bucket exists and authenticated users can upload
-- only into their own UID folder. RLS remains enabled on storage.objects.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'citypulse-issue-media',
  'citypulse-issue-media',
  false,
  10485760,
  ARRAY['image/jpeg','image/png','image/webp']
)
ON CONFLICT (id) DO UPDATE SET
  public = false,
  file_size_limit = 10485760,
  allowed_mime_types = ARRAY['image/jpeg','image/png','image/webp'];

GRANT INSERT, SELECT, DELETE ON TABLE storage.objects TO authenticated;

DROP POLICY IF EXISTS citypulse_upload_issue_media ON storage.objects;
CREATE POLICY citypulse_upload_issue_media
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'citypulse-issue-media'
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
);

DROP POLICY IF EXISTS citypulse_read_issue_media ON storage.objects;
CREATE POLICY citypulse_read_issue_media
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'citypulse-issue-media'
  AND (
    (storage.foldername(name))[1] = (SELECT auth.uid())::text
    OR (
      public.is_city_staff()
      AND EXISTS (
        SELECT 1 FROM public.issue_media im
        JOIN public.issues i ON i.id = im.issue_id
        WHERE im.storage_path = name
      )
    )
  )
);

DROP POLICY IF EXISTS citypulse_delete_own_issue_media ON storage.objects;
CREATE POLICY citypulse_delete_own_issue_media
ON storage.objects
FOR DELETE
TO authenticated
USING (
  bucket_id = 'citypulse-issue-media'
  AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
);
