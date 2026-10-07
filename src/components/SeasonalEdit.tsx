import { useMemo } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Skeleton } from "@/components/ui/skeleton";
import { supabase } from "@/integrations/supabase/client";
import springRefreshImage from "@/assets/editorial/season-spring-refresh.jpg";
import summerLivingImage from "@/assets/editorial/season-summer-living.jpg";
import fallFavoritesImage from "@/assets/editorial/season-fall-favorites.jpg";
import cozyWinterImage from "@/assets/editorial/season-cozy-winter.jpg";
import festivalPicksImage from "@/assets/editorial/season-festival-picks.jpg";

type SeasonKey = "Spring Refresh" | "Summer Living" | "Fall Favorites" | "Cozy Winter" | "Festival Picks";
type SeasonTile = {
  title: SeasonKey;
  description: string;
  searchQuery: string;
  image: string;
  tone: string;
  categories: string;
};

const SEASONS: Array<Omit<SeasonTile, "image">> = [
  { title: "Spring Refresh", description: "Light layers, brighter rooms, and the little reset that changes everything.", searchQuery: "Build a Spring Refresh edit grouped into bright home updates, lightweight fashion, fresh beauty and everyday lifestyle essentials", tone: "from-black/5 via-black/0 to-black/70", categories: "HOME · BEAUTY · FASHION · LIFESTYLE" },
  { title: "Summer Living", description: "Easy pieces for long afternoons, open windows, and tables set outdoors.", searchQuery: "Build a Summer Living edit grouped into travel, outdoor entertaining, airy home decor and warm-weather fashion", tone: "from-black/10 via-black/0 to-black/70", categories: "TRAVEL · OUTDOOR · DECOR · FASHION" },
  { title: "Fall Favorites", description: "The warm textures and considered layers worth carrying into the new season.", searchQuery: "Build a Fall Favorites edit grouped into layered fashion, warm home pieces, fitness and wellness, and thoughtful seasonal gifts", tone: "from-black/10 via-black/0 to-black/75", categories: "FASHION · HOME · WELLNESS · GIFTS" },
  { title: "Cozy Winter", description: "Soft light, slow mornings, and pieces that make staying in feel special.", searchQuery: "Build a Cozy Winter edit grouped into warm fashion, comforting home essentials, winter fitness and wellness, and cold-weather outdoor products", tone: "from-black/10 via-black/0 to-black/75", categories: "FASHION · HOME · WELLNESS · OUTDOOR" },
  { title: "Festival Picks", description: "A thoughtful edit for the nights, gatherings, and places on your calendar.", searchQuery: "Build a Festival Picks edit grouped into event essentials, occasion fashion, accessories and party-ready beauty", tone: "from-black/10 via-black/0 to-black/75", categories: "EVENTS · FASHION · ACCESSORIES · BEAUTY" },
];

const SEASON_IMAGES: Record<SeasonKey, string> = {
  "Spring Refresh": springRefreshImage,
  "Summer Living": summerLivingImage,
  "Fall Favorites": fallFavoritesImage,
  "Cozy Winter": cozyWinterImage,
  "Festival Picks": festivalPicksImage,
};

type SeasonalResponse = {
  collections?: Array<{
    title: SeasonKey;
    description: string;
    searchQuery: string;
    productId: string;
    image: string;
  }>;
};

