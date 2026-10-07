import { Link } from "react-router-dom";
import { useCategories } from "@/hooks/useData";
import autoTravelImage from "@/assets/editorial/category-auto-travel.jpg";
import beautySelfCareImage from "@/assets/editorial/category-beauty-self-care.jpg";
import booksReadsImage from "@/assets/editorial/category-books-reads.jpg";
import fitnessWellnessImage from "@/assets/editorial/category-fitness-wellness.jpg";
import gameZoneImage from "@/assets/editorial/category-game-zone.jpg";
import gardenOutdoorImage from "@/assets/editorial/category-garden-outdoor.jpg";
import giftIdeasImage from "@/assets/editorial/category-gift-ideas.jpg";
import homeEssentialsImage from "@/assets/editorial/category-home-essentials.jpg";
import kitchenEssentialsImage from "@/assets/editorial/category-kitchen-essentials.jpg";
import mobileAccessoriesImage from "@/assets/editorial/category-mobile-accessories.jpg";
import momKidsImage from "@/assets/editorial/category-mom-kids.jpg";
import petEssentialsImage from "@/assets/editorial/category-pet-essentials.jpg";
import editorialFallbackImage from "@/assets/editorial/category-editorial-fallback.jpg";

/**
 * Shop by Category — image tiles with category names.
 * Images are curated editorial assets mapped from normalized category names.
 */
const IMAGE_MAP: Record<string, string> = {
  "auto & travel": autoTravelImage,
  "beauty & self care": beautySelfCareImage,
  "books & reads": booksReadsImage,
  "fitness & wellness": fitnessWellnessImage,
  "game zone": gameZoneImage,
  "garden & outdoor": gardenOutdoorImage,
  "gift ideas": giftIdeasImage,
  "home essentials": homeEssentialsImage,
  "kitchen essentials": kitchenEssentialsImage,
  "mobile & accessories": mobileAccessoriesImage,
  "mom & kids picks": momKidsImage,
  "pet essentials": petEssentialsImage,
};

const fallbackImage = editorialFallbackImage;

const imageFor = (name: string) =>
  IMAGE_MAP[name.trim().toLowerCase().replace(/\s+/g, " ")] || fallbackImage;

const ShopByCategoryTiles = () => {
  const { data: categories = [] } = useCategories();
  const cats = (categories as any[]).slice(0, 12);
  if (cats.length === 0) return null;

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
          {cats.map((c) => (
            <Link
              key={c.id}
              to={`/search?category=${encodeURIComponent(c.name)}`}
              className="group relative aspect-square overflow-hidden rounded-[3px] border border-border/60 bg-secondary/40"
            >
              <img
                src={imageFor(c.name)}
                alt={c.name}
                loading="lazy"
                className="absolute inset-0 h-full w-full object-cover object-center transition-transform duration-[900ms] ease-out group-hover:scale-[1.045]"
              />
              <div className="absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-black/65 via-black/20 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-3 md:p-3.5">
                <p className="font-display text-white text-sm md:text-base leading-tight tracking-tight">
                  {c.name}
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
