CREATE TABLE public.admin_email_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 120),
  category text NOT NULL DEFAULT 'general' CHECK (category IN ('curator_outreach','curator_update','customer','alert','general')),
  subject text NOT NULL CHECK (char_length(subject) BETWEEN 1 AND 200),
  heading text CHECK (heading IS NULL OR char_length(heading) <= 200),
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 10000),
  button_label text CHECK (button_label IS NULL OR char_length(button_label) <= 60),
  button_url text CHECK (button_url IS NULL OR button_url ~* '^https://'),
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.admin_email_templates TO authenticated;
GRANT ALL ON public.admin_email_templates TO service_role;
ALTER TABLE public.admin_email_templates ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins manage email templates" ON public.admin_email_templates
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE TRIGGER admin_email_templates_updated_at BEFORE UPDATE ON public.admin_email_templates
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

CREATE TABLE public.admin_email_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  template_id uuid REFERENCES public.admin_email_templates(id) ON DELETE SET NULL,
  audience text NOT NULL DEFAULT 'custom',
  recipient_email text NOT NULL CHECK (char_length(recipient_email) BETWEEN 3 AND 320),
  recipient_name text,
  subject text NOT NULL,
  heading text,
  body text NOT NULL,
  button_label text,
  button_url text,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','queued','sent','failed')),
  error text,
  sent_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.admin_email_messages TO authenticated;
GRANT ALL ON public.admin_email_messages TO service_role;
ALTER TABLE public.admin_email_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins view email messages" ON public.admin_email_messages
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins save drafts" ON public.admin_email_messages
  FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin') AND status = 'draft');
CREATE POLICY "Admins delete email messages" ON public.admin_email_messages
  FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE INDEX admin_email_messages_created_idx ON public.admin_email_messages (created_at DESC);

INSERT INTO public.admin_email_templates (name, category, subject, heading, body, button_label, button_url) VALUES
('Application received', 'curator_update', 'We received your Curator District application', 'Thanks for applying, {{first_name}}!', 'Hi {{first_name}},

Thank you for applying to open your shop on Curator District. Our team reviews every application personally and will get back to you within 2–3 working days.

In the meantime, feel free to reply to this email with any questions.

— The Curator District team', NULL, NULL),
('Application approved', 'curator_update', 'Your Curator District shop is approved', 'Welcome to Curator District, {{first_name}}', 'Hi {{first_name}},

Great news — your application has been approved. You can now sign in and start adding products to your shop.

If you need help getting set up, just reply to this email.

— The Curator District team', 'Open my dashboard', 'https://www.curatordistrict.com/login'),
('Application follow-up', 'curator_outreach', 'Following up on your Curator District application', 'Still interested, {{first_name}}?', 'Hi {{first_name}},

We noticed you started an application to open a shop on Curator District. We would love to help you finish setting it up.

Reply to this email and we will walk you through the next steps personally.

— The Curator District team', NULL, NULL),
('Shop is live', 'curator_update', 'Your shop {{shop_name}} is live', 'Your shop is live 🎉', 'Hi {{first_name}},

Your shop {{shop_name}} is now live on Curator District. Share your shop link with your audience to start earning.

— The Curator District team', 'View my shop', 'https://www.curatordistrict.com');