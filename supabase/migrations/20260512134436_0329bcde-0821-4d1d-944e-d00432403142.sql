-- Music library
CREATE TABLE IF NOT EXISTS public.music_tracks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  artist text,
  audio_url text NOT NULL,
  duration_seconds integer,
  tags text[] DEFAULT '{}'::text[],
  source text NOT NULL DEFAULT 'upload',
  external_id text,
  preview_url text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.music_tracks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Music tracks public read"
  ON public.music_tracks FOR SELECT TO anon, authenticated USING (true);

CREATE POLICY "Admins insert music"
  ON public.music_tracks FOR INSERT TO authenticated
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins update music"
  ON public.music_tracks FOR UPDATE TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins delete music"
  ON public.music_tracks FOR DELETE TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role));

CREATE INDEX IF NOT EXISTS music_tracks_title_idx ON public.music_tracks (lower(title));

-- Tag music onto a video
ALTER TABLE public.product_ad_videos
  ADD COLUMN IF NOT EXISTS music_track_id uuid,
  ADD COLUMN IF NOT EXISTS music_audio_url text,
  ADD COLUMN IF NOT EXISTS original_video_url text;

-- Public bucket for uploaded music
INSERT INTO storage.buckets (id, name, public)
VALUES ('music-library', 'music-library', true)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Music library public read"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'music-library');

CREATE POLICY "Admins upload music files"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'music-library' AND has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins update music files"
  ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'music-library' AND has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins delete music files"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'music-library' AND has_role(auth.uid(), 'admin'::app_role));