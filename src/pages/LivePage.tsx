import { Helmet } from "react-helmet-async";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import BrandHeader from "@/components/BrandHeader";
import Footer from "@/components/Footer";
import MobileBottomNav from "@/components/MobileBottomNav";
import { Radio, CalendarClock, PlayCircle, Users } from "lucide-react";
import { formatShowTime, countdown, showState } from "@/lib/liveCommunity";

type ShowRow = {
  id: string;
  owner_id: string;
  slug: string;
  title: string;
  description: string | null;
  cover_url: string | null;
  scheduled_at: string;
  ended_at: string | null;
  status: string;
  is_platform: boolean;
};

const useShows = () =>
  useQuery({
    queryKey: ["live-shows"],
    queryFn: async () => {
      const { data: shows } = await supabase
        .from("live_shows")
        .select("id, owner_id, slug, title, description, cover_url, scheduled_at, ended_at, status, is_platform")
        .eq("is_active", true)
        .order("scheduled_at", { ascending: false })
        .limit(120);
      const rows = (shows ?? []) as ShowRow[];
      const ownerIds = Array.from(new Set(rows.map((r) => r.owner_id)));
      const { data: curators } = ownerIds.length
        ? await supabase
            .from("subadmin_profiles")
            .select("user_id, display_name, shop_slug, avatar_url")
            .in("user_id", ownerIds)
        : { data: [] as any[] };
      const byOwner: Record<string, any> = {};
      (curators ?? []).forEach((c: any) => (byOwner[c.user_id] = c));

      const ids = rows.map((r) => r.id);
      const { data: counts } = ids.length
        ? await supabase.from("live_show_products").select("show_id").in("show_id", ids)
        : { data: [] as any[] };
      const productCount: Record<string, number> = {};
      (counts ?? []).forEach((c: any) => (productCount[c.show_id] = (productCount[c.show_id] ?? 0) + 1));

      return rows.map((r) => ({
        ...r,
        curator: r.is_platform ? { display_name: "Curator District", shop_slug: null, avatar_url: null } : byOwner[r.owner_id] ?? null,
        products: productCount[r.id] ?? 0,
      }));
    },
    staleTime: 30_000,
  });

const ShowCard = ({ show }: { show: any }) => {
  const state = showState(show);
  return (
    <Link
      to={`/live/${show.slug}`}
      className="group block rounded-2xl overflow-hidden border border-border bg-card hover:shadow-xl transition-all"
    >
      <div className="relative aspect-[16/10] bg-secondary overflow-hidden">
        {show.cover_url ? (
          <img
            src={show.cover_url}
            alt={show.title}
            loading="lazy"
            className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-500"
          />
        ) : (
          <div className="h-full w-full flex items-center justify-center text-muted-foreground">
            <PlayCircle className="h-10 w-10" />
          </div>
        )}
        <span
          className={`absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] ${
            state === "live"
              ? "bg-destructive text-destructive-foreground"
              : state === "scheduled"
                ? "bg-background/90 text-foreground"
                : "bg-foreground/80 text-background"
          }`}
        >
          {state === "live" && <Radio className="h-3 w-3 animate-pulse" />}
          {state === "live" ? "Live now" : state === "scheduled" ? countdown(show.scheduled_at) : "Replay"}
        </span>
      </div>
      <div className="p-4">
        <p className="font-display text-base text-foreground leading-snug line-clamp-2">{show.title}</p>
        <div className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
          {show.curator?.avatar_url ? (
            <img src={show.curator.avatar_url} alt="" className="h-6 w-6 rounded-full object-cover" />
          ) : (
            <span className="h-6 w-6 rounded-full bg-secondary flex items-center justify-center text-[10px]">
              {show.curator?.display_name?.[0] ?? "C"}
            </span>
          )}
          <span className="truncate">{show.curator?.display_name ?? "Curator"}</span>
        </div>
        <div className="mt-3 flex items-center justify-between text-[11px] text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <CalendarClock className="h-3.5 w-3.5" /> {formatShowTime(show.scheduled_at)}
          </span>
          <span className="inline-flex items-center gap-1">
            <Users className="h-3.5 w-3.5" /> {show.products} items
          </span>
        </div>
      </div>
    </Link>
  );
};

