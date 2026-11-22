import { Link } from "react-router-dom";
import { Skeleton } from "@/components/ui/skeleton";
import { discoverySearchUrl, useDiscoveryTiles } from "@/lib/discoveryTiles";

/**
 * Browse by Season — admin-configured seasons. Each tile opens an AI-curated
 * search; no products are linked to a season by hand.
 */
const SeasonalEdit = () => {
  const { data: seasons = [], isLoading } = useDiscoveryTiles("season");

  if (isLoading) {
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

  if (!seasons.length) return null;

  // Phones show two columns; when an odd number of half-width tiles remains, widen the last one so no gap is left.
  const slotFor = (index: number) => (index % 5) + 1;
  const halfIndexes = seasons.map((_, index) => index).filter((index) => ![1, 4].includes(slotFor(index)));
  const widenOnPhone = halfIndexes.length % 2 === 1 ? halfIndexes[halfIndexes.length - 1] : -1;

  const allSeasonsQuery = `Build a seasonal shopping edit grouped by ${seasons.map((season) => season.title).join(", ")}`;

  return (
    <section id="seasonal-discovery" className="seasonal-edit border-t border-[#E5E5E5] bg-[#fcfcfb] px-5 py-16 md:px-12 md:py-24" aria-labelledby="seasonal-edit-heading">
      <div className="seasonal-edit-intro mb-8 flex items-end justify-between gap-6 md:mb-12">
        <div>
          <h2 id="seasonal-edit-heading" className="font-display text-[39px] leading-[.95] tracking-[-0.055em] text-[#211f1c] md:text-[55px]">Browse by Season</h2>
          <p className="mt-3 max-w-[29rem] text-[11px] leading-[1.45] text-muted-foreground md:text-[13px]">
            Collections designed for the season and the celebrations happening now.
          </p>
        </div>
        <Link to={`/search?q=${encodeURIComponent(allSeasonsQuery)}&label=All%20Seasons`} className="group mb-0.5 flex shrink-0 items-center gap-2 border-b border-foreground/50 pb-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-foreground transition-opacity hover:opacity-60 md:text-[11px]">
          <span className="hidden sm:inline">View all seasons</span>
          <span className="sm:hidden">View all</span>
          <span aria-hidden="true" className="text-base font-normal leading-none transition-transform duration-300 group-hover:translate-x-1">→</span>
        </Link>
      </div>

      <div className="seasonal-edit-grid">
        {seasons.map((season, index) => (
          <Link
            key={season.id}
            to={discoverySearchUrl(season)}
            data-slot={slotFor(index)}
            data-phone-wide={index === widenOnPhone ? "true" : undefined}
            className="seasonal-edit-tile group relative min-h-[310px] overflow-hidden rounded-[3px] border border-[#E5E5E5] bg-[#e7e2da] md:min-h-0"
            aria-label={`Browse ${season.title}`}
          >
            {season.image_url && (
              <img src={season.image_url} alt="" className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.025]" loading={index < 2 ? "eager" : "lazy"} />
            )}
            <div className="absolute inset-0 bg-gradient-to-b from-black/10 via-black/0 to-black/75 opacity-90 transition-opacity duration-500 group-hover:opacity-100" />
            <div className="relative flex h-full flex-col justify-between p-4 text-white md:p-5">
              <div className="max-w-[15rem]">
                <h3 className="font-display text-[1.65rem] leading-[.92] tracking-[-0.025em] md:text-[2rem]">{season.title}</h3>
                {season.description && <p className="mt-2 max-w-[13rem] text-[10px] leading-[1.35] text-white/85 md:text-[11px]">{season.description}</p>}
                <span className="mt-4 flex h-7 w-7 items-center justify-center rounded-full border border-white/75 bg-white/15 text-[16px] leading-none backdrop-blur-[2px] transition-transform duration-300 group-hover:translate-x-0.5">
                  <span aria-hidden="true">→</span>
                </span>
              </div>
              {season.tagline && <p className="text-[7px] font-semibold tracking-[0.14em] text-white/75">{season.tagline}</p>}
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
};

export default SeasonalEdit;
