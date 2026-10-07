CREATE POLICY "Shoppers upload custom designs"
ON storage.objects FOR INSERT TO anon, authenticated
WITH CHECK (bucket_id = 'product-images' AND (storage.foldername(name))[1] = 'custom-designs');