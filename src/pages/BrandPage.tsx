/**
 * BrandPage — public listing of every product assigned to a brand.
 */
import { useParams, Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import BrandHeader from "@/components/BrandHeader";
import SideMenu from "@/components/SideMenu";
import Footer from "@/components/Footer";
import MobileBottomNav from "@/components/MobileBottomNav";
import CollectionProductGrid from "@/components/CollectionProductGrid";
import { processProducts } from "@/lib/productHelpers";
import { Skeleton } from "@/components/ui/skeleton";

const BrandPage = () => {
  const { slug = "" } = useParams();

  const { data, isLoading } = useQuery({
    queryKey: ["brand-page", slug],
    queryFn: async () => {
      const { data: brand } = await supabase
        .from("brands" as any)
        .select("*")
        .eq("slug", slug)
        .maybeSingle();
      if (!brand) return { brand: null, products: [] as any[] };
      // Include expired products too (sorted last) so a tagged brand never looks empty
      const { data: products } = await (supabase.from("products") as any)
        .select(`*, categories(name, icon),
          brands(name, slug, logo_url), platform_listings(*, platforms(name, website_url))`)
        .eq("brand_id", (brand as any).id)
        .order("is_hidden", { ascending: true })
        .order("created_at", { ascending: false });
      return { brand: brand as any, products: (products || []) as any[] };

    },
  });

  const brand = data?.brand;
  const products = processProducts((data?.products || []) as any);

  return (
    <div className="min-h-screen flex flex-col pb-16 md:pb-0 bg-background">
      <SideMenu />
      <BrandHeader />
      <main className="flex-1 pt-24 md:pt-28">
        <div className="w-full px-6 md:px-12">
          <div className="flex items-center gap-4 border-b border-border pb-8 mb-10">
            {brand?.logo_url && (
              <img src={brand.logo_url} alt={brand.name} className="h-12 w-12 object-contain" />
            )}
            <div className="min-w-0">
              <p className="editorial-eyebrow mb-1.5">Brand</p>
              <h1 className="font-display text-3xl md:text-5xl text-foreground leading-none">
                {brand?.name || slug}
              </h1>
              {brand?.description && (
                <p className="mt-2 text-sm text-muted-foreground max-w-xl">{brand.description}</p>
              )}
            </div>
          </div>

          {isLoading ? (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-5">
              {[...Array(8)].map((_, i) => (
                <Skeleton key={i} className="aspect-square rounded-2xl" />
              ))}
            </div>
          ) : products.length === 0 ? (
            <div className="py-20 text-center">
              <p className="text-sm text-muted-foreground">No products for this brand yet.</p>
              <Link to="/" className="inline-block mt-4 text-xs uppercase tracking-[0.2em] border-b border-foreground pb-1">
                Back home
              </Link>
            </div>
          ) : (
            <div className="pb-16">
              <CollectionProductGrid products={products} />
            </div>
          )}
        </div>
      </main>
      <Footer />
      <MobileBottomNav />
    </div>
  );
};

export default BrandPage;
