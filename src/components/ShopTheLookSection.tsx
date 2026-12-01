import { ArrowRight, Layers3 } from "lucide-react";
import { Link } from "react-router-dom";
import type { ProcessedProduct } from "@/lib/productHelpers";

export type ShopLook = {
  id: string;
  name: string;
  description?: string | null;
  cover_url?: string | null;
  productIds: string[];
};

export default function ShopTheLookSection({ looks, products, onShopLook }: {
  looks: ShopLook[];
  products: ProcessedProduct[];
  onShopLook: (look: ShopLook) => void;
}) {
  if (!looks.length) return null;

  return (
    <section className="mb-10" aria-labelledby="shop-the-look-heading">
      <div className="flex items-end justify-between gap-4 mb-4">
        <div>
          <p className="text-[11px] uppercase tracking-[0.18em] text-primary font-semibold flex items-center gap-1.5"><Layers3 className="h-3.5 w-3.5" />Curated combinations</p>
          <h2 id="shop-the-look-heading" className="text-xl md:text-2xl font-display font-semibold text-foreground mt-1">Shop the Look</h2>
          <p className="text-sm text-muted-foreground mt-1">Complete edits chosen by this curator. Open a look to shop every piece.</p>
        </div>
      </div>
      <div className="grid md:grid-cols-2 gap-4">
        {looks.slice(0, 4).map((look) => {
          const items = look.productIds.map((id) => products.find((p) => p.id === id)).filter(Boolean) as ProcessedProduct[];
          if (items.length < 2) return null;
          const cover = look.cover_url || items[0].image;
          return (
            <article key={look.id} className="overflow-hidden rounded-3xl border border-border bg-card shadow-sm">
              <div className="relative aspect-[16/9] overflow-hidden bg-secondary">
                <img src={cover} alt={look.name} loading="lazy" className="h-full w-full object-cover" />
                <span className="absolute left-3 top-3 rounded-full bg-background/90 px-3 py-1 text-[11px] font-semibold text-foreground backdrop-blur">{items.length} pieces</span>
              </div>
              <div className="p-4 md:p-5">
                <h3 className="font-display text-xl font-semibold text-foreground">{look.name}</h3>
                {look.description && <p className="text-sm text-muted-foreground mt-1 line-clamp-2">{look.description}</p>}
                <div className="flex items-center justify-between gap-3 mt-4">
                  <div className="flex min-w-0 -space-x-2">
                    {items.slice(0, 5).map((item) => (
                      <Link key={item.id} to={`/product/${item.slug || item.id}`} title={item.title} className="h-11 w-11 rounded-xl border-2 border-card bg-secondary overflow-hidden hover:z-10 hover:scale-105 transition-transform">
                        <img src={item.image} alt="" loading="lazy" className="h-full w-full object-cover" />
                      </Link>
                    ))}
                  </div>
                  <button type="button" onClick={() => onShopLook(look)} className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:opacity-90 shrink-0">
                    Shop this look <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
