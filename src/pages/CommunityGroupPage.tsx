import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import BrandHeader from "@/components/BrandHeader";
import Footer from "@/components/Footer";
import MobileBottomNav from "@/components/MobileBottomNav";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { loadProfiles } from "@/lib/liveCommunity";
import { processProducts, type ProcessedProduct } from "@/lib/productHelpers";
import MediaUploadButton from "@/components/community/MediaUploadButton";
import { isVideoUrl, type UploadedMedia } from "@/lib/communityMedia";
import { Users, Globe, Lock, Heart, MessageCircle, Send, Pin, Trash2, Handshake, Loader2, Check, X, ShoppingBag } from "lucide-react";

type Tab = "feed" | "chat" | "members" | "about";

export default function CommunityGroupPage() {
  const { slug } = useParams();
  const { user, isAdmin } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [tab, setTab] = useState<Tab>("feed");
  const [filterCollab, setFilterCollab] = useState(false);
  const [body, setBody] = useState("");
  const [media, setMedia] = useState<UploadedMedia[]>([]);
  const [productQuery, setProductQuery] = useState("");
  const [picked, setPicked] = useState<ProcessedProduct[]>([]);
  const [isCollab, setIsCollab] = useState(false);
  const [posting, setPosting] = useState(false);
  const [commentDraft, setCommentDraft] = useState<Record<string, string>>({});
  const [commentMedia, setCommentMedia] = useState<Record<string, UploadedMedia | null>>({});
  const [openComments, setOpenComments] = useState<Record<string, boolean>>({});
  const [chat, setChat] = useState<any[]>([]);
  const [chatDraft, setChatDraft] = useState("");
  const [chatMedia, setChatMedia] = useState<UploadedMedia | null>(null);
  const [chatProducts, setChatProducts] = useState<ProcessedProduct[]>([]);
  const [chatProductQuery, setChatProductQuery] = useState("");
  const [chatPickerOpen, setChatPickerOpen] = useState(false);
  const [names, setNames] = useState<Record<string, { display_name: string | null; avatar_url: string | null }>>({});
  const chatEnd = useRef<HTMLDivElement>(null);

  const { data: group } = useQuery({
    queryKey: ["community-group", slug],
    queryFn: async () => {
      const { data } = await supabase.from("community_groups").select("*").eq("slug", slug!).eq("is_active", true).maybeSingle();
      return data as any;
    },
    enabled: !!slug,
  });

  const { data: members } = useQuery({
    queryKey: ["community-members", group?.id],
    queryFn: async () => {
      const { data } = await supabase.from("community_members").select("*").eq("group_id", group.id).order("created_at");
      const rows = data ?? [];
      const profs = await loadProfiles(supabase, rows.map((r: any) => r.user_id));
      return rows.map((r: any) => ({ ...r, profile: profs[r.user_id] ?? null }));
    },
    enabled: !!group?.id,
  });

  const myMembership = useMemo(() => (members ?? []).find((m: any) => m.user_id === user?.id) ?? null, [members, user]);
  const isMember = myMembership?.status === "approved";
  const canManage = !!group && !!user && (group.owner_id === user.id || myMembership?.role === "moderator" || isAdmin);

  const { data: posts } = useQuery({
    queryKey: ["community-posts", group?.id],
    queryFn: async () => {
      const { data } = await supabase
        .from("community_posts")
        .select("*")
        .eq("group_id", group.id)
        .order("is_pinned", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(100);
      const rows = data ?? [];
      const ids = rows.map((p: any) => p.id);
      const [{ data: likes }, { data: comments }] = await Promise.all([
        ids.length ? supabase.from("community_post_likes").select("post_id, user_id").in("post_id", ids) : Promise.resolve({ data: [] as any[] }),
        ids.length
          ? supabase.from("community_post_comments").select("*").in("post_id", ids).order("created_at")
          : Promise.resolve({ data: [] as any[] }),
      ]);
      const productIds = Array.from(new Set(rows.flatMap((p: any) => p.product_ids ?? [])));
      let products: ProcessedProduct[] = [];
      if (productIds.length) {
        const { data: prows } = await supabase
          .from("products")
          .select(`*, categories(name, icon), brands(name, slug, logo_url), platform_listings(*, platforms(name, website_url))`)
          .in("id", productIds as string[]);
        products = processProducts((prows ?? []) as any);
      }
      const productMap: Record<string, ProcessedProduct> = {};
      products.forEach((p) => (productMap[p.id] = p));
      const profs = await loadProfiles(supabase, [...rows.map((p: any) => p.author_id), ...(comments ?? []).map((c: any) => c.user_id)]);
      return rows.map((p: any) => ({
        ...p,
        likes: (likes ?? []).filter((l: any) => l.post_id === p.id),
        comments: (comments ?? []).filter((c: any) => c.post_id === p.id).map((c: any) => ({ ...c, profile: profs[c.user_id] ?? null })),
        products: (p.product_ids ?? []).map((id: string) => productMap[id]).filter(Boolean),
        profile: profs[p.author_id] ?? null,
      }));
    },
    enabled: !!group?.id,
  });

  // Products shared inside chat messages
  const [chatProductMap, setChatProductMap] = useState<Record<string, ProcessedProduct>>({});
  const hydrateChatProducts = async (ids: string[]) => {
    const missing = Array.from(new Set(ids.filter((id) => id && !chatProductMap[id])));
    if (!missing.length) return;
    const { data } = await supabase
      .from("products")
      .select(`*, categories(name, icon), brands(name, slug, logo_url), platform_listings(*, platforms(name, website_url))`)
      .in("id", missing);
    const processed = processProducts((data ?? []) as any);
    setChatProductMap((prev) => {
      const next = { ...prev };
      processed.forEach((p) => (next[p.id] = p));
      return next;
    });
  };

  // group chat
  useEffect(() => {
    if (!group?.id || !isMember) return;
    let active = true;
    (async () => {
      const { data } = await supabase
        .from("community_messages")
        .select("*")
        .eq("group_id", group.id)
        .order("created_at", { ascending: true })
        .limit(200);
      if (!active) return;
      setChat(data ?? []);
      setNames(await loadProfiles(supabase, (data ?? []).map((m: any) => m.user_id)));
      hydrateChatProducts((data ?? []).flatMap((m: any) => m.product_ids ?? []));
    })();
    const channel = supabase
      .channel(`group-chat-${group.id}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "community_messages", filter: `group_id=eq.${group.id}` }, async (payload) => {
        const m: any = payload.new;
        setChat((prev) => (prev.some((p) => p.id === m.id) ? prev : [...prev, m]));
        const more = await loadProfiles(supabase, [m.user_id]);
        setNames((prev) => ({ ...more, ...prev }));
        hydrateChatProducts(m.product_ids ?? []);
      })
      .subscribe();
    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  }, [group?.id, isMember]);

  useEffect(() => {
    if (tab === "chat") chatEnd.current?.scrollIntoView({ behavior: "smooth" });
  }, [chat.length, tab]);

  const { data: searchResults } = useQuery({
    queryKey: ["community-product-search", productQuery],
    queryFn: async () => {
      const { data } = await supabase
        .from("products")
        .select(`*, categories(name, icon), brands(name, slug, logo_url), platform_listings(*, platforms(name, website_url))`)
        .ilike("title", `%${productQuery}%`)
        .eq("is_hidden", false)
        .limit(6);
      return processProducts((data ?? []) as any);
    },
    enabled: productQuery.trim().length > 1,
  });

  const { data: chatSearchResults } = useQuery({
    queryKey: ["community-chat-product-search", chatProductQuery],
    queryFn: async () => {
      const { data } = await supabase
        .from("products")
        .select(`*, categories(name, icon), brands(name, slug, logo_url), platform_listings(*, platforms(name, website_url))`)
        .ilike("title", `%${chatProductQuery}%`)
        .eq("is_hidden", false)
        .limit(6);
      return processProducts((data ?? []) as any);
    },
    enabled: chatProductQuery.trim().length > 1,
  });

  const join = async () => {
    if (!user) return navigate("/login");
    const status = group.join_policy === "public" ? "approved" : "pending";
    const { error } = await supabase.from("community_members").insert({ group_id: group.id, user_id: user.id, status });
    if (error) return toast({ title: "Couldn't join", description: error.message, variant: "destructive" });
    qc.invalidateQueries({ queryKey: ["community-members", group.id] });
    toast({ title: status === "approved" ? "You joined" : "Request sent" });
  };

  const leave = async () => {
    if (!user) return;
    await supabase.from("community_members").delete().eq("group_id", group.id).eq("user_id", user.id);
    qc.invalidateQueries({ queryKey: ["community-members", group.id] });
  };

  const createPost = async () => {
    if (!user) return;
    if (!body.trim() && !media.length && !picked.length) return;
    setPosting(true);
    const { error } = await supabase.from("community_posts").insert({
      group_id: group.id,
      author_id: user.id,
      body: body.trim(),
      image_urls: media.filter((m) => m.kind === "image").map((m) => m.url),
      video_urls: media.filter((m) => m.kind === "video").map((m) => m.url),
      product_ids: picked.map((p) => p.id),
      kind: isCollab ? "collab" : "post",
    });
    setPosting(false);
    if (error) return toast({ title: "Couldn't post", description: error.message, variant: "destructive" });
    setBody("");
    setMedia([]);
    setPicked([]);
    setIsCollab(false);
    setProductQuery("");
    qc.invalidateQueries({ queryKey: ["community-posts", group.id] });
  };

  const toggleLike = async (post: any) => {
    if (!user) return navigate("/login");
    const mine = post.likes.find((l: any) => l.user_id === user.id);
    if (mine) await supabase.from("community_post_likes").delete().eq("post_id", post.id).eq("user_id", user.id);
    else await supabase.from("community_post_likes").insert({ post_id: post.id, user_id: user.id });
    qc.invalidateQueries({ queryKey: ["community-posts", group.id] });
  };

  const addComment = async (post: any) => {
    const text = (commentDraft[post.id] ?? "").trim();
    const att = commentMedia[post.id] ?? null;
    if (!user || (!text && !att)) return;
    await supabase.from("community_post_comments").insert({
      post_id: post.id,
      user_id: user.id,
      body: text,
      media_url: att?.url ?? null,
      media_type: att?.kind ?? null,
    });
    setCommentDraft((d) => ({ ...d, [post.id]: "" }));
    setCommentMedia((d) => ({ ...d, [post.id]: null }));
    qc.invalidateQueries({ queryKey: ["community-posts", group.id] });
  };

  const deletePost = async (post: any) => {
    await supabase.from("community_posts").delete().eq("id", post.id);
    qc.invalidateQueries({ queryKey: ["community-posts", group.id] });
  };

  const togglePin = async (post: any) => {
    await supabase.from("community_posts").update({ is_pinned: !post.is_pinned }).eq("id", post.id);
    qc.invalidateQueries({ queryKey: ["community-posts", group.id] });
  };

  const setMemberStatus = async (m: any, status: string) => {
    await supabase.from("community_members").update({ status }).eq("id", m.id);
    qc.invalidateQueries({ queryKey: ["community-members", group.id] });
  };

  const removeMember = async (m: any) => {
    await supabase.from("community_members").delete().eq("id", m.id);
    qc.invalidateQueries({ queryKey: ["community-members", group.id] });
  };

  const sendChat = async () => {
    const text = chatDraft.trim();
    if (!user || (!text && !chatMedia && !chatProducts.length)) return;
    const attachment = chatMedia;
    const products = chatProducts;
    setChatDraft("");
    setChatMedia(null);
    setChatProducts([]);
    setChatProductQuery("");
    setChatPickerOpen(false);
    const { error } = await supabase.from("community_messages").insert({
      group_id: group.id,
      user_id: user.id,
      body: text,
      media_url: attachment?.url ?? null,
      media_type: attachment?.kind ?? null,
      product_ids: products.map((p) => p.id),
    });
    if (error) toast({ title: "Message not sent", description: error.message, variant: "destructive" });
    if (products.length) hydrateChatProducts(products.map((p) => p.id));
  };

  if (!group)
    return (
      <div className="min-h-screen bg-background">
        <BrandHeader />
        <div className="text-center py-24">
          <p className="font-display text-2xl text-foreground">Group not found</p>
          <Link to="/community" className="text-primary text-sm hover:underline mt-2 inline-block">
            Back to Curator Community
          </Link>
        </div>
        <Footer />
      </div>
    );

  const approved = (members ?? []).filter((m: any) => m.status === "approved");
  const pending = (members ?? []).filter((m: any) => m.status === "pending");
  const visiblePosts = (posts ?? []).filter((p: any) => !filterCollab || p.kind === "collab");

  return (
    <div className="min-h-screen bg-background pb-24 md:pb-0">
      <BrandHeader />
      <main className="max-w-5xl mx-auto px-4 md:px-8 pt-6">
        <Link to="/community" className="text-xs text-muted-foreground hover:text-foreground">
          ← Curator Community
        </Link>

        <div className="mt-4 rounded-2xl overflow-hidden border border-border bg-card">
          <div className="h-36 md:h-48 bg-secondary">
            {group.cover_url && <img src={group.cover_url} alt="" className="h-full w-full object-cover" />}
          </div>
          <div className="p-5 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 className="font-display text-2xl md:text-3xl text-foreground">{group.name}</h1>
              <p className="text-xs text-muted-foreground mt-1 inline-flex items-center gap-1.5">
                {group.join_policy === "public" ? <Globe className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
                {group.join_policy === "public" ? "Open group" : "Approval needed"} · {approved.length} member
                {approved.length === 1 ? "" : "s"}
              </p>
            </div>
            {isMember ? (
              group.owner_id !== user?.id && (
                <button onClick={leave} className="rounded-full border border-border px-4 py-2 text-xs text-muted-foreground">
                  Leave group
                </button>
              )
            ) : myMembership?.status === "pending" ? (
              <span className="text-xs text-muted-foreground">Request pending</span>
            ) : (
              <button onClick={join} className="rounded-full bg-foreground text-background px-5 py-2 text-xs font-medium">
                {group.join_policy === "public" ? "Join group" : "Request to join"}
              </button>
            )}
          </div>
          <div className="px-5 flex gap-1 border-t border-border overflow-x-auto">
            {(["feed", "chat", "members", "about"] as Tab[]).map((t) => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`px-4 py-3 text-xs uppercase tracking-[0.12em] border-b-2 -mb-px transition-colors ${
                  tab === t ? "border-foreground text-foreground" : "border-transparent text-muted-foreground"
                }`}
              >
                {t}
                {t === "members" && pending.length > 0 && canManage ? ` (${pending.length})` : ""}
              </button>
            ))}
          </div>
        </div>

        {/* FEED */}
        {tab === "feed" && (
          <div className="mt-6 space-y-5">
            {isMember && (
              <div className="rounded-2xl border border-border bg-card p-4">
                <textarea
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  rows={3}
                  placeholder={isCollab ? "What kind of collaboration are you looking for?" : "Share a find, a tip or a question…"}
                  className="w-full rounded-xl border border-border bg-background px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-ring"
                />
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <MediaUploadButton label="Add photos or videos" onUploaded={(items) => setMedia((m) => [...m, ...items])} />
                  {!!media.length && <span className="text-[11px] text-muted-foreground">{media.length} attached</span>}
                </div>
                {!!media.length && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {media.map((m) => (
                      <div key={m.url} className="relative h-20 w-20 overflow-hidden rounded-xl border border-border bg-secondary">
                        {m.kind === "image" ? (
                          <img src={m.url} alt="" className="h-full w-full object-cover" />
                        ) : (
                          <video src={m.url} className="h-full w-full object-cover" muted />
                        )}
                        <button
                          onClick={() => setMedia(media.filter((x) => x.url !== m.url))}
                          className="absolute right-1 top-1 rounded-full bg-foreground/80 text-background p-0.5"
                          aria-label="Remove attachment"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                <input
                  value={productQuery}
                  onChange={(e) => setProductQuery(e.target.value)}
                  placeholder="Attach a product — search by name"
                  className="mt-2 w-full rounded-xl border border-border bg-background px-4 py-2 text-xs outline-none focus:ring-2 focus:ring-ring"
                />
                {!!(searchResults ?? []).length && productQuery.trim().length > 1 && (
                  <div className="mt-2 border border-border rounded-xl divide-y divide-border max-h-52 overflow-y-auto">
                    {(searchResults ?? []).map((p) => (
                      <button
                        key={p.id}
                        onClick={() => {
                          if (!picked.some((x) => x.id === p.id)) setPicked([...picked, p]);
                          setProductQuery("");
                        }}
                        className="w-full flex items-center gap-3 p-2 text-left hover:bg-secondary/60"
                      >
                        <img src={p.image} alt="" className="h-9 w-9 rounded-lg object-cover" />
                        <span className="text-xs text-foreground line-clamp-1">{p.title}</span>
                      </button>
                    ))}
                  </div>
                )}
                {!!picked.length && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {picked.map((p) => (
                      <span key={p.id} className="inline-flex items-center gap-2 rounded-full bg-secondary px-3 py-1 text-[11px]">
                        {p.title.slice(0, 28)}
                        <button onClick={() => setPicked(picked.filter((x) => x.id !== p.id))}>
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
                <div className="mt-3 flex items-center justify-between">
                  <button
                    onClick={() => setIsCollab(!isCollab)}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] border ${
                      isCollab ? "bg-foreground text-background border-foreground" : "bg-card text-muted-foreground border-border"
                    }`}
                  >
                    <Handshake className="h-3.5 w-3.5" /> Collab request
                  </button>
                  <button
                    onClick={createPost}
                    disabled={posting || (!body.trim() && !media.length && !picked.length)}
                    className="rounded-full bg-foreground text-background px-5 py-2 text-xs font-medium disabled:opacity-50 inline-flex items-center gap-2"
                  >
                    {posting && <Loader2 className="h-3.5 w-3.5 animate-spin" />} Post
                  </button>
                </div>
              </div>
            )}

            <div className="flex gap-2">
              <button
                onClick={() => setFilterCollab(false)}
                className={`rounded-full px-4 py-1.5 text-xs border ${!filterCollab ? "bg-foreground text-background border-foreground" : "bg-card text-muted-foreground border-border"}`}
              >
                All posts
              </button>
              <button
                onClick={() => setFilterCollab(true)}
                className={`rounded-full px-4 py-1.5 text-xs border ${filterCollab ? "bg-foreground text-background border-foreground" : "bg-card text-muted-foreground border-border"}`}
              >
                Collabs
              </button>
            </div>

            {visiblePosts.length === 0 && <p className="text-sm text-muted-foreground text-center py-12">No posts yet.</p>}

            {visiblePosts.map((p: any) => {
              const liked = !!user && p.likes.some((l: any) => l.user_id === user.id);
              return (
                <article key={p.id} className="rounded-2xl border border-border bg-card p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <span className="h-9 w-9 rounded-full bg-secondary overflow-hidden flex items-center justify-center text-xs">
                        {p.profile?.avatar_url ? <img src={p.profile.avatar_url} alt="" className="h-full w-full object-cover" /> : (p.profile?.display_name ?? "C")[0]}
                      </span>
                      <div>
                        <p className="text-sm text-foreground">{p.profile?.display_name ?? "Curator"}</p>
                        <p className="text-[11px] text-muted-foreground">{new Date(p.created_at).toLocaleString()}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {p.kind === "collab" && (
                        <span className="rounded-full bg-primary/10 text-primary px-2.5 py-1 text-[10px] uppercase tracking-[0.12em]">Collab</span>
                      )}
                      {p.is_pinned && <Pin className="h-3.5 w-3.5 text-muted-foreground" />}
                      {canManage && (
                        <button onClick={() => togglePin(p)} className="text-muted-foreground hover:text-foreground">
                          <Pin className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {(canManage || p.author_id === user?.id) && (
                        <button onClick={() => deletePost(p)} className="text-muted-foreground hover:text-destructive">
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <p className="text-sm text-foreground mt-3 whitespace-pre-wrap">{p.body}</p>

                  {(p.image_urls ?? []).map((u: string) =>
                    isVideoUrl(u) ? (
                      <video key={u} src={u} controls playsInline className="mt-3 w-full rounded-xl border border-border max-h-96 bg-black" />
                    ) : (
                      <img key={u} src={u} alt="" loading="lazy" className="mt-3 w-full rounded-xl border border-border object-cover max-h-96" />
                    ),
                  )}

                  {(p.video_urls ?? []).map((u: string) => (
                    <video key={u} src={u} controls playsInline className="mt-3 w-full rounded-xl border border-border max-h-96 bg-black" />
                  ))}

                  {!!p.products.length && (
                    <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {p.products.map((pr: ProcessedProduct) => (
                        <Link key={pr.id} to={`/product/${pr.slug ?? pr.id}`} className="rounded-xl border border-border overflow-hidden hover:shadow-md transition-shadow">
                          <img src={pr.image} alt={pr.title} loading="lazy" className="aspect-square w-full object-cover" />
                          <p className="p-2 text-[11px] text-foreground line-clamp-2">{pr.title}</p>
                        </Link>
                      ))}
                    </div>
                  )}

                  <div className="mt-3 flex items-center gap-5 text-xs text-muted-foreground">
                    <button onClick={() => toggleLike(p)} className="inline-flex items-center gap-1.5 hover:text-foreground">
                      <Heart className={`h-4 w-4 ${liked ? "fill-destructive text-destructive" : ""}`} /> {p.likes.length}
                    </button>
                    <button
                      onClick={() => setOpenComments((o) => ({ ...o, [p.id]: !o[p.id] }))}
                      className="inline-flex items-center gap-1.5 hover:text-foreground"
                    >
                      <MessageCircle className="h-4 w-4" /> {p.comments.length}
                    </button>
                  </div>

                  {openComments[p.id] && (
                    <div className="mt-3 border-t border-border pt-3 space-y-2">
                      {p.comments.map((c: any) => (
                        <div key={c.id} className="text-xs">
                          <span className="text-foreground font-medium">{c.profile?.display_name ?? "Shopper"}</span>{" "}
                          <span className="text-muted-foreground">{c.body}</span>
                          {c.media_url &&
                            (c.media_type === "video" || isVideoUrl(c.media_url) ? (
                              <video src={c.media_url} controls playsInline className="mt-1.5 w-56 rounded-lg border border-border bg-black" />
                            ) : (
                              <img src={c.media_url} alt="" loading="lazy" className="mt-1.5 w-40 rounded-lg border border-border object-cover" />
                            ))}
                        </div>
                      ))}
                      {user ? (
                        <div className="pt-1 space-y-2">
                          {commentMedia[p.id] && (
                            <div className="relative inline-block">
                              {commentMedia[p.id]!.kind === "image" ? (
                                <img src={commentMedia[p.id]!.url} alt="" className="h-16 w-16 rounded-lg border border-border object-cover" />
                              ) : (
                                <video src={commentMedia[p.id]!.url} className="h-16 w-16 rounded-lg border border-border object-cover" muted />
                              )}
                              <button
                                onClick={() => setCommentMedia((d) => ({ ...d, [p.id]: null }))}
                                className="absolute -right-1.5 -top-1.5 rounded-full bg-foreground text-background p-0.5"
                                aria-label="Remove attachment"
                              >
                                <X className="h-3 w-3" />
                              </button>
                            </div>
                          )}
                          <div className="flex gap-2">
                            <input
                              value={commentDraft[p.id] ?? ""}
                              onChange={(e) => setCommentDraft((d) => ({ ...d, [p.id]: e.target.value }))}
                              onKeyDown={(e) => e.key === "Enter" && addComment(p)}
                              placeholder="Write a comment"
                              className="flex-1 rounded-full border border-border bg-background px-3 py-1.5 text-xs outline-none focus:ring-2 focus:ring-ring"
                            />
                            <MediaUploadButton
                              compact
                              multiple={false}
                              label="Attach a photo or video"
                              onUploaded={(items) => setCommentMedia((d) => ({ ...d, [p.id]: items[0] ?? null }))}
                            />
                            <button onClick={() => addComment(p)} className="rounded-full bg-foreground text-background px-3 py-1.5">
                              <Send className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ) : (
                        <Link to="/login" className="text-xs text-primary hover:underline">
                          Sign in to comment
                        </Link>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}

        {/* CHAT */}
        {tab === "chat" && (
          <div className="mt-6 rounded-2xl border border-border bg-card overflow-hidden">
            {!isMember ? (
              <p className="p-10 text-center text-sm text-muted-foreground">Join the group to see the chat.</p>
            ) : (
              <>
                <div className="max-h-[60vh] overflow-y-auto p-4 space-y-3">
                  {chat.length === 0 && <p className="text-xs text-muted-foreground text-center py-8">No messages yet. Say hello.</p>}
                  {chat.map((m) => (
                    <div key={m.id} className="flex gap-2.5">
                      <span className="h-7 w-7 rounded-full bg-secondary overflow-hidden shrink-0 flex items-center justify-center text-[10px]">
                        {names[m.user_id]?.avatar_url ? (
                          <img src={names[m.user_id]!.avatar_url!} alt="" className="h-full w-full object-cover" />
                        ) : (
                          (names[m.user_id]?.display_name ?? "U")[0]
                        )}
                      </span>
                      <div className="min-w-0">
                        <p className="text-[11px] text-muted-foreground">{names[m.user_id]?.display_name ?? "Member"}</p>
                        {m.body && <p className="text-sm text-foreground break-words">{m.body}</p>}
                        {m.media_url &&
                          (m.media_type === "video" || isVideoUrl(m.media_url) ? (
                            <video src={m.media_url} controls playsInline className="mt-1.5 max-w-xs rounded-xl border border-border bg-black" />
                          ) : (
                            <img src={m.media_url} alt="" loading="lazy" className="mt-1.5 max-w-xs rounded-xl border border-border object-cover" />
                          ))}
                        {!!(m.product_ids ?? []).length && (
                          <div className="mt-1.5 flex flex-wrap gap-2">
                            {(m.product_ids as string[]).map((id) => {
                              const pr = chatProductMap[id];
                              if (!pr) return null;
                              return (
                                <Link
                                  key={id}
                                  to={`/product/${pr.slug ?? pr.id}`}
                                  className="flex items-center gap-2 rounded-xl border border-border bg-background p-2 hover:shadow-md transition-shadow max-w-[240px]"
                                >
                                  <img src={pr.image} alt="" className="h-10 w-10 rounded-lg object-cover" />
                                  <span className="text-[11px] text-foreground line-clamp-2">{pr.title}</span>
                                </Link>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                  <div ref={chatEnd} />
                </div>
                <div className="border-t border-border p-3 space-y-2">
                  {(chatMedia || !!chatProducts.length) && (
                    <div className="flex flex-wrap items-center gap-2">
                      {chatMedia && (
                        <div className="relative">
                          {chatMedia.kind === "image" ? (
                            <img src={chatMedia.url} alt="" className="h-16 w-16 rounded-lg border border-border object-cover" />
                          ) : (
                            <video src={chatMedia.url} className="h-16 w-16 rounded-lg border border-border object-cover" muted />
                          )}
                          <button
                            onClick={() => setChatMedia(null)}
                            className="absolute -right-1.5 -top-1.5 rounded-full bg-foreground text-background p-0.5"
                            aria-label="Remove attachment"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      )}
                      {chatProducts.map((p) => (
                        <span key={p.id} className="inline-flex items-center gap-2 rounded-full bg-secondary px-3 py-1 text-[11px]">
                          {p.title.slice(0, 24)}
                          <button onClick={() => setChatProducts(chatProducts.filter((x) => x.id !== p.id))} aria-label="Remove product">
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}

                  {chatPickerOpen && (
                    <div>
                      <input
                        value={chatProductQuery}
                        onChange={(e) => setChatProductQuery(e.target.value)}
                        placeholder="Search a product to share"
                        className="w-full rounded-xl border border-border bg-background px-4 py-2 text-xs outline-none focus:ring-2 focus:ring-ring"
                      />
                      {!!(chatSearchResults ?? []).length && chatProductQuery.trim().length > 1 && (
                        <div className="mt-2 border border-border rounded-xl divide-y divide-border max-h-44 overflow-y-auto">
                          {(chatSearchResults ?? []).map((p) => (
                            <button
                              key={p.id}
                              onClick={() => {
                                if (!chatProducts.some((x) => x.id === p.id)) setChatProducts([...chatProducts, p]);
                                setChatProductQuery("");
                                setChatPickerOpen(false);
                              }}
                              className="w-full flex items-center gap-3 p-2 text-left hover:bg-secondary/60"
                            >
                              <img src={p.image} alt="" className="h-9 w-9 rounded-lg object-cover" />
                              <span className="text-xs text-foreground line-clamp-1">{p.title}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex gap-2">
                    <input
                      value={chatDraft}
                      onChange={(e) => setChatDraft(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && sendChat()}
                      placeholder="Message the group"
                      className="flex-1 rounded-full border border-border bg-background px-4 py-2 text-sm outline-none focus:ring-2 focus:ring-ring"
                    />
                    <MediaUploadButton compact multiple={false} label="Attach a photo or video" onUploaded={(items) => setChatMedia(items[0] ?? null)} />
                    <button
                      onClick={() => setChatPickerOpen((v) => !v)}
                      className="h-9 w-9 shrink-0 rounded-full border border-border text-muted-foreground hover:text-foreground flex items-center justify-center"
                      aria-label="Share a product"
                      title="Share a product"
                    >
                      <ShoppingBag className="h-3.5 w-3.5" />
                    </button>
                    <button onClick={sendChat} className="rounded-full bg-foreground text-background px-4 py-2">
                      <Send className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* MEMBERS */}
        {tab === "members" && (
          <div className="mt-6 space-y-6">
            {canManage && pending.length > 0 && (
              <div className="rounded-2xl border border-border bg-card p-4">
                <p className="text-sm font-medium text-foreground mb-3">Join requests</p>
                {pending.map((m: any) => (
                  <div key={m.id} className="flex items-center justify-between py-2">
                    <span className="text-sm text-foreground">{m.profile?.display_name ?? "Shopper"}</span>
                    <div className="flex gap-2">
                      <button onClick={() => setMemberStatus(m, "approved")} className="rounded-full bg-foreground text-background px-3 py-1.5 text-xs inline-flex items-center gap-1">
                        <Check className="h-3.5 w-3.5" /> Approve
                      </button>
                      <button onClick={() => removeMember(m)} className="rounded-full border border-border px-3 py-1.5 text-xs text-muted-foreground">
                        Decline
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
            <div className="rounded-2xl border border-border bg-card p-4">
              <p className="text-sm font-medium text-foreground mb-3">Members</p>
              {approved.map((m: any) => (
                <div key={m.id} className="flex items-center justify-between py-2">
                  <div className="flex items-center gap-2.5">
                    <span className="h-8 w-8 rounded-full bg-secondary overflow-hidden flex items-center justify-center text-xs">
                      {m.profile?.avatar_url ? <img src={m.profile.avatar_url} alt="" className="h-full w-full object-cover" /> : (m.profile?.display_name ?? "U")[0]}
                    </span>
                    <span className="text-sm text-foreground">{m.profile?.display_name ?? "Member"}</span>
                    {(m.role !== "member" || group.owner_id === m.user_id) && (
                      <span className="text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
                        {group.owner_id === m.user_id ? "owner" : m.role}
                      </span>
                    )}
                  </div>
                  {canManage && group.owner_id !== m.user_id && (
                    <button onClick={() => removeMember(m)} className="text-xs text-muted-foreground hover:text-destructive">
                      Remove
                    </button>
                  )}
                </div>
              ))}
              {approved.length === 0 && <p className="text-xs text-muted-foreground py-4">No members yet.</p>}
            </div>
          </div>
        )}

        {/* ABOUT */}
        {tab === "about" && (
          <div className="mt-6 rounded-2xl border border-border bg-card p-5">
            <p className="text-sm text-foreground whitespace-pre-wrap">{group.description || "No description yet."}</p>
            <p className="text-xs text-muted-foreground mt-4 inline-flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5" /> Created {new Date(group.created_at).toLocaleDateString()}
            </p>
          </div>
        )}
      </main>
      <Footer />
      <MobileBottomNav />
    </div>
  );
}
