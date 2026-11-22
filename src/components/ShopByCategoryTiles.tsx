import { Link } from "react-router-dom";
import { discoverySearchUrl, useDiscoveryTiles } from "@/lib/discoveryTiles";

/**
 * Browse by Mood — admin-configured tiles. Each tile opens an AI-curated search,
 * so products are matched automatically rather than linked by hand.
 */
const ShopByCategoryTiles = () => {
  const { data: moods = [] } = useDiscoveryTiles("mood");
  if (moods.length === 0) return null;

  return (
    <section className="py-16 md:py-24 border-t border-border/60">
      <div className="w-full px-6 md:px-12">
        <div className="flex items-end justify-between mb-10 md:mb-14">
          <div>
            <p className="editorial-eyebrow mb-3">Categories</p>
            <h2 className="font-display text-3xl md:text-5xl text-foreground leading-[1] tracking-tight">
              Browse by <em className="italic font-normal">mood</em>.
            </h2>
          </div>
          <Link
            to="/search?q="
            className="hidden md:inline-block text-[11px] uppercase tracking-[0.22em] font-semibold text-foreground border-b border-foreground pb-1 hover:opacity-70"
          >
            View all
          </Link>
        </div>

        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-3 md:gap-4">
          {moods.map((mood) => (
            <Link
              key={mood.id}
              to={discoverySearchUrl(mood)}
              aria-label={`Browse ${mood.title}`}
              className="group relative aspect-square overflow-hidden rounded-[3px] border border-border/60 bg-secondary/40"
            >
              {mood.image_url && (
                <img
                  src={mood.image_url}
                  alt=""
                  loading="lazy"
                  className="absolute inset-0 h-full w-full object-cover object-center transition-transform duration-[900ms] ease-out group-hover:scale-[1.045]"
                />
              )}
              <div className="absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-black/65 via-black/20 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-3 md:p-3.5">
                <p className="font-display text-white text-sm md:text-base leading-tight tracking-tight">
                  {mood.title}
                </p>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
};

export default ShopByCategoryTiles;
