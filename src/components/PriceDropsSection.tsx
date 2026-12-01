import { Link } from "react-router-dom";
import { TrendingDown } from "lucide-react";
import DealCard from "@/components/DealCard";
import { usePriceDrops } from "@/pages/PriceDropsPage";

/** Homepage teaser for the newest price drops; hidden when there are none. */
export default function PriceDropsSection() {
  const { data = [] } = usePriceDrops();
  if (!data.length) return null;
  return (
    <section className="px-4 py-8 md:px-8">
      <div className="mb-4 flex items-end justify-between gap-4">
        <h2 className="flex items-center gap-2 font-display text-3xl text-foreground"><TrendingDown className="h-6 w-6 text-primary" />Today's Price Drops</h2>
        <Link to="/price-drops" className="text-sm font-semibold text-primary hover:underline">See all</Link>
      </div>
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {data.slice(0, 4).map(({ product }, i) => <DealCard key={product.id} product={product} index={i} />)}
      </div>
    </section>
  );
}
