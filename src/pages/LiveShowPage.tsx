import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import BrandHeader from "@/components/BrandHeader";
import Footer from "@/components/Footer";
import MobileBottomNav from "@/components/MobileBottomNav";
import { useAuth } from "@/hooks/useAuth";
import { useCurrency } from "@/hooks/useCurrency";
import { processProducts, type ProcessedProduct } from "@/lib/productHelpers";
import { toEmbedUrl, formatShowTime, countdown, showState, loadProfiles } from "@/lib/liveCommunity";
import { Radio, Bell, BellRing, Send, ExternalLink, PlayCircle } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

type Msg = { id: string; user_id: string; body: string; created_at: string };

export default function LiveShowPage() {
  const { slug } = useParams();
  const { user } = useAuth();
  const { formatPrice } = useCurrency();
  const { toast } = useToast();
  const [messages, setMessages] = useState<Msg[]>([]);
  const [names, setNames] = useState<Record<string, { display_name: string | null; avatar_url: string | null }>>({});
  const [draft, setDraft] = useState("");
  const [rsvped, setRsvped] = useState(false);
  const [rsvpCount, setRsvpCount] = useState(0);
  const chatEnd = useRef<HTMLDivElement>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["live-show", slug],
    queryFn: async () => {
      const { data: show } = await supabase
        .from("live_shows")
        .select("*")
        .eq("slug", slug!)
        .eq("is_active", true)
        .maybeSingle();
      if (!show) return null;
      const isPlatform = !!(show as any).is_platform;
      const { data: curator } = isPlatform
        ? { data: null }
        : await supabase
            .from("subadmin_profiles")
            .select("display_name, shop_slug, avatar_url, tagline")
            .eq("user_id", (show as any).owner_id)
            .maybeSingle();
      const { data: pins } = await supabase
        .from("live_show_products")
        .select("product_id, sort_order, is_on_air")
        .eq("show_id", (show as any).id)
        .order("sort_order", { ascending: true });
      const ids = (pins ?? []).map((p: any) => p.product_id);
      let products: ProcessedProduct[] = [];
      if (ids.length) {
        const { data: rows } = await supabase
          .from("products")
          .select(`*, categories(name, icon), brands(name, slug, logo_url), platform_listings(*, platforms(name, website_url))`)
          .in("id", ids);
        products = processProducts((rows ?? []) as any);
        products.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
      }
      const onAir = (pins ?? []).find((p: any) => p.is_on_air)?.product_id ?? null;
      return {
        show: show as any,
        curator: isPlatform
          ? { display_name: "Curator District", shop_slug: null, avatar_url: null, tagline: null }
          : curator,
        products,
        onAir,
      };
    },
    enabled: !!slug,
  });

  const show = data?.show;
  const state = show ? showState(show) : "scheduled";
  const media = useMemo(() => toEmbedUrl(state === "ended" ? show?.replay_url || show?.stream_url : show?.stream_url), [show, state]);

  // chat + rsvp
  useEffect(() => {
    if (!show?.id) return;
    let active = true;
    (async () => {
      const { data: msgs } = await supabase
        .from("live_show_messages")
        .select("id, user_id, body, created_at")
        .eq("show_id", show.id)
        .order("created_at", { ascending: true })
        .limit(200);
      if (!active) return;
      const list = (msgs ?? []) as Msg[];
      setMessages(list);
      setNames(await loadProfiles(supabase, list.map((m) => m.user_id)));
      const { count } = await supabase
        .from("live_show_rsvps")
        .select("id", { count: "exact", head: true })
        .eq("show_id", show.id);
      setRsvpCount(count ?? 0);
      if (user) {
        const { data: mine } = await supabase
          .from("live_show_rsvps")
          .select("id")
          .eq("show_id", show.id)
          .eq("user_id", user.id)
          .maybeSingle();
        setRsvped(!!mine);
      }
    })();

    const channel = supabase
      .channel(`live-show-${show.id}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "live_show_messages", filter: `show_id=eq.${show.id}` },
        async (payload) => {
          const m = payload.new as Msg;
          setMessages((prev) => (prev.some((p) => p.id === m.id) ? prev : [...prev, m]));
          setNames((prev) => (prev[m.user_id] ? prev : { ...prev, ...{} }));
          const more = await loadProfiles(supabase, [m.user_id]);
          setNames((prev) => ({ ...more, ...prev }));
        },
      )
      .subscribe();

    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  }, [show?.id, user?.id]);

  useEffect(() => {
    chatEnd.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  const send = async () => {
    const body = draft.trim();
    if (!body || !user || !show) return;
    setDraft("");
    const { error } = await supabase.from("live_show_messages").insert({ show_id: show.id, user_id: user.id, body });
    if (error) toast({ title: "Message not sent", description: error.message, variant: "destructive" });
  };

  const toggleRsvp = async () => {
    if (!user || !show) return;
    if (rsvped) {
      await supabase.from("live_show_rsvps").delete().eq("show_id", show.id).eq("user_id", user.id);
      setRsvped(false);
      setRsvpCount((c) => Math.max(0, c - 1));
    } else {
      await supabase.from("live_show_rsvps").insert({ show_id: show.id, user_id: user.id });
      setRsvped(true);
      setRsvpCount((c) => c + 1);
      toast({ title: "You're in", description: "We'll show this show at the top of Live Shopping for you." });
    }
  };

  if (isLoading)
    return (
      <div className="min-h-screen bg-background">
        <BrandHeader />
        <p className="text-center text-sm text-muted-foreground py-24">Loading show…</p>
      </div>
    );

  if (!show)
    return (
      <div className="min-h-screen bg-background">
        <BrandHeader />
        <div className="text-center py-24">
          <p className="font-display text-2xl text-foreground">Show not found</p>
          <Link to="/live" className="text-primary text-sm hover:underline mt-2 inline-block">
            Back to Live Shopping
          </Link>
        </div>
        <Footer />
      </div>
    );

  const chatOpen = state !== "ended";

  return (
    <div className="min-h-screen bg-background pb-24 md:pb-0">
      <BrandHeader />
      <main className="max-w-7xl mx-auto px-4 md:px-8 pt-6">
        <Link to="/live" className="text-xs text-muted-foreground hover:text-foreground">
          ← Live Shopping
        </Link>

        <div className="grid lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] gap-6 mt-4">
          <div>
            <div className="relative rounded-2xl overflow-hidden border border-border bg-foreground/5 aspect-video">
              {media.type === "iframe" ? (
                <iframe
                  src={media.url}
                  title={show.title}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; picture-in-picture; fullscreen"
                  allowFullScreen
                  className="h-full w-full"
                />
              ) : media.type === "video" ? (
                <video src={media.url} controls playsInline className="h-full w-full object-contain bg-black" />
              ) : (
                <div className="h-full w-full flex flex-col items-center justify-center gap-3 text-center px-6">
                  {show.cover_url && (
                    <img src={show.cover_url} alt="" className="absolute inset-0 h-full w-full object-cover opacity-30" />
                  )}
                  <PlayCircle className="relative h-10 w-10 text-muted-foreground" />
                  <p className="relative text-sm text-muted-foreground">
                    {media.type === "link" ? "This show streams on the curator's channel." : "The stream link will appear here when the show starts."}
                  </p>
                  {media.type === "link" && (
                    <a
                      href={media.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="relative inline-flex items-center gap-2 rounded-full bg-foreground text-background px-4 py-2 text-xs font-medium"
                    >
                      Watch the stream <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>
              )}
              {state === "live" && (
                <span className="absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-destructive text-destructive-foreground px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em]">
                  <Radio className="h-3 w-3 animate-pulse" /> Live
                </span>
              )}
            </div>

            <div className="mt-4 flex flex-wrap items-start justify-between gap-3">
              <div>
                <h1 className="font-display text-2xl md:text-3xl text-foreground">{show.title}</h1>
                <p className="text-xs text-muted-foreground mt-1">
                  {state === "scheduled" ? `${formatShowTime(show.scheduled_at)} · ${countdown(show.scheduled_at)}` : formatShowTime(show.scheduled_at)}
                  {rsvpCount > 0 && ` · ${rsvpCount} reminder${rsvpCount > 1 ? "s" : ""}`}
                </p>
                {data?.curator && (
                  <div className="mt-3 inline-flex items-center gap-2 text-sm text-foreground">
                    {data.curator.avatar_url ? (
                      <img src={data.curator.avatar_url} alt="" className="h-8 w-8 rounded-full object-cover" />
                    ) : (
                      <span className="h-8 w-8 rounded-full bg-secondary flex items-center justify-center text-xs">
                        {data.curator.display_name?.[0]}
                      </span>
                    )}
                    {data.curator.shop_slug ? (
                      <Link to={`/shop/${data.curator.shop_slug}`} className="hover:underline">
                        {data.curator.display_name}
                      </Link>
                    ) : (
                      <span>{data.curator.display_name}</span>
                    )}
                  </div>
                )}
              </div>
              {state === "scheduled" &&
                (user ? (
                  <button
                    onClick={toggleRsvp}
                    className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-medium border transition-colors ${
                      rsvped ? "bg-secondary text-foreground border-border" : "bg-foreground text-background border-foreground"
                    }`}
                  >
                    {rsvped ? <BellRing className="h-4 w-4" /> : <Bell className="h-4 w-4" />}
                    {rsvped ? "You're in" : "Remind me"}
                  </button>
                ) : (
                  <Link to="/login" className="inline-flex items-center gap-2 rounded-full bg-foreground text-background px-4 py-2 text-xs font-medium">
                    <Bell className="h-4 w-4" /> Sign in to get a reminder
                  </Link>
                ))}
            </div>

            {show.description && <p className="text-sm text-muted-foreground mt-4 whitespace-pre-wrap">{show.description}</p>}

            {/* Chat */}
            <div className="mt-8 rounded-2xl border border-border bg-card overflow-hidden">
              <div className="px-4 py-3 border-b border-border flex items-center justify-between">
                <p className="text-sm font-medium text-foreground">{chatOpen ? "Live chat" : "Chat transcript"}</p>
                <span className="text-[11px] text-muted-foreground">{messages.length} messages</span>
              </div>
              <div className="max-h-80 overflow-y-auto px-4 py-3 space-y-3">
                {messages.length === 0 && <p className="text-xs text-muted-foreground py-6 text-center">No messages yet.</p>}
                {messages.map((m) => (
                  <div key={m.id} className="flex gap-2.5">
                    <span className="h-7 w-7 rounded-full bg-secondary overflow-hidden shrink-0 flex items-center justify-center text-[10px] text-foreground">
                      {names[m.user_id]?.avatar_url ? (
                        <img src={names[m.user_id]!.avatar_url!} alt="" className="h-full w-full object-cover" />
                      ) : (
                        (names[m.user_id]?.display_name ?? "U")[0]
                      )}
                    </span>
                    <div className="min-w-0">
                      <p className="text-[11px] text-muted-foreground">{names[m.user_id]?.display_name ?? "Shopper"}</p>
                      <p className="text-sm text-foreground break-words">{m.body}</p>
                    </div>
                  </div>
                ))}
                <div ref={chatEnd} />
              </div>
              {chatOpen && (
                <div className="border-t border-border p-3">
                  {user ? (
                    <div className="flex gap-2">
                      <input
                        value={draft}
                        onChange={(e) => setDraft(e.target.value)}
                        onKeyDown={(e) => e.key === "Enter" && send()}
                        placeholder="Say something…"
                        className="flex-1 rounded-full border border-border bg-background px-4 py-2 text-sm outline-none focus:ring-2 focus:ring-ring"
                      />
                      <button onClick={send} className="rounded-full bg-foreground text-background px-4 py-2 text-sm">
                        <Send className="h-4 w-4" />
                      </button>
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground text-center py-1">
                      <Link to="/login" className="text-primary hover:underline">
                        Sign in
                      </Link>{" "}
                      to join the chat.
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Shelf */}
          <aside className="lg:sticky lg:top-24 h-fit">
            <div className="rounded-2xl border border-border bg-card overflow-hidden">
              <div className="px-4 py-3 border-b border-border">
                <p className="text-sm font-medium text-foreground">Shop the show</p>
                <p className="text-[11px] text-muted-foreground">{data?.products.length ?? 0} items</p>
              </div>
              <div className="max-h-[70vh] overflow-y-auto divide-y divide-border">
                {(data?.products ?? []).map((p) => (
                  <Link
                    key={p.id}
                    to={`/product/${p.slug ?? p.id}`}
                    className={`flex gap-3 p-3 hover:bg-secondary/60 transition-colors ${data?.onAir === p.id ? "bg-primary/5" : ""}`}
                  >
                    <img src={p.image} alt={p.title} loading="lazy" className="h-16 w-16 rounded-xl object-cover border border-border shrink-0" />
                    <div className="min-w-0 flex-1">
                      {data?.onAir === p.id && (
                        <span className="inline-block mb-1 rounded-full bg-destructive text-destructive-foreground px-2 py-0.5 text-[9px] uppercase tracking-[0.14em]">
                          On air
                        </span>
                      )}
                      <p className="text-xs text-foreground line-clamp-2">{p.title}</p>
                      {p.bestPrice > 0 && <p className="text-sm font-semibold text-foreground mt-1">{formatPrice(p.bestPrice)}</p>}
                    </div>
                  </Link>
                ))}
                {(data?.products ?? []).length === 0 && (
                  <p className="px-4 py-8 text-center text-xs text-muted-foreground">The curator hasn't pinned products yet.</p>
                )}
              </div>
            </div>
          </aside>
        </div>
      </main>
      <Footer />
      <MobileBottomNav />
    </div>
  );
}
