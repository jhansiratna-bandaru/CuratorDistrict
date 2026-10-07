
-- ============ LIVE SHOPPING ============
CREATE TABLE public.live_shows (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL,
  slug text NOT NULL UNIQUE,
  title text NOT NULL,
  description text,
  cover_url text,
  stream_url text,
  replay_url text,
  scheduled_at timestamptz NOT NULL DEFAULT now(),
  started_at timestamptz,
  ended_at timestamptz,
  status text NOT NULL DEFAULT 'scheduled',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.live_shows TO authenticated;
GRANT SELECT ON public.live_shows TO anon;
GRANT ALL ON public.live_shows TO service_role;
ALTER TABLE public.live_shows ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can view active shows" ON public.live_shows FOR SELECT USING (is_active = true);
CREATE POLICY "Owners manage own shows" ON public.live_shows FOR ALL TO authenticated
  USING (owner_id = auth.uid() OR public.has_role(auth.uid(), 'admin'))
  WITH CHECK (owner_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));

CREATE TABLE public.live_show_products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  show_id uuid NOT NULL REFERENCES public.live_shows(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  sort_order integer NOT NULL DEFAULT 0,
  is_on_air boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (show_id, product_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.live_show_products TO authenticated;
GRANT SELECT ON public.live_show_products TO anon;
GRANT ALL ON public.live_show_products TO service_role;
ALTER TABLE public.live_show_products ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can view show products" ON public.live_show_products FOR SELECT USING (true);
CREATE POLICY "Show owners manage show products" ON public.live_show_products FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.live_shows s WHERE s.id = show_id AND (s.owner_id = auth.uid() OR public.has_role(auth.uid(), 'admin'))))
  WITH CHECK (EXISTS (SELECT 1 FROM public.live_shows s WHERE s.id = show_id AND (s.owner_id = auth.uid() OR public.has_role(auth.uid(), 'admin'))));

