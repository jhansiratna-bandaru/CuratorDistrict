CREATE TABLE public.book_print_specs (
 product_id uuid PRIMARY KEY REFERENCES public.products(id) ON DELETE CASCADE,
 owner_id uuid NOT NULL,
 interior_path text NOT NULL,
 cover_path text NOT NULL,
 pod_package_id text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.book_print_specs TO authenticated;
GRANT ALL ON public.book_print_specs TO service_role;
ALTER TABLE public.book_print_specs ENABLE ROW LEVEL SECURITY;
CREATE POLICY book_specs_read ON public.book_print_specs FOR SELECT TO authenticated USING (owner_id = auth.uid() OR public.has_role(auth.uid(),'admin'));
CREATE TABLE public.lulu_fulfillments (
 order_id uuid PRIMARY KEY REFERENCES public.orders(id),
 job_id text UNIQUE,
 status text NOT NULL DEFAULT 'SUBMITTING',
 shipments jsonb NOT NULL DEFAULT '[]'::jsonb,
 last_error text,
 updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.lulu_fulfillments TO authenticated;
GRANT ALL ON public.lulu_fulfillments TO service_role;
ALTER TABLE public.lulu_fulfillments ENABLE ROW LEVEL SECURITY;
CREATE POLICY lulu_fulfillments_read ON public.lulu_fulfillments FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_id AND (o.owner_id = auth.uid() OR o.user_id = auth.uid() OR public.has_role(auth.uid(),'admin'))));
CREATE POLICY book_files_upload ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'book-print-files' AND (storage.foldername(name))[1] = auth.uid()::text AND (public.has_role(auth.uid(),'admin') OR public.has_role(auth.uid(),'subadmin')));
CREATE POLICY book_files_read ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'book-print-files' AND ((storage.foldername(name))[1] = auth.uid()::text OR public.has_role(auth.uid(),'admin')));
CREATE POLICY book_files_delete ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'book-print-files' AND (storage.foldername(name))[1] = auth.uid()::text);