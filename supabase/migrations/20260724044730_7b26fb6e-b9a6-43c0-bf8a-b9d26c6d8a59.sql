
CREATE POLICY "Shop owners upload banner images"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'banners'
  AND (
    (storage.foldername(name))[1] IN ('shop-banner','shop-avatar')
    OR has_role(auth.uid(), 'admin'::app_role)
    OR has_role(auth.uid(), 'subadmin'::app_role)
  )
);

CREATE POLICY "Shop owners update their banner images"
ON storage.objects FOR UPDATE TO authenticated
USING (
  bucket_id = 'banners'
  AND (
    has_role(auth.uid(), 'admin'::app_role)
    OR (
      (storage.foldername(name))[1] IN ('shop-banner','shop-avatar')
      AND owner = auth.uid()
    )
  )
);

CREATE POLICY "Shop owners delete their banner images"
ON storage.objects FOR DELETE TO authenticated
USING (
  bucket_id = 'banners'
  AND (
    has_role(auth.uid(), 'admin'::app_role)
    OR (
      (storage.foldername(name))[1] IN ('shop-banner','shop-avatar')
      AND owner = auth.uid()
    )
  )
);
