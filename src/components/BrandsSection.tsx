/**
 * BrandsSection — homepage strip of shoppable brands.
 * Brands are managed by the admin in the Brands tab; products are assigned
 * to a brand via `products.brand_id`.
 */
import { forwardRef, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type Brand = {
  id: string;
  name: string;
  slug: string;
  logo_url: string | null;
  description: string | null;
  display_order: number;
  is_active: boolean;
  show_on_home?: boolean;
};

export const useBrands = (onlyActive = true) =>
  useQuery({
    queryKey: ["brands", onlyActive],
    queryFn: async (): Promise<Brand[]> => {
      let q = supabase.from("brands" as any).select("*").order("display_order", { ascending: true });
      if (onlyActive) q = q.eq("is_active", true);
      const { data } = await q;
      return ((data as any) || []) as Brand[];
    },
  });

/** Logo fills the whole tile, with a graceful wordmark fallback. */
const BrandLogo = forwardRef<HTMLElement, { brand: Brand }>(({ brand }, ref) => {
  const [failed, setFailed] = useState(false);

  if (!brand.logo_url || failed) {
    return (
      <div ref={ref as React.Ref<HTMLDivElement>} className="absolute inset-0 flex items-center justify-center bg-secondary/50 px-4">
        <span className="font-display text-xl md:text-3xl text-foreground/80 text-center leading-[0.95]">
          {brand.name}
        </span>
      </div>
    );
  }

  return (
    <img
      ref={ref as React.Ref<HTMLImageElement>}
      src={brand.logo_url}
      alt={`${brand.name} logo`}
      loading="lazy"
      onError={() => setFailed(true)}
      className="absolute inset-0 h-full w-full object-contain p-3 md:p-5 transition-transform duration-500 group-hover:scale-105"
    />
  );
});
BrandLogo.displayName = "BrandLogo";

/** Brand ids that actually have at least one product assigned. */
const useBrandsWithProducts = () =>
  useQuery({
    queryKey: ["brands", "with-products"],
    queryFn: async (): Promise<Set<string>> => {
      const { data } = await (supabase.from("products") as any)
        .select("brand_id")
        .not("brand_id", "is", null)
        .limit(2000);
      return new Set(((data as any) || []).map((r: any) => r.brand_id as string));
    },
  });

const BrandsSection = () => {
  const { data: allBrands = [] } = useBrands();
  const { data: withProducts } = useBrandsWithProducts();

  // Only brands the admin ticked for the home page.
  const selected = allBrands.filter((b) => b.show_on_home !== false);
  // Prefer brands that have products; fall back to showing all selected when none are tagged yet.
  const tagged = withProducts ? selected.filter((b) => withProducts.has(b.id)) : selected;
  const brands = tagged.length ? tagged : selected;
  if (!brands.length) return null;

  return (
    <section id="brands" aria-labelledby="brands-heading" className="relative overflow-hidden border-t border-border bg-background py-12 text-foreground md:py-16">

      {/* This section is rendered inside the marketplace content rail. Keep its
          inner rail flush so the edit aligns with the sections around it. */}
      <div className="relative w-full">
        <header className="mb-8 border-b border-foreground/15 pb-7 md:mb-10">
          <div>
            <div className="mb-4 flex items-center gap-3 text-primary">
              <span className="h-px w-10 bg-current" aria-hidden="true" />
              <p className="text-[10px] font-semibold uppercase tracking-[0.3em]">The edit</p>
            </div>
            <h2 id="brands-heading" className="font-display text-3xl leading-[0.95] tracking-[-0.03em] text-foreground md:text-5xl">
              Labels with a <em className="font-normal text-primary">point of view.</em>
            </h2>
          </div>
        </header>

        <div className="grid grid-cols-4 gap-2.5 sm:grid-cols-6 md:grid-cols-8 md:gap-3">
            {brands.map((b) => (
                <Link
                  key={b.id}
                  to={`/brand/${b.slug}`}
                  title={`Shop ${b.name}`}
                  aria-label={`Shop ${b.name}`}
                  className="group relative isolate aspect-square overflow-hidden border border-foreground/15 bg-white text-foreground transition-all duration-500 ease-out hover:-translate-y-1 hover:border-primary/70 hover:shadow-[0_16px_35px_-20px_hsl(var(--foreground)/0.45)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                >
                  <BrandLogo brand={b} />
                  <div className="absolute inset-0 bg-gradient-to-t from-foreground/80 via-transparent to-transparent opacity-0 transition-opacity duration-500 group-hover:opacity-100 group-focus-visible:opacity-100" />
                  <div className="absolute inset-x-0 bottom-0 translate-y-2 p-3 opacity-0 transition-all duration-500 group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:opacity-100">
                    <div className="flex items-end justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-background">{b.name}</p>
                      </div>
                      <span className="shrink-0 text-[8px] font-semibold uppercase tracking-[0.16em] text-primary">Shop</span>
                    </div>
                  </div>
                </Link>
            ))}
          </div>
      </div>
    </section>
  );
};



export default BrandsSection;
