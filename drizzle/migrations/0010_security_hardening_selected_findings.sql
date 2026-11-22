-- 1. Credits: backend-only, positive amounts
CREATE OR REPLACE FUNCTION public.spend_credits(_user_id uuid, _amount integer, _generation_id uuid DEFAULT NULL::uuid, _meta jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _balance int;
BEGIN
  IF _user_id IS NULL OR _amount IS NULL OR _amount <= 0 THEN
    RETURN jsonb_build_object('ok', false, 'balance', 0, 'error', 'invalid_amount');
  END IF;

  INSERT INTO public.user_credits (user_id) VALUES (_user_id)
  ON CONFLICT (user_id) DO NOTHING;

  SELECT balance INTO _balance FROM public.user_credits WHERE user_id = _user_id FOR UPDATE;

  IF _balance IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'balance', 0, 'error', 'no_wallet');
  END IF;

  IF _balance < _amount THEN
    RETURN jsonb_build_object('ok', false, 'balance', _balance, 'error', 'insufficient_credits');
  END IF;

  UPDATE public.user_credits
    SET balance = balance - _amount, updated_at = now()
    WHERE user_id = _user_id
    RETURNING balance INTO _balance;

  INSERT INTO public.credit_transactions (user_id, delta, reason, generation_id, meta)
  VALUES (_user_id, -_amount, 'spend', _generation_id, COALESCE(_meta, '{}'::jsonb));

  RETURN jsonb_build_object('ok', true, 'balance', _balance);
END;
$function$;
REVOKE EXECUTE ON FUNCTION public.spend_credits(uuid, integer, uuid, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.spend_credits(uuid, integer, uuid, jsonb) TO service_role;

-- 2. Orders are created only by server-side checkout
DROP POLICY IF EXISTS "Anyone can place an order" ON public.orders;
DROP POLICY IF EXISTS "Anyone can add items to a new order" ON public.order_items;

-- 3. Community membership, pins, visibility
CREATE OR REPLACE FUNCTION public.guard_community_member_insert()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
  IF current_user IN ('anon', 'authenticated') AND NOT public.can_manage_group(NEW.group_id, auth.uid()) THEN
    NEW.role := 'member';
    NEW.status := CASE WHEN (SELECT g.join_policy FROM public.community_groups g WHERE g.id = NEW.group_id) = 'public'
                       THEN 'approved' ELSE 'pending' END;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS guard_community_member_insert ON public.community_members;
CREATE TRIGGER guard_community_member_insert BEFORE INSERT ON public.community_members
  FOR EACH ROW EXECUTE FUNCTION public.guard_community_member_insert();

DROP POLICY IF EXISTS "Anyone can view members" ON public.community_members;
CREATE POLICY "View members of active groups" ON public.community_members FOR SELECT
  USING (
    (status = 'approved' AND EXISTS (SELECT 1 FROM public.community_groups g WHERE g.id = community_members.group_id AND g.is_active = true))
    OR user_id = auth.uid()
    OR public.can_manage_group(group_id, auth.uid())
  );

CREATE OR REPLACE FUNCTION public.guard_community_post_pin()
 RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public'
AS $$
BEGIN
  IF current_user IN ('anon', 'authenticated') AND NOT public.can_manage_group(NEW.group_id, auth.uid()) THEN
    IF TG_OP = 'INSERT' THEN
      NEW.is_pinned := false;
    ELSIF NEW.is_pinned IS DISTINCT FROM OLD.is_pinned OR NEW.group_id IS DISTINCT FROM OLD.group_id THEN
      RAISE EXCEPTION 'Only group managers can pin or move posts';
    END IF;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS guard_community_post_pin ON public.community_posts;
CREATE TRIGGER guard_community_post_pin BEFORE INSERT OR UPDATE ON public.community_posts
  FOR EACH ROW EXECUTE FUNCTION public.guard_community_post_pin();

DROP POLICY IF EXISTS "Anyone can read likes" ON public.community_post_likes;
CREATE POLICY "Read likes on active group posts" ON public.community_post_likes FOR SELECT
  USING (EXISTS (
    SELECT 1 FROM public.community_posts p JOIN public.community_groups g ON g.id = p.group_id
    WHERE p.id = community_post_likes.post_id AND g.is_active = true
  ));

DROP POLICY IF EXISTS "Anyone can read comments" ON public.community_post_comments;
CREATE POLICY "Read comments on active group posts" ON public.community_post_comments FOR SELECT
  USING (EXISTS (
    SELECT 1 FROM public.community_posts p JOIN public.community_groups g ON g.id = p.group_id
    WHERE p.id = community_post_comments.post_id AND g.is_active = true
  ));

-- 4. Live shows
CREATE OR REPLACE FUNCTION public.guard_live_show_platform()
 RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public'
AS $$
BEGIN
  IF current_user IN ('anon', 'authenticated') AND NOT coalesce(public.has_role(auth.uid(), 'admin'), false) THEN
    IF TG_OP = 'INSERT' THEN
      NEW.is_platform := false;
    ELSIF NEW.is_platform IS DISTINCT FROM OLD.is_platform THEN
      RAISE EXCEPTION 'Only administrators can publish official Curator District shows';
    END IF;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS guard_live_show_platform ON public.live_shows;
CREATE TRIGGER guard_live_show_platform BEFORE INSERT OR UPDATE ON public.live_shows
  FOR EACH ROW EXECUTE FUNCTION public.guard_live_show_platform();

DROP POLICY IF EXISTS "Anyone can count rsvps" ON public.live_show_rsvps;
CREATE POLICY "Own, host or admin can view rsvps" ON public.live_show_rsvps FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR public.has_role(auth.uid(), 'admin')
    OR EXISTS (SELECT 1 FROM public.live_shows s WHERE s.id = live_show_rsvps.show_id AND s.owner_id = auth.uid())
  );

