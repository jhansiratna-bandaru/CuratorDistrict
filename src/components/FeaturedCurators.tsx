import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/**
 * Featured Curators — ShopMy-style editorial row.
 * Large clean circles, serif names, italic byline. No gradient rings, no emojis.
 */
const FeaturedCurators = () => {
  const { data: curators = [] } = useQuery({
    queryKey: ["featured-curators"],
    queryFn: async () => {
      const { data } = await supabase
        .from("subadmin_profiles")
        .select("user_id, display_name, shop_slug, avatar_url")
        .eq("is_active", true)
        .order("display_name", { ascending: true });

      const list =
        (data as Array<{
          user_id: string;
          display_name: string;
          shop_slug: string;
          avatar_url: string | null;
        }>) ?? [];

      return list.map((c) => ({ ...c, image: c.avatar_url || null }));

    },
    staleTime: 5 * 60 * 1000,
  });

  if (curators.length === 0) return null;

  return (
    <section className="py-16 md:py-24 border-t border-border/60">
      <div className="w-full px-6 md:px-12">
        <div className="flex items-end justify-between mb-10 md:mb-14">
          <div>
            <p className="editorial-eyebrow mb-3">The Curators</p>
            <h2 className="font-display text-3xl md:text-5xl text-foreground leading-[1] tracking-tight">
              Shop <em className="italic font-normal">their</em> world.
            </h2>
          </div>
          <Link
            to="/curators/apply"
            className="hidden md:inline-block text-[11px] uppercase tracking-[0.22em] font-semibold text-foreground border-b border-foreground pb-1 hover:opacity-70"
          >
            Become one
          </Link>
        </div>

        <div className="flex gap-6 md:gap-10 overflow-x-auto scrollbar-hide snap-x-mandatory pb-2">
          {curators.map((c) => {
            const initials = c.display_name
              .split(" ")
              .map((w) => w[0])
              .join("")
              .slice(0, 2)
              .toUpperCase();
            return (
              <Link
                key={c.user_id}
                to={`/shop/${c.shop_slug}`}
                className="group shrink-0 snap-start flex flex-col items-center w-[120px] md:w-[160px]"
              >
                <div className="h-28 w-28 md:h-40 md:w-40 rounded-full overflow-hidden bg-secondary/60 group-hover:opacity-90 transition-opacity">
                  {c.image ? (
                    <img
                      src={c.image}
                      alt={c.display_name}
                      className="h-full w-full object-cover group-hover:scale-[1.04] transition-transform duration-700"
                    />
                  ) : (
                    <div className="h-full w-full flex items-center justify-center">
                      <span className="font-display text-2xl text-foreground/80">{initials}</span>
                    </div>
                  )}
                </div>
                <p className="mt-4 font-display text-[15px] md:text-[17px] text-foreground text-center line-clamp-1 max-w-full tracking-tight">
                  {c.display_name}
                </p>
                <p className="text-[11px] text-muted-foreground italic mt-0.5">curator</p>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
};

export default FeaturedCurators;
