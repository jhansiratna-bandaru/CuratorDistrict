import { PUBLIC_SITE_URL } from "@/lib/shareUrl";
import { useEffect, useMemo, useState } from "react";
import { Navigate, Link } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { useSubadminProfile, useSubadminProducts, rewriteAffiliateTag } from "@/hooks/useSubadmin";
import { useCategories } from "@/hooks/useData";
import { useToast } from "@/hooks/use-toast";
import { useQueryClient } from "@tanstack/react-query";
import { ShoppingBag, LogOut, Package, Settings, BarChart3, Plus, Loader2, Trash2, ExternalLink, Link2, Globe, Video, Download, Instagram, Upload, Sparkles, Wand2, Bot, Truck, Radio, Clapperboard } from "lucide-react";
import AiProductChatTab from "@/components/admin/AiProductChatTab";
import AiPostPublishButton from "@/components/admin/AiPostPublishButton";
import OrdersManager from "@/components/admin/OrdersManager";
import StoreDeliveryTab from "@/components/admin/StoreDeliveryTab";
import SocialAccountsTab from "@/components/subadmin/SocialAccountsTab";
import VideoAdsTab from "@/components/subadmin/VideoAdsTab";
import MerchandisingTab from "@/components/admin/MerchandisingTab";
import LiveShowsTab from "@/components/subadmin/LiveShowsTab";
import PodProductForm from "@/components/subadmin/PodProductForm";
import ShopPrintAccounts from "@/components/subadmin/ShopPrintAccounts";
import MetaIntegrationTab from "@/components/admin/MetaIntegrationTab";
import BookPrintSetup from "@/components/admin/BookPrintSetup";

type TabId = "products" | "add" | "ai" | "social" | "video-ads" | "import" | "orders" | "delivery" | "analytics" | "socials" | "live" | "merchandising" | "settings" | "print-accounts" | "instagram";

