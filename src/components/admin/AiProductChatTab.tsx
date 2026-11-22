import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { fetchMainShopSlug } from "@/hooks/useManagedShops";
import { useToast } from "@/hooks/use-toast";
import { useQueryClient } from "@tanstack/react-query";
import { rewriteAffiliateTag } from "@/hooks/useSubadmin";
import { useShopCollections, linkProductToCollection } from "@/components/CollectionSelect";
import { DEFAULT_ENHANCE_STYLE } from "@/lib/enhanceStyles";
import { useEnhanceStyles } from "@/hooks/useEnhanceStyles";
import { Bot, Send, Loader2, CheckCircle2, XCircle, Wand2, ImageIcon, Sparkles } from "lucide-react";


type Step = { label: string; state: "pending" | "running" | "done" | "error"; note?: string };

type ResultCard = {
  url: string;
  title?: string;
  description?: string;
  slug?: string;
  image?: string;
  price?: number | null;
  originalPrice?: number | null;
  steps: Step[];
  productId?: string;
  error?: string;
};

type Msg =
  | { role: "user"; text: string }
  | { role: "assistant"; text: string }
  | { role: "results"; cards: ResultCard[] };

const slugify = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);

const extractUrls = (text: string): string[] => {
  const found = text.match(/https?:\/\/[^\s,"'<>]+/gi) || [];
  return Array.from(new Set(found.map((u) => u.replace(/[.,)]+$/, ""))));
};

const AiProductChatTab = ({
  ownerId,
  tagOverride,
}: {
  /** Shop owner the imported products belong to. Omit in admin mode to auto-resolve the main shop. */
  ownerId?: string | null;
  /** Affiliate tag to stamp on links. Omit to use the global admin tag. */
  tagOverride?: string | null;
} = {}) => {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [messages, setMessages] = useState<Msg[]>([
    {
      role: "assistant",
      text:
        "Paste one Amazon product link — or a whole list of them — and I'll do the rest: fetch the details, rewrite the title & description, build a clean slug, pick the best photo, enhance it, and publish the product.",
    },
  ]);
  const [input, setInput] = useState("");
  const { styles: enhanceStyles, promptFor } = useEnhanceStyles();
  const [busy, setBusy] = useState(false);
  const [aiRewrite, setAiRewrite] = useState(true);
  const [enhanceImage, setEnhanceImage] = useState(true);
  const [enhanceStyle, setEnhanceStyle] = useState<string>(DEFAULT_ENHANCE_STYLE);
  const [collectionId, setCollectionId] = useState<string>("");

  const [associateTag, setAssociateTag] = useState<string | null>(tagOverride ?? null);
  const [shopOwnerId, setShopOwnerId] = useState<string | null>(ownerId ?? null);
  const [shopName, setShopName] = useState<string | null>(null);
  const [categories, setCategories] = useState<{ id: string; name: string }[]>([]);
  const { data: shopCollections } = useShopCollections(shopOwnerId);

  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    (async () => {
      if (tagOverride === undefined) {
        const { data: setting } = await supabase
          .from("admin_settings").select("value").eq("key", "amazon_associate_tag").maybeSingle();
        setAssociateTag((setting?.value as string) || null);
      } else {
        setAssociateTag(tagOverride);
      }
      const { data: cats } = await supabase.from("categories").select("id, name");
      setCategories((cats as any) || []);

      if (ownerId) {
        setShopOwnerId(ownerId);
        const { data: own } = await supabase
          .from("subadmin_profiles").select("display_name").eq("user_id", ownerId).maybeSingle();
        setShopName((own?.display_name as string) || null);
        return;
      }

      // Admin mode — publish into the admin's own shop, falling back to the main shop chosen in Managed Shops.
      const { data: auth } = await supabase.auth.getUser();
      const uid = auth.user?.id;
      let resolved: any = null;
      if (uid) {
        const { data } = await supabase
          .from("subadmin_profiles").select("user_id, display_name").eq("user_id", uid).maybeSingle();
        resolved = data;
      }
      if (!resolved) {
        const mainSlug = await fetchMainShopSlug();
        if (mainSlug) {
          const { data } = await supabase
            .from("subadmin_profiles")
            .select("user_id, display_name")
            .eq("shop_slug", mainSlug)
            .maybeSingle();
          resolved = data;
        }
      }
      if (resolved) {
        setShopOwnerId(resolved.user_id as string);
        setShopName(resolved.display_name as string);
      }
    })();
  }, [ownerId, tagOverride]);


  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    if (!busy) inputRef.current?.focus();
  }, [busy]);

  const detectCategory = (title: string, desc: string): string | null => {
    const hay = `${title} ${desc}`.toLowerCase();
    const match = categories.find((c) => hay.includes(c.name.toLowerCase()));
    return match?.id || categories.find((c) => c.name.toLowerCase() === "electronics")?.id || null;
  };

  const updateCard = (batchIndex: number, cardIndex: number, patch: Partial<ResultCard>) => {
    setMessages((prev) =>
      prev.map((m, i) => {
        if (i !== batchIndex || m.role !== "results") return m;
        const cards = m.cards.map((c, ci) => (ci === cardIndex ? { ...c, ...patch } : c));
        return { ...m, cards };
      }),
    );
  };

  const setStep = (batchIndex: number, cardIndex: number, label: string, state: Step["state"], note?: string) => {
    setMessages((prev) =>
      prev.map((m, i) => {
        if (i !== batchIndex || m.role !== "results") return m;
        const cards = m.cards.map((c, ci) =>
          ci === cardIndex
            ? { ...c, steps: c.steps.map((s) => (s.label === label ? { ...s, state, note } : s)) }
            : c,
        );
        return { ...m, cards };
      }),
    );
  };

  const runUrl = async (url: string, batchIndex: number, cardIndex: number) => {
    // 1. Fetch
    setStep(batchIndex, cardIndex, "Fetching product", "running");
    const { data: fetched, error: fetchErr } = await supabase.functions.invoke("fetch-product-details", {
      body: { url },
    });
    if (fetchErr || !fetched?.success) {
      setStep(batchIndex, cardIndex, "Fetching product", "error");
      throw new Error(fetched?.error || fetchErr?.message || "Could not fetch product");
    }
    const p = fetched.product;
    setStep(batchIndex, cardIndex, "Fetching product", "done");
    updateCard(batchIndex, cardIndex, {
      title: p.title,
      description: p.description,
      image: p.image,
      price: p.price,
      originalPrice: p.original_price,
    });

    // 2. Rewrite copy
    let title = p.title as string;
    let description = (p.description as string) || "";
    if (aiRewrite) {
      setStep(batchIndex, cardIndex, "Rewriting copy", "running");
      try {
        const [t, d] = await Promise.all([
          supabase.functions.invoke("ai-rewrite-product", {
            body: { mode: "title", title, description },
          }),
          supabase.functions.invoke("ai-rewrite-product", {
            body: { mode: "description", title, description },
          }),
        ]);
        const newTitle = (t.data?.text || t.data?.result || "").toString().trim();
        const newDesc = (d.data?.text || d.data?.result || "").toString().trim();
        if (newTitle) title = newTitle;
        if (newDesc) description = newDesc;
        setStep(batchIndex, cardIndex, "Rewriting copy", "done");
      } catch {
        setStep(batchIndex, cardIndex, "Rewriting copy", "error", "kept original copy");
      }
      updateCard(batchIndex, cardIndex, { title, description });
    }

    // 3. Slug
    setStep(batchIndex, cardIndex, "Building slug", "running");
    const slug = slugify(title) || slugify(p.title || "product");
    updateCard(batchIndex, cardIndex, { slug });
    setStep(batchIndex, cardIndex, "Building slug", "done");

    // 4. Image select + enhance
    setStep(batchIndex, cardIndex, "Selecting best image", "running");
    const gallery: string[] = Array.isArray(p.images) ? p.images : [];
    let bestImage: string = p.image || gallery[0] || "";
    setStep(batchIndex, cardIndex, "Selecting best image", bestImage ? "done" : "error");

    if (enhanceImage && bestImage) {
      setStep(batchIndex, cardIndex, "Enhancing image", "running");
      try {
        const { data: enh } = await supabase.functions.invoke("ai-enhance-image", {
          body: {
            image_url: bestImage,
            title,
            description,
            prompt: promptFor(enhanceStyle),


          },
        });
        if (enh?.url) {
          bestImage = enh.url;
          setStep(batchIndex, cardIndex, "Enhancing image", "done", enh.fallback ? "fallback used" : undefined);
          updateCard(batchIndex, cardIndex, { image: bestImage });
        } else {
          setStep(batchIndex, cardIndex, "Enhancing image", "error", "kept original image");
        }
      } catch {
        setStep(batchIndex, cardIndex, "Enhancing image", "error", "kept original image");
      }
    }

    // 5. Publish
    setStep(batchIndex, cardIndex, "Publishing product", "running");
    let amazonPlatform: any = null;
    const { data: existingPlatform } = await supabase
      .from("platforms").select("*").ilike("name", "%amazon%").limit(1).maybeSingle();
    amazonPlatform = existingPlatform;
    if (!amazonPlatform) {
      const { data: newP } = await supabase
        .from("platforms")
        .insert({ name: "Amazon", website_url: "https://www.amazon.com", is_active: true })
        .select().single();
      amazonPlatform = newP;
    }

    const images = Array.from(new Set([bestImage, ...gallery].filter(Boolean))).slice(0, 10);
    const { data: product, error: prodErr } = await supabase
      .from("products")
      .insert({
        title,
        slug: slug || null,
        short_description: description || null,
        image_url: bestImage || null,
        image_urls: images.length ? images : null,
        category_id: detectCategory(title, description),
        rating: p.rating || null,
        is_featured: false,
        owner_id: shopOwnerId,

      })
      .select().single();
    if (prodErr) {
      setStep(batchIndex, cardIndex, "Publishing product", "error");
      throw prodErr;
    }

    const { error: listErr } = await supabase.from("platform_listings").insert({
      product_id: product.id,
      platform_id: amazonPlatform?.id,
      price: Number(p.price) || 0,
      original_price: p.original_price ? Number(p.original_price) : null,
      affiliate_url: rewriteAffiliateTag(p.url || url, associateTag),
      in_stock: true,
    });
    if (listErr) {
      setStep(batchIndex, cardIndex, "Publishing product", "error");
      throw listErr;
    }

    if (collectionId) {
      try {
        await linkProductToCollection(product.id, collectionId);
      } catch { /* collection link is best-effort */ }
    }

    setStep(batchIndex, cardIndex, "Publishing product", "done");
    updateCard(batchIndex, cardIndex, { productId: product.id });
  };

  const handleSend = async () => {
    const text = input.trim();
    if (!text || busy) return;
    const urls = extractUrls(text);
    setInput("");

    if (urls.length === 0) {
      setMessages((prev) => [
        ...prev,
        { role: "user", text },
        {
          role: "assistant",
          text: "I couldn't find any product links in that. Paste one or more full Amazon product URLs (one per line works great).",
        },
      ]);
      return;
    }

    const cards: ResultCard[] = urls.map((u) => ({
      url: u,
      steps: [
        { label: "Fetching product", state: "pending" },
        ...(aiRewrite ? [{ label: "Rewriting copy", state: "pending" as const }] : []),
        { label: "Building slug", state: "pending" },
        { label: "Selecting best image", state: "pending" },
        ...(enhanceImage ? [{ label: "Enhancing image", state: "pending" as const }] : []),
        { label: "Publishing product", state: "pending" },
      ],
    }));

    let batchIndex = 0;
    setMessages((prev) => {
      const next: Msg[] = [
        ...prev,
        { role: "user", text },
        {
          role: "assistant",
          text: `Got ${urls.length} link${urls.length > 1 ? "s" : ""}. Working through them now.`,
        },
        { role: "results", cards },
      ];
      batchIndex = next.length - 1;
      return next;
    });

    setBusy(true);
    let ok = 0;
    let failed = 0;
    for (let i = 0; i < urls.length; i++) {
      try {
        await runUrl(urls[i], batchIndex, i);
        ok++;
      } catch (e: any) {
        failed++;
        updateCard(batchIndex, i, { error: e?.message || "Failed" });
      }
    }
    setBusy(false);
    queryClient.invalidateQueries({ queryKey: ["products"] });
    setMessages((prev) => [
      ...prev,
      {
        role: "assistant",
        text:
          failed === 0
            ? `Done — ${ok} product${ok > 1 ? "s" : ""} published and live.`
            : `Published ${ok}, ${failed} failed. Failed links are marked below — retry them or add manually.`,
      },
    ]);
    toast({ title: "Product import finished", description: `${ok} added${failed ? `, ${failed} failed` : ""}` });
  };

  const StepRow = ({ s }: { s: Step }) => (
    <div className="flex items-center gap-2 text-xs">
      {s.state === "done" && <CheckCircle2 className="h-3.5 w-3.5 text-deal-green shrink-0" />}
      {s.state === "running" && <Loader2 className="h-3.5 w-3.5 animate-spin text-primary shrink-0" />}
      {s.state === "error" && <XCircle className="h-3.5 w-3.5 text-destructive shrink-0" />}
      {s.state === "pending" && <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground/40 mx-1 shrink-0" />}
      <span className={s.state === "pending" ? "text-muted-foreground/60" : "text-foreground"}>{s.label}</span>
      {s.note && <span className="text-muted-foreground">— {s.note}</span>}
    </div>
  );

  return (
    <div className="flex flex-col h-[calc(100vh-140px)] max-w-4xl">
      <div className="mb-4">
        <h2 className="text-xl font-bold text-foreground flex items-center gap-2">
          <Bot className="h-5 w-5 text-primary" /> Product assistant
        </h2>
        <p className="text-sm text-muted-foreground mt-1">
          Drop Amazon links — single or bulk. The assistant fetches, rewrites, picks &amp; enhances the photo, and publishes.
        </p>
      </div>

      <div className="flex flex-wrap gap-2 mb-3">
        <button
          onClick={() => setAiRewrite((v) => !v)}
          className={`inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full border transition ${
            aiRewrite ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground"
          }`}
        >
          <Wand2 className="h-3.5 w-3.5" /> Rewrite title &amp; description
        </button>
        <button
          onClick={() => setEnhanceImage((v) => !v)}
          className={`inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full border transition ${
            enhanceImage ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground"
          }`}
        >
          <ImageIcon className="h-3.5 w-3.5" /> Auto-enhance image
        </button>
        {shopName && (
          <span className="inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full bg-secondary text-muted-foreground">
            Shop: {shopName}
          </span>
        )}
        {associateTag && (
          <span className="inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full bg-secondary text-muted-foreground">
            Tag: {associateTag}
          </span>
        )}
      </div>

      <div className="grid sm:grid-cols-2 gap-3 mb-3">
        <div>
          <label className="text-[11px] uppercase tracking-wider text-muted-foreground mb-1 block">
            Image enhancement style
          </label>
          <select
            value={enhanceStyle}
            onChange={(e) => setEnhanceStyle(e.target.value)}
            disabled={!enhanceImage}
            className="w-full px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 disabled:opacity-50"
          >
            {enhanceStyles.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="text-[11px] uppercase tracking-wider text-muted-foreground mb-1 block">
            Add to collection
          </label>
          <select
            value={collectionId}
            onChange={(e) => setCollectionId(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
          >
            <option value="">— No collection —</option>
            {(shopCollections || []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      </div>


      <div ref={scrollRef} className="flex-1 overflow-y-auto rounded-2xl border border-border bg-card p-4 space-y-4">
        {messages.map((m, i) => {
          if (m.role === "results") {
            return (
              <div key={i} className="space-y-3">
                {m.cards.map((c, ci) => (
                  <div key={ci} className="rounded-xl border border-border bg-secondary/40 p-3">
                    <div className="flex gap-3">
                      {c.image ? (
                        <img
                          src={c.image}
                          alt={c.title || "Product image"}
                          loading="lazy"
                          className="h-20 w-20 rounded-lg object-cover bg-background shrink-0"
                        />
                      ) : (
                        <div className="h-20 w-20 rounded-lg bg-background flex items-center justify-center shrink-0">
                          <ImageIcon className="h-5 w-5 text-muted-foreground" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-foreground line-clamp-2">
                          {c.title || c.url}
                        </p>
                        {c.slug && <p className="text-[11px] text-muted-foreground mt-0.5">/{c.slug}</p>}
                        {c.price != null && (
                          <p className="text-xs text-foreground mt-1">
                            {c.price}
                            {c.originalPrice ? (
                              <span className="ml-2 line-through text-muted-foreground">{c.originalPrice}</span>
                            ) : null}
                          </p>
                        )}
                        {c.description && (
                          <p className="text-[11px] text-muted-foreground mt-1 line-clamp-2">{c.description}</p>
                        )}
                      </div>
                    </div>
                    <div className="mt-3 grid sm:grid-cols-2 gap-x-4 gap-y-1">
                      {c.steps.map((s) => (
                        <StepRow key={s.label} s={s} />
                      ))}
                    </div>
                    {c.error && <p className="mt-2 text-xs text-destructive">{c.error}</p>}
                  </div>
                ))}
              </div>
            );
          }
          const isUser = m.role === "user";
          return (
            <div key={i} className={isUser ? "flex justify-end" : "flex justify-start"}>
              <div
                className={`max-w-[85%] text-sm whitespace-pre-wrap ${
                  isUser
                    ? "bg-primary text-primary-foreground rounded-2xl px-4 py-2.5"
                    : "text-foreground"
                }`}
              >
                {!isUser && (
                  <span className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-widest text-muted-foreground mb-1">
                    <Sparkles className="h-3 w-3 text-primary" /> Assistant
                  </span>
                )}
                <div>{m.text}</div>
              </div>
            </div>
          );
        })}
        {busy && (
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Working…
          </div>
        )}
      </div>

      <div className="mt-3 relative">
        <textarea
          ref={inputRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              handleSend();
            }
          }}
          rows={3}
          placeholder="Paste Amazon product links here (one per line for bulk)…"
          className="w-full resize-none rounded-2xl border border-border bg-background px-4 py-3 pr-14 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40 text-foreground"
        />
        <button
          onClick={handleSend}
          disabled={busy || !input.trim()}
          aria-label="Send"
          className="absolute right-3 bottom-3 h-9 w-9 rounded-full bg-primary text-primary-foreground flex items-center justify-center disabled:opacity-40"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
        </button>
      </div>
    </div>
  );
};

export default AiProductChatTab;