const SeasonalEdit = () => {
  const seasonalServiceEnabled = import.meta.env.VITE_ENABLE_SEASONAL_CURATION === "true";
  const { data: seasonalResponse, isLoading: isSeasonalLoading } = useQuery({
    queryKey: ["seasonal-curation"],
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke<SeasonalResponse>("seasonal-curation", {
        body: { locale: navigator.language, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone },
      });
      if (error) throw error;
      return data;
    },
    staleTime: 6 * 60 * 60 * 1000,
    retry: 1,
    enabled: seasonalServiceEnabled,
  });

  const tiles = useMemo<SeasonTile[]>(() => {
    const returned = seasonalResponse?.collections?.filter((collection) =>
      SEASONS.some((season) => season.title === collection.title),
    );
    if (returned?.length) {
      return returned.map((collection) => {
        const fallback = SEASONS.find((season) => season.title === collection.title)!;
        return {
          ...fallback,
          description: collection.description || fallback.description,
          searchQuery: collection.searchQuery || fallback.searchQuery,
          image: SEASON_IMAGES[collection.title],
        };
      });
    }
    return SEASONS.map((season) => ({ ...season, image: SEASON_IMAGES[season.title] }));
  }, [seasonalResponse]);

  if (seasonalServiceEnabled && isSeasonalLoading) {
    return (
      <section className="border-t border-[#E5E5E5] bg-[#fcfcfb] px-5 py-16 md:px-12 md:py-24" aria-label="Seasonal edit loading">
        <Skeleton className="mb-4 h-10 w-72 max-w-full" />
        <Skeleton className="mb-10 h-4 w-80 max-w-full" />
        <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
          {[1, 2, 3, 4, 5].map((item) => <Skeleton key={item} className="h-[310px] rounded-[3px] md:h-[220px]" />)}
        </div>
      </section>
    );
  }

  if (!tiles.length) return null;

  return (
    <section id="seasonal-discovery" className="seasonal-edit border-t border-[#E5E5E5] bg-[#fcfcfb] px-5 py-16 md:px-12 md:py-24" aria-labelledby="seasonal-edit-heading">
      <div className="seasonal-edit-intro mb-8 flex items-end justify-between gap-6 md:mb-12">
        <div>
          <h2 id="seasonal-edit-heading" className="font-display text-[39px] leading-[.95] tracking-[-0.055em] text-[#211f1c] md:text-[55px]">Browse by Season</h2>
          <p className="mt-3 max-w-[29rem] text-[11px] leading-[1.45] text-muted-foreground md:text-[13px]">
            Collections designed for the season and the celebrations happening now.
          </p>
        </div>
        <Link to="/search?q=Build%20a%20seasonal%20shopping%20edit%20grouped%20by%20spring%2C%20summer%2C%20fall%2C%20winter%20and%20festival%20essentials&label=All%20Seasons" className="group mb-0.5 flex shrink-0 items-center gap-2 border-b border-foreground/50 pb-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-foreground transition-opacity hover:opacity-60 md:text-[11px]">
          <span className="hidden sm:inline">View all seasons</span>
          <span className="sm:hidden">View all</span>
          <span aria-hidden="true" className="text-base font-normal leading-none transition-transform duration-300 group-hover:translate-x-1">→</span>
        </Link>
      </div>

      <div className="seasonal-edit-grid grid grid-cols-1 gap-3 md:grid-cols-4 md:grid-rows-2 md:gap-3">
        {tiles.map((tile, index) => {
          const placement = {
            "Spring Refresh": "md:col-span-1 md:col-start-1 md:row-span-2 md:row-start-1",
            "Summer Living": "md:col-span-2 md:col-start-2 md:row-span-1 md:row-start-1",
            "Fall Favorites": "md:col-span-1 md:col-start-4 md:row-span-1 md:row-start-1",
            "Festival Picks": "md:col-span-2 md:col-start-2 md:row-span-1 md:row-start-2",
            "Cozy Winter": "md:col-span-1 md:col-start-4 md:row-span-1 md:row-start-2",
          }[tile.title];
          return (
            <Link key={tile.title} to={`/search?q=${encodeURIComponent(tile.searchQuery)}&label=${encodeURIComponent(tile.title)}`} data-season={tile.title.toLowerCase().split(" ").join("-")} className={`seasonal-edit-tile group relative min-h-[310px] overflow-hidden rounded-[3px] border border-[#E5E5E5] bg-[#e7e2da] md:min-h-0 ${placement}`} aria-label={`Browse ${tile.title}`}>
              <img src={tile.image} alt="" className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.025]" loading={index < 2 ? "eager" : "lazy"} />
              <div className={`absolute inset-0 bg-gradient-to-b ${tile.tone} opacity-90 transition-opacity duration-500 group-hover:opacity-100`} />
              <div className="relative flex h-full flex-col justify-between p-4 text-white md:p-5">
                <div className="max-w-[15rem]">
                  <h3 className="font-display text-[1.65rem] leading-[.92] tracking-[-0.025em] md:text-[2rem]">{tile.title}</h3>
                  <p className="mt-2 max-w-[13rem] text-[10px] leading-[1.35] text-white/85 md:text-[11px]">{tile.description}</p>
                  <span className="mt-4 flex h-7 w-7 items-center justify-center rounded-full border border-white/75 bg-white/15 text-[16px] leading-none backdrop-blur-[2px] transition-transform duration-300 group-hover:translate-x-0.5">
                    <span aria-hidden="true">→</span>
                  </span>
                </div>
                <p className="text-[7px] font-semibold tracking-[0.14em] text-white/75">{tile.categories}</p>
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
};

export default SeasonalEdit;