export default function SubadminPanel() {
  const { user, loading, signOut } = useAuth();
  const { data: profile, isLoading: profLoading, refetch: refetchProfile } = useSubadminProfile();
  const { data: categories } = useCategories();
  const { data: products, refetch: refetchProducts } = useSubadminProducts(user?.id);
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<TabId>("products");

  const [addBusy, setAddBusy] = useState(false);
  const [fetching, setFetching] = useState(false);
  const [aiBusy, setAiBusy] = useState<"title" | "description" | "enhance" | null>(null);
  const [salesTone, setSalesTone] = useState<"editorial" | "direct" | "friendly">("editorial");
  const [salesArticleBusy, setSalesArticleBusy] = useState(false);
  const [form, setForm] = useState({
    title: "", short_description: "", full_description: "", image_url: "", price: "", original_price: "",
    affiliate_url: "", category_id: "", slug: "",
  });

  const [settings, setSettings] = useState({ display_name: "", shop_slug: "", amazon_tag: "" });
  const [savingSettings, setSavingSettings] = useState(false);

  const [clicks, setClicks] = useState<any[]>([]);
  const [clicksLoading, setClicksLoading] = useState(false);

  // Social Posts state
  const [socialProductId, setSocialProductId] = useState("");
  const [socialFile, setSocialFile] = useState<File | null>(null);
  const [socialCaption, setSocialCaption] = useState("");
  const [socialInstaUrl, setSocialInstaUrl] = useState("");
  const [socialBusy, setSocialBusy] = useState(false);
  const [socialPosts, setSocialPosts] = useState<any[]>([]);
  const [socialLoading, setSocialLoading] = useState(false);

  // Auto-Import state
  const [importCategory, setImportCategory] = useState("all");
  const [importMarketplace, setImportMarketplace] = useState("amazon.com");
  const [importLimit, setImportLimit] = useState(10);
  const [importFetching, setImportFetching] = useState(false);
  const [importImporting, setImportImporting] = useState(false);
  const [importResults, setImportResults] = useState<any[]>([]);
  const [importSelected, setImportSelected] = useState<Record<number, boolean>>({});

  useEffect(() => {
    if (profile) setSettings({ display_name: profile.display_name, shop_slug: profile.shop_slug, amazon_tag: profile.amazon_tag ?? "" });
  }, [profile]);

  useEffect(() => {
    if (tab !== "analytics" || !user) return;
    const ownedIds = (products ?? []).map((p: any) => p.id);
    setClicksLoading(true);
    if (!ownedIds.length) { setClicks([]); setClicksLoading(false); return; }
    supabase.from("affiliate_clicks")
      .select("*, platform_listings(price, platforms(name), products(title))")
      .in("product_id", ownedIds)
      .order("clicked_at", { ascending: false }).limit(500)
      .then(({ data }) => { setClicks(data ?? []); setClicksLoading(false); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, user, products]);


  // Load social posts for current sub-admin's products
  const loadSocialPosts = async () => {
    if (!user) return;
    setSocialLoading(true);
    const ownedIds = (products ?? []).map((p: any) => p.id);
    if (!ownedIds.length) { setSocialPosts([]); setSocialLoading(false); return; }
    const { data } = await supabase
      .from("product_ad_videos")
      .select("*, products(title)")
      .in("product_id", ownedIds)
      .order("created_at", { ascending: false });
    setSocialPosts(data ?? []);
    setSocialLoading(false);
  };
  useEffect(() => {
    if (tab === "social") loadSocialPosts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, products]);

  const allowedTabs = useMemo<TabId[]>(() => {
    const allowed = profile?.allowed_pages?.length
      ? profile.allowed_pages
      : ["products", "add", "ai", "social", "video-ads", "import", "analytics", "socials", "live", "merchandising", "settings"];
    const order: TabId[] = ["products", "add", "ai", "social", "video-ads", "import", "instagram", "print-accounts", "orders", "delivery", "analytics", "socials", "live", "merchandising", "settings"];
    const isOwn = (profile as any)?.store_type === "own";
    return order.filter((t) => {
      if (t === "products" || t === "settings") return true;
      if (t === "print-accounts" || t === "instagram") return true;
      if ((t === "orders" || t === "delivery") && !isOwn) return false;
      return allowed.includes(t);
    });
  }, [profile]);

  useEffect(() => {
    if (allowedTabs.length && !allowedTabs.includes(tab)) setTab(allowedTabs[0]);
  }, [allowedTabs, tab]);




  if (loading || profLoading) return <div className="min-h-screen flex items-center justify-center bg-background"><div className="animate-pulse text-muted-foreground">Loading…</div></div>;
  if (!user) return <Navigate to="/admin/login" />;
  if (!profile) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center bg-card rounded-2xl border border-border p-8 max-w-sm">
          <p className="text-xl font-bold text-foreground mb-2">Not a Sub-Admin</p>
          <p className="text-sm text-muted-foreground mb-4">Your account isn't linked to a sub-shop. Contact the main admin.</p>
          <button onClick={signOut} className="text-primary hover:underline text-sm font-medium">Sign Out</button>
        </div>
      </div>
    );
  }
  if (!profile.is_active) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center bg-card rounded-2xl border border-border p-8 max-w-sm">
          <p className="text-xl font-bold text-foreground mb-2">Account Disabled</p>
          <p className="text-sm text-muted-foreground mb-4">Your sub-shop has been disabled. Contact the main admin.</p>
          <button onClick={signOut} className="text-primary hover:underline text-sm font-medium">Sign Out</button>
        </div>
      </div>
    );
  }

  const handleFetchDetails = async () => {
    if (!form.affiliate_url) return;
    setFetching(true);
    try {
      const { data, error } = await supabase.functions.invoke("fetch-product-details", { body: { url: form.affiliate_url } });
      if (error) throw error;
      const d: any = data || {};
      setForm((f) => ({
        ...f,
        title: d.title || f.title,
        short_description: d.short_description || d.description?.slice(0, 200) || f.short_description,
        image_url: d.image_url || f.image_url,
        price: d.price?.toString?.() || f.price,
        original_price: d.original_price?.toString?.() || f.original_price,
        category_id: d.category_id || f.category_id,
      }));
      toast({ title: "Fetched product details" });
    } catch (e: any) {
      toast({ title: "Fetch failed", description: e.message, variant: "destructive" });
    }
    setFetching(false);
  };

  const handleAiRewrite = async (mode: "title" | "description") => {
    if (!form.title && !form.short_description) { toast({ title: "Add or fetch product details first", variant: "destructive" }); return; }
    setAiBusy(mode);
    try {
      const { data, error } = await supabase.functions.invoke("ai-rewrite-product", {
        body: { mode, title: form.title, description: form.short_description },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      const result = (data?.result || "").trim();
       if (!result) throw new Error("No rewrite returned");
      setForm((f) => ({ ...f, ...(mode === "title" ? { title: result } : { short_description: result }) }));
      toast({ title: `✨ ${mode === "title" ? "Title" : "Description"} rewritten` });
    } catch (e: any) {
      toast({ title: "Rewrite failed", description: e.message, variant: "destructive" });
    }
    setAiBusy(null);
  };

  const handleSalesArticle = async () => {
    if (!form.title.trim()) {
      toast({ title: "Add a title first", variant: "destructive" });
      return;
    }
    const tones = {
      editorial: "premium editorial, persuasive, sophisticated, and factual",
      direct: "direct, benefit-led, persuasive, and factual",
      friendly: "a warm, trustworthy curator recommendation that remains factual",
    };
    setSalesArticleBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke("ai-rewrite-product", {
        body: {
          mode: "description",
          title: form.title,
          description: form.full_description || form.short_description,
          tone: tones[salesTone],
          instruction: "Write 80 to 110 words for a highlighted ecommerce product card. Use only supplied product facts, focus on shopper benefits, avoid unsupported claims, and return one polished paragraph.",
        },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      const result = (data?.result || "").trim();
       if (!result) throw new Error("No article returned");
      setForm((previous) => ({ ...previous, full_description: result }));
      toast({ title: "Sales article ready", description: "Review or edit it before saving." });
    } catch (error: any) {
      toast({ title: "Article failed", description: error.message, variant: "destructive" });
    } finally {
      setSalesArticleBusy(false);
    }
  };

  const handleEnhanceImage = async () => {
    if (!form.image_url) { toast({ title: "Need an image first", variant: "destructive" }); return; }
    setAiBusy("enhance");
    try {
      const prompt = `Premium e-commerce hero shot of: ${form.title || "this product"}. Clean white studio background with soft natural shadow, vibrant true-to-life colors, sharp focus, centered composition, professional product photography, no text overlays.`;
      const { data, error } = await supabase.functions.invoke("ai-enhance-image", {
        body: { image_url: form.image_url, prompt },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      if (data?.url) {
        setForm((f) => ({ ...f, image_url: data.url }));
        toast({ title: "✨ Image enhanced" });
      } else {
        throw new Error("No image returned");
      }
    } catch (e: any) {
      toast({ title: "Enhance failed", description: e.message, variant: "destructive" });
    }
    setAiBusy(null);
  };

  const handleAddProduct = async () => {
    if (!form.title || !form.affiliate_url || !form.price) {
      toast({ title: "Title, URL and price required", variant: "destructive" });
      return;
    }
    setAddBusy(true);
    try {
      // Rewrite affiliate URL with sub-admin's tag
      const finalUrl = rewriteAffiliateTag(form.affiliate_url, profile.amazon_tag);

      const slug = form.slug ? form.slug.toLowerCase().replace(/[^a-z0-9-]/g, "-") : null;

      const { data: prod, error: pErr } = await supabase.from("products").insert({
        title: form.title,
        short_description: form.short_description,
        full_description: form.full_description || null,
        image_url: form.image_url,
        category_id: form.category_id || null,
        slug,
        owner_id: user.id,
        store_type: (profile as any)?.store_type === "own" ? "own" : "affiliate",
      } as any).select().single();
      if (pErr) throw pErr;

      // Ensure Amazon platform exists
      let { data: plat } = await supabase.from("platforms").select("id").eq("name", "Amazon").maybeSingle();
      if (!plat) {
        const { data: created } = await supabase.from("platforms").insert({ name: "Amazon", website_url: "https://amazon.com" }).select().single();
        plat = created;
      }

      const { error: lErr } = await supabase.from("platform_listings").insert({
        product_id: prod.id,
        platform_id: plat!.id,
        price: Number(form.price),
        original_price: form.original_price ? Number(form.original_price) : null,
        affiliate_url: finalUrl,
      });
      if (lErr) throw lErr;

      toast({ title: "Product added to your shop" });
      setForm({ title: "", short_description: "", full_description: "", image_url: "", price: "", original_price: "", affiliate_url: "", category_id: "", slug: "" });
      queryClient.invalidateQueries({ queryKey: ["subadmin-products", user.id] });
      queryClient.invalidateQueries({ queryKey: ["products"] });
      setTab("products");
    } catch (e: any) {
      toast({ title: "Failed", description: e.message, variant: "destructive" });
    }
    setAddBusy(false);
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this product?")) return;
    await supabase.from("platform_listings").delete().eq("product_id", id);
    const { error } = await supabase.from("products").delete().eq("id", id);
    if (error) { toast({ title: "Failed", description: error.message, variant: "destructive" }); return; }
    refetchProducts();
    queryClient.invalidateQueries({ queryKey: ["products"] });
  };

  const handleSaveSettings = async () => {
    setSavingSettings(true);
    const { error } = await supabase.functions.invoke("manage-subadmin", {
      body: {
        action: "update", user_id: user.id,
        display_name: settings.display_name,
        shop_slug: settings.shop_slug,
        amazon_tag: settings.amazon_tag,
      },
    });
    setSavingSettings(false);
    if (error) { toast({ title: "Failed", description: error.message, variant: "destructive" }); return; }
    toast({ title: "Settings saved" });
    refetchProfile();
  };

  const handleSocialUpload = async () => {
    if (!socialProductId || !socialFile) {
      toast({ title: "Pick a product and a video file", variant: "destructive" });
      return;
    }
    setSocialBusy(true);
    try {
      const ext = socialFile.name.split(".").pop() || "mp4";
      const path = `subadmin/${user.id}/${socialProductId}/${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage.from("ad-videos").upload(path, socialFile, { cacheControl: "3600", upsert: false });
      if (upErr) throw upErr;
      const { data: pub } = supabase.storage.from("ad-videos").getPublicUrl(path);
      const { error: insErr } = await supabase.from("product_ad_videos").insert({
        product_id: socialProductId,
        video_url: pub.publicUrl,
        prompt: socialCaption || null,
        response_url: socialInstaUrl || null,
        status: "ready",
        model: "manual_upload",
      });
      if (insErr) throw insErr;
      toast({ title: "Social post uploaded" });
      setSocialFile(null); setSocialCaption(""); setSocialInstaUrl("");
      loadSocialPosts();
    } catch (e: any) {
      toast({ title: "Upload failed", description: e.message, variant: "destructive" });
    }
    setSocialBusy(false);
  };

  const handleDeleteSocial = async (id: string) => {
    if (!confirm("Delete this post?")) return;
    const { error } = await supabase.from("product_ad_videos").delete().eq("id", id);
    if (error) { toast({ title: "Failed", description: error.message, variant: "destructive" }); return; }
    loadSocialPosts();
  };

  const handleFetchImport = async () => {
    setImportFetching(true);
    try {
      const { data, error } = await supabase.functions.invoke("amazon-global-fetch", {
        body: { action: "fetch_deals", category: importCategory, marketplace: importMarketplace, limit: importLimit },
      });
      if (error) throw error;
      const list = (data as any)?.products ?? [];
      setImportResults(list);
      const sel: Record<number, boolean> = {};
      list.forEach((_: any, i: number) => { sel[i] = true; });
      setImportSelected(sel);
      toast({ title: `Fetched ${list.length} deals` });
    } catch (e: any) {
      toast({ title: "Fetch failed", description: e.message, variant: "destructive" });
    }
    setImportFetching(false);
  };

  const handleConfirmImport = async () => {
    const picked = importResults.filter((_, i) => importSelected[i]);
    if (!picked.length) { toast({ title: "Nothing selected", variant: "destructive" }); return; }
    if (!profile.amazon_tag) { toast({ title: "Add your Amazon tag in Settings first", variant: "destructive" }); return; }
    setImportImporting(true);
    try {
      const { data, error } = await supabase.functions.invoke("amazon-global-fetch", {
        body: { action: "import", products: picked },
      });
      if (error) throw error;
      const r: any = data;
      toast({ title: `Imported ${r.imported}`, description: r.failed ? `${r.failed} failed` : undefined });
      setImportResults([]); setImportSelected({});
      queryClient.invalidateQueries({ queryKey: ["subadmin-products", user.id] });
      queryClient.invalidateQueries({ queryKey: ["products"] });
    } catch (e: any) {
      toast({ title: "Import failed", description: e.message, variant: "destructive" });
    }
    setImportImporting(false);
  };

  const myClicks = clicks.filter((c) => {
    const ownerOk = (c.platform_listings?.products?.title);
    return !!ownerOk; // RLS already filters server-side
  });

  const tabsMeta: Record<TabId, { label: string; icon: any }> = {
    products: { label: "My Products", icon: Package },
    add: { label: "Add Product", icon: Plus },
    ai: { label: "Product Assistant", icon: Bot },
    social: { label: "Social Posts", icon: Video },
    "video-ads": { label: "Make video ads", icon: Clapperboard },
    import: { label: "Auto-Import", icon: Download },
    "print-accounts": { label: "Print accounts", icon: Package },
    instagram: { label: "Instagram", icon: Package },
    orders: { label: "Orders", icon: ShoppingBag },
    delivery: { label: "Delivery", icon: Truck },
    analytics: { label: "Analytics", icon: BarChart3 },
    socials: { label: "Social Accounts", icon: Link2 },
    live: { label: "Live Shows", icon: Radio },
    merchandising: { label: "Merchandising", icon: Sparkles },
    settings: { label: "Settings", icon: Settings },
  };

  return (
    <div className="subadmin-interface min-h-screen bg-background">
      <header className="bg-card border-b border-border px-4 py-3.5 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl gradient-hero flex items-center justify-center">
            <ShoppingBag className="h-4 w-4 text-primary-foreground" />
          </div>
          <div className="min-w-0">
            <div className="truncate font-bold text-foreground text-sm">{profile.display_name}</div>
            <Link to={`/shop/${profile.shop_slug}`} className="text-[10px] text-muted-foreground hover:text-primary flex items-center gap-1">
              <Globe className="h-3 w-3" /> /shop/{profile.shop_slug}
            </Link>
            <button type="button" onClick={() => { navigator.clipboard?.writeText(`${PUBLIC_SITE_URL}/c/${profile.shop_slug}`).then(() => toast({ title: "Bio link copied", description: "Paste it into your Instagram or TikTok bio." }), () => toast({ title: "Copy this link", description: `${PUBLIC_SITE_URL}/c/${profile.shop_slug}` })); }} className="text-[10px] text-primary hover:underline">
              Copy link-in-bio page
            </button>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1 sm:gap-3">
          <span className="text-xs text-muted-foreground hidden sm:inline">{user.email}</span>
          <Link
            to={`/shop/${profile.shop_slug}/edit`}
            className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg bg-primary text-primary-foreground hover:opacity-90 transition"
          >
            <Sparkles className="h-3.5 w-3.5" /> Edit Shop
          </Link>
          <button onClick={signOut} className="text-muted-foreground hover:text-foreground p-2 rounded-lg hover:bg-secondary"><LogOut className="h-4 w-4" /></button>
        </div>

      </header>

      <div className="flex">
        <nav className="left-nav w-56 shrink-0 bg-card border-r border-border min-h-[calc(100vh-57px)] p-4 space-y-1 hidden md:block">
          {allowedTabs.map((t) => {
            const Icon = tabsMeta[t].icon;
            return (
              <button key={t} onClick={() => setTab(t)} className={`left-nav-item w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-[10px] transition-colors ${tab === t ? "left-nav-item--active bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground hover:bg-secondary"}`}>
                <Icon className="h-4 w-4" /> {tabsMeta[t].label}
              </button>
            );
          })}
        </nav>

        <div className="shop-mobile-nav md:hidden fixed bottom-0 left-0 right-0 bg-card border-t border-border flex overflow-x-auto z-40">
          {allowedTabs.map((t) => {
            const Icon = tabsMeta[t].icon;
            return (
              <button key={t} onClick={() => setTab(t)} className={`min-w-[80px] shrink-0 flex flex-col items-center gap-1 py-2.5 text-[10px] font-medium ${tab === t ? "text-primary" : "text-muted-foreground"}`}>
                <Icon className="h-4 w-4" /> {tabsMeta[t].label}
              </button>
            );
          })}
        </div>

        <main className="min-w-0 flex-1 p-4 md:p-6 pb-24 md:pb-6 space-y-6">
          {tab === "products" && (
            <div>
              <h2 className="text-xl font-bold text-foreground mb-4">My Products ({products?.length ?? 0})</h2>
              {!products?.length ? (
                <div className="bg-card border border-border rounded-2xl p-8 text-center text-sm text-muted-foreground">
                  No products yet. Click <b>Add Product</b> to get started.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {products.map((p: any) => {
                    const listing = p.platform_listings?.[0];
                    return (
                      <div key={p.id} className="flex gap-3 rounded-lg border border-[#E5E5E5] bg-white p-3">
                        <img src={p.image_url} alt={p.title} className="h-20 w-20 rounded-lg border border-[#E5E5E5] bg-[#F7F7F5] object-cover" />
                        <div className="flex-1 min-w-0">
                          <div className="font-medium text-sm text-foreground truncate">{p.title}</div>
                          <div className="text-xs text-muted-foreground mt-0.5">${listing?.price ?? "—"}</div>
                          {p.printify_variants?.length > 0 && <details className="mt-1 text-xs text-muted-foreground"><summary className="cursor-pointer">{p.printify_variants.length} variants</summary><ul className="mt-1 space-y-1">{p.printify_variants.map((v: any) => <li key={v.id}>{v.pod_variant_title || v.title} · ${v.platform_listings?.[0]?.price ?? '—'}</li>)}</ul></details>}
                          <p className="text-[10px] text-primary font-medium mt-1">Commission as per your affiliate store</p>
                          <div className="mt-2">
                            <AiPostPublishButton productId={p.id} variant="full" />
                          </div>
                          <div className="flex gap-2 mt-2">
                            {listing?.affiliate_url && (
                              <a href={listing.affiliate_url} target="_blank" rel="noreferrer" className="text-xs text-primary flex items-center gap-1"><ExternalLink className="h-3 w-3" /> Link</a>
                            )}
                            <button onClick={() => handleDelete(p.id)} className="text-xs text-destructive flex items-center gap-1 ml-auto"><Trash2 className="h-3 w-3" /></button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {tab === "merchandising" && <MerchandisingTab products={products ?? []} userId={user.id} />}

          {tab === "add" && (
            <div className="max-w-2xl space-y-4">
              <h2 className="text-xl font-bold text-foreground">Add Product</h2>
              {(profile as any)?.store_type === "own" && <BookPrintSetup ownerId={user.id} />}
              {(profile as any)?.is_customizable && (
                <PodProductForm ownerId={user.id} categories={categories as any} onDone={() => setTab("products")} />
              )}
              <div className="bg-card border border-border rounded-2xl p-5 space-y-3">
                <div>
                  <label className="text-xs font-medium text-muted-foreground mb-1 block">Amazon Affiliate URL *</label>
                  <div className="flex gap-2">
                    <input value={form.affiliate_url} onChange={(e) => setForm({ ...form, affiliate_url: e.target.value })} placeholder="https://amazon.com/..." className="flex-1 px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground" />
                    <button onClick={handleFetchDetails} disabled={fetching || !form.affiliate_url} className="bg-secondary text-foreground px-3 py-2 rounded-xl text-sm font-semibold flex items-center gap-2 disabled:opacity-50">
                      {fetching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Link2 className="h-4 w-4" />} Auto-fill
                    </button>
                  </div>
                  {profile.amazon_tag && <p className="text-[10px] text-muted-foreground mt-1">Your tag <b>{profile.amazon_tag}</b> will be auto-applied to the URL.</p>}
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-medium text-muted-foreground">Title *</label>
                    <button onClick={() => handleAiRewrite("title")} disabled={aiBusy === "title" || !form.title} className="text-[10px] text-primary font-semibold inline-flex items-center gap-1 disabled:opacity-40">
                      {aiBusy === "title" ? <Loader2 className="h-3 w-3 animate-spin" /> : <Wand2 className="h-3 w-3" />} Rewrite
                    </button>
                  </div>
                  <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground" />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-medium text-muted-foreground">Short Description</label>
                    <button onClick={() => handleAiRewrite("description")} disabled={aiBusy === "description" || (!form.title && !form.short_description)} className="text-[10px] text-primary font-semibold inline-flex items-center gap-1 disabled:opacity-40">
                      {aiBusy === "description" ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />} Create
                    </button>
                  </div>
                  <textarea value={form.short_description} onChange={(e) => setForm({ ...form, short_description: e.target.value })} rows={3} className="w-full px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground" />
                </div>
                <div>
                  <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs font-medium text-muted-foreground">Highlighted Sales Article</label>
                    <div className="flex items-center gap-2">
                      <select value={salesTone} onChange={(event) => setSalesTone(event.target.value as typeof salesTone)} className="rounded-lg border border-border bg-secondary px-2 py-1 text-[11px] text-foreground">
                        <option value="editorial">Premium editorial</option>
                        <option value="direct">Direct benefits</option>
                        <option value="friendly">Curator friendly</option>
                      </select>
                      <button type="button" onClick={handleSalesArticle} disabled={salesArticleBusy || !form.title.trim()} className="inline-flex items-center gap-1 rounded-lg bg-primary px-2.5 py-1 text-[11px] font-semibold text-primary-foreground disabled:opacity-50">
                        {salesArticleBusy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />}
                        {form.full_description ? "Rewrite" : "Generate"}
                      </button>
                    </div>
                  </div>
                  <textarea value={form.full_description} onChange={(event) => setForm({ ...form, full_description: event.target.value })} rows={5} className="w-full px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground" />
                  <p className="mt-1 text-[10px] text-muted-foreground">The service writes 80–110 words. Edit freely before saving.</p>
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-medium text-muted-foreground">Image URL</label>
                    <button onClick={handleEnhanceImage} disabled={aiBusy === "enhance" || !form.image_url} className="text-[10px] text-primary font-semibold inline-flex items-center gap-1 disabled:opacity-40">
                      {aiBusy === "enhance" ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />} Enhance
                    </button>
                  </div>
                  <input value={form.image_url} onChange={(e) => setForm({ ...form, image_url: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground" />
                  {form.image_url && <img src={form.image_url} alt="preview" className="mt-2 h-32 rounded-lg object-cover" />}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-medium text-muted-foreground mb-1 block">Price *</label>
                    <input type="number" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground" />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-muted-foreground mb-1 block">Original Price</label>
                    <input type="number" value={form.original_price} onChange={(e) => setForm({ ...form, original_price: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground" />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-medium text-muted-foreground mb-1 block">Category</label>
                    <select value={form.category_id} onChange={(e) => setForm({ ...form, category_id: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground">
                      <option value="">—</option>
                      {categories?.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-medium text-muted-foreground mb-1 block">URL Slug (optional)</label>
                    <input value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })} placeholder="my-product" className="w-full px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground" />
                  </div>
                </div>
                <button onClick={handleAddProduct} disabled={addBusy} className="bg-primary text-primary-foreground px-4 py-2.5 rounded-xl text-sm font-semibold flex items-center gap-2 disabled:opacity-50">
                  {addBusy && <Loader2 className="h-4 w-4 animate-spin" />} Add Product
                </button>
              </div>
            </div>
          )}

          {tab === "ai" && (
            <AiProductChatTab ownerId={user.id} tagOverride={profile.amazon_tag ?? null} />
          )}

          {tab === "social" && (
            <div className="max-w-3xl space-y-4">
              <h2 className="text-xl font-bold text-foreground">Social Posts</h2>
              <div className="bg-card border border-border rounded-2xl p-5 space-y-3">
                <div className="text-sm font-semibold text-foreground flex items-center gap-2"><Upload className="h-4 w-4" /> Upload Video / Reel</div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground mb-1 block">Product *</label>
                  <select value={socialProductId} onChange={(e) => setSocialProductId(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground">
                    <option value="">— Select your product —</option>
                    {products?.map((p: any) => <option key={p.id} value={p.id}>{p.title}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground mb-1 block">Video File *</label>
                  <input type="file" accept="video/*" onChange={(e) => setSocialFile(e.target.files?.[0] ?? null)} className="w-full text-xs text-foreground" />
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground mb-1 block">Caption</label>
                  <textarea value={socialCaption} onChange={(e) => setSocialCaption(e.target.value)} rows={2} className="w-full px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground" />
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground mb-1 block flex items-center gap-1"><Instagram className="h-3 w-3" /> Instagram / Social Link</label>
                  <input value={socialInstaUrl} onChange={(e) => setSocialInstaUrl(e.target.value)} placeholder="https://instagram.com/reel/..." className="w-full px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground" />
                </div>
                <button onClick={handleSocialUpload} disabled={socialBusy} className="bg-primary text-primary-foreground px-4 py-2.5 rounded-xl text-sm font-semibold flex items-center gap-2 disabled:opacity-50">
                  {socialBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />} Upload Post
                </button>
              </div>

              <div>
                <h3 className="text-sm font-bold text-foreground mb-3">My Posts ({socialPosts.length})</h3>
                {socialLoading ? <div className="text-sm text-muted-foreground">Loading…</div> : !socialPosts.length ? (
                  <div className="bg-card border border-border rounded-2xl p-6 text-center text-sm text-muted-foreground">No posts yet.</div>
                ) : (
                  <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                    {socialPosts.map((v: any) => (
                      <div key={v.id} className="bg-card border border-border rounded-2xl p-2 space-y-1.5">
                        <video src={v.video_url} controls className="w-full aspect-[9/16] rounded-xl bg-secondary object-cover" />
                        <div className="text-xs font-medium text-foreground truncate px-1">{v.products?.title}</div>
                        {v.prompt && <div className="text-[10px] text-muted-foreground line-clamp-2 px-1">{v.prompt}</div>}
                        <div className="flex items-center justify-between px-1">
                          {v.response_url ? (
                            <a href={v.response_url} target="_blank" rel="noreferrer" className="text-[10px] text-primary flex items-center gap-1"><Instagram className="h-3 w-3" /> Link</a>
                          ) : <span />}
                          <button onClick={() => handleDeleteSocial(v.id)} className="text-destructive"><Trash2 className="h-3 w-3" /></button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === "video-ads" && <VideoAdsTab userId={user.id} products={products ?? []} />}

          {tab === "import" && (
            <div className="max-w-3xl space-y-4">
              <h2 className="text-xl font-bold text-foreground">Auto-Import from Amazon Associates</h2>
              {!profile.amazon_tag && (
                <div className="bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 rounded-xl px-4 py-3 text-xs">
                  Add your Amazon Associates tag in <button className="underline font-semibold" onClick={() => setTab("settings")}>Settings</button> before importing — all affiliate URLs will be rewritten with your tag.
                </div>
              )}
              <div className="bg-card border border-border rounded-2xl p-5 space-y-3">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="text-xs font-medium text-muted-foreground mb-1 block">Category</label>
                    <select value={importCategory} onChange={(e) => setImportCategory(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground">
                      {["all","electronics","fashion","home","beauty","toys","sports","grocery","books","mobile","computers","appliances"].map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-medium text-muted-foreground mb-1 block">Marketplace</label>
                    <select value={importMarketplace} onChange={(e) => setImportMarketplace(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground">
                      {["amazon.com","amazon.in","amazon.co.uk","amazon.ca","amazon.de","amazon.fr","amazon.it","amazon.es","amazon.com.au"].map((m) => <option key={m} value={m}>{m}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-medium text-muted-foreground mb-1 block">Limit</label>
                    <input type="number" min={1} max={20} value={importLimit} onChange={(e) => setImportLimit(Number(e.target.value))} className="w-full px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground" />
                  </div>
                </div>
                <button onClick={handleFetchImport} disabled={importFetching} className="bg-secondary text-foreground px-4 py-2 rounded-xl text-sm font-semibold flex items-center gap-2 disabled:opacity-50">
                  {importFetching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Fetch Deals
                </button>
              </div>

              {!!importResults.length && (
                <div className="bg-card border border-border rounded-2xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="text-sm font-semibold text-foreground">Preview ({importResults.filter((_, i) => importSelected[i]).length}/{importResults.length} selected)</div>
                    <button onClick={handleConfirmImport} disabled={importImporting} className="bg-primary text-primary-foreground px-4 py-2 rounded-xl text-sm font-semibold flex items-center gap-2 disabled:opacity-50">
                      {importImporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} Import to My Shop
                    </button>
                  </div>
                  <div className="space-y-2 max-h-[60vh] overflow-y-auto">
                    {importResults.map((p, i) => (
                      <label key={i} className="flex gap-3 p-2 rounded-xl border border-border cursor-pointer hover:bg-secondary/40">
                        <input type="checkbox" checked={!!importSelected[i]} onChange={(e) => setImportSelected({ ...importSelected, [i]: e.target.checked })} className="mt-1" />
                        {p.image && <img src={p.image} alt="" className="w-14 h-14 rounded-lg object-cover bg-secondary" />}
                        <div className="flex-1 min-w-0">
                          <div className="text-xs font-medium text-foreground line-clamp-2">{p.title}</div>
                          <div className="text-[10px] text-muted-foreground mt-0.5">{p.currencySymbol}{p.price ?? "—"} {p.originalPrice && <span className="line-through ml-1">{p.currencySymbol}{p.originalPrice}</span>} {p.discount && <span className="text-primary ml-1">{p.discount}% off</span>}</div>
                        </div>
                      </label>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === "socials" && <SocialAccountsTab />}
          {tab === "print-accounts" && <ShopPrintAccounts ownerId={user.id} />}
          {tab === "instagram" && <MetaIntegrationTab shopMode />}
          {tab === "live" && <LiveShowsTab ownerId={user.id} />}
          {tab === "orders" && <OrdersManager ownerId={user.id} />}
          {tab === "delivery" && <StoreDeliveryTab ownerId={user.id} />}

          {tab === "analytics" && (
            <div>
              <h2 className="text-xl font-bold text-foreground mb-4">My Analytics</h2>
              <div className="bg-card border border-border rounded-2xl p-5">
                <div className="text-sm text-muted-foreground mb-3">Total clicks on your products: <b className="text-foreground">{myClicks.length}</b></div>
                {clicksLoading ? <div className="text-sm text-muted-foreground">Loading…</div> : (
                  <div className="space-y-2 max-h-[60vh] overflow-y-auto">
                    {myClicks.slice(0, 100).map((c: any) => (
                      <div key={c.id} className="flex justify-between text-xs border-b border-border pb-2">
                        <span className="text-foreground truncate flex-1 mr-3">{c.platform_listings?.products?.title ?? "—"}</span>
                        <span className="text-muted-foreground">{new Date(c.clicked_at).toLocaleString()}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === "settings" && (
            <div className="max-w-xl space-y-4">
              <h2 className="text-xl font-bold text-foreground">Shop Settings</h2>
              <div className="bg-card border border-border rounded-2xl p-5 space-y-3">
                <div>
                  <label className="text-xs font-medium text-muted-foreground mb-1 block">Display Name</label>
                  <input value={settings.display_name} onChange={(e) => setSettings({ ...settings, display_name: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground" />
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground mb-1 block">Shop Slug</label>
                  <input value={settings.shop_slug} onChange={(e) => setSettings({ ...settings, shop_slug: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground" />
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground mb-1 block">Amazon Associates Tag</label>
                  <input value={settings.amazon_tag} onChange={(e) => setSettings({ ...settings, amazon_tag: e.target.value })} placeholder="yourtag-20" className="w-full px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground" />
                  <p className="text-[10px] text-muted-foreground mt-1">Applied automatically to every product you add.</p>
                </div>
                <button onClick={handleSaveSettings} disabled={savingSettings} className="bg-primary text-primary-foreground px-4 py-2 rounded-xl text-sm font-semibold flex items-center gap-2 disabled:opacity-50">
                  {savingSettings && <Loader2 className="h-4 w-4 animate-spin" />} Save Settings
                </button>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