const Section = ({ title, subtitle, shows }: { title: string; subtitle: string; shows: any[] }) => {
  if (!shows.length) return null;
  return (
    <section className="mb-12">
      <div className="mb-4">
        <h2 className="font-display text-2xl text-foreground">{title}</h2>
        <p className="text-xs text-muted-foreground mt-1">{subtitle}</p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {shows.map((s) => (
          <ShowCard key={s.id} show={s} />
        ))}
      </div>
    </section>
  );
};

export default function LivePage() {
  const { data, isLoading } = useShows();
  const [curator, setCurator] = useState("all");

  const curators = useMemo(() => {
    const map: Record<string, string> = {};
    (data ?? []).forEach((s: any) => {
      if (s.curator) map[s.is_platform ? "platform" : s.owner_id] = s.curator.display_name;
    });
    return Object.entries(map);
  }, [data]);

  const filtered = useMemo(
    () => (data ?? []).filter((s: any) => curator === "all" || (s.is_platform ? "platform" : s.owner_id) === curator),
    [data, curator],
  );

  const live = filtered.filter((s: any) => showState(s) === "live");
  const upcoming = filtered
    .filter((s: any) => showState(s) === "scheduled")
    .sort((a: any, b: any) => +new Date(a.scheduled_at) - +new Date(b.scheduled_at));
  const replays = filtered.filter((s: any) => showState(s) === "ended");

  return (
    <div className="min-h-screen bg-background pb-24 md:pb-0">
      <Helmet><title>Live shopping · Curator District</title></Helmet>
      <BrandHeader />
      <main className="max-w-7xl mx-auto px-4 md:px-8 pt-8">
        <div className="mb-8">
          <p className="text-[11px] uppercase tracking-[0.25em] text-muted-foreground">Curator District</p>
          <h1 className="font-display text-4xl md:text-5xl text-foreground mt-2">Live Shopping</h1>
          <p className="text-sm text-muted-foreground mt-2 max-w-xl">
            Watch curators show their picks in real time, shop the shelf as they talk, and catch up on replays.
          </p>
        </div>

        {curators.length > 1 && (
          <div className="flex gap-2 overflow-x-auto pb-6">
            <button
              onClick={() => setCurator("all")}
              className={`shrink-0 rounded-full px-4 py-2 text-xs border transition-colors ${
                curator === "all" ? "bg-foreground text-background border-foreground" : "bg-card text-muted-foreground border-border"
              }`}
            >
              All curators
            </button>
            {curators.map(([id, name]) => (
              <button
                key={id}
                onClick={() => setCurator(id)}
                className={`shrink-0 rounded-full px-4 py-2 text-xs border transition-colors ${
                  curator === id ? "bg-foreground text-background border-foreground" : "bg-card text-muted-foreground border-border"
                }`}
              >
                {name}
              </button>
            ))}
          </div>
        )}

        {isLoading ? (
          <p className="text-sm text-muted-foreground py-16 text-center">Loading shows…</p>
        ) : filtered.length === 0 ? (
          <div className="text-center py-20 border border-dashed border-border rounded-3xl">
            <Radio className="h-8 w-8 mx-auto text-muted-foreground mb-3" />
            <p className="font-display text-xl text-foreground">No shows yet</p>
            <p className="text-sm text-muted-foreground mt-1">Curators will announce their first live shows soon.</p>
          </div>
        ) : (
          <>
            <Section title="Live now" subtitle="Happening this moment" shows={live} />
            <Section title="Upcoming shows" subtitle="Set a reminder so you don't miss it" shows={upcoming} />
            <Section title="Replays" subtitle="Watch past shows and shop the shelf" shows={replays} />
          </>
        )}
      </main>
      <Footer />
      <MobileBottomNav />
    </div>
  );
}