CREATE TABLE public.live_show_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  show_id uuid NOT NULL REFERENCES public.live_shows(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, DELETE ON public.live_show_messages TO authenticated;
GRANT SELECT ON public.live_show_messages TO anon;
GRANT ALL ON public.live_show_messages TO service_role;
ALTER TABLE public.live_show_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can read show chat" ON public.live_show_messages FOR SELECT USING (true);
CREATE POLICY "Signed in users post show chat" ON public.live_show_messages FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "Authors or hosts delete show chat" ON public.live_show_messages FOR DELETE TO authenticated
  USING (user_id = auth.uid() OR EXISTS (SELECT 1 FROM public.live_shows s WHERE s.id = show_id AND s.owner_id = auth.uid()) OR public.has_role(auth.uid(), 'admin'));

CREATE TABLE public.live_show_rsvps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  show_id uuid NOT NULL REFERENCES public.live_shows(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (show_id, user_id)
);
GRANT SELECT, INSERT, DELETE ON public.live_show_rsvps TO authenticated;
GRANT SELECT ON public.live_show_rsvps TO anon;
GRANT ALL ON public.live_show_rsvps TO service_role;
ALTER TABLE public.live_show_rsvps ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can count rsvps" ON public.live_show_rsvps FOR SELECT USING (true);
CREATE POLICY "Users manage own rsvp" ON public.live_show_rsvps FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "Users remove own rsvp" ON public.live_show_rsvps FOR DELETE TO authenticated USING (user_id = auth.uid());

-- ============ COMMUNITY ============
CREATE TABLE public.community_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL,
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  description text,
  cover_url text,
  join_policy text NOT NULL DEFAULT 'public',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.community_groups TO authenticated;
GRANT SELECT ON public.community_groups TO anon;
GRANT ALL ON public.community_groups TO service_role;
ALTER TABLE public.community_groups ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can view active groups" ON public.community_groups FOR SELECT USING (is_active = true);
CREATE POLICY "Signed in users create groups" ON public.community_groups FOR INSERT TO authenticated WITH CHECK (owner_id = auth.uid());
CREATE POLICY "Owners update groups" ON public.community_groups FOR UPDATE TO authenticated
  USING (owner_id = auth.uid() OR public.has_role(auth.uid(), 'admin'))
  WITH CHECK (owner_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Owners delete groups" ON public.community_groups FOR DELETE TO authenticated
  USING (owner_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));

CREATE TABLE public.community_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES public.community_groups(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  role text NOT NULL DEFAULT 'member',
  status text NOT NULL DEFAULT 'approved',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (group_id, user_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.community_members TO authenticated;
GRANT SELECT ON public.community_members TO anon;
GRANT ALL ON public.community_members TO service_role;
ALTER TABLE public.community_members ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.is_group_member(_group_id uuid, _user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.community_members m
    WHERE m.group_id = _group_id AND m.user_id = _user_id AND m.status = 'approved'
  )
$$;

CREATE OR REPLACE FUNCTION public.can_manage_group(_group_id uuid, _user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.community_groups g WHERE g.id = _group_id AND g.owner_id = _user_id
  ) OR EXISTS (
    SELECT 1 FROM public.community_members m
    WHERE m.group_id = _group_id AND m.user_id = _user_id AND m.role IN ('owner','moderator') AND m.status = 'approved'
  ) OR public.has_role(_user_id, 'admin')
$$;

CREATE POLICY "Anyone can view members" ON public.community_members FOR SELECT USING (true);
CREATE POLICY "Users join groups" ON public.community_members FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid() OR public.can_manage_group(group_id, auth.uid()));
CREATE POLICY "Managers update members" ON public.community_members FOR UPDATE TO authenticated
  USING (public.can_manage_group(group_id, auth.uid())) WITH CHECK (public.can_manage_group(group_id, auth.uid()));
CREATE POLICY "Leave or remove members" ON public.community_members FOR DELETE TO authenticated
  USING (user_id = auth.uid() OR public.can_manage_group(group_id, auth.uid()));

CREATE TABLE public.community_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES public.community_groups(id) ON DELETE CASCADE,
  author_id uuid NOT NULL,
  body text NOT NULL,
  image_urls text[] NOT NULL DEFAULT '{}',
  product_ids uuid[] NOT NULL DEFAULT '{}',
  kind text NOT NULL DEFAULT 'post',
  collab_meta jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_pinned boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.community_posts TO authenticated;
GRANT SELECT ON public.community_posts TO anon;
GRANT ALL ON public.community_posts TO service_role;
ALTER TABLE public.community_posts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can read posts of active groups" ON public.community_posts FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.community_groups g WHERE g.id = group_id AND g.is_active = true));
CREATE POLICY "Members create posts" ON public.community_posts FOR INSERT TO authenticated
  WITH CHECK (author_id = auth.uid() AND (public.is_group_member(group_id, auth.uid()) OR public.can_manage_group(group_id, auth.uid())));
CREATE POLICY "Authors or managers update posts" ON public.community_posts FOR UPDATE TO authenticated
  USING (author_id = auth.uid() OR public.can_manage_group(group_id, auth.uid()))
  WITH CHECK (author_id = auth.uid() OR public.can_manage_group(group_id, auth.uid()));
CREATE POLICY "Authors or managers delete posts" ON public.community_posts FOR DELETE TO authenticated
  USING (author_id = auth.uid() OR public.can_manage_group(group_id, auth.uid()));

CREATE TABLE public.community_post_likes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES public.community_posts(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (post_id, user_id)
);
GRANT SELECT, INSERT, DELETE ON public.community_post_likes TO authenticated;
GRANT SELECT ON public.community_post_likes TO anon;
GRANT ALL ON public.community_post_likes TO service_role;
ALTER TABLE public.community_post_likes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can read likes" ON public.community_post_likes FOR SELECT USING (true);
CREATE POLICY "Users like posts" ON public.community_post_likes FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "Users unlike posts" ON public.community_post_likes FOR DELETE TO authenticated USING (user_id = auth.uid());

CREATE TABLE public.community_post_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES public.community_posts(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.community_post_comments TO authenticated;
GRANT SELECT ON public.community_post_comments TO anon;
GRANT ALL ON public.community_post_comments TO service_role;
ALTER TABLE public.community_post_comments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can read comments" ON public.community_post_comments FOR SELECT USING (true);
CREATE POLICY "Signed in users comment" ON public.community_post_comments FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "Authors update comments" ON public.community_post_comments FOR UPDATE TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "Authors or admins delete comments" ON public.community_post_comments FOR DELETE TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));

CREATE TABLE public.community_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES public.community_groups(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, DELETE ON public.community_messages TO authenticated;
GRANT ALL ON public.community_messages TO service_role;
ALTER TABLE public.community_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members read group chat" ON public.community_messages FOR SELECT TO authenticated
  USING (public.is_group_member(group_id, auth.uid()) OR public.can_manage_group(group_id, auth.uid()));
CREATE POLICY "Members post group chat" ON public.community_messages FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() AND (public.is_group_member(group_id, auth.uid()) OR public.can_manage_group(group_id, auth.uid())));
CREATE POLICY "Authors or managers delete group chat" ON public.community_messages FOR DELETE TO authenticated
  USING (user_id = auth.uid() OR public.can_manage_group(group_id, auth.uid()));

-- timestamps
CREATE TRIGGER trg_live_shows_updated BEFORE UPDATE ON public.live_shows FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();
CREATE TRIGGER trg_community_groups_updated BEFORE UPDATE ON public.community_groups FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();
CREATE TRIGGER trg_community_posts_updated BEFORE UPDATE ON public.community_posts FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();
CREATE TRIGGER trg_community_post_comments_updated BEFORE UPDATE ON public.community_post_comments FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

-- realtime
ALTER TABLE public.live_show_messages REPLICA IDENTITY FULL;
ALTER TABLE public.community_messages REPLICA IDENTITY FULL;
ALTER PUBLICATION supabase_realtime ADD TABLE public.live_show_messages;
ALTER PUBLICATION supabase_realtime ADD TABLE public.community_messages;

CREATE INDEX idx_live_shows_sched ON public.live_shows (scheduled_at DESC);
CREATE INDEX idx_community_posts_group ON public.community_posts (group_id, created_at DESC);