CREATE OR REPLACE FUNCTION public.get_live_show_rsvp_count(_show_id uuid)
 RETURNS integer LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT count(*)::int FROM public.live_show_rsvps r
  JOIN public.live_shows s ON s.id = r.show_id
  WHERE r.show_id = _show_id AND s.is_active = true
$$;
REVOKE EXECUTE ON FUNCTION public.get_live_show_rsvp_count(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_live_show_rsvp_count(uuid) TO anon, authenticated, service_role;

DROP POLICY IF EXISTS "Anyone can read show chat" ON public.live_show_messages;
CREATE POLICY "Read chat of visible shows" ON public.live_show_messages FOR SELECT
  USING (EXISTS (
    SELECT 1 FROM public.live_shows s WHERE s.id = live_show_messages.show_id
      AND (s.is_active = true OR s.owner_id = auth.uid() OR public.has_role(auth.uid(), 'admin'))
  ));

DROP POLICY IF EXISTS "Anyone can view show products" ON public.live_show_products;
CREATE POLICY "View products of visible shows" ON public.live_show_products FOR SELECT
  USING (EXISTS (
    SELECT 1 FROM public.live_shows s WHERE s.id = live_show_products.show_id
      AND (s.is_active = true OR s.owner_id = auth.uid() OR public.has_role(auth.uid(), 'admin'))
  ));

-- 5. Networking requests
CREATE OR REPLACE FUNCTION public.guard_network_connection()
 RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public'
AS $$
BEGIN
  IF current_user NOT IN ('anon', 'authenticated') THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.requester_id = NEW.addressee_id THEN RAISE EXCEPTION 'You cannot connect with yourself'; END IF;
    NEW.status := 'pending';
    RETURN NEW;
  END IF;
  IF NEW.requester_id IS DISTINCT FROM OLD.requester_id OR NEW.addressee_id IS DISTINCT FROM OLD.addressee_id THEN
    RAISE EXCEPTION 'Connection participants cannot be changed';
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    IF auth.uid() IS DISTINCT FROM OLD.addressee_id OR OLD.status <> 'pending' OR NEW.status NOT IN ('accepted', 'declined') THEN
      RAISE EXCEPTION 'Only the recipient can respond to a connection request';
    END IF;
  END IF;
  IF NEW.message IS DISTINCT FROM OLD.message AND auth.uid() IS DISTINCT FROM OLD.requester_id THEN
    RAISE EXCEPTION 'Only the sender can edit the request message';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS guard_network_connection ON public.network_connections;
CREATE TRIGGER guard_network_connection BEFORE INSERT OR UPDATE ON public.network_connections
  FOR EACH ROW EXECUTE FUNCTION public.guard_network_connection();

-- 6. Curator homepage boosts need admin approval
CREATE OR REPLACE FUNCTION public.guard_curator_merchandising()
 RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public'
AS $$
BEGIN
  IF current_user IN ('anon', 'authenticated') AND NOT coalesce(public.has_role(auth.uid(), 'admin'), false) AND NEW.is_active THEN
    IF TG_OP = 'INSERT' OR NOT OLD.is_active
       OR NEW.priority IS DISTINCT FROM OLD.priority OR NEW.action IS DISTINCT FROM OLD.action
       OR NEW.tab IS DISTINCT FROM OLD.tab OR NEW.product_id IS DISTINCT FROM OLD.product_id
       OR NEW.active_from IS DISTINCT FROM OLD.active_from OR NEW.active_until IS DISTINCT FROM OLD.active_until THEN
      NEW.is_active := false;
    END IF;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS guard_curator_merchandising ON public.home_merchandising_rules;
CREATE TRIGGER guard_curator_merchandising BEFORE INSERT OR UPDATE ON public.home_merchandising_rules
  FOR EACH ROW EXECUTE FUNCTION public.guard_curator_merchandising();

-- 7. Shop profiles and store settings: active shops only
DROP POLICY IF EXISTS "Subadmin profiles public read" ON public.subadmin_profiles;
CREATE POLICY "Active shop profiles are readable" ON public.subadmin_profiles FOR SELECT
  USING (is_active = true OR user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Store settings are viewable by everyone" ON public.store_settings;
CREATE POLICY "Store settings of active shops are readable" ON public.store_settings FOR SELECT
  USING (
    owner_id = auth.uid()
    OR public.has_role(auth.uid(), 'admin')
    OR public.has_role(owner_id, 'admin')
    OR EXISTS (SELECT 1 FROM public.subadmin_profiles s WHERE s.user_id = store_settings.owner_id AND s.is_active = true)
  );

-- 8. Maintenance status: admin-only direct reads, status check runs server-side
CREATE OR REPLACE FUNCTION public.is_maintenance_enabled()
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT COALESCE((SELECT enabled FROM public.maintenance_control WHERE singleton = true), false)
$$;
DROP POLICY IF EXISTS "Anyone can read maintenance status" ON public.maintenance_control;
CREATE POLICY "Administrators can read maintenance status" ON public.maintenance_control FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

-- 9. Product likes through safe actions; comments for visible products
DROP POLICY IF EXISTS "Anyone can like" ON public.product_likes;
DROP POLICY IF EXISTS "Anyone can unlike own device" ON public.product_likes;
DROP POLICY IF EXISTS "Likes are public" ON public.product_likes;

CREATE OR REPLACE FUNCTION public.get_product_like_state(_product_id uuid, _device_id text)
 RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT jsonb_build_object(
    'count', (SELECT count(*) FROM public.product_likes WHERE product_id = _product_id),
    'liked', EXISTS (SELECT 1 FROM public.product_likes WHERE product_id = _product_id AND device_id = _device_id)
  )
$$;

CREATE OR REPLACE FUNCTION public.set_product_like(_product_id uuid, _device_id text, _liked boolean)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
BEGIN
  IF _device_id IS NULL OR char_length(_device_id) < 16 OR char_length(_device_id) > 128 THEN
    RAISE EXCEPTION 'Invalid device';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.products WHERE id = _product_id AND is_hidden = false) THEN
    RAISE EXCEPTION 'Product not found';
  END IF;
  IF _liked THEN
    INSERT INTO public.product_likes (product_id, device_id)
    SELECT _product_id, _device_id
    WHERE NOT EXISTS (SELECT 1 FROM public.product_likes WHERE product_id = _product_id AND device_id = _device_id);
  ELSE
    DELETE FROM public.product_likes WHERE product_id = _product_id AND device_id = _device_id;
  END IF;
  RETURN public.get_product_like_state(_product_id, _device_id);
END $$;
REVOKE EXECUTE ON FUNCTION public.get_product_like_state(uuid, text) FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.set_product_like(uuid, text, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_product_like_state(uuid, text) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.set_product_like(uuid, text, boolean) TO anon, authenticated, service_role;

DROP POLICY IF EXISTS "Comments are public" ON public.product_comments;
CREATE POLICY "Comments on visible products are readable" ON public.product_comments FOR SELECT
  USING (
    EXISTS (SELECT 1 FROM public.products p WHERE p.id = product_comments.product_id AND p.is_hidden = false)
    OR user_id = auth.uid()
    OR public.has_role(auth.uid(), 'admin')
  );

-- 10. Public forms and tracking
DROP POLICY IF EXISTS "Track clicks" ON public.affiliate_clicks;

DROP POLICY IF EXISTS "Anyone can record a page view" ON public.page_views;
CREATE POLICY "Anyone can record a well-formed page view" ON public.page_views FOR INSERT TO anon, authenticated
  WITH CHECK (
    char_length(path) BETWEEN 1 AND 2048
    AND char_length(session_id) BETWEEN 1 AND 128
    AND (page_title IS NULL OR char_length(page_title) <= 300)
    AND (referrer IS NULL OR char_length(referrer) <= 2048)
    AND (device IS NULL OR char_length(device) <= 40)
    AND (country_code IS NULL OR char_length(country_code) <= 8)
    AND (region IS NULL OR char_length(region) <= 120)
    AND (shop_slug IS NULL OR char_length(shop_slug) <= 120)
  );

DROP POLICY IF EXISTS "Anyone can apply" ON public.curator_applications;
CREATE POLICY "Anyone can submit a new application" ON public.curator_applications FOR INSERT TO anon, authenticated
  WITH CHECK (
    status = 'pending' AND stage = 'new' AND admin_notes IS NULL AND follow_up_step = 0
    AND char_length(full_name) BETWEEN 1 AND 200
    AND char_length(email) <= 320 AND email ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
    AND (message IS NULL OR char_length(message) <= 5000)
  );

DROP POLICY IF EXISTS "Anyone can subscribe" ON public.email_subscribers;
CREATE POLICY "Anyone can subscribe with a valid email" ON public.email_subscribers FOR INSERT TO anon, authenticated
  WITH CHECK (
    is_active = true
    AND char_length(email) <= 320 AND email ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
  );

-- 11. Uploads tied to the uploader
DROP POLICY IF EXISTS "Shop owners upload banner images" ON storage.objects;
CREATE POLICY "Shop owners upload banner images" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'banners'
    AND owner_id = (SELECT auth.uid()::text)
    AND (
      (storage.foldername(name))[1] = ANY (ARRAY['shop-banner', 'shop-avatar'])
      OR public.has_role(auth.uid(), 'admin')
      OR public.has_role(auth.uid(), 'subadmin')
    )
  );

DROP POLICY IF EXISTS "Shoppers upload custom designs" ON storage.objects;
CREATE POLICY "Shoppers upload custom designs" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'product-images'
    AND (storage.foldername(name))[1] = 'custom-designs'
    AND owner_id = (SELECT auth.uid()::text)
  );

DROP POLICY IF EXISTS "Members can upload community media" ON storage.objects;
CREATE POLICY "Members can upload community media" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'product-images'
    AND (storage.foldername(name))[1] = 'community'
    AND owner_id = (SELECT auth.uid()::text)
  );

-- 12. Private backend caches
CREATE TABLE IF NOT EXISTS public.ai_search_cache (
  cache_key text PRIMARY KEY,
  response jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.ai_search_cache TO service_role;
ALTER TABLE public.ai_search_cache ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.product_spotlight_captions (
  product_id uuid PRIMARY KEY REFERENCES public.products(id) ON DELETE CASCADE,
  content_hash text NOT NULL,
  caption text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.product_spotlight_captions TO service_role;
ALTER TABLE public.product_spotlight_captions ENABLE ROW LEVEL SECURITY;