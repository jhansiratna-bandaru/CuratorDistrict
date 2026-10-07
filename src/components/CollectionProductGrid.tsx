import { useMemo } from "react";
import DealCard from "@/components/DealCard";
import InlineBannerCard from "@/components/InlineBannerCard";
import { rankPopular } from "@/lib/homeMarketplace";
import { weaveBanners } from "@/lib/bannerWeave";
import type { ProcessedProduct } from "@/lib/productHelpers";

interface CollectionProductGridProps {
  products: ProcessedProduct[];
  banners?: any[];
  sidebar?: boolean;
  curatorName?: string;
  curatorSlug?: string;
  ownerId?: string | null;
}

const CollectionProductGrid = ({
  products,
  banners = [],
  sidebar = false,
  curatorName,
  curatorSlug,
  ownerId,
}: CollectionProductGridProps) => {
  const orderedProducts = useMemo(() => {
    if (products.length < 2) return products;
    const featured = rankPopular(products)[0];
    return featured
      ? [featured, ...products.filter((product) => product.id !== featured.id)]
      : products;
  }, [products]);

  const items = useMemo(
    () => weaveBanners(orderedProducts, banners, 6),
    [banners, orderedProducts],
  );

  return (
    <div className={`collection-market-grid ${sidebar ? "collection-market-grid--sidebar" : ""}`}>
      {items.map((item, index) => {
        if (item.kind === "banner") {
          return (
            <div key={item.key} className="collection-market-standard">
              <InlineBannerCard banner={item.data} homePresentation />
            </div>
          );
        }

        const isFeature = item.data.id === orderedProducts[0]?.id;
        return (
          <div
            key={item.key}
            className={isFeature ? "collection-market-feature" : "collection-market-standard"}
          >
            <DealCard
              product={item.data}
              index={index}
              ownerId={ownerId ?? item.data.ownerId}
              curatorName={curatorName}
              curatorSlug={curatorSlug}
              highlighted={isFeature}
              homePresentation={isFeature ? "feature" : "standard"}
            />
          </div>
        );
      })}
    </div>
  );
};

export default CollectionProductGrid;