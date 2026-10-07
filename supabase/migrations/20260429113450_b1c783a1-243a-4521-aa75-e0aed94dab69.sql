-- Cache table for generated Instagram ad videos (one per product)
CREATE TABLE public.product_ad_videos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL UNIQUE,
  video_url text NOT NULL,
  thumbnail_url text,
  model text,
  prompt text,
  duration_seconds integer DEFAULT 10,
  aspect_ratio text DEFAULT '9:16',
  status text NOT NULL DEFAULT 'ready',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.product_ad_videos ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Ad videos are public"
  ON public.product_ad_videos FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "Admins insert ad videos"
  ON public.product_ad_videos FOR INSERT
  TO authenticated
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins update ad videos"
  ON public.product_ad_videos FOR UPDATE
  TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins delete ad videos"
  ON public.product_ad_videos FOR DELETE
  TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role));

CREATE TRIGGER product_ad_videos_updated_at
  BEFORE UPDATE ON public.product_ad_videos
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

-- Public storage bucket for ad videos
INSERT INTO storage.buckets (id, name, public)
VALUES ('ad-videos', 'ad-videos', true)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Ad videos public read"
  ON storage.objects FOR SELECT
  TO public
  USING (bucket_id = 'ad-videos');

CREATE POLICY "Admins upload ad videos"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'ad-videos' AND has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins update ad videos"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (bucket_id = 'ad-videos' AND has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins delete ad videos"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (bucket_id = 'ad-videos' AND has_role(auth.uid(), 'admin'::app_role));