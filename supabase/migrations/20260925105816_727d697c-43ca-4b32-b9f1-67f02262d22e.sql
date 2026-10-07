ALTER TABLE public.live_shows ADD COLUMN IF NOT EXISTS is_platform boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN public.live_shows.is_platform IS 'true = show is announced by Curator District (platform) rather than an individual curator store';
CREATE INDEX IF NOT EXISTS live_shows_is_platform_idx ON public.live_shows (is_platform) WHERE is_active = true;