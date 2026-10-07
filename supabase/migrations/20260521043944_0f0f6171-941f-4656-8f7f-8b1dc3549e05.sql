
-- 1) Curator applications
CREATE TABLE public.curator_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name text NOT NULL,
  email text NOT NULL,
  social_handle text,
  niche text,
  audience_size text,
  message text,
  status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.curator_applications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can apply" ON public.curator_applications
  FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "Admins view applications" ON public.curator_applications
  FOR SELECT TO authenticated USING (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Admins update applications" ON public.curator_applications
  FOR UPDATE TO authenticated USING (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Admins delete applications" ON public.curator_applications
  FOR DELETE TO authenticated USING (has_role(auth.uid(), 'admin'::app_role));

CREATE TRIGGER trg_curator_apps_updated
BEFORE UPDATE ON public.curator_applications
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

-- 2) Product likes (anonymous device-based)
CREATE TABLE public.product_likes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL,
  device_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (product_id, device_id)
);
ALTER TABLE public.product_likes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Likes are public" ON public.product_likes
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Anyone can like" ON public.product_likes
  FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "Anyone can unlike own device" ON public.product_likes
  FOR DELETE TO anon, authenticated USING (true);

CREATE INDEX idx_product_likes_product ON public.product_likes(product_id);

-- 3) Product comments (auth required to post)
CREATE TABLE public.product_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL,
  user_id uuid NOT NULL,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.product_comments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Comments are public" ON public.product_comments
  FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Auth users post comments" ON public.product_comments
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users edit own comments" ON public.product_comments
  FOR UPDATE TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users delete own comments" ON public.product_comments
  FOR DELETE TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Admins delete any comment" ON public.product_comments
  FOR DELETE TO authenticated USING (has_role(auth.uid(), 'admin'::app_role));

CREATE INDEX idx_product_comments_product ON public.product_comments(product_id, created_at DESC);

CREATE TRIGGER trg_product_comments_updated
BEFORE UPDATE ON public.product_comments
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();
