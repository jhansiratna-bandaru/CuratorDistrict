import { useState, useEffect } from "react";
import { useAuth } from "@/hooks/useAuth";
import { Navigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useProducts, useCategories, usePlatforms, useClickStats } from "@/hooks/useData";
import { useQueryClient, useQuery } from "@tanstack/react-query";
import {
  ShoppingBag, Plus, Trash2, LogOut, LayoutDashboard, Package, Tag, Edit, Link2, ExternalLink,
  Store, Send, CheckCircle, AlertCircle, Loader2, RefreshCw, Wand2, TreePine, BarChart3, TrendingUp, MapPin, MousePointer, MessageCircle, Settings, Globe, Mail, Image as ImageIcon, Zap, Film, Sparkles, Check, Users, Bot,
  Truck, Megaphone, Workflow, Activity, ShieldCheck, Plug, Radio,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import GlobalAmazonTab from "@/components/admin/GlobalAmazonTab";
import AiProductChatTab from "@/components/admin/AiProductChatTab";
import BannersTab from "@/components/admin/BannersTab";
import BrandsTab from "@/components/admin/BrandsTab";
import ZernioTab from "@/components/admin/ZernioTab";
import InstagramTab from "@/components/admin/InstagramTab";
import IntegrationsTab from "@/components/admin/IntegrationsTab";
import SubAdminsTab from "@/components/admin/SubAdminsTab";
import SubUserAccessTab from "@/components/admin/SubUserAccessTab";
import ExpiredProductsTab from "@/components/admin/ExpiredProductsTab";
import CuratorAppsTab from "@/components/admin/CuratorAppsTab";
import PageAnalyticsTab from "@/components/admin/PageAnalyticsTab";
import CardDesignTab from "@/components/admin/CardDesignTab";
import SubshopAnalyticsTab from "@/components/admin/SubshopAnalyticsTab";
import { autoPushProductIfEnabled } from "@/lib/zernioAutoPush";
import { runN8nWorkflows } from "@/lib/n8n";
import AiPostSettingsTab from "@/components/admin/AiPostSettingsTab";
import N8nTab from "@/components/admin/N8nTab";
import ApiWebhooksTab from "@/components/admin/ApiWebhooksTab";
import WhatsAppTab from "@/components/admin/WhatsAppTab";
import { rewriteAffiliateTag } from "@/hooks/useSubadmin";
import { productShareUrl } from "@/lib/shareUrl";
import StorePicker from "@/components/StorePicker";
import CollectionsManager from "@/components/CollectionsManager";
import CollectionSelect, { linkProductToCollection } from "@/components/CollectionSelect";
import BrandSelect from "@/components/BrandSelect";
import AiPostPublishButton from "@/components/admin/AiPostPublishButton";
import OrdersManager from "@/components/admin/OrdersManager";
import StoreDeliveryTab from "@/components/admin/StoreDeliveryTab";
import OwnProductTab from "@/components/admin/OwnProductTab";
import MerchandisingTab from "@/components/admin/MerchandisingTab";
import LiveShowsTab from "@/components/subadmin/LiveShowsTab";


// Hide upstream billing/quota wording from end-users; show a generic message.
const AI_BILLING_RE = /balance|billing|exhaust|insufficient|credit|quota|payment|charge|wallet|fund|top[\s-]?up|out of|run out|limit reached|429|402/i;
function safeAiMessage(msg: any, fallback = "Service error. Please try again later."): string {
  const s = typeof msg === "string" ? msg : (msg?.message || "");
  if (!s) return fallback;
  if (AI_BILLING_RE.test(s)) return "Service is temporarily unavailable. Please try again later.";
  return s;
}

const InputField = ({ label, ...props }: any) => (
  <div>
    <label className="text-xs font-medium text-muted-foreground mb-1 block">{label}</label>
    <input {...props} className="w-full px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 transition-all text-foreground" />
  </div>
);


type AdminTab = "dashboard" | "analytics" | "page-analytics" | "products" | "orders" | "own-products" | "delivery" | "categories" | "brands" | "links" | "ai-assistant" | "amazon-account" | "amazon-global" | "zernio" | "instagram" | "post-settings" | "n8n" | "api" | "whatsapp" | "linktree" | "banners" | "live" | "integrations" | "subadmins" | "sub-access" | "subshop-analytics" | "curators" | "expired" | "card-design" | "merchandising" | "settings";

const AdminPanel = () => {
  const { user, isAdmin, loading, signOut } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState<AdminTab>("dashboard");

  const { data: products } = useProducts();
  const { data: categories } = useCategories();
  const { data: platforms } = usePlatforms();
  const { data: clicks } = useClickStats();

  const [productCategoryFilter, setProductCategoryFilter] = useState<string | null>(null);
  const [productStoreFilter, setProductStoreFilter] = useState<string>("");

  const [editingCategory, setEditingCategory] = useState<{ id: string; name: string; icon: string } | null>(null);

  const [showProductForm, setShowProductForm] = useState(false);
  const [editingProduct, setEditingProduct] = useState<any>(null);
  const [productForm, setProductForm] = useState({
    title: "", short_description: "", full_description: "", image_url: "",
    image_urls: [] as string[],
    category_id: "", is_featured: false, tags: "", rating: "0", review_count: "0",
  });
  // Quick description AI seed input (used in productForm + amazonLinkForm)
  const [quickDescSeed, setQuickDescSeed] = useState("");
  const [quickDescSeedAmazon, setQuickDescSeedAmazon] = useState("");
  const [quickDescBusy, setQuickDescBusy] = useState<"product" | "amazon" | null>(null);
  const [salesArticleTone, setSalesArticleTone] = useState<"editorial" | "direct" | "friendly">("editorial");
  const [salesArticleBusy, setSalesArticleBusy] = useState(false);
  // Image manual uploads
  const [uploadingProductImage, setUploadingProductImage] = useState(false);
  const [uploadingAmazonImage, setUploadingAmazonImage] = useState(false);
  // Display-image selection (which gallery images appear on the public product card)
  const [displayImagesAmazon, setDisplayImagesAmazon] = useState<string[]>([]);
  const [displayImagesProduct, setDisplayImagesProduct] = useState<string[]>([]);
  // Dashboard date range filter
  const [dashRange, setDashRange] = useState<"all" | "today" | "3d" | "7d" | "30d" | "custom">("7d");
  const [dashFrom, setDashFrom] = useState<string>("");
  const [dashTo, setDashTo] = useState<string>("");

  const [showListingForm, setShowListingForm] = useState(false);
  const [listingProductId, setListingProductId] = useState("");
  const [listingForm, setListingForm] = useState({
    platform_id: "", price: "", original_price: "", affiliate_url: "",
    delivery_time: "2-5 days", rating: "0", review_count: "0",
  });

  const [amazonLinkForm, setAmazonLinkForm] = useState({
    title: "", affiliate_url: "", image_url: "", image_urls: [] as string[], price: "", original_price: "",
    category_id: "", short_description: "", slug: "",
  });
  const [addingLink, setAddingLink] = useState(false);
  // Collection assignment (main admin shop collections)
  const [productCollectionId, setProductCollectionId] = useState("");
  const [amazonCollectionId, setAmazonCollectionId] = useState("");
  // Brand assignment
  const [productBrandId, setProductBrandId] = useState("");
  const [amazonBrandId, setAmazonBrandId] = useState("");
  const { data: mainShopOwnerId } = useQuery({
    queryKey: ["main-shop-owner"],
    queryFn: async () => {
      const { data } = await supabase
        .from("subadmin_profiles")
        .select("user_id")
        .eq("shop_slug", "shopnyrahomeco")
        .maybeSingle();
      return (data?.user_id as string) || null;
    },
  });

  // All curator shops (used to group the admin product list by store)
  const { data: allShops } = useQuery({
    queryKey: ["all-shops-for-grouping"],
    queryFn: async () => {
      const { data } = await supabase
        .from("subadmin_profiles")
        .select("user_id, display_name, shop_slug, store_type");
      return data || [];
    },
  });
  const shopNameFor = (ownerId: string | null) => {
    if (!ownerId) return "Unassigned";
    const s = (allShops || []).find((x: any) => x.user_id === ownerId);
    return s ? s.display_name || s.shop_slug : "Unassigned";
  };

  const [fetchingDetails, setFetchingDetails] = useState(false);
  const [aiRewriting, setAiRewriting] = useState<"title" | "description" | null>(null);
  const [selectedEnhanceImages, setSelectedEnhanceImages] = useState<string[]>([]);
  const [enhancePrompt, setEnhancePrompt] = useState("Clean white studio background, soft shadow, vibrant colors, sharp focus");
  const [enhanceInstruction, setEnhanceInstruction] = useState("");
  const [aiPromptWriting, setAiPromptWriting] = useState(false);
  const [enhancingImages, setEnhancingImages] = useState(false);
  const [enhancePreview, setEnhancePreview] = useState<{ before: string; after: string }[] | null>(null);

  // Amazon Account state
  const [amazonCreds, setAmazonCreds] = useState({
    associate_tag: "", access_key: "", secret_key: "", marketplace: "www.amazon.com",
  });
  const [amazonSaving, setAmazonSaving] = useState(false);
  const [amazonStatus, setAmazonStatus] = useState<"idle" | "connected" | "error">("idle");
  const [amazonLoading, setAmazonLoading] = useState(false);

  // Pinterest state
  const [pinterestCreds, setPinterestCreds] = useState({ access_token: "", board_id: "" });
  const [pinterestSaving, setPinterestSaving] = useState(false);
  const [pinterestBoards, setPinterestBoards] = useState<any[]>([]);
  const [pinterestStatus, setPinterestStatus] = useState<"idle" | "connected" | "error">("idle");
  const [pinterestLoading, setPinterestLoading] = useState(false);
  const [pushingAll, setPushingAll] = useState(false);
  const [pushingProduct, setPushingProduct] = useState<string | null>(null);
  const [generatingVideo, setGeneratingVideo] = useState<string | null>(null);
  const [adVideos, setAdVideos] = useState<Record<string, { url: string; status: string }>>({});

  // Load existing ad videos on mount so the UI can show "Ready" / "Rewrite"
  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from("product_ad_videos")
        .select("product_id, video_url, status");
      const map: Record<string, { url: string; status: string }> = {};
      (data || []).forEach((r: any) => {
        map[r.product_id] = { url: r.video_url || "", status: r.status };
      });
      setAdVideos(map);
    })();
  }, []);

  const handleGenerateAdVideo = async (productId: string, _mode: "ai" | "animated" = "animated") => {
    setGeneratingVideo(productId);
    setAdVideos((prev) => ({ ...prev, [productId]: { url: "", status: "generating" } }));

    toast({ title: "🎬 Rendering animated ad", description: "Stay on this page for ~10–15 seconds." });
    try {
      const product = (products || []).find((p: any) => p.id === productId);
      if (!product) throw new Error("Product not found");
      const { generateAnimatedAdAndUpload } = await import("@/lib/animatedAdRenderer");
      const { url } = await generateAnimatedAdAndUpload(product as any);
      setAdVideos((prev) => ({ ...prev, [productId]: { url, status: "ready" } }));
      if (url.endsWith(".mp4")) {
        toast({ title: "✅ Animated MP4 ready", description: "Instagram pushes will use this video." });
      } else {
        toast({
          title: "⚠️ Video saved as WebM",
          description: "Your browser doesn't support in-browser MP4. Use Chrome or Edge to produce MP4.",
          variant: "destructive",
        });
      }
    } catch (e: any) {
      setAdVideos((prev) => ({ ...prev, [productId]: { url: "", status: "failed" } }));
      toast({ title: "Animation failed", description: e?.message || "Unknown error", variant: "destructive" });
    }
    setGeneratingVideo(null);
  };

  // Linktree state
  const [linktreeUrl, setLinktreeUrl] = useState("https://linktr.ee/nisiaura.collection");
  const [linktreeProducts, setLinktreeProducts] = useState<any[]>([]);
  const [linktreeLoading, setLinktreeLoading] = useState(false);
  const [linktreeSyncing, setLinktreeSyncing] = useState(false);

  // WhatsApp state
  const [whatsappUrl, setWhatsappUrl] = useState("");
  const [whatsappSaving, setWhatsappSaving] = useState(false);
  const [lastAddedProduct, setLastAddedProduct] = useState<{ id: string; title: string; price: string; originalPrice: string; image: string; slug?: string | null } | null>(null);

  // X Social state
  const [xSocialUrl, setXSocialUrl] = useState("");
  const [xSocialSaving, setXSocialSaving] = useState(false);

  // Header social URLs (Instagram / Facebook / Pinterest)
  const [instagramUrl, setInstagramUrl] = useState("");
  const [facebookUrl, setFacebookUrl] = useState("");
  const [pinterestUrl, setPinterestUrl] = useState("");
  const [socialSaving, setSocialSaving] = useState(false);

  // Header banner visibility toggle
  const [headerBannerEnabled, setHeaderBannerEnabled] = useState(true);
  const [headerBannerSaving, setHeaderBannerSaving] = useState(false);

  // Email subscribers state
  const [subscribers, setSubscribers] = useState<any[]>([]);
  const [subscribersLoading, setSubscribersLoading] = useState(false);

  // Price refresh schedule
  const [priceSchedule, setPriceSchedule] = useState<"off" | "twice_daily" | "daily" | "weekly">("off");
  const [priceScheduleSaving, setPriceScheduleSaving] = useState(false);
  const [priceLastRun, setPriceLastRun] = useState<string>("");
  const [priceRefreshing, setPriceRefreshing] = useState(false);
  const [homeSpotlightProductId, setHomeSpotlightProductId] = useState("");
  const [homeSpotlightSaving, setHomeSpotlightSaving] = useState(false);

  // Load WhatsApp & X URLs + header socials
  useEffect(() => {
    if (user) {
      supabase.from("admin_settings").select("key, value")
        .in("key", ["whatsapp_group_url", "x_social_url", "instagram_url", "facebook_url", "pinterest_url", "header_banner_enabled", "price_refresh_schedule", "price_refresh_last_run", "home_spotlight_product_id"])
        .then(({ data }) => {
          data?.forEach((row: any) => {
            if (row.key === "whatsapp_group_url") setWhatsappUrl(row.value || "");
            if (row.key === "x_social_url") setXSocialUrl(row.value || "");
            if (row.key === "instagram_url") setInstagramUrl(row.value || "");
            if (row.key === "facebook_url") setFacebookUrl(row.value || "");
            if (row.key === "pinterest_url") setPinterestUrl(row.value || "");
            if (row.key === "header_banner_enabled") setHeaderBannerEnabled(row.value !== "false");
            if (row.key === "price_refresh_schedule") setPriceSchedule((row.value || "off") as any);
            if (row.key === "price_refresh_last_run") setPriceLastRun(row.value || "");
            if (row.key === "home_spotlight_product_id") setHomeSpotlightProductId(row.value || "");
          });
        });
    }
  }, [user]);

  const savePriceSchedule = async (next: "off" | "twice_daily" | "daily" | "weekly") => {
    setPriceScheduleSaving(true);
    setPriceSchedule(next);
    try {
      await supabase.from("admin_settings").upsert(
        { key: "price_refresh_schedule", value: next },
        { onConflict: "key" }
      );
      toast({ title: next === "off" ? "Auto refresh paused" : `Auto refresh set: ${next.replace("_", " ")}` });
    } catch (e: any) {
      toast({ title: "Failed to save", description: e.message, variant: "destructive" });
    }
    setPriceScheduleSaving(false);
  };

  const refreshPricesNow = async () => {
    setPriceRefreshing(true);
    try {
      const { data, error } = await supabase.functions.invoke("refresh-prices", {
        body: { force: true },
      });
      if (error) throw error;
      toast({
        title: "✅ Refresh complete",
        description: `Updated ${data?.updated ?? 0} listings · Expired ${data?.expired ?? 0} products`,
      });
      setPriceLastRun(new Date().toISOString());
      queryClient.invalidateQueries({ queryKey: ["products"] });
    } catch (e: any) {
      toast({ title: "Refresh failed", description: e?.message, variant: "destructive" });
    }
    setPriceRefreshing(false);
  };

  const saveHomeSpotlight = async () => {
    setHomeSpotlightSaving(true);
    const { error } = await supabase.from("admin_settings").upsert(
      { key: "home_spotlight_product_id", value: homeSpotlightProductId },
      { onConflict: "key" },
    );
    if (error) {
      toast({ title: "Failed to update spotlight", description: error.message, variant: "destructive" });
    } else {
      queryClient.invalidateQueries({ queryKey: ["admin-settings", "home-spotlight-product-id"] });
      toast({ title: homeSpotlightProductId ? "Homepage spotlight pinned" : "Automatic spotlight rotation restored" });
    }
    setHomeSpotlightSaving(false);
  };

  const [refreshingProductId, setRefreshingProductId] = useState<string | null>(null);
  const refreshSingleProduct = async (productId: string) => {
    setRefreshingProductId(productId);
    try {
      const { data, error } = await supabase.functions.invoke("refresh-prices", {
        body: { force: true, product_id: productId },
      });
      if (error) throw error;
      toast({
        title: data?.updated > 0 ? "✅ Price refreshed" : "⚠ No price found",
        description: data?.updated > 0
          ? `Updated ${data.updated} listing(s).`
          : "Listing may be unavailable or out of stock.",
      });
      queryClient.invalidateQueries({ queryKey: ["products"] });
    } catch (e: any) {
      toast({ title: "Refresh failed", description: e?.message, variant: "destructive" });
    }
    setRefreshingProductId(null);
  };


  const saveHeaderSocials = async () => {
    setSocialSaving(true);
    try {
      const rows = [
        { key: "instagram_url", value: instagramUrl },
        { key: "facebook_url", value: facebookUrl },
        { key: "pinterest_url", value: pinterestUrl },
      ];
      await supabase.from("admin_settings").upsert(rows, { onConflict: "key" });
      toast({ title: "Social links saved!" });
    } catch (e: any) {
      toast({ title: "Failed to save", description: e.message, variant: "destructive" });
    }
    setSocialSaving(false);
  };

  const toggleHeaderBanner = async (next: boolean) => {
    setHeaderBannerSaving(true);
    setHeaderBannerEnabled(next);
    try {
      await supabase
        .from("admin_settings")
        .upsert({ key: "header_banner_enabled", value: next ? "true" : "false" }, { onConflict: "key" });
      toast({ title: next ? "Header banner enabled" : "Header banner hidden" });
    } catch (e: any) {
      toast({ title: "Failed to save", description: e.message, variant: "destructive" });
    }
    setHeaderBannerSaving(false);
  };

  // Load subscribers when settings tab is active
  useEffect(() => {
    if (activeTab === "settings" && user) {
      setSubscribersLoading(true);
      supabase.from("email_subscribers").select("*").order("created_at", { ascending: false })
        .then(({ data }) => { setSubscribers(data || []); setSubscribersLoading(false); });
    }
  }, [activeTab, user]);

  // Load Amazon credentials
  useEffect(() => {
    if (activeTab === "amazon-account" && user) {
      loadAmazonCreds();
    }
  }, [activeTab, user]);

  const loadAmazonCreds = async () => {
    setAmazonLoading(true);
    const { data, error } = await supabase.functions.invoke("amazon-search", {
      body: { action: "get_credentials" },
    });
    if (data?.credentials) {
      const c = data.credentials;
      setAmazonCreds({
        associate_tag: c.amazon_associate_tag || "",
        access_key: c.amazon_access_key || "",
        secret_key: c.amazon_secret_key || "",
        marketplace: c.amazon_marketplace || "www.amazon.com",
      });
      if (c.amazon_associate_tag) {
        setAmazonStatus("connected");
      }
    }
    setAmazonLoading(false);
  };

  const loadPinterestCreds = async () => {
    setPinterestLoading(true);
    const { data } = await supabase.functions.invoke("pinterest-push", {
      body: { action: "get_credentials" },
    });
    if (data?.credentials) {
      const c = data.credentials;
      setPinterestCreds({
        access_token: c.pinterest_access_token || "",
        board_id: c.pinterest_board_id || "",
      });
      if (c.pinterest_access_token) {
        setPinterestStatus("connected");
        loadPinterestBoards();
      }
    }
    setPinterestLoading(false);
  };

  const loadPinterestBoards = async () => {
    const { data } = await supabase.functions.invoke("pinterest-push", {
      body: { action: "get_boards" },
    });
    if (data?.boards) {
      setPinterestBoards(data.boards);
    }
  };

  const handleSaveAmazonCreds = async () => {
    setAmazonSaving(true);
    const { data, error } = await supabase.functions.invoke("amazon-search", {
      body: { action: "save_credentials", ...amazonCreds },
    });
    if (data?.success) {
      toast({ title: "✅ Amazon Associates Connected", description: "Your credentials have been saved securely." });
      setAmazonStatus("connected");
    } else {
      toast({ title: "Error", description: error?.message || "Failed to save", variant: "destructive" });
      setAmazonStatus("error");
    }
    setAmazonSaving(false);
  };

  const handleSavePinterestCreds = async () => {
    setPinterestSaving(true);
    const { data, error } = await supabase.functions.invoke("pinterest-push", {
      body: { action: "save_credentials", ...pinterestCreds },
    });
    if (data?.success) {
      toast({ title: "✅ Pinterest Connected", description: "Your credentials have been saved." });
      setPinterestStatus("connected");
      loadPinterestBoards();
    } else {
      toast({ title: "Error", description: error?.message || "Failed to save", variant: "destructive" });
      setPinterestStatus("error");
    }
    setPinterestSaving(false);
  };

  const handlePushToPin = async (productId: string) => {
    setPushingProduct(productId);
    const { data } = await supabase.functions.invoke("pinterest-push", {
      body: { action: "create_pin", product_id: productId },
    });
    if (data?.success) {
      toast({ title: "📌 Pin Created!", description: "Product pushed to Pinterest." });
    } else {
      toast({ title: "Failed", description: data?.message || "Could not create pin", variant: "destructive" });
    }
    setPushingProduct(null);
  };

  const handlePushAll = async () => {
    setPushingAll(true);
    const { data } = await supabase.functions.invoke("pinterest-push", {
      body: { action: "push_all" },
    });
    if (data?.success) {
      toast({
        title: `📌 Pushed ${data.pushed} products`,
        description: data.failed > 0 ? `${data.failed} failed` : "All products pushed successfully!",
      });
    } else {
      toast({ title: "Error", description: data?.message || "Failed", variant: "destructive" });
    }
    setPushingAll(false);
  };

  if (loading) return <div className="min-h-screen flex items-center justify-center bg-background"><div className="animate-pulse text-muted-foreground">Loading...</div></div>;
  if (!user) return <Navigate to="/admin/login" />;
  if (!isAdmin) {
    return <Navigate to="/subadmin" />;
  }

  // Auto-detect category from title/description using keyword matching
  const autoDetectCategory = (title: string, description: string): string | null => {
    if (!categories?.length) return null;
    const text = `${title} ${description}`.toLowerCase();

    const keywordMap: Record<string, string[]> = {
      "mobiles": ["iphone", "phone", "pixel", "galaxy", "samsung", "oneplus", "otterbox", "spigen", "screen protector", "smartphone", "mobile", "airpods", "earbuds"],
      "laptops": ["laptop", "notebook", "macbook", "chromebook", "hp latest"],
      "fashion": ["dress", "jeans", "pajama", "calvin klein", "shirt", "blouse", "skirt", "sweater", "jacket", "hoodie", "legging", "pant", "cardigan", "romper", "jumpsuit", "hair wax", "soap", "shampoo", "conditioner", "skincare", "beauty", "perfume", "sunglasses", "sneaker", "boot", "sandal", "clothing", "apparel", "kurta", "saree"],
      "electronics": ["kindle", "charger", "cable", "power bank", "adapter", "usb", "hdmi", "monitor", "tv", "tablet", "smart", "alexa", "echo", "fire stick", "projector", "printer", "router", "led", "lamp", "drone", "robot", "thermometer", "battery"],
      "home appliances": ["kitchen", "sink", "knife", "blender", "toaster", "vacuum", "air purifier", "humidifier", "iron", "fan", "heater", "dishwasher", "coffee maker", "air fryer", "slow cooker", "food processor", "mixer", "juicer", "faucet", "robot vacuum", "roborock", "appliance", "nut milk"],
      "fitness": ["fitness", "exercise", "workout", "vibration", "running shoe", "brooks", "yoga", "gym", "treadmill", "dumbbell", "under armour"],
      "toys": ["toy", "toddler", "sensory", "lego", "puzzle", "doll", "action figure", "play-doh", "kids"],
      "gaming": ["gaming", "xbox", "playstation", "ps5", "nintendo", "controller", "console"],
      "audio": ["headphone", "earphone", "speaker", "soundbar", "audio", "microphone"],
      "watches": ["watch", "smartwatch", "fitbit", "garmin"],
      "cameras": ["camera", "gopro", "webcam", "tripod", "lens", "dslr"],
      "books": ["book", "novel", "textbook", "paperback", "hardcover"],
    };

    for (const cat of categories) {
      const catKey = cat.name.toLowerCase();
      // Direct name match
      if (text.includes(catKey)) return cat.id;
      // Keyword match
      const keywords = keywordMap[catKey] || [];
      if (keywords.some(kw => text.includes(kw))) return cat.id;
    }
    // Default to Electronics
    const fallback = categories.find(c => c.name.toLowerCase() === "electronics");
    return fallback?.id || null;
  };

  const handleSaveProduct = async () => {
    const autoCategoryId = productForm.category_id || autoDetectCategory(productForm.title, productForm.short_description);
    // Only the user-selected display images go on the public card.
    const displayed = displayImagesProduct.filter((u) => productForm.image_urls.includes(u) || u === productForm.image_url);
    const finalImageUrls = displayed.length > 0 ? displayed : (productForm.image_urls.length > 0 ? productForm.image_urls : null);
    const payload: any = {
      title: productForm.title,
      short_description: productForm.short_description || null,
      full_description: productForm.full_description || null,
      image_url: productForm.image_url || (finalImageUrls?.[0] ?? null),
      image_urls: finalImageUrls,
      category_id: autoCategoryId || null,
      is_featured: productForm.is_featured,
      tags: productForm.tags ? productForm.tags.split(",").map((t) => t.trim()) : [],
      rating: Number(productForm.rating) || 0,
      review_count: Number(productForm.review_count) || 0,
      brand_id: productBrandId || null,
    };
    let error;
    if (editingProduct) {
      ({ error } = await supabase.from("products").update(payload).eq("id", editingProduct.id));
    } else {
      // Route admin-added products into the ShopNyraHomeCo curator shop
      // so they surface on the curator page instead of floating unassigned.
      const { data: defaultShop } = await supabase
        .from("subadmin_profiles")
        .select("user_id")
        .eq("shop_slug", "shopnyrahomeco")
        .maybeSingle();
      if (defaultShop?.user_id) payload.owner_id = defaultShop.user_id;
      ({ error } = await supabase.from("products").insert(payload));
    }
    if (error) {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "Success", description: editingProduct ? "Product updated" : "Product created" });
      if (!editingProduct) {
        const { data: newProducts } = await supabase.from("products").select("id").eq("title", productForm.title).order("created_at", { ascending: false }).limit(1);
        if (newProducts?.[0]) {
          setLastAddedProduct({
            id: newProducts[0].id,
            title: productForm.title,
            price: "0",
            originalPrice: "0",
            image: productForm.image_url,
          });
          autoPushProductIfEnabled(newProducts[0].id);
          runN8nWorkflows("on_product_add", newProducts[0].id);
          if (productCollectionId) await linkProductToCollection(newProducts[0].id, productCollectionId);
        }
      }
      setShowProductForm(false);
      setEditingProduct(null);
      setProductForm({ title: "", short_description: "", full_description: "", image_url: "", image_urls: [], category_id: "", is_featured: false, tags: "", rating: "0", review_count: "0" });
      setProductCollectionId("");
      setProductBrandId("");
      setDisplayImagesProduct([]);
      setQuickDescSeed("");
      queryClient.invalidateQueries({ queryKey: ["products"] });
    }
  };

  const handleDeleteProduct = async (id: string) => {
    const { error } = await supabase.from("products").delete().eq("id", id);
    if (error) {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "Deleted" });
      queryClient.invalidateQueries({ queryKey: ["products"] });
    }
  };

  const handleAddListing = async () => {
    const taggedUrl = rewriteAffiliateTag(listingForm.affiliate_url || "", amazonCreds.associate_tag);
    const { error } = await supabase.from("platform_listings").insert({
      product_id: listingProductId,
      platform_id: listingForm.platform_id,
      price: Number(listingForm.price),
      original_price: Number(listingForm.original_price) || null,
      affiliate_url: taggedUrl || null,
      delivery_time: listingForm.delivery_time,
      rating: Number(listingForm.rating) || 0,
      review_count: Number(listingForm.review_count) || 0,
    });
    if (error) {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "Listing added" });
      setShowListingForm(false);
      setListingForm({ platform_id: "", price: "", original_price: "", affiliate_url: "", delivery_time: "2-5 days", rating: "0", review_count: "0" });
      queryClient.invalidateQueries({ queryKey: ["products"] });
    }
  };

  const handleAutoFetch = async () => {
    if (!amazonLinkForm.affiliate_url) {
      toast({ title: "Enter a URL first", variant: "destructive" });
      return;
    }

    const parseFetchedPrice = (value: unknown) => {
      const cleaned = String(value ?? "").replace(/[^\d.,]/g, "").replace(/,/g, "");
      const n = Number(cleaned);
      return Number.isFinite(n) && n > 0 ? Number(n.toFixed(2)) : null;
    };

    const sanitizeFetchedImage = (value: unknown) => {
      const url = typeof value === "string" ? value.trim() : "";
      if (!/^https?:\/\//i.test(url)) return "";
      if (!/\.(jpg|jpeg|png|webp)(\?|$)/i.test(url)) return "";
      if (/(sprite|icon|logo|favicon|pixel)/i.test(url)) return "";
      return url;
    };

    setFetchingDetails(true);
    try {
      const { data, error } = await supabase.functions.invoke("fetch-product-details", {
        body: { url: amazonLinkForm.affiliate_url },
      });
      if (error) throw error;
      if (data?.success && data.product) {
        const p = data.product;
        const fetchedPrice = parseFetchedPrice(p.price);
        const fetchedOriginalPrice = parseFetchedPrice(p.original_price);
        const validOriginalPrice =
          fetchedOriginalPrice && fetchedPrice && fetchedOriginalPrice > fetchedPrice
            ? fetchedOriginalPrice
            : null;
        const fetchedImage = sanitizeFetchedImage(p.image);
        const fetchedImages = (p.images || []).filter((u: string) => sanitizeFetchedImage(u));
        
        // Try to auto-detect category from title/description
        let detectedCategoryId = amazonLinkForm.category_id;
        if (!detectedCategoryId && categories?.length) {
          const text = `${p.title || ""} ${p.description || ""} ${p.category || ""}`.toLowerCase();
          const match = categories.find((c) => text.includes(c.name.toLowerCase()));
          if (match) detectedCategoryId = match.id;
        }
        
        setAmazonLinkForm((prev) => ({
          ...prev,
          title: p.title || prev.title,
          short_description: p.description || prev.short_description,
          image_url: fetchedImage || prev.image_url,
          image_urls: fetchedImages.length > 0 ? fetchedImages : prev.image_urls,
          price: fetchedPrice ? String(fetchedPrice) : prev.price,
          original_price: validOriginalPrice ? String(validOriginalPrice) : prev.original_price,
          category_id: detectedCategoryId || prev.category_id,
        }));
        // Don't auto-select fetched images for the customer card — admin picks manually
        setDisplayImagesAmazon([]);
        toast({ title: "✅ Details fetched!", description: `Found ${fetchedImages.length} images. Tick the ones you want to show on the card.` });
      } else {
        toast({ title: "Could not fetch details", description: "Please fill in manually.", variant: "destructive" });
      }
    } catch (err: any) {
      toast({ title: "Fetch failed", description: err.message, variant: "destructive" });
    }
    setFetchingDetails(false);
  };

  const handleAiRewrite = async (mode: "title" | "description") => {
    if (mode === "title" && !amazonLinkForm.title) { toast({ title: "Add or fetch a title first", variant: "destructive" }); return; }
    if (mode === "description" && !amazonLinkForm.short_description && !amazonLinkForm.title) { toast({ title: "Add a title or description first", variant: "destructive" }); return; }
    setAiRewriting(mode);
    try {
      const { data, error } = await supabase.functions.invoke("ai-rewrite-product", {
        body: { mode, title: amazonLinkForm.title, description: amazonLinkForm.short_description },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      const result = (data?.result || "").trim();
      if (!result) throw new Error("No rewrite returned");
      setAmazonLinkForm((prev) => ({
        ...prev,
        ...(mode === "title" ? { title: result } : { short_description: result }),
      }));
      toast({ title: `✨ ${mode === "title" ? "Title" : "Description"} rewritten` });
    } catch (e: any) {
      toast({ title: "Rewrite failed", description: safeAiMessage(e), variant: "destructive" });
    }
    setAiRewriting(null);
  };

  // Quick AI description: expand a short user-typed seed into a polished short description.
  const handleQuickDescription = async (target: "product" | "amazon") => {
    const seed = target === "product" ? quickDescSeed : quickDescSeedAmazon;
    const titleSrc = target === "product" ? productForm.title : amazonLinkForm.title;
    if (!seed.trim() && !titleSrc.trim()) {
      toast({ title: "Type a quick hint or product title first", variant: "destructive" });
      return;
    }
    setQuickDescBusy(target);
    try {
      const { data, error } = await supabase.functions.invoke("ai-rewrite-product", {
        body: { mode: "description", title: titleSrc, description: seed },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      const result = (data?.result || "").trim();
      if (!result) throw new Error("No description returned");
      if (target === "product") {
        setProductForm((prev) => ({ ...prev, short_description: result }));
      } else {
        setAmazonLinkForm((prev) => ({ ...prev, short_description: result }));
      }
      toast({ title: "✨ Description ready" });
    } catch (e: any) {
      toast({ title: "Rewrite failed", description: safeAiMessage(e), variant: "destructive" });
    }
    setQuickDescBusy(null);
  };

  const handleSalesArticle = async () => {
    if (!productForm.title.trim()) {
      toast({ title: "Add a product title first", variant: "destructive" });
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
          title: productForm.title,
          description: productForm.full_description || productForm.short_description,
          tone: tones[salesArticleTone],
          instruction: "Write 80 to 110 words for a highlighted ecommerce product card. Use only supplied product facts, focus on shopper benefits, avoid unsupported claims, and return one polished paragraph.",
        },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      const result = (data?.result || "").trim();
      if (!result) throw new Error("No article returned");
      setProductForm((previous) => ({ ...previous, full_description: result }));
      toast({ title: "Sales article ready", description: "Review or edit it before saving." });
    } catch (error: any) {
      toast({ title: "Article failed", description: safeAiMessage(error), variant: "destructive" });
    } finally {
      setSalesArticleBusy(false);
    }
  };

  // Manual image upload to product-images bucket
  const handleManualImageUpload = async (files: FileList | null, target: "product" | "amazon") => {
    if (!files || files.length === 0) return;
    const setBusy = target === "product" ? setUploadingProductImage : setUploadingAmazonImage;
    setBusy(true);
    const uploaded: string[] = [];
    try {
      for (const file of Array.from(files)) {
        const ext = file.name.split(".").pop() || "jpg";
        const path = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
        const { error: upErr } = await supabase.storage.from("product-images").upload(path, file, { contentType: file.type, upsert: false });
        if (upErr) throw upErr;
        const { data: pub } = supabase.storage.from("product-images").getPublicUrl(path);
        if (pub?.publicUrl) uploaded.push(pub.publicUrl);
      }
      if (target === "product") {
        setProductForm((prev) => ({
          ...prev,
          image_urls: [...uploaded, ...prev.image_urls],
          image_url: prev.image_url || uploaded[0] || "",
        }));
        setDisplayImagesProduct((prev) => [...uploaded, ...prev]);
      } else {
        setAmazonLinkForm((prev) => ({
          ...prev,
          image_urls: [...uploaded, ...prev.image_urls],
          image_url: prev.image_url || uploaded[0] || "",
        }));
        setDisplayImagesAmazon((prev) => [...uploaded, ...prev]);
      }
      toast({ title: `✅ Uploaded ${uploaded.length} image${uploaded.length > 1 ? "s" : ""}` });
    } catch (e: any) {
      toast({ title: "Upload failed", description: e.message, variant: "destructive" });
    }
    setBusy(false);
  };

  const toggleDisplayImage = (url: string, target: "product" | "amazon") => {
    if (target === "product") {
      setDisplayImagesProduct((prev) => prev.includes(url) ? prev.filter((u) => u !== url) : [...prev, url]);
    } else {
      setDisplayImagesAmazon((prev) => prev.includes(url) ? prev.filter((u) => u !== url) : [...prev, url]);
    }
  };

  const toggleEnhanceImage = (url: string) => {
    setSelectedEnhanceImages((prev) => prev.includes(url) ? prev.filter((u) => u !== url) : [...prev, url]);
  };

  const buildAutoPrompt = () => {
    const title = (amazonLinkForm.title || "").slice(0, 120);
    const cat = categories?.find((c) => c.id === amazonLinkForm.category_id)?.name || "";
    return `Premium e-commerce hero shot of: ${title}${cat ? ` (category: ${cat})` : ""}. Clean white studio background with soft natural shadow, vibrant true-to-life colors, sharp focus, centered composition, professional product photography, subtle Curator District branding watermark in bottom-right corner, no text overlays, no extra props.`;
  };

  const handleAiWriteImagePrompt = async () => {
    setAiPromptWriting(true);
    try {
      const cat = categories?.find((c) => c.id === amazonLinkForm.category_id)?.name || "";
      const { data, error } = await supabase.functions.invoke("ai-rewrite-product", {
        body: {
          mode: "image_prompt",
          title: amazonLinkForm.title,
          category: cat,
          currentPrompt: enhancePrompt,
          instruction: enhanceInstruction || "Make it look premium and professional",
        },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      const result = (data?.result || "").trim();
      if (!result) throw new Error("No prompt returned");
      setEnhancePrompt(result);
      toast({ title: "✨ Prompt ready", description: "Edit if you like, then hit Enhance." });
    } catch (e: any) {
      toast({ title: "Prompt failed", description: safeAiMessage(e), variant: "destructive" });
    }
    setAiPromptWriting(false);
  };

  const handleEnhanceSelected = async (mode: "auto" | "manual" = "manual") => {
    if (selectedEnhanceImages.length === 0) { toast({ title: "Select images to enhance", variant: "destructive" }); return; }
    const promptToUse = mode === "auto" ? buildAutoPrompt() : enhancePrompt;
    if (!promptToUse.trim()) { toast({ title: "Prompt required", variant: "destructive" }); return; }
    setEnhancingImages(true);
    const enhanced: string[] = [];
    const pairs: { before: string; after: string }[] = [];
    let failed = 0;
    for (const url of selectedEnhanceImages) {
      try {
        const { data, error } = await supabase.functions.invoke("ai-enhance-image", {
          body: { image_url: url, prompt: promptToUse },
        });
        if (error) throw error;
        if (data?.error) throw new Error(data.error);
        if (data?.url) {
          enhanced.push(data.url);
          pairs.push({ before: url, after: data.url });
        }
      } catch (e: any) {
        console.error("enhance failed", e);
        failed++;
      }
    }
    if (enhanced.length > 0) {
      setAmazonLinkForm((prev) => ({
        ...prev,
        image_urls: [...enhanced, ...prev.image_urls],
        image_url: enhanced[0] || prev.image_url,
      }));
      setDisplayImagesAmazon((prev) => [...enhanced, ...prev]);
      setEnhancePreview(pairs);
      toast({ title: `✨ Enhanced ${enhanced.length} image${enhanced.length > 1 ? "s" : ""}`, description: failed ? `${failed} failed` : "Preview shown — added to gallery" });
    } else {
      toast({ title: "Enhancement failed", description: "Try a different prompt or image", variant: "destructive" });
    }
    setSelectedEnhanceImages([]);
    setEnhancingImages(false);
  };

  const handleAddAmazonLink = async () => {
    setAddingLink(true);
    try {
      let amazonPlatform = platforms?.find((p) => p.name.toLowerCase().includes("amazon"));
      if (!amazonPlatform) {
        const { data: newPlatform, error: platformError } = await supabase
          .from("platforms").insert({ name: "Amazon", website_url: "https://www.amazon.com", is_active: true }).select().single();
        if (platformError) throw platformError;
        amazonPlatform = newPlatform;
      }
      const { data: product, error: productError } = await supabase
        .from("products").insert({
          title: amazonLinkForm.title,
          slug: amazonLinkForm.slug ? amazonLinkForm.slug.trim().replace(/^\/+/, "").toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "") || null : null,
          short_description: amazonLinkForm.short_description || null,
          image_url: amazonLinkForm.image_url || null,
          image_urls: (() => {
            const selected = displayImagesAmazon.filter((u) => amazonLinkForm.image_urls.includes(u));
            if (selected.length > 0) return selected;
            return amazonLinkForm.image_urls.length > 0 ? amazonLinkForm.image_urls : null;
          })(),
          category_id: amazonLinkForm.category_id || autoDetectCategory(amazonLinkForm.title, amazonLinkForm.short_description) || null,
          is_featured: false,
          ...(amazonBrandId ? { brand_id: amazonBrandId } : {}),
          ...(mainShopOwnerId ? { owner_id: mainShopOwnerId } : {}),
        }).select().single();
      if (productError) throw productError;
      const { error: listingError } = await supabase.from("platform_listings").insert({
        product_id: product.id,
        platform_id: amazonPlatform!.id,
        price: Number(amazonLinkForm.price) || 0,
        original_price: Number(amazonLinkForm.original_price) || null,
        affiliate_url: rewriteAffiliateTag(amazonLinkForm.affiliate_url, amazonCreds.associate_tag),
      });
      if (listingError) throw listingError;
      setLastAddedProduct({
        id: product.id,
        title: amazonLinkForm.title,
        price: amazonLinkForm.price || "0",
        originalPrice: amazonLinkForm.original_price || "0",
        image: amazonLinkForm.image_url,
        slug: (product as any).slug || null,
      });
      // Auto-push to Zernio platforms if admin enabled it
      autoPushProductIfEnabled(product.id);
      runN8nWorkflows("on_product_add", product.id);
      if (amazonCollectionId) await linkProductToCollection(product.id, amazonCollectionId);
      toast({ title: "Success", description: "Amazon product added" });
      setAmazonLinkForm({ title: "", affiliate_url: "", image_url: "", image_urls: [], price: "", original_price: "", category_id: "", short_description: "", slug: "" });
      setAmazonCollectionId("");
      setAmazonBrandId("");
      setDisplayImagesAmazon([]);
      setQuickDescSeedAmazon("");
      queryClient.invalidateQueries({ queryKey: ["products"] });
      queryClient.invalidateQueries({ queryKey: ["platforms"] });
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
    setAddingLink(false);
  };

  const openEditProduct = (p: any) => {
    setEditingProduct(p);
    setProductForm({
      title: p.title, short_description: p.short_description || "", full_description: p.full_description || "",
      image_url: p.image_url || "", image_urls: (p.image_urls || []) as string[],
      category_id: p.category_id || "", is_featured: p.is_featured,
      tags: (p.tags || []).join(", "), rating: String(p.rating || 0), review_count: String(p.review_count || 0),
    });
    setProductBrandId(p.brand_id || "");
    setDisplayImagesProduct(((p.image_urls || []) as string[]));
    setShowProductForm(true);
  };

  const tabGroups: { title: string; items: { id: AdminTab; label: string; icon: any }[] }[] = [
    {
      title: "Overview",
      items: [
        { id: "dashboard" as AdminTab, label: "Dashboard", icon: LayoutDashboard },
        { id: "analytics" as AdminTab, label: "Click Analytics", icon: BarChart3 },
        { id: "page-analytics" as AdminTab, label: "Page Analytics", icon: Activity },
      ],
    },
    {
      title: "Catalog",
      items: [
        { id: "products" as AdminTab, label: "Products", icon: Package },
        { id: "own-products" as AdminTab, label: "Own Products", icon: Package },
        { id: "categories" as AdminTab, label: "Categories", icon: Tag },
        { id: "brands" as AdminTab, label: "Brands", icon: Tag },
        { id: "expired" as AdminTab, label: "Expired Deals", icon: AlertCircle },
      ],
    },
    {
      title: "Add & Import",
      items: [
        { id: "links" as AdminTab, label: "Add Products", icon: Link2 },
        { id: "ai-assistant" as AdminTab, label: "Product Assistant", icon: Bot },
        { id: "amazon-account" as AdminTab, label: "Amazon", icon: Store },
        { id: "amazon-global" as AdminTab, label: "Global Fetch", icon: Globe },
        { id: "linktree" as AdminTab, label: "Linktree", icon: TreePine },
      ],
    },
    {
      title: "Marketing",
      items: [
        { id: "instagram" as AdminTab, label: "Social Posts", icon: Film },
        { id: "post-settings" as AdminTab, label: "Post Settings", icon: Megaphone },
        { id: "zernio" as AdminTab, label: "Zernio", icon: Zap },
        { id: "whatsapp" as AdminTab, label: "WhatsApp", icon: MessageCircle },
        { id: "banners" as AdminTab, label: "Banners", icon: ImageIcon },
        { id: "live" as AdminTab, label: "Live Shows", icon: Radio },
        { id: "n8n" as AdminTab, label: "n8n Automation", icon: Workflow },
        { id: "api" as AdminTab, label: "API & Webhooks", icon: Plug },
      ],
    },
    {
      title: "Sales",
      items: [
        { id: "orders" as AdminTab, label: "Orders", icon: ShoppingBag },
        { id: "delivery" as AdminTab, label: "Delivery", icon: Truck },
      ],
    },
    {
      title: "Curators",
      items: [
        { id: "merchandising" as AdminTab, label: "Merchandising", icon: Sparkles },
        { id: "subadmins" as AdminTab, label: "Sub-Admins", icon: Users },
        { id: "sub-access" as AdminTab, label: "Sub-User Access", icon: ShieldCheck },
        { id: "subshop-analytics" as AdminTab, label: "Sub-Shop Stats", icon: BarChart3 },
        { id: "curators" as AdminTab, label: "Curator Outreach", icon: Users },
      ],
    },
    {
      title: "Appearance & System",
      items: [
        { id: "card-design" as AdminTab, label: "Card Design", icon: LayoutDashboard },
        { id: "integrations" as AdminTab, label: "Integrations", icon: Sparkles },
        { id: "settings" as AdminTab, label: "Settings", icon: Settings },
      ],
    },
  ];

  const tabs = tabGroups.flatMap((g) => g.items);


  const StatusBadge = ({ status }: { status: string }) => (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full ${
      status === "connected" ? "bg-green-500/15 text-green-400" :
      status === "error" ? "bg-destructive/15 text-destructive" :
      "bg-secondary text-muted-foreground"
    }`}>
      {status === "connected" ? <CheckCircle className="h-3 w-3" /> :
       status === "error" ? <AlertCircle className="h-3 w-3" /> : null}
      {status === "connected" ? "Connected" : status === "error" ? "Error" : "Not Connected"}
    </span>
  );

  return (
    <div className="admin-interface min-h-screen bg-background overflow-x-hidden">
      <header className="bg-card border-b border-border px-3 md:px-4 py-2.5 md:py-3.5 flex items-center justify-between gap-2 sticky top-0 z-40">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 md:w-8 md:h-8 rounded-xl gradient-hero flex items-center justify-center shrink-0">
            <ShoppingBag className="h-4 w-4 text-primary-foreground" />
          </div>
          <span className="admin-brand-name text-foreground truncate">Curator<span className="text-primary"> District</span> <span className="admin-brand-role text-muted-foreground">Admin</span></span>
        </div>
        <div className="flex items-center gap-1.5 md:gap-3 shrink-0">
          <span className="text-xs text-muted-foreground hidden lg:inline">{user.email}</span>
          <a
            href="/shop/shopnyrahomeco/edit"
            className="inline-flex items-center gap-1.5 text-[11px] md:text-xs font-semibold px-2.5 md:px-3 py-1.5 rounded-lg bg-primary text-primary-foreground hover:opacity-90 transition"
          >
            <Store className="h-3.5 w-3.5" /> <span className="hidden sm:inline">Edit Shop</span>
          </a>
          <button onClick={async () => { await signOut(); window.location.href = "/admin/login"; }} className="text-muted-foreground hover:text-foreground p-2 rounded-lg hover:bg-secondary transition-colors">
            <LogOut className="h-4 w-4" />
          </button>
        </div>

      </header>

      {/* Mobile tab bar — horizontal scrolling pills */}
      <div className="md:hidden sticky top-[49px] z-30 bg-card/95 backdrop-blur border-b border-border">
        <div className="flex gap-1.5 overflow-x-auto px-3 py-2 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
          {tabs.map((tab) => (
            <button key={tab.id} onClick={() => setActiveTab(tab.id)}
              className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] text-sm font-medium whitespace-nowrap border transition-colors ${
                activeTab === tab.id
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-secondary text-muted-foreground border-border"
              }`}>
               <tab.icon className="h-5 w-5" strokeWidth={1.8} /> {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex">
        <nav className="w-60 shrink-0 bg-card border-r border-border min-h-[calc(100vh-57px)] p-3 hidden md:block overflow-y-auto">
          {tabGroups.map((group) => (
            <div key={group.title} className="mb-4">
               <p className="admin-sidebar-label px-3 mb-1.5 text-muted-foreground/70">{group.title}</p>
              <div className="space-y-0.5">
                {group.items.map((tab) => (
                  <button key={tab.id} onClick={() => setActiveTab(tab.id)}
                    className={`admin-nav-item w-full flex items-center gap-2.5 px-3.5 py-2 rounded-[10px] transition-colors ${
                      activeTab === tab.id ? "admin-nav-item--active bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:text-foreground hover:bg-secondary"
                    }`}>
                    <tab.icon className="h-[18px] w-[18px] shrink-0" strokeWidth={1.8} /> {tab.label}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </nav>

        <main className="flex-1 min-w-0 p-3 md:p-6 pb-16 md:pb-6">

          {/* Dashboard */}
          {activeTab === "dashboard" && (() => {
            const now = Date.now();
            const day = 86400000;
            let from: number | null = null;
            let to: number | null = null;
            if (dashRange === "today") from = new Date(new Date().setHours(0, 0, 0, 0)).getTime();
            else if (dashRange === "3d") from = now - 3 * day;
            else if (dashRange === "7d") from = now - 7 * day;
            else if (dashRange === "30d") from = now - 30 * day;
            else if (dashRange === "custom") {
              if (dashFrom) from = new Date(dashFrom).getTime();
              if (dashTo) to = new Date(dashTo).getTime() + day - 1;
            }
            const inRange = (iso?: string) => {
              if (!iso || (from === null && to === null)) return from === null && to === null;
              const t = new Date(iso).getTime();
              if (from !== null && t < from) return false;
              if (to !== null && t > to) return false;
              return true;
            };
            const filteredClicks = (clicks || []).filter((c: any) => inRange(c.clicked_at));
            const rangeLabel = dashRange === "all" ? "All time"
              : dashRange === "today" ? "Today"
              : dashRange === "3d" ? "Last 3 days"
              : dashRange === "7d" ? "Last 7 days"
              : dashRange === "30d" ? "Last 30 days"
              : `${dashFrom || "…"} → ${dashTo || "…"}`;
            const presets: { id: typeof dashRange; label: string }[] = [
              { id: "today", label: "Today" },
              { id: "3d", label: "3 days" },
              { id: "7d", label: "7 days" },
              { id: "30d", label: "30 days" },
              { id: "all", label: "All time" },
              { id: "custom", label: "Custom" },
            ];
            return (
            <div>
              <div className="flex flex-wrap items-center gap-3 mb-5">
                <h2 className="text-2xl font-bold text-foreground">Dashboard</h2>
                <span className="text-xs text-muted-foreground bg-secondary border border-border px-2.5 py-1 rounded-full">{rangeLabel}</span>
              </div>

              {/* Date range filter */}
              <div className="bg-card rounded-2xl border border-border p-3 mb-5 shadow-card">
                <div className="flex flex-wrap gap-1.5">
                  {presets.map((p) => (
                    <button key={p.id} onClick={() => setDashRange(p.id)}
                      className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors ${dashRange === p.id ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground hover:text-foreground"}`}>
                      {p.label}
                    </button>
                  ))}
                </div>
                {dashRange === "custom" && (
                  <div className="grid grid-cols-2 gap-2 mt-3">
                    <div>
                      <label className="text-[10px] font-medium text-muted-foreground mb-1 block">From</label>
                      <input type="date" value={dashFrom} onChange={(e) => setDashFrom(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-secondary border border-border text-xs text-foreground outline-none focus:ring-2 focus:ring-primary/30" />
                    </div>
                    <div>
                      <label className="text-[10px] font-medium text-muted-foreground mb-1 block">To</label>
                      <input type="date" value={dashTo} onChange={(e) => setDashTo(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-secondary border border-border text-xs text-foreground outline-none focus:ring-2 focus:ring-primary/30" />
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
                {[
                  { label: "Products", value: products?.length || 0, color: "text-primary" },
                  { label: "Categories", value: categories?.length || 0, color: "text-accent" },
                  { label: "Platforms", value: platforms?.length || 0, color: "text-foreground" },
                  { label: `Clicks (${rangeLabel})`, value: filteredClicks.length, color: "text-primary" },
                ].map((stat) => (
                  <div key={stat.label} className="bg-card rounded-2xl border border-border p-5 shadow-card">
                    <p className="text-xs text-muted-foreground font-medium">{stat.label}</p>
                    <p className={`text-3xl font-bold mt-1 ${stat.color}`}>{stat.value}</p>
                  </div>
                ))}
              </div>
              <h3 className="text-lg font-bold text-foreground mb-4">Recent Clicks</h3>
              {filteredClicks.length > 0 ? (
                <div className="bg-card rounded-2xl border border-border overflow-hidden shadow-card">
                  <table className="w-full text-sm">
                    <thead><tr className="bg-secondary">
                      <th className="text-left px-4 py-3 font-semibold text-foreground text-xs">Product</th>
                      <th className="text-left px-4 py-3 font-semibold text-foreground text-xs">Platform</th>
                      <th className="text-left px-4 py-3 font-semibold text-foreground text-xs">Time</th>
                    </tr></thead>
                    <tbody>
                      {filteredClicks.slice(0, 50).map((c: any) => (
                        <tr key={c.id} className="border-t border-border hover:bg-secondary/30 transition-colors">
                          <td className="px-4 py-3 text-muted-foreground">{c.platform_listings?.products?.title || "Unknown"}</td>
                          <td className="px-4 py-3 text-muted-foreground">{c.platform_listings?.platforms?.name || "Unknown"}</td>
                          <td className="px-4 py-3 text-muted-foreground">{new Date(c.clicked_at).toLocaleString()}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : <p className="text-sm text-muted-foreground">No clicks in this date range.</p>}
            </div>
            );
          })()}


          {/* Analytics */}
          {activeTab === "analytics" && (
            <div>
              <h2 className="text-xl md:text-2xl font-bold text-foreground mb-4 md:mb-6 flex items-center gap-2">
                <BarChart3 className="h-5 w-5 md:h-6 md:w-6 text-primary" /> Analytics & Insights
              </h2>

              {/* Summary Cards */}
              {(() => {
                const totalClicks = clicks?.length || 0;
                const today = new Date().toDateString();
                const todayClicks = clicks?.filter((c: any) => new Date(c.clicked_at).toDateString() === today).length || 0;
                const last7 = new Date(Date.now() - 7 * 86400000);
                const weekClicks = clicks?.filter((c: any) => new Date(c.clicked_at) >= last7).length || 0;
                const estimatedRevenue = clicks?.reduce((sum: number, c: any) => {
                  const price = c.platform_listings?.price || 0;
                  return sum + (Number(price) * 0.04);
                }, 0) || 0;

                return (
                  <div className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4 mb-6 md:mb-8">
                    <div className="bg-card rounded-xl md:rounded-2xl border border-border p-3.5 md:p-5 shadow-card">
                      <div className="flex items-center gap-1.5 mb-1">
                        <MousePointer className="h-3.5 w-3.5 md:h-4 md:w-4 text-primary" />
                        <p className="text-[10px] md:text-xs text-muted-foreground font-medium">Total Clicks</p>
                      </div>
                      <p className="text-2xl md:text-3xl font-bold text-foreground">{totalClicks}</p>
                    </div>
                    <div className="bg-card rounded-xl md:rounded-2xl border border-border p-3.5 md:p-5 shadow-card">
                      <div className="flex items-center gap-1.5 mb-1">
                        <TrendingUp className="h-3.5 w-3.5 md:h-4 md:w-4 text-deal-green" />
                        <p className="text-[10px] md:text-xs text-muted-foreground font-medium">Today</p>
                      </div>
                      <p className="text-2xl md:text-3xl font-bold text-deal-green">{todayClicks}</p>
                    </div>
                    <div className="bg-card rounded-xl md:rounded-2xl border border-border p-3.5 md:p-5 shadow-card">
                      <div className="flex items-center gap-1.5 mb-1">
                        <BarChart3 className="h-3.5 w-3.5 md:h-4 md:w-4 text-accent" />
                        <p className="text-[10px] md:text-xs text-muted-foreground font-medium">Last 7 Days</p>
                      </div>
                      <p className="text-2xl md:text-3xl font-bold text-accent">{weekClicks}</p>
                    </div>
                    <div className="bg-card rounded-xl md:rounded-2xl border border-border p-3.5 md:p-5 shadow-card">
                      <div className="flex items-center gap-1.5 mb-1">
                        <span className="text-xs md:text-sm">💰</span>
                        <p className="text-[10px] md:text-xs text-muted-foreground font-medium">Est. Revenue</p>
                      </div>
                      <p className="text-2xl md:text-3xl font-bold text-primary">${estimatedRevenue.toFixed(2)}</p>
                    </div>
                  </div>
                );
              })()}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6 mb-4 md:mb-6">
                {/* Category-wise clicks */}
                <div className="bg-card rounded-xl md:rounded-2xl border border-border shadow-card overflow-hidden">
                  <div className="px-4 md:px-5 py-3 md:py-4 border-b border-border">
                    <h3 className="text-xs md:text-sm font-bold text-foreground flex items-center gap-2">
                      <Tag className="h-3.5 w-3.5 md:h-4 md:w-4 text-primary" /> Clicks by Category
                    </h3>
                  </div>
                  <div className="p-4 md:p-5">
                    {(() => {
                      const catMap: Record<string, number> = {};
                      clicks?.forEach((c: any) => {
                        const cat = c.category_name || c.platform_listings?.products?.categories?.name || "Uncategorized";
                        catMap[cat] = (catMap[cat] || 0) + 1;
                      });
                      const sorted = Object.entries(catMap).sort((a, b) => b[1] - a[1]);
                      const max = sorted[0]?.[1] || 1;
                      if (sorted.length === 0) return <p className="text-sm text-muted-foreground">No data yet</p>;
                      return (
                        <div className="space-y-2.5 md:space-y-3">
                          {sorted.slice(0, 8).map(([cat, count]) => (
                            <div key={cat}>
                              <div className="flex items-center justify-between mb-1">
                                <span className="text-[11px] md:text-xs font-medium text-foreground truncate mr-2">{cat}</span>
                                <span className="text-[11px] md:text-xs font-bold text-muted-foreground shrink-0">{count}</span>
                              </div>
                              <div className="h-1.5 md:h-2 bg-secondary rounded-full overflow-hidden">
                                <div className="h-full gradient-hero rounded-full transition-all" style={{ width: `${(count / max) * 100}%` }} />
                              </div>
                            </div>
                          ))}
                        </div>
                      );
                    })()}
                  </div>
                </div>

                {/* Region-wise clicks */}
                <div className="bg-card rounded-xl md:rounded-2xl border border-border shadow-card overflow-hidden">
                  <div className="px-4 md:px-5 py-3 md:py-4 border-b border-border">
                    <h3 className="text-xs md:text-sm font-bold text-foreground flex items-center gap-2">
                      <MapPin className="h-3.5 w-3.5 md:h-4 md:w-4 text-accent" /> Clicks by Region
                    </h3>
                  </div>
                  <div className="p-4 md:p-5">
                    {(() => {
                      const tzToRegion: Record<string, string> = {
                        "Asia/Kolkata": "🇮🇳 India", "Asia/Calcutta": "🇮🇳 India", "Asia/Mumbai": "🇮🇳 India",
                        "America/New_York": "🇺🇸 US East", "America/Chicago": "🇺🇸 US Central", "America/Denver": "🇺🇸 US Mountain", "America/Los_Angeles": "🇺🇸 US West",
                        "Europe/London": "🇬🇧 UK", "Europe/Berlin": "🇩🇪 Germany", "Europe/Paris": "🇫🇷 France",
                        "Asia/Tokyo": "🇯🇵 Japan", "Asia/Shanghai": "🇨🇳 China", "Asia/Dubai": "🇦🇪 UAE",
                        "Australia/Sydney": "🇦🇺 Australia", "America/Toronto": "🇨🇦 Canada", "America/Sao_Paulo": "🇧🇷 Brazil",
                      };
                      const ccToRegion: Record<string, string> = {
                        "IN": "🇮🇳 India", "US": "🇺🇸 United States", "GB": "🇬🇧 UK", "DE": "🇩🇪 Germany",
                        "FR": "🇫🇷 France", "JP": "🇯🇵 Japan", "CN": "🇨🇳 China", "AE": "🇦🇪 UAE",
                        "AU": "🇦🇺 Australia", "CA": "🇨🇦 Canada", "BR": "🇧🇷 Brazil",
                      };
                      const regionMap: Record<string, number> = {};
                      clicks?.forEach((c: any) => {
                        let label = "🌍 Other";
                        if (c.country_code && ccToRegion[c.country_code]) {
                          label = ccToRegion[c.country_code];
                        } else if (c.region && tzToRegion[c.region]) {
                          label = tzToRegion[c.region];
                        } else if (c.region) {
                          const parts = c.region.split("/");
                          label = "🌍 " + (parts[1] || parts[0] || "Other").replace(/_/g, " ");
                        }
                        regionMap[label] = (regionMap[label] || 0) + 1;
                      });
                      const sorted = Object.entries(regionMap).sort((a, b) => b[1] - a[1]);
                      const max = sorted[0]?.[1] || 1;
                      if (sorted.length === 0) return <p className="text-sm text-muted-foreground">No data yet</p>;
                      return (
                        <div className="space-y-2.5 md:space-y-3">
                          {sorted.slice(0, 8).map(([region, count]) => (
                            <div key={region}>
                              <div className="flex items-center justify-between mb-1">
                                <span className="text-[11px] md:text-xs font-medium text-foreground truncate mr-2">{region}</span>
                                <span className="text-[11px] md:text-xs font-bold text-muted-foreground shrink-0">{count}</span>
                              </div>
                              <div className="h-1.5 md:h-2 bg-secondary rounded-full overflow-hidden">
                                <div className="h-full gradient-warm rounded-full transition-all" style={{ width: `${(count / max) * 100}%` }} />
                              </div>
                            </div>
                          ))}
                        </div>
                      );
                    })()}
                  </div>
                </div>
              </div>

              {/* Daily Click Trend */}
              <div className="bg-card rounded-xl md:rounded-2xl border border-border shadow-card overflow-hidden mb-4 md:mb-6">
                <div className="px-4 md:px-5 py-3 md:py-4 border-b border-border">
                  <h3 className="text-xs md:text-sm font-bold text-foreground flex items-center gap-2">
                    <TrendingUp className="h-3.5 w-3.5 md:h-4 md:w-4 text-deal-green" /> Click Trend (Last 14 Days)
                  </h3>
                </div>
                <div className="p-4 md:p-5 overflow-x-auto">
                  {(() => {
                    const dayMap: Record<string, number> = {};
                    for (let i = 13; i >= 0; i--) {
                      const d = new Date(Date.now() - i * 86400000);
                      const key = d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
                      dayMap[key] = 0;
                    }
                    clicks?.forEach((c: any) => {
                      const d = new Date(c.clicked_at);
                      const key = d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
                      if (key in dayMap) dayMap[key]++;
                    });
                    const entries = Object.entries(dayMap);
                    const max = Math.max(...Object.values(dayMap), 1);
                    return (
                      <div className="flex items-end gap-1 md:gap-1.5 h-28 md:h-40 min-w-[320px]">
                        {entries.map(([day, count]) => (
                          <div key={day} className="flex-1 flex flex-col items-center gap-1">
                            <span className="text-[7px] md:text-[9px] text-muted-foreground font-medium">{count > 0 ? count : ""}</span>
                            <div className="w-full gradient-hero rounded-t-sm md:rounded-t-md transition-all" style={{ height: `${(count / max) * 100}%`, minHeight: count > 0 ? 4 : 1 }} />
                            <span className="text-[6px] md:text-[8px] text-muted-foreground -rotate-45 origin-top-left whitespace-nowrap">{day}</span>
                          </div>
                        ))}
                      </div>
                    );
                  })()}
                </div>
              </div>

              {/* Top Products by Clicks - mobile card layout */}
              <div className="bg-card rounded-xl md:rounded-2xl border border-border shadow-card overflow-hidden">
                <div className="px-4 md:px-5 py-3 md:py-4 border-b border-border">
                  <h3 className="text-xs md:text-sm font-bold text-foreground flex items-center gap-2">
                    <Package className="h-3.5 w-3.5 md:h-4 md:w-4 text-primary" /> Top Products by Clicks
                  </h3>
                </div>
                {/* Desktop table */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead><tr className="bg-secondary">
                      <th className="text-left px-4 py-3 font-semibold text-foreground text-xs">#</th>
                      <th className="text-left px-4 py-3 font-semibold text-foreground text-xs">Product</th>
                      <th className="text-left px-4 py-3 font-semibold text-foreground text-xs">Clicks</th>
                      <th className="text-left px-4 py-3 font-semibold text-foreground text-xs">Est. Revenue</th>
                    </tr></thead>
                    <tbody>
                      {(() => {
                        const prodMap: Record<string, { title: string; clicks: number; revenue: number }> = {};
                        clicks?.forEach((c: any) => {
                          const title = c.platform_listings?.products?.title || "Unknown";
                          const price = Number(c.platform_listings?.price || 0);
                          if (!prodMap[title]) prodMap[title] = { title, clicks: 0, revenue: 0 };
                          prodMap[title].clicks++;
                          prodMap[title].revenue += price * 0.04;
                        });
                        return Object.values(prodMap)
                          .sort((a, b) => b.clicks - a.clicks)
                          .slice(0, 10)
                          .map((p, i) => (
                            <tr key={p.title} className="border-t border-border hover:bg-secondary/30 transition-colors">
                              <td className="px-4 py-3 text-muted-foreground font-bold">{i + 1}</td>
                              <td className="px-4 py-3 text-foreground font-medium">{p.title}</td>
                              <td className="px-4 py-3 text-primary font-bold">{p.clicks}</td>
                              <td className="px-4 py-3 text-deal-green font-bold">${p.revenue.toFixed(2)}</td>
                            </tr>
                          ));
                      })()}
                    </tbody>
                  </table>
                </div>
                {/* Mobile card list */}
                <div className="md:hidden divide-y divide-border">
                  {(() => {
                    const prodMap: Record<string, { title: string; clicks: number; revenue: number }> = {};
                    clicks?.forEach((c: any) => {
                      const title = c.platform_listings?.products?.title || "Unknown";
                      const price = Number(c.platform_listings?.price || 0);
                      if (!prodMap[title]) prodMap[title] = { title, clicks: 0, revenue: 0 };
                      prodMap[title].clicks++;
                      prodMap[title].revenue += price * 0.04;
                    });
                    return Object.values(prodMap)
                      .sort((a, b) => b.clicks - a.clicks)
                      .slice(0, 10)
                      .map((p, i) => (
                        <div key={p.title} className="px-4 py-3 flex items-center gap-3">
                          <span className="text-xs font-bold text-muted-foreground w-5 shrink-0">{i + 1}</span>
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-medium text-foreground truncate">{p.title}</p>
                            <div className="flex gap-3 mt-0.5">
                              <span className="text-[10px] text-primary font-bold">{p.clicks} clicks</span>
                              <span className="text-[10px] text-deal-green font-bold">${p.revenue.toFixed(2)}</span>
                            </div>
                          </div>
                        </div>
                      ));
                  })()}
                </div>
              </div>
            </div>
          )}


          {activeTab === "amazon-account" && (
            <div>
              <div className="flex items-center justify-between mb-2">
                <h2 className="text-2xl font-bold text-foreground">Amazon Associates</h2>
                <StatusBadge status={amazonStatus} />
              </div>
              <p className="text-sm text-muted-foreground mb-6">Connect your Amazon Associates account to manage affiliate products.</p>
              
              {amazonLoading ? (
                <div className="flex items-center justify-center py-16">
                  <Loader2 className="h-6 w-6 animate-spin text-primary" />
                </div>
              ) : (
                <div className="space-y-6 max-w-2xl">
                  <div className="bg-card rounded-2xl border border-border p-6 shadow-card">
                    <h3 className="text-sm font-bold text-foreground mb-1 flex items-center gap-2">
                      <Store className="h-4 w-4 text-primary" /> Tag-Only Setup (Recommended)
                    </h3>
                    <p className="text-xs text-muted-foreground mb-5">
                      Just paste your Associate Tracking ID — every Amazon link added or imported will automatically be tagged with it so you earn commissions. Get it from{" "}
                      <a href="https://affiliate-program.amazon.com/" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                        Amazon Associates
                      </a>.
                    </p>
                    <div className="space-y-3">
                      <InputField label="Associate Tag (Tracking ID)" placeholder="your-tag-20"
                        value={amazonCreds.associate_tag}
                        onChange={(e: any) => setAmazonCreds({ ...amazonCreds, associate_tag: e.target.value })} />
                      <div>
                        <label className="text-xs font-medium text-muted-foreground mb-1 block">Marketplace</label>
                        <select value={amazonCreds.marketplace}
                          onChange={(e) => setAmazonCreds({ ...amazonCreds, marketplace: e.target.value })}
                          className="w-full px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 text-foreground">
                          <option value="www.amazon.com">Amazon.com (US)</option>
                          <option value="www.amazon.co.uk">Amazon.co.uk (UK)</option>
                          <option value="www.amazon.in">Amazon.in (India)</option>
                          <option value="www.amazon.de">Amazon.de (Germany)</option>
                          <option value="www.amazon.ca">Amazon.ca (Canada)</option>
                          <option value="www.amazon.co.jp">Amazon.co.jp (Japan)</option>
                        </select>
                      </div>

                      <details className="rounded-xl border border-border bg-secondary/40 px-3 py-2">
                        <summary className="text-xs font-semibold text-foreground cursor-pointer">Advanced: PA-API keys (optional)</summary>
                        <p className="text-[11px] text-muted-foreground mt-2 mb-3">Only needed for live price refresh & official Amazon product search. Leave blank for tag-only mode.</p>
                        <div className="space-y-3">
                          <InputField label="Access Key ID" placeholder="AKIAIOSFODNN7EXAMPLE"
                            value={amazonCreds.access_key}
                            onChange={(e: any) => setAmazonCreds({ ...amazonCreds, access_key: e.target.value })} />
                          <InputField label="Secret Key" type="password" placeholder="••••••••••••••••"
                            value={amazonCreds.secret_key}
                            onChange={(e: any) => setAmazonCreds({ ...amazonCreds, secret_key: e.target.value })} />
                        </div>
                      </details>

                      <button onClick={handleSaveAmazonCreds}
                        disabled={!amazonCreds.associate_tag || amazonSaving}
                        className="w-full bg-primary text-primary-foreground py-3 rounded-xl text-sm font-semibold hover:bg-primary/90 transition-colors disabled:opacity-50 flex items-center justify-center gap-2">
                        {amazonSaving ? <><Loader2 className="h-4 w-4 animate-spin" /> Saving...</> : "Save & Connect"}
                      </button>
                    </div>
                  </div>

                  {amazonStatus === "connected" && (
                    <div className="bg-card rounded-2xl border border-border p-6 shadow-card">
                      <h3 className="text-sm font-bold text-foreground mb-4 flex items-center gap-2">
                        <CheckCircle className="h-4 w-4 text-green-400" /> Connection Status
                      </h3>
                      <div className="space-y-2.5">
                        <div className="flex justify-between items-center text-sm">
                          <span className="text-muted-foreground">Associate Tag</span>
                          <span className="text-foreground font-medium">{amazonCreds.associate_tag}</span>
                        </div>
                        <div className="flex justify-between items-center text-sm">
                          <span className="text-muted-foreground">Marketplace</span>
                          <span className="text-foreground font-medium">{amazonCreds.marketplace}</span>
                        </div>
                        <div className="flex justify-between items-center text-sm">
                          <span className="text-muted-foreground">Products Added</span>
                          <span className="text-foreground font-medium">{products?.length || 0}</span>
                        </div>
                      </div>
                      <div className="mt-4 p-3 bg-primary/10 rounded-xl">
                        <p className="text-xs text-primary">
                          ✅ Account connected. Go to <button onClick={() => setActiveTab("links")} className="underline font-semibold">Add Products</button> to add Amazon affiliate products.
                        </p>
                      </div>
                    </div>
                  )}

                  <div className="bg-card rounded-2xl border border-border p-6 shadow-card">
                    <h3 className="text-sm font-bold text-foreground mb-3">How it works</h3>
                    <ol className="space-y-2.5 text-xs text-muted-foreground">
                      <li className="flex gap-2"><span className="bg-primary text-primary-foreground w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0">1</span> Sign up for Amazon Associates at affiliate-program.amazon.com</li>
                      <li className="flex gap-2"><span className="bg-primary text-primary-foreground w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0">2</span> Get your Associate Tag, Access Key & Secret Key from your account</li>
                      <li className="flex gap-2"><span className="bg-primary text-primary-foreground w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0">3</span> Enter credentials above and save</li>
                      <li className="flex gap-2"><span className="bg-primary text-primary-foreground w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0">4</span> Add products manually with your affiliate links in the "Add Products" tab</li>
                    </ol>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Global Amazon Fetch */}
          {activeTab === "ai-assistant" && <AiProductChatTab />}
          {activeTab === "amazon-global" && <GlobalAmazonTab />}

          {activeTab === "banners" && <BannersTab />}
          {activeTab === "live" && user && <LiveShowsTab ownerId={user.id} platform />}
          {activeTab === "brands" && <BrandsTab />}

          {/* Amazon Links / Add Products */}
          {activeTab === "links" && (
            <div>
              <h2 className="text-2xl font-bold text-foreground mb-2">Add Amazon Products</h2>
              <p className="text-sm text-muted-foreground mb-6">Add products with your Amazon affiliate links.</p>

              <div className="bg-gradient-to-r from-primary/10 to-accent/10 border border-primary/20 rounded-2xl p-4 mb-6 max-w-2xl flex items-center justify-between gap-4">
                <div>
                  <h3 className="text-sm font-bold text-foreground mb-1">🧩 Chrome Extension</h3>
                  <p className="text-xs text-muted-foreground">Import products directly from Amazon (or any URL) with 1 click. Bulk import supported.</p>
                </div>
                <button
                  onClick={() => {
                    fetch("/nc-deals-extension.zip")
                      .then((r) => { if (!r.ok) throw new Error(`Download failed: ${r.status}`); return r.blob(); })
                      .then((blob) => {
                        const a = document.createElement("a");
                        a.href = URL.createObjectURL(blob);
                        a.download = "nc-deals-extension.zip";
                        a.click();
                        URL.revokeObjectURL(a.href);
                      })
                      .catch((err) => toast({ title: "Download failed", description: err.message, variant: "destructive" }));
                  }}
                  className="shrink-0 bg-primary text-primary-foreground px-4 py-2 rounded-xl text-xs font-bold hover:bg-primary/90 transition-colors whitespace-nowrap"
                >
                  Download .zip
                </button>
              </div>

              <div className="bg-card rounded-2xl border border-border p-6 shadow-card max-w-2xl mb-8">
                <h3 className="text-sm font-bold text-foreground mb-4 flex items-center gap-2">
                  <Plus className="h-4 w-4 text-primary" /> New Amazon Product
                </h3>
                <div className="space-y-3">
                  <div>
                    <label className="text-xs font-medium text-muted-foreground mb-1 block">Amazon Affiliate URL</label>
                    <div className="flex gap-2">
                      <input placeholder="https://amzn.to/... or full Amazon URL" value={amazonLinkForm.affiliate_url}
                        onChange={(e: any) => setAmazonLinkForm({ ...amazonLinkForm, affiliate_url: e.target.value })}
                        className="flex-1 px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 transition-all text-foreground" />
                      <button onClick={handleAutoFetch} disabled={!amazonLinkForm.affiliate_url || fetchingDetails}
                        className="shrink-0 bg-accent text-accent-foreground px-4 py-2.5 rounded-xl text-xs font-bold hover:bg-accent/90 transition-colors disabled:opacity-50 flex items-center gap-1.5">
                        {fetchingDetails ? <><Loader2 className="h-3.5 w-3.5 animate-spin" /> Fetching...</> : <><Wand2 className="h-3.5 w-3.5" /> Auto-Fill</>}
                      </button>
                    </div>
                    <p className="text-[10px] text-muted-foreground mt-1">Paste the URL and click Auto-Fill to fetch title, price, image & description automatically.</p>
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-foreground mb-1.5 flex items-center gap-1.5">
                      Product Title <span className="text-[10px] font-medium text-primary bg-primary/10 px-1.5 py-0.5 rounded">Editable</span>
                      <button type="button" onClick={() => handleAiRewrite("title")} disabled={aiRewriting !== null || !amazonLinkForm.title}
                        className="ml-auto inline-flex items-center gap-1 text-[10px] font-bold px-2 py-1 rounded-md bg-gradient-to-r from-purple-500 to-pink-500 text-white hover:opacity-90 disabled:opacity-50 transition">
                        {aiRewriting === "title" ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />}
                        Rewrite
                      </button>
                    </label>
                    <textarea
                      rows={2}
                      placeholder="e.g. Apple AirPods Pro"
                      value={amazonLinkForm.title}
                      onChange={(e) => setAmazonLinkForm({ ...amazonLinkForm, title: e.target.value })}
                      className="w-full px-3 py-2.5 rounded-xl bg-background border border-border focus:border-primary focus:ring-2 focus:ring-primary/20 text-sm text-foreground outline-none transition-colors resize-y leading-relaxed"
                    />
                    <p className="text-[10px] text-muted-foreground mt-1">Edit manually or click Rewrite for an original, SEO-friendly version.</p>
                  </div>
                  <div>
                    <label className="text-xs font-medium text-muted-foreground mb-1 block">
                      Custom URL slug <span className="text-[10px] text-muted-foreground">(optional, e.g. <code>firestick</code> → curatordistrict.com/firestick)</span>
                    </label>
                    <div className="flex items-stretch rounded-xl border border-border bg-secondary overflow-hidden focus-within:ring-2 focus-within:ring-primary/30">
                      <span className="px-3 flex items-center text-xs text-muted-foreground bg-background/40 border-r border-border select-none">/</span>
                      <input
                        value={amazonLinkForm.slug}
                        onChange={(e) => setAmazonLinkForm({ ...amazonLinkForm, slug: e.target.value.replace(/\s+/g, "-").toLowerCase() })}
                        placeholder="firestick"
                        className="flex-1 px-3 py-2.5 bg-transparent text-sm text-foreground outline-none"
                      />
                    </div>
                    <p className="text-[10px] text-muted-foreground mt-1">Leave empty to use the default product link. Allowed: lowercase letters, numbers, dashes.</p>
                  </div>
                  {/* Manual upload + fetched images gallery */}
                  <div className="rounded-xl border border-border bg-secondary/40 p-3 space-y-2.5">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <label className="text-xs font-bold text-foreground flex items-center gap-1.5">
                        <ImageIcon className="h-3.5 w-3.5 text-primary" /> Images {amazonLinkForm.image_urls.length > 0 ? `(${amazonLinkForm.image_urls.length})` : ""}
                      </label>
                      <label className="cursor-pointer inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1.5 rounded-lg bg-primary text-primary-foreground hover:opacity-90">
                        {uploadingAmazonImage ? <Loader2 className="h-3 w-3 animate-spin" /> : <Plus className="h-3 w-3" />} Upload
                        <input type="file" accept="image/*" multiple className="hidden" disabled={uploadingAmazonImage}
                          onChange={(e) => { handleManualImageUpload(e.target.files, "amazon"); e.currentTarget.value = ""; }} />
                      </label>
                    </div>
                    {amazonLinkForm.image_urls.length > 0 && (
                      <>
                        <p className="text-[10px] text-muted-foreground">Click to set primary · ✓ tick = show on customer card · ✨ shift-click = Enhance</p>
                        <div className="flex gap-2 overflow-x-auto pb-2">
                          {amazonLinkForm.image_urls.map((imgUrl, idx) => {
                            const isSelected = selectedEnhanceImages.includes(imgUrl);
                            const isDisplayed = displayImagesAmazon.includes(imgUrl);
                            return (
                              <div key={idx} className="relative shrink-0">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    if (e.shiftKey || e.ctrlKey || e.metaKey) {
                                      toggleEnhanceImage(imgUrl);
                                    } else {
                                      setAmazonLinkForm({ ...amazonLinkForm, image_url: imgUrl });
                                    }
                                  }}
                                  className={`w-20 h-20 rounded-lg border-2 overflow-hidden transition-all ${
                                    amazonLinkForm.image_url === imgUrl ? "border-primary ring-2 ring-primary/30" : "border-border hover:border-primary/40"
                                  }`}
                                >
                                  <img src={imgUrl} alt={`Product ${idx + 1}`} className="w-full h-full object-contain bg-background"
                                    onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
                                </button>
                                <button type="button" onClick={() => toggleDisplayImage(imgUrl, "amazon")}
                                  className={`absolute -top-1.5 -left-1.5 w-5 h-5 rounded-full flex items-center justify-center shadow-md transition ${
                                    isDisplayed ? "bg-green-500 text-white" : "bg-background border border-border text-muted-foreground hover:bg-green-500/10"
                                  }`}
                                  title={isDisplayed ? "Shown on product card" : "Hidden from product card"}>
                                  {isDisplayed ? <Check className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
                                </button>
                                <button type="button" onClick={() => toggleEnhanceImage(imgUrl)}
                                  className={`absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full flex items-center justify-center shadow-md transition ${
                                    isSelected ? "bg-purple-500 text-white" : "bg-background border border-border text-muted-foreground hover:bg-purple-500/10"
                                  }`}
                                  title={isSelected ? "Selected for Enhance" : "Select for Enhance"}>
                                  {isSelected ? <Check className="h-3 w-3" /> : <Sparkles className="h-3 w-3" />}
                                </button>
                              </div>
                            );
                          })}
                        </div>
                        <p className="text-[10px] text-muted-foreground">{displayImagesAmazon.length} of {amazonLinkForm.image_urls.length} selected for the customer card.</p>
                      </>
                    )}
                  </div>
                  {amazonLinkForm.image_urls.length > 0 && (
                    <div>
                      <div className="flex gap-2 overflow-x-auto pb-2 hidden">
                        {amazonLinkForm.image_urls.map((imgUrl, idx) => (<div key={idx}></div>))}
                      </div>

                      {selectedEnhanceImages.length > 0 && (
                        <div className="mt-3 p-3 rounded-xl border border-purple-500/30 bg-purple-500/5 space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                              <Sparkles className="h-3.5 w-3.5 text-purple-500" />
                              {selectedEnhanceImages.length} image{selectedEnhanceImages.length > 1 ? "s" : ""} selected
                            </span>
                            <button type="button" onClick={() => setSelectedEnhanceImages([])} className="text-[10px] text-muted-foreground hover:text-foreground">Clear</button>
                          </div>
                          <div className="space-y-1.5">
                            <label className="text-[10px] font-semibold text-foreground flex items-center gap-1.5">
                              Quick instruction (for prompt writer)
                            </label>
                            <div className="flex gap-2">
                              <input
                                type="text"
                                value={enhanceInstruction}
                                onChange={(e) => setEnhanceInstruction(e.target.value)}
                                placeholder="e.g. lifestyle scene with warm lighting"
                                className="flex-1 px-3 py-2 rounded-lg bg-background border border-border text-xs text-foreground outline-none focus:ring-2 focus:ring-purple-500/30"
                              />
                              <button
                                type="button"
                                onClick={handleAiWriteImagePrompt}
                                disabled={aiPromptWriting}
                                className="shrink-0 inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-2 rounded-lg bg-gradient-to-r from-blue-500 to-cyan-500 text-white hover:opacity-90 disabled:opacity-50"
                                title="Write an image prompt with the service"
                              >
                                {aiPromptWriting ? <Loader2 className="h-3 w-3 animate-spin" /> : <Wand2 className="h-3 w-3" />}
                                Write
                              </button>
                            </div>
                          </div>
                          <textarea
                            value={enhancePrompt}
                            onChange={(e) => setEnhancePrompt(e.target.value)}
                            rows={3}
                            placeholder="Final prompt sent to the image service. Edit freely or click Write to create from your instruction."
                            className="w-full px-3 py-2 rounded-lg bg-background border border-border text-xs text-foreground outline-none focus:ring-2 focus:ring-purple-500/30"
                          />
                          <div className="grid grid-cols-2 gap-2">
                            <button type="button" onClick={() => handleEnhanceSelected("auto")} disabled={enhancingImages}
                              className="bg-gradient-to-r from-amber-500 to-orange-500 text-white py-2 rounded-lg text-xs font-bold hover:opacity-90 disabled:opacity-50 flex items-center justify-center gap-1.5">
                              {enhancingImages ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />} Auto Enhance
                            </button>
                            <button type="button" onClick={() => handleEnhanceSelected("manual")} disabled={enhancingImages || !enhancePrompt.trim()}
                              className="bg-gradient-to-r from-purple-500 to-pink-500 text-white py-2 rounded-lg text-xs font-bold hover:opacity-90 disabled:opacity-50 flex items-center justify-center gap-1.5">
                              {enhancingImages ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />} Use This Prompt
                            </button>
                          </div>
                          <p className="text-[10px] text-muted-foreground">Auto = smart prompt from product title & category. Use This Prompt = uses the prompt above.</p>
                        </div>
                      )}
                    </div>
                  )}
                  {amazonLinkForm.image_url && amazonLinkForm.image_urls.length === 0 && (
                    <div className="flex items-center gap-3 p-2 bg-secondary/50 rounded-xl border border-border">
                      <img src={amazonLinkForm.image_url} alt="Preview" className="w-16 h-16 object-contain rounded-lg border border-border bg-background" 
                        onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
                      <span className="text-xs text-muted-foreground truncate flex-1">{amazonLinkForm.image_url}</span>
                    </div>
                  )}
                  <InputField label="Primary Image URL" placeholder="https://m.media-amazon.com/images/..." value={amazonLinkForm.image_url}
                    onChange={(e: any) => setAmazonLinkForm({ ...amazonLinkForm, image_url: e.target.value })} />
                  <div className="grid grid-cols-2 gap-3">
                    <InputField label="Deal Price" type="number" step="0.01" placeholder="29.99" value={amazonLinkForm.price}
                      onChange={(e: any) => setAmazonLinkForm({ ...amazonLinkForm, price: e.target.value })} />
                    <InputField label="Original Price (MRP)" type="number" step="0.01" placeholder="49.99" value={amazonLinkForm.original_price}
                      onChange={(e: any) => setAmazonLinkForm({ ...amazonLinkForm, original_price: e.target.value })} />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-muted-foreground mb-1 block">Category</label>
                    <select value={amazonLinkForm.category_id}
                      onChange={(e) => setAmazonLinkForm({ ...amazonLinkForm, category_id: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 text-foreground">
                      <option value="">Select Category</option>
                      {categories?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  </div>
                  <BrandSelect value={amazonBrandId} onChange={setAmazonBrandId} />
                  <CollectionSelect
                    ownerId={mainShopOwnerId}
                    value={amazonCollectionId}
                    onChange={setAmazonCollectionId}
                  />
                  <div className="rounded-xl border border-purple-500/30 bg-purple-500/5 p-3">
                    <label className="text-[11px] font-bold text-foreground mb-1.5 flex items-center gap-1.5">
                       <Sparkles className="h-3 w-3 text-purple-500" /> Quick description
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={quickDescSeedAmazon}
                        onChange={(e) => setQuickDescSeedAmazon(e.target.value)}
                        placeholder="e.g. fast charging, 65W, USB-C"
                        className="flex-1 px-3 py-2 rounded-lg bg-background border border-border text-xs text-foreground outline-none focus:ring-2 focus:ring-purple-500/30"
                      />
                      <button type="button" onClick={() => handleQuickDescription("amazon")} disabled={quickDescBusy === "amazon"}
                        className="shrink-0 inline-flex items-center gap-1 text-[11px] font-bold px-3 py-2 rounded-lg bg-gradient-to-r from-purple-500 to-pink-500 text-white hover:opacity-90 disabled:opacity-50">
                        {quickDescBusy === "amazon" ? <Loader2 className="h-3 w-3 animate-spin" /> : <Wand2 className="h-3 w-3" />}
                        Generate
                      </button>
                    </div>
                     <p className="text-[10px] text-muted-foreground mt-1">Type a few keywords; the service fills the description below.</p>
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-foreground mb-1.5 flex items-center gap-1.5">
                      Short Description <span className="text-[10px] font-medium text-primary bg-primary/10 px-1.5 py-0.5 rounded">Editable</span>
                      <button type="button" onClick={() => handleAiRewrite("description")} disabled={aiRewriting !== null}
                        className="ml-auto inline-flex items-center gap-1 text-[10px] font-bold px-2 py-1 rounded-md bg-gradient-to-r from-purple-500 to-pink-500 text-white hover:opacity-90 disabled:opacity-50 transition">
                        {aiRewriting === "description" ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />}
                        Rewrite
                      </button>
                    </label>
                    <textarea
                      placeholder="Brief product description"
                      value={amazonLinkForm.short_description}
                      onChange={(e) => setAmazonLinkForm({ ...amazonLinkForm, short_description: e.target.value })}
                      rows={4}
                      className="w-full px-3 py-2.5 rounded-xl bg-background border border-border focus:border-primary focus:ring-2 focus:ring-primary/20 text-sm text-foreground outline-none transition-colors resize-y leading-relaxed"
                    />
                    <p className="text-[10px] text-muted-foreground mt-1">Edit manually or click Rewrite for an original version.</p>
                  </div>
                  <button onClick={handleAddAmazonLink} disabled={!amazonLinkForm.title || !amazonLinkForm.affiliate_url || addingLink}
                    className="w-full bg-primary text-primary-foreground py-3 rounded-xl text-sm font-semibold hover:bg-primary/90 transition-colors disabled:opacity-50 flex items-center justify-center gap-2">
                    {addingLink ? <><Loader2 className="h-4 w-4 animate-spin" /> Adding...</> : <><ExternalLink className="h-4 w-4" /> Add Amazon Product</>}
                  </button>
                </div>
              </div>
              <h3 className="text-sm font-bold text-foreground mb-3">Added Products</h3>
              <div className="space-y-2">
                {products?.filter((p: any) => p.platform_listings?.some((l: any) => l.platforms?.name?.toLowerCase().includes("amazon"))).map((p: any) => (
                  <div key={p.id} className="flex items-center gap-4 rounded-lg border border-[#E5E5E5] bg-white p-4 transition-colors hover:border-accent/60">
                    <img src={p.image_url || "/placeholder.svg"} alt={p.title} className="h-14 w-14 shrink-0 rounded-lg border border-[#E5E5E5] bg-[#F7F7F5] object-cover" />
                    <div className="flex-1 min-w-0">
                      <h4 className="font-semibold text-foreground text-sm truncate">{p.title}</h4>
                      <p className="text-xs text-muted-foreground">{p.platform_listings?.length || 0} listing(s)</p>
                    </div>
                    <div className="flex gap-2 shrink-0">
                      <button onClick={() => openEditProduct(p)} className="text-primary hover:opacity-70 p-1.5 rounded-lg hover:bg-secondary"><Edit className="h-4 w-4" /></button>
                      <button onClick={() => handleDeleteProduct(p.id)} className="text-destructive hover:opacity-70 p-1.5 rounded-lg hover:bg-secondary"><Trash2 className="h-4 w-4" /></button>
                    </div>
                  </div>
                ))}
                {(!products || products.filter((p: any) => p.platform_listings?.some((l: any) => l.platforms?.name?.toLowerCase().includes("amazon"))).length === 0) && (
                  <p className="text-sm text-muted-foreground text-center py-8">No Amazon products added yet.</p>
                )}
              </div>
            </div>
          )}

          {/* Zernio Integration */}
          {activeTab === "zernio" && <ZernioTab />}

          {activeTab === "instagram" && <InstagramTab />}
          {activeTab === "post-settings" && <AiPostSettingsTab />}
          {activeTab === "n8n" && <N8nTab />}
          {activeTab === "api" && <ApiWebhooksTab />}
          {activeTab === "whatsapp" && <WhatsAppTab />}

          {activeTab === "integrations" && <IntegrationsTab />}
          {activeTab === "subadmins" && <SubAdminsTab />}
          {activeTab === "sub-access" && <SubUserAccessTab />}
          {activeTab === "subshop-analytics" && <SubshopAnalyticsTab />}
          {activeTab === "page-analytics" && <PageAnalyticsTab />}
          {activeTab === "curators" && <CuratorAppsTab />}
          {activeTab === "expired" && <ExpiredProductsTab />}
          {activeTab === "card-design" && <CardDesignTab />}
          {activeTab === "orders" && <OrdersManager />}
          {activeTab === "own-products" && user && <OwnProductTab ownerId={user.id} />}
          {activeTab === "merchandising" && <MerchandisingTab products={products ?? []} userId={user?.id} isAdmin />}
          {activeTab === "delivery" && user && <StoreDeliveryTab ownerId={user.id} />}

          {/* Linktree Sync */}
          {activeTab === "linktree" && (
            <div>
              <h2 className="text-2xl font-bold text-foreground mb-2">Linktree Shop Sync</h2>
              <p className="text-sm text-muted-foreground mb-6">Import products from your Linktree shop automatically.</p>

              <div className="bg-card rounded-2xl border border-border p-6 shadow-card max-w-2xl mb-6">
                <h3 className="text-sm font-bold text-foreground mb-4 flex items-center gap-2">
                  <TreePine className="h-4 w-4 text-primary" /> Linktree Shop URL
                </h3>
                <div className="space-y-3">
                  <div className="flex gap-2">
                    <input placeholder="https://linktr.ee/your-shop" value={linktreeUrl}
                      onChange={(e) => setLinktreeUrl(e.target.value)}
                      className="flex-1 px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 transition-all text-foreground" />
                    <button onClick={async () => {
                      setLinktreeLoading(true);
                      try {
                        const { data, error } = await supabase.functions.invoke("linktree-sync", {
                          body: { action: "preview", linktree_url: linktreeUrl },
                        });
                        if (error) throw error;
                        if (data?.success) {
                          setLinktreeProducts(data.products || []);
                          toast({ title: `Found ${data.count} products`, description: "Review and click Sync to import them." });
                        } else {
                          toast({ title: "Error", description: data?.error || "Failed to fetch", variant: "destructive" });
                        }
                      } catch (err: any) {
                        toast({ title: "Error", description: err.message, variant: "destructive" });
                      }
                      setLinktreeLoading(false);
                    }} disabled={!linktreeUrl || linktreeLoading}
                      className="shrink-0 bg-accent text-accent-foreground px-4 py-2.5 rounded-xl text-xs font-bold hover:bg-accent/90 transition-colors disabled:opacity-50 flex items-center gap-1.5">
                      {linktreeLoading ? <><Loader2 className="h-3.5 w-3.5 animate-spin" /> Scanning...</> : <><RefreshCw className="h-3.5 w-3.5" /> Scan Products</>}
                    </button>
                  </div>
                  <p className="text-[10px] text-muted-foreground">Your Linktree URL is pre-filled. Click Scan to preview products before importing.</p>
                </div>
              </div>

              {linktreeProducts.length > 0 && (
                <div className="bg-card rounded-2xl border border-border p-6 shadow-card max-w-2xl">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-sm font-bold text-foreground">{linktreeProducts.length} Products Found</h3>
                    <button onClick={async () => {
                      setLinktreeSyncing(true);
                      try {
                        const { data, error } = await supabase.functions.invoke("linktree-sync", {
                          body: { action: "sync", linktree_url: linktreeUrl },
                        });
                        if (error) throw error;
                        if (data?.success) {
                          toast({ title: `✅ Sync Complete!`, description: `${data.added} new products added, ${data.skipped} updated.` });
                          queryClient.invalidateQueries({ queryKey: ["products"] });
                          queryClient.invalidateQueries({ queryKey: ["platforms"] });
                        } else {
                          toast({ title: "Error", description: data?.error || "Sync failed", variant: "destructive" });
                        }
                      } catch (err: any) {
                        toast({ title: "Error", description: err.message, variant: "destructive" });
                      }
                      setLinktreeSyncing(false);
                    }} disabled={linktreeSyncing}
                      className="flex items-center gap-1.5 bg-primary text-primary-foreground px-5 py-2.5 rounded-xl text-xs font-bold hover:bg-primary/90 transition-colors disabled:opacity-50">
                      {linktreeSyncing ? <><Loader2 className="h-3.5 w-3.5 animate-spin" /> Syncing...</> : <><RefreshCw className="h-3.5 w-3.5" /> Sync All to App</>}
                    </button>
                  </div>
                  <div className="space-y-2 max-h-[500px] overflow-y-auto">
                    {linktreeProducts.map((p: any, i: number) => (
                      <div key={i} className="flex items-center gap-3 p-3 rounded-xl bg-secondary/50 border border-border">
                        <img src={p.image} alt={p.title} className="w-12 h-12 rounded-lg object-cover border border-border shrink-0"
                          onError={(e) => { (e.target as HTMLImageElement).src = '/placeholder.svg'; }} />
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-semibold text-foreground truncate">{p.title}</p>
                          <div className="flex items-center gap-2 mt-0.5">
                            {p.price && <span className="text-xs font-bold text-primary">${p.price}</span>}
                            {p.originalPrice && <span className="text-[10px] text-muted-foreground line-through">${p.originalPrice}</span>}
                          </div>
                        </div>
                        <CheckCircle className="h-4 w-4 text-deal-green shrink-0" />
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Products */}
          {activeTab === "products" && (
            <div>
              <div className="flex items-center justify-between mb-3">
                <div>
                  <h2 className="text-xl md:text-2xl font-bold text-foreground">All Products</h2>
                  <p className="text-xs text-muted-foreground mt-0.5">{(productCategoryFilter ? products?.filter((p:any)=>p.category_id===productCategoryFilter).length : products?.length) || 0} products · Track performance</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={refreshPricesNow}
                    disabled={priceRefreshing}
                    title="Re-scrape prices & discounts for all active products"
                    className="inline-flex items-center gap-1.5 border border-border bg-card text-foreground px-3 py-2.5 rounded-xl text-xs font-semibold hover:bg-secondary transition-colors disabled:opacity-50">
                    {priceRefreshing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                    Refresh prices
                  </button>
                  <button onClick={() => { setShowProductForm(true); setEditingProduct(null); setDisplayImagesProduct([]); setQuickDescSeed(""); setProductBrandId(""); setProductForm({ title: "", short_description: "", full_description: "", image_url: "", image_urls: [], category_id: productCategoryFilter || "", is_featured: false, tags: "", rating: "0", review_count: "0" }); }}
                    className="flex items-center gap-1.5 bg-primary text-primary-foreground px-4 py-2.5 rounded-xl text-sm font-semibold hover:bg-primary/90 transition-colors shadow-sm">
                    <Plus className="h-4 w-4" /> Add
                  </button>
                </div>
              </div>
              <div className="mb-4 flex items-center gap-2 flex-wrap">
                <span className="text-xs text-muted-foreground">Store:</span>
                <select
                  value={productStoreFilter}
                  onChange={(e) => setProductStoreFilter(e.target.value)}
                  className="px-3 py-1.5 rounded-full bg-secondary border border-border text-xs text-foreground outline-none focus:ring-2 focus:ring-primary/30"
                >
                  <option value="">All stores</option>
                  {Array.from(new Set((products || []).map((p: any) => shopNameFor(p.owner_id))))
                    .sort((a, b) => String(a).localeCompare(String(b)))
                    .map((name) => (
                      <option key={String(name)} value={String(name)}>{String(name)}</option>
                    ))}
                </select>
                {productCategoryFilter && (
                  <>
                    <span className="text-xs text-muted-foreground">Filtered by:</span>
                    <span className="inline-flex items-center gap-1.5 bg-primary/10 text-primary border border-primary/30 px-3 py-1.5 rounded-full text-xs font-semibold">
                      {categories?.find((c)=>c.id===productCategoryFilter)?.icon} {categories?.find((c)=>c.id===productCategoryFilter)?.name || "Category"}
                      <button onClick={() => setProductCategoryFilter(null)} className="ml-1 hover:opacity-70">✕</button>
                    </span>
                  </>
                )}
              </div>


              {/* Summary row */}
              {(() => {
                const totalClicks = clicks?.length || 0;
                return (
                  <div className="grid grid-cols-2 gap-3 mb-5">
                    <div className="bg-card rounded-xl border border-border p-3.5 text-center">
                      <p className="text-[10px] text-muted-foreground font-medium">Total Clicks</p>
                      <p className="text-lg font-bold text-foreground">{totalClicks}</p>
                    </div>
                    <div className="bg-card rounded-xl border border-border p-3.5 text-center">
                      <p className="text-[10px] text-muted-foreground font-medium">Commission</p>
                      <p className="text-[11px] font-semibold text-primary leading-tight mt-1">
                        Commission as per your affiliate store
                      </p>
                    </div>
                  </div>
                );
              })()}

              {showProductForm && (
                <div className="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setShowProductForm(false)}>
                  <div className="bg-card rounded-2xl border border-border p-6 w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-elevated" onClick={(e) => e.stopPropagation()}>
                    <h3 className="text-lg font-bold text-foreground mb-5">{editingProduct ? "Edit Product" : "Add Product"}</h3>
                    <div className="space-y-3">
                      <InputField label="Title" placeholder="Product title" value={productForm.title} onChange={(e: any) => setProductForm({ ...productForm, title: e.target.value })} />
                      {/* Quick AI description */}
                      <div className="rounded-xl border border-purple-500/30 bg-purple-500/5 p-3">
                        <label className="text-[11px] font-bold text-foreground mb-1.5 flex items-center gap-1.5">
                          <Sparkles className="h-3 w-3 text-purple-500" /> Quick description
                        </label>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={quickDescSeed}
                            onChange={(e) => setQuickDescSeed(e.target.value)}
                            placeholder="e.g. wireless gaming mouse, 8000 dpi, RGB"
                            className="flex-1 px-3 py-2 rounded-lg bg-background border border-border text-xs text-foreground outline-none focus:ring-2 focus:ring-purple-500/30"
                          />
                          <button type="button" onClick={() => handleQuickDescription("product")} disabled={quickDescBusy === "product"}
                            className="shrink-0 inline-flex items-center gap-1 text-[11px] font-bold px-3 py-2 rounded-lg bg-gradient-to-r from-purple-500 to-pink-500 text-white hover:opacity-90 disabled:opacity-50">
                            {quickDescBusy === "product" ? <Loader2 className="h-3 w-3 animate-spin" /> : <Wand2 className="h-3 w-3" />}
                            Generate
                          </button>
                        </div>
                        <p className="text-[10px] text-muted-foreground mt-1">Type a few keywords; the service fills the short description below.</p>
                      </div>
                      <InputField label="Short Description" placeholder="Short description" value={productForm.short_description} onChange={(e: any) => setProductForm({ ...productForm, short_description: e.target.value })} />
                      <div>
                        <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                          <label className="text-xs font-medium text-muted-foreground">Full Description / Highlighted Sales Article</label>
                          <div className="flex items-center gap-2">
                            <select
                              value={salesArticleTone}
                              onChange={(event) => setSalesArticleTone(event.target.value as typeof salesArticleTone)}
                              className="rounded-lg border border-border bg-secondary px-2 py-1 text-[11px] text-foreground"
                              aria-label="Sales article tone"
                            >
                              <option value="editorial">Premium editorial</option>
                              <option value="direct">Direct benefits</option>
                              <option value="friendly">Curator friendly</option>
                            </select>
                            <button
                              type="button"
                              onClick={handleSalesArticle}
                              disabled={salesArticleBusy || !productForm.title.trim()}
                              className="inline-flex items-center gap-1 rounded-lg bg-primary px-2.5 py-1 text-[11px] font-semibold text-primary-foreground disabled:opacity-50"
                            >
                              {salesArticleBusy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />}
                              {productForm.full_description ? "Rewrite" : "Generate"}
                            </button>
                          </div>
                        </div>
                        <textarea placeholder="Full description" value={productForm.full_description} onChange={(e) => setProductForm({ ...productForm, full_description: e.target.value })}
                          className="w-full px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 text-foreground" rows={5} />
                        <p className="mt-1 text-[10px] text-muted-foreground">The service writes 80–110 words. You can edit the article before saving the product.</p>
                      </div>

                      {/* Images: manual upload + gallery + display selection */}
                      <div className="rounded-xl border border-border bg-secondary/40 p-3 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <label className="text-xs font-bold text-foreground flex items-center gap-1.5">
                            <ImageIcon className="h-3.5 w-3.5 text-primary" /> Product Images
                          </label>
                          <label className="cursor-pointer inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1.5 rounded-lg bg-primary text-primary-foreground hover:opacity-90">
                            {uploadingProductImage ? <Loader2 className="h-3 w-3 animate-spin" /> : <Plus className="h-3 w-3" />} Upload
                            <input type="file" accept="image/*" multiple className="hidden" disabled={uploadingProductImage}
                              onChange={(e) => { handleManualImageUpload(e.target.files, "product"); e.currentTarget.value = ""; }} />
                          </label>
                        </div>
                        {productForm.image_urls.length > 0 && (
                          <>
                            <p className="text-[10px] text-muted-foreground">Tick the images that should appear on the public product card. Click an image to set it as the primary.</p>
                            <div className="flex gap-2 overflow-x-auto pb-1">
                              {productForm.image_urls.map((url, idx) => {
                                const isPrimary = productForm.image_url === url;
                                const isDisplayed = displayImagesProduct.includes(url);
                                return (
                                  <div key={idx} className="relative shrink-0">
                                    <button type="button"
                                      onClick={() => setProductForm({ ...productForm, image_url: url })}
                                      className={`w-20 h-20 rounded-lg border-2 overflow-hidden transition-all ${isPrimary ? "border-primary ring-2 ring-primary/30" : "border-border hover:border-primary/40"}`}>
                                      <img src={url} alt={`img-${idx}`} className="w-full h-full object-contain bg-background" onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
                                    </button>
                                    <button type="button" onClick={() => toggleDisplayImage(url, "product")}
                                      className={`absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full flex items-center justify-center shadow-md transition ${isDisplayed ? "bg-green-500 text-white" : "bg-background border border-border text-muted-foreground hover:bg-green-500/10"}`}
                                      title={isDisplayed ? "Shown on product card" : "Hidden from product card"}>
                                      {isDisplayed ? <Check className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
                                    </button>
                                    <button type="button" onClick={() => {
                                      setProductForm((prev) => ({
                                        ...prev,
                                        image_urls: prev.image_urls.filter((u) => u !== url),
                                        image_url: prev.image_url === url ? (prev.image_urls.find((u) => u !== url) || "") : prev.image_url,
                                      }));
                                      setDisplayImagesProduct((prev) => prev.filter((u) => u !== url));
                                    }}
                                      className="absolute -bottom-1.5 -right-1.5 w-5 h-5 rounded-full bg-destructive text-destructive-foreground flex items-center justify-center shadow-md hover:opacity-90"
                                      title="Remove">
                                      <Trash2 className="h-2.5 w-2.5" />
                                    </button>
                                  </div>
                                );
                              })}
                            </div>
                            <p className="text-[10px] text-muted-foreground">{displayImagesProduct.length} of {productForm.image_urls.length} selected for the customer card.</p>
                          </>
                        )}
                        <InputField label="Or paste image URL" placeholder="https://..." value={productForm.image_url} onChange={(e: any) => {
                          const v = e.target.value;
                          setProductForm((prev) => ({
                            ...prev,
                            image_url: v,
                            image_urls: v && !prev.image_urls.includes(v) ? [v, ...prev.image_urls] : prev.image_urls,
                          }));
                          if (v && !displayImagesProduct.includes(v)) setDisplayImagesProduct((prev) => [v, ...prev]);
                        }} />
                      </div>

                      <div>
                        <label className="text-xs font-medium text-muted-foreground mb-1 block">Category</label>
                        <select value={productForm.category_id} onChange={(e) => setProductForm({ ...productForm, category_id: e.target.value })}
                          className="w-full px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 text-foreground">
                          <option value="">Select Category</option>
                          {categories?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                        </select>
                      </div>
                      <BrandSelect value={productBrandId} onChange={setProductBrandId} />
                      {!editingProduct && (
                        <CollectionSelect
                          ownerId={mainShopOwnerId}
                          value={productCollectionId}
                          onChange={setProductCollectionId}
                        />
                      )}
                      <InputField label="Tags (comma-separated)" placeholder="deal, trending" value={productForm.tags} onChange={(e: any) => setProductForm({ ...productForm, tags: e.target.value })} />
                      <div className="grid grid-cols-2 gap-3">
                        <InputField label="Rating" type="number" step="0.1" min="0" max="5" value={productForm.rating} onChange={(e: any) => setProductForm({ ...productForm, rating: e.target.value })} />
                        <InputField label="Reviews" type="number" min="0" value={productForm.review_count} onChange={(e: any) => setProductForm({ ...productForm, review_count: e.target.value })} />
                      </div>
                      <label className="flex items-center gap-2 text-sm font-medium text-foreground">
                        <input type="checkbox" checked={productForm.is_featured} onChange={(e) => setProductForm({ ...productForm, is_featured: e.target.checked })} className="accent-primary w-4 h-4 rounded" />
                        Featured product
                      </label>
                      <div className="flex gap-2 pt-3">
                        <button onClick={handleSaveProduct} className="flex-1 bg-primary text-primary-foreground py-2.5 rounded-xl text-sm font-semibold hover:bg-primary/90 transition-colors">
                          {editingProduct ? "Update" : "Create"}
                        </button>
                        <button onClick={() => setShowProductForm(false)} className="px-5 py-2.5 rounded-xl border border-border text-sm text-muted-foreground hover:text-foreground transition-colors">Cancel</button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {showListingForm && (
                <div className="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setShowListingForm(false)}>
                  <div className="bg-card rounded-2xl border border-border p-6 w-full max-w-lg shadow-elevated" onClick={(e) => e.stopPropagation()}>
                    <h3 className="text-lg font-bold text-foreground mb-5">Add Platform Listing</h3>
                    <div className="space-y-3">
                      <div>
                        <label className="text-xs font-medium text-muted-foreground mb-1 block">Store</label>
                        <StorePicker
                          stores={(platforms as any) || []}
                          value={listingForm.platform_id}
                          onChange={(id) => setListingForm({ ...listingForm, platform_id: id })}
                          placeholder="Select affiliate store"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <InputField label="Price" type="number" step="0.01" placeholder="29.99" value={listingForm.price} onChange={(e: any) => setListingForm({ ...listingForm, price: e.target.value })} />
                        <InputField label="Original Price" type="number" step="0.01" placeholder="49.99" value={listingForm.original_price} onChange={(e: any) => setListingForm({ ...listingForm, original_price: e.target.value })} />
                      </div>
                      <InputField label="Affiliate URL" placeholder="https://amzn.to/..." value={listingForm.affiliate_url} onChange={(e: any) => setListingForm({ ...listingForm, affiliate_url: e.target.value })} />
                      <InputField label="Delivery Time" placeholder="2-5 days" value={listingForm.delivery_time} onChange={(e: any) => setListingForm({ ...listingForm, delivery_time: e.target.value })} />
                      <div className="flex gap-2 pt-3">
                        <button onClick={handleAddListing} className="flex-1 bg-primary text-primary-foreground py-2.5 rounded-xl text-sm font-semibold hover:bg-primary/90 transition-colors">Add Listing</button>
                        <button onClick={() => setShowListingForm(false)} className="px-5 py-2.5 rounded-xl border border-border text-sm text-muted-foreground hover:text-foreground transition-colors">Cancel</button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Product cards with clicks, commission, revenue */}
              <div className="space-y-3">
                {Object.entries(
                  (products || [])
                   .filter((p: any) => !productCategoryFilter || p.category_id === productCategoryFilter)
                    .filter((p: any) => !productStoreFilter || shopNameFor(p.owner_id) === productStoreFilter)

                    .reduce((acc: Record<string, any[]>, p: any) => {
                      const key = shopNameFor(p.owner_id);
                      (acc[key] ||= []).push(p);
                      return acc;
                    }, {}),
                )
                  .sort((a, b) => a[0].localeCompare(b[0]))
                  .map(([shopName, shopProducts]: [string, any[]]) => (
                <div key={shopName} className="space-y-3">
                  <div className="flex items-center gap-2 pt-2">
                    <Store className="h-4 w-4 text-primary" />
                    <h3 className="text-sm font-bold text-foreground">{shopName}</h3>
                    <span className="text-[11px] text-muted-foreground bg-secondary px-2 py-0.5 rounded-full">{shopProducts.length}</span>
                    <div className="flex-1 h-px bg-border" />
                  </div>
                {shopProducts.map((p: any) => {
                  const listing = p.platform_listings?.[0];
                  const price = listing ? Number(listing.price) : 0;
                  const productClicks = clicks?.filter((c: any) => {
                    const clickProductTitle = c.platform_listings?.products?.title;
                    const clickProductId = c.product_id;
                    return clickProductId === p.id || clickProductTitle === p.title;
                  }) || [];
                  const clickCount = productClicks.length;

                  return (
                    <div key={p.id} className="overflow-hidden rounded-lg border border-[#E5E5E5] bg-white transition-colors hover:border-accent/60">
                      <div className="flex items-start gap-3 p-4">
                        {/* Product image */}
                        <div className="relative shrink-0">
                          <img src={p.image_url || "/placeholder.svg"} alt={p.title}
                            className="h-20 w-20 rounded-lg border border-[#E5E5E5] bg-[#F7F7F5] object-contain md:h-24 md:w-24" />
                          {p.is_featured && (
                            <span className="absolute -right-1 -top-1 rounded-full bg-accent px-1.5 py-0.5 text-[8px] font-bold text-accent-foreground">⭐</span>
                          )}
                          {p.is_hidden && (
                            <span className="absolute -top-1 -left-1 bg-destructive text-destructive-foreground text-[8px] font-bold px-1.5 py-0.5 rounded-full">Expired</span>
                          )}
                        </div>

                        {/* Info */}
                        <div className="flex-1 min-w-0">
                          <h4 className="font-semibold text-foreground text-sm leading-tight line-clamp-2">{p.title}</h4>
                          <p className="text-xs text-muted-foreground mt-1">{p.categories?.name || "No category"}</p>
                          
                          {/* Price */}
                          {listing && (
                            <div className="flex items-center gap-2 mt-1.5">
                              <span className="text-base font-bold text-foreground">${price.toFixed(2)}</span>
                              {listing.original_price && Number(listing.original_price) > price && (
                                <span className="text-xs text-muted-foreground line-through">${Number(listing.original_price).toFixed(2)}</span>
                              )}
                            </div>
                          )}

                          {/* Commission */}
                          <p className="text-xs font-medium text-primary mt-1">Commission as per your affiliate store</p>
                        </div>

                        {/* Actions dropdown */}
                        <div className="flex flex-col items-end gap-1 shrink-0">
                          <div className="flex gap-1">
                            <button onClick={() => { setListingProductId(p.id); setShowListingForm(true); }}
                              title="Add listing"
                              className="text-muted-foreground hover:text-foreground p-1.5 rounded-lg hover:bg-secondary transition-colors">
                              <Plus className="h-4 w-4" />
                            </button>
                            <button
                              onClick={() => refreshSingleProduct(p.id)}
                              disabled={refreshingProductId === p.id}
                              title="Refresh price & discount for this product"
                              className="text-muted-foreground hover:text-primary p-1.5 rounded-lg hover:bg-secondary transition-colors disabled:opacity-50">
                              {refreshingProductId === p.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                            </button>
                            <button
                              onClick={async () => {
                                const link = productShareUrl(p.id);
                                await navigator.clipboard.writeText(link);
                                toast({ title: "📋 Share link copied", description: "Paste in WhatsApp/FB — preview shows image with price & savings." });
                              }}
                              title="Copy share link (with price image)"
                              className="text-muted-foreground hover:text-green-600 p-1.5 rounded-lg hover:bg-secondary transition-colors">
                              <Link2 className="h-4 w-4" />
                            </button>
                            <button
                              onClick={() => {
                                const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
                                window.open(`${supabaseUrl}/functions/v1/share-product?id=${p.id}&og=1`, "_blank");
                              }}
                              title="Preview share image"
                              className="text-muted-foreground hover:text-primary p-1.5 rounded-lg hover:bg-secondary transition-colors">
                              <ImageIcon className="h-4 w-4" />
                            </button>
                            <button
                              onClick={() => handleGenerateAdVideo(p.id, "animated")}
                              disabled={generatingVideo === p.id}
                              title="Animated ad (zoom + text, ~15s render)"
                              className={`p-1.5 rounded-lg hover:bg-secondary transition-colors disabled:opacity-50 ${
                                adVideos[p.id]?.status === "ready" && adVideos[p.id]?.url?.includes("-anim-")
                                  ? "text-accent"
                                  : "text-muted-foreground hover:text-accent"
                              }`}>
                              {generatingVideo === p.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Zap className="h-4 w-4" />}
                            </button>
                            <button onClick={() => openEditProduct(p)} title="Edit"
                              className="text-muted-foreground hover:text-primary p-1.5 rounded-lg hover:bg-secondary transition-colors">
                              <Edit className="h-4 w-4" />
                            </button>
                            <button onClick={() => handleDeleteProduct(p.id)} title="Delete"
                              className="text-muted-foreground hover:text-destructive p-1.5 rounded-lg hover:bg-secondary transition-colors">
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                          {/* Preview (Try On / View in Room) */}
                          <div className="flex items-center gap-1.5 mt-1">
                            <span className="text-[9px] font-semibold text-muted-foreground">Preview</span>
                            <select
                              value={(p as any).visualize_mode || "auto"}
                              onChange={async (e) => {
                                await supabase.from("products").update({ visualize_mode: e.target.value } as any).eq("id", p.id);
                                queryClient.invalidateQueries({ queryKey: ["products"] });
                              }}
                              title="Show Try On / View in Room on this product"
                              className="text-[10px] px-2 py-1 rounded-lg bg-secondary border border-border text-foreground outline-none"
                            >
                              <option value="auto">Auto</option>
                              <option value="tryon">Try On</option>
                              <option value="room">View in Room</option>
                              <option value="off">Off</option>
                            </select>
                          </div>

                          {/* Hide/Expire toggle */}
                          <div className="flex items-center gap-1.5 mt-1">
                            <span className={`text-[9px] font-semibold ${p.is_hidden ? 'text-destructive' : 'text-muted-foreground'}`}>
                              {p.is_hidden ? 'Expired' : 'Active'}
                            </span>
                            <button
                              onClick={async () => {
                                await supabase.from("products").update({ is_hidden: !p.is_hidden } as any).eq("id", p.id);
                                queryClient.invalidateQueries({ queryKey: ["products"] });
                              }}
                              className={`w-11 h-6 rounded-full relative transition-colors ${p.is_hidden ? 'bg-destructive' : 'bg-green-500'}`}
                            >
                              <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${p.is_hidden ? 'left-0.5' : 'right-0.5'}`} />
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Stats bar */}
                      <div className="flex items-center border-t border-border divide-x divide-border bg-secondary/30">
                        <div className="flex-1 flex items-center justify-center gap-1.5 py-2.5">
                          <MousePointer className="h-3 w-3 text-muted-foreground" />
                          <span className="text-xs font-bold text-foreground">{clickCount}</span>
                          <span className="text-[10px] text-muted-foreground">Clicks</span>
                        </div>
                        <div className="flex-[2] flex items-center justify-center gap-1.5 py-2.5 px-2">
                          <TrendingUp className="h-3 w-3 text-primary shrink-0" />
                          <span className="text-[10px] text-muted-foreground text-center leading-tight">
                            Commission as per your affiliate store
                          </span>
                        </div>
                        <div className="flex-1 flex items-center justify-center py-1.5 px-2">
                          <AiPostPublishButton productId={p.id} variant="full" />
                        </div>
                      </div>
                    </div>
                  );
                })}
                </div>
                ))}
                {(!products || products.length === 0) && (
                  <div className="text-center py-16">
                    <Package className="h-12 w-12 text-muted-foreground/20 mx-auto mb-3" />
                    <p className="text-sm font-medium text-muted-foreground">No products yet</p>
                    <p className="text-xs text-muted-foreground/70 mt-1">Add your first product to start tracking.</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Categories */}
          {activeTab === "categories" && (
            <div>
              <h2 className="text-2xl font-bold text-foreground mb-6">Categories</h2>
              
              {/* Add Category Form */}
              <div className="bg-card rounded-2xl border border-border p-5 mb-6 max-w-lg">
                <h3 className="text-sm font-bold text-foreground mb-3">Add New Category</h3>
                <div className="flex gap-2">
                  <input
                    id="new-cat-icon"
                    placeholder="📦"
                    className="w-16 px-3 py-2.5 rounded-xl bg-secondary border border-border text-center text-lg focus:outline-none focus:ring-2 focus:ring-primary/30"
                    maxLength={4}
                    defaultValue="📦"
                  />
                  <input
                    id="new-cat-name"
                    placeholder="Category name"
                    className="flex-1 px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 text-foreground"
                  />
                  <button
                    onClick={async () => {
                      const nameEl = document.getElementById("new-cat-name") as HTMLInputElement;
                      const iconEl = document.getElementById("new-cat-icon") as HTMLInputElement;
                      const name = nameEl?.value?.trim();
                      const icon = iconEl?.value?.trim() || "📦";
                      if (!name) {
                        toast({ title: "Enter a category name", variant: "destructive" });
                        return;
                      }
                      const { error } = await supabase.from("categories").insert({ name, icon });
                      if (error) {
                        toast({ title: "Error", description: error.message, variant: "destructive" });
                      } else {
                        toast({ title: "Category added!" });
                        nameEl.value = "";
                        iconEl.value = "📦";
                        queryClient.invalidateQueries({ queryKey: ["categories"] });
                      }
                    }}
                    className="bg-primary text-primary-foreground px-4 py-2.5 rounded-xl text-sm font-semibold hover:bg-primary/90 transition-colors"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                {categories?.map((c) => {
                  const productCount = products?.filter((p:any) => p.category_id === c.id).length || 0;
                  const isEditing = editingCategory?.id === c.id;
                  return (
                    <div key={c.id} className="bg-card rounded-xl border border-border px-4 py-3 flex items-center justify-between gap-3">
                      {isEditing ? (
                        <div className="flex items-center gap-2 flex-1 min-w-0">
                          <input
                            value={editingCategory!.icon}
                            onChange={(e) => setEditingCategory({ ...editingCategory!, icon: e.target.value })}
                            maxLength={4}
                            className="w-14 px-2 py-2 rounded-lg bg-secondary border border-border text-center text-lg focus:outline-none focus:ring-2 focus:ring-primary/30"
                          />
                          <input
                            value={editingCategory!.name}
                            onChange={(e) => setEditingCategory({ ...editingCategory!, name: e.target.value })}
                            className="flex-1 min-w-0 px-3 py-2 rounded-lg bg-secondary border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 text-foreground"
                          />
                        </div>
                      ) : (
                        <button
                          onClick={() => { setProductCategoryFilter(c.id); setActiveTab("products"); }}
                          className="flex items-center gap-3 flex-1 min-w-0 text-left hover:opacity-80 transition-opacity"
                          title="View products in this category"
                        >
                          <span className="text-lg shrink-0">{c.icon}</span>
                          <div className="min-w-0 flex-1">
                            <div className="text-sm font-medium text-foreground truncate">{c.name}</div>
                            <div className="text-[11px] text-muted-foreground">{productCount} product{productCount === 1 ? "" : "s"}</div>
                          </div>
                        </button>
                      )}
                      <div className="flex items-center gap-1 shrink-0">
                        {isEditing ? (
                          <>
                            <button
                              onClick={async () => {
                                const name = editingCategory!.name.trim();
                                if (!name) { toast({ title: "Name required", variant: "destructive" }); return; }
                                const { error } = await supabase.from("categories").update({ name, icon: editingCategory!.icon || "📦" }).eq("id", c.id);
                                if (error) { toast({ title: "Error", description: error.message, variant: "destructive" }); }
                                else {
                                  toast({ title: "Category updated" });
                                  setEditingCategory(null);
                                  queryClient.invalidateQueries({ queryKey: ["categories"] });
                                }
                              }}
                              className="text-xs font-semibold bg-primary text-primary-foreground px-3 py-1.5 rounded-lg hover:bg-primary/90"
                            >Save</button>
                            <button onClick={() => setEditingCategory(null)} className="text-xs text-muted-foreground px-2 py-1.5 rounded-lg hover:bg-secondary">Cancel</button>
                          </>
                        ) : (
                          <>
                            <button
                              onClick={() => setEditingCategory({ id: c.id, name: c.name, icon: c.icon || "📦" })}
                              className="text-muted-foreground hover:text-foreground p-1.5 rounded-lg hover:bg-secondary"
                              title="Edit"
                            >
                              <Edit className="h-4 w-4" />
                            </button>
                            <button
                              onClick={async () => {
                                if (!confirm(`Delete "${c.name}"?`)) return;
                                const { error } = await supabase.from("categories").delete().eq("id", c.id);
                                if (error) { toast({ title: "Error", description: error.message, variant: "destructive" }); }
                                else { toast({ title: "Category deleted" }); queryClient.invalidateQueries({ queryKey: ["categories"] }); }
                              }}
                              className="text-destructive hover:opacity-70 p-1.5 rounded-lg hover:bg-secondary"
                              title="Delete"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
                {(!categories || categories.length === 0) && (
                  <p className="text-sm text-muted-foreground text-center py-8">No categories yet. Add one above.</p>
                )}
              </div>
            </div>
          )}

          {/* Settings */}
          {activeTab === "settings" && (
            <div>
              <h2 className="text-2xl font-bold text-foreground mb-6">Settings</h2>
              <div className="max-w-2xl space-y-6">
                <div className="bg-card rounded-2xl border border-border p-6 shadow-card">
                  <h3 className="text-sm font-bold text-foreground mb-1 flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-primary" /> Homepage editorial spotlight
                  </h3>
                  <p className="text-xs text-muted-foreground mb-4">
                    Optionally pin a catalog product in the large center tile. Leave this on Automatic to select a fresh branded or fashion discovery every 12 hours.
                  </p>
                  <select
                    value={homeSpotlightProductId}
                    onChange={(event) => setHomeSpotlightProductId(event.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground"
                  >
                    <option value="">Automatic — refresh every 12 hours</option>
                    {(products || []).filter((product: any) => !product.is_hidden).map((product: any) => (
                      <option key={product.id} value={product.id}>
                        {product.title}
                      </option>
                    ))}
                  </select>
                  <button
                    onClick={saveHomeSpotlight}
                    disabled={homeSpotlightSaving}
                    className="mt-3 bg-primary text-primary-foreground px-4 py-2 rounded-xl text-xs font-semibold hover:bg-primary/90 disabled:opacity-50"
                  >
                    {homeSpotlightSaving ? "Saving…" : "Save spotlight"}
                  </button>
                </div>
                <div className="bg-card rounded-2xl border border-border p-6 shadow-card">
                  <h3 className="text-sm font-bold text-foreground mb-1 flex items-center gap-2">
                    <MessageCircle className="h-4 w-4 text-[#25D366]" /> WhatsApp Group
                  </h3>
                  <p className="text-xs text-muted-foreground mb-4">
                    Set your WhatsApp group invite link. A floating WhatsApp button will appear on the site for users to join.
                  </p>
                  <div className="space-y-3">
                    <InputField
                      label="WhatsApp Group Invite URL"
                      placeholder="https://chat.whatsapp.com/..."
                      value={whatsappUrl}
                      onChange={(e: any) => setWhatsappUrl(e.target.value)}
                    />
                    <button
                      onClick={async () => {
                        setWhatsappSaving(true);
                        try {
                          const { data: existing } = await supabase
                            .from("admin_settings")
                            .select("id")
                            .eq("key", "whatsapp_group_url")
                            .maybeSingle();
                          if (existing) {
                            await supabase.from("admin_settings").update({ value: whatsappUrl }).eq("id", existing.id);
                          } else {
                            await supabase.from("admin_settings").insert({ key: "whatsapp_group_url", value: whatsappUrl });
                          }
                          toast({ title: "WhatsApp link saved!" });
                        } catch {
                          toast({ title: "Failed to save", variant: "destructive" });
                        }
                        setWhatsappSaving(false);
                      }}
                      disabled={whatsappSaving}
                      className="gradient-hero text-primary-foreground px-5 py-2.5 rounded-xl text-sm font-semibold hover:opacity-90 transition-opacity disabled:opacity-50"
                    >
                      {whatsappSaving ? <Loader2 className="h-4 w-4 animate-spin inline mr-1.5" /> : null}
                      Save WhatsApp Link
                    </button>
                  </div>
                </div>

                {/* X / Twitter */}
                <div className="bg-card rounded-2xl border border-border p-6 shadow-card">
                  <h3 className="text-sm font-bold text-foreground mb-1 flex items-center gap-2">
                    <svg viewBox="0 0 24 24" className="h-4 w-4 fill-foreground"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" /></svg>
                    X (Twitter) Page
                  </h3>
                  <p className="text-xs text-muted-foreground mb-4">
                    Link your X profile. It will appear in the site footer.
                  </p>
                  <div className="space-y-3">
                    <InputField
                      label="X Profile URL"
                      placeholder="https://x.com/yourprofile"
                      value={xSocialUrl}
                      onChange={(e: any) => setXSocialUrl(e.target.value)}
                    />
                    <button
                      onClick={async () => {
                        setXSocialSaving(true);
                        try {
                          const { data: existing } = await supabase
                            .from("admin_settings")
                            .select("id")
                            .eq("key", "x_social_url")
                            .maybeSingle();
                          if (existing) {
                            await supabase.from("admin_settings").update({ value: xSocialUrl }).eq("id", existing.id);
                          } else {
                            await supabase.from("admin_settings").insert({ key: "x_social_url", value: xSocialUrl });
                          }
                          toast({ title: "X link saved!" });
                        } catch {
                          toast({ title: "Failed to save", variant: "destructive" });
                        }
                        setXSocialSaving(false);
                      }}
                      disabled={xSocialSaving}
                      className="bg-primary text-primary-foreground px-5 py-2.5 rounded-xl text-sm font-semibold hover:bg-primary/90 transition-colors disabled:opacity-50"
                    >
                      {xSocialSaving ? <Loader2 className="h-4 w-4 animate-spin inline mr-1.5" /> : null}
                      Save X Link
                    </button>
                  </div>
                </div>

                {/* Auto price refresh schedule */}
                <div className="bg-card rounded-2xl border border-border p-6 shadow-card">
                  <h3 className="text-sm font-bold text-foreground mb-1 flex items-center gap-2">
                    <RefreshCw className="h-4 w-4 text-primary" /> Auto price refresh
                  </h3>
                  <p className="text-xs text-muted-foreground mb-4">
                    Re-scrape Amazon prices for all active products on a schedule. Products with no price found are auto-marked as expired.
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-3">
                    {([
                      { id: "off" as const, label: "Off" },
                      { id: "twice_daily" as const, label: "Twice a day" },
                      { id: "daily" as const, label: "Daily" },
                      { id: "weekly" as const, label: "Weekly" },
                    ]).map((opt) => {
                      const active = priceSchedule === opt.id;
                      return (
                        <button
                          key={opt.id}
                          onClick={() => savePriceSchedule(opt.id)}
                          disabled={priceScheduleSaving}
                          className={`p-3 rounded-xl border text-xs font-semibold transition-all ${
                            active ? "border-primary bg-primary/10 text-foreground" : "border-border bg-background text-muted-foreground hover:border-primary/40"
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-[11px] text-muted-foreground">
                      {priceLastRun ? `Last run: ${new Date(priceLastRun).toLocaleString()}` : "Never run yet"}
                    </p>
                    <button
                      onClick={refreshPricesNow}
                      disabled={priceRefreshing}
                      className="bg-primary text-primary-foreground px-4 py-2 rounded-xl text-xs font-semibold hover:bg-primary/90 transition-colors disabled:opacity-50 inline-flex items-center gap-1.5"
                    >
                      {priceRefreshing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                      Refresh now
                    </button>
                  </div>
                </div>

                {/* Header banner visibility */}
                <div className="bg-card rounded-2xl border border-border p-6 shadow-card">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <h3 className="text-sm font-bold text-foreground mb-1 flex items-center gap-2">
                        <ImageIcon className="h-4 w-4 text-primary" /> Homepage header banner
                      </h3>
                      <p className="text-xs text-muted-foreground">
                        Show or hide the brand banner strip displayed below the navbar on the homepage.
                      </p>
                    </div>
                    <button
                      onClick={() => toggleHeaderBanner(!headerBannerEnabled)}
                      disabled={headerBannerSaving}
                      role="switch"
                      aria-checked={headerBannerEnabled}
                      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors disabled:opacity-50 ${
                        headerBannerEnabled ? "bg-primary" : "bg-muted"
                      }`}
                    >
                      <span
                        className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                          headerBannerEnabled ? "translate-x-6" : "translate-x-1"
                        }`}
                      />
                    </button>
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-3">
                    Currently: <span className="font-semibold">{headerBannerEnabled ? "Visible" : "Hidden"}</span>
                  </p>
                </div>

                {/* Header social icons (Instagram / Facebook / Pinterest) */}
                <div className="bg-card rounded-2xl border border-border p-6 shadow-card">
                  <h3 className="text-sm font-bold text-foreground mb-1">Header social icons</h3>
                  <p className="text-xs text-muted-foreground mb-4">
                    URLs shown as clickable icons in the brand header strip on the homepage.
                  </p>
                  <div className="space-y-3">
                    <InputField label="Instagram URL" placeholder="https://instagram.com/yourprofile" value={instagramUrl} onChange={(e: any) => setInstagramUrl(e.target.value)} />
                    <InputField label="Facebook URL" placeholder="https://facebook.com/yourpage" value={facebookUrl} onChange={(e: any) => setFacebookUrl(e.target.value)} />
                    <InputField label="Pinterest URL" placeholder="https://pinterest.com/yourprofile" value={pinterestUrl} onChange={(e: any) => setPinterestUrl(e.target.value)} />
                    <button onClick={saveHeaderSocials} disabled={socialSaving} className="bg-primary text-primary-foreground px-5 py-2.5 rounded-xl text-sm font-semibold hover:bg-primary/90 transition-colors disabled:opacity-50">
                      {socialSaving ? <Loader2 className="h-4 w-4 animate-spin inline mr-1.5" /> : null}
                      Save Social Links
                    </button>
                  </div>
                </div>

                {/* Email Subscribers */}
                <div className="bg-card rounded-2xl border border-border p-6 shadow-card">
                  <h3 className="text-sm font-bold text-foreground mb-1 flex items-center gap-2">
                    <Mail className="h-4 w-4 text-primary" /> Email Subscribers
                  </h3>
                  <p className="text-xs text-muted-foreground mb-4">
                    Users who subscribed for deal alerts. {subscribers.length} subscriber{subscribers.length !== 1 ? 's' : ''}.
                  </p>
                  {subscribersLoading ? (
                    <div className="flex items-center justify-center py-6"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
                  ) : subscribers.length === 0 ? (
                    <p className="text-sm text-muted-foreground text-center py-6">No subscribers yet.</p>
                  ) : (
                    <div className="space-y-2 max-h-[300px] overflow-y-auto">
                      {subscribers.map((sub) => (
                        <div key={sub.id} className="flex items-center justify-between bg-muted/50 rounded-lg px-4 py-2.5">
                          <div>
                            <span className="text-sm text-foreground">{sub.email}</span>
                            <span className="text-[10px] text-muted-foreground ml-2">
                              {new Date(sub.created_at).toLocaleDateString()}
                            </span>
                          </div>
                          <button
                            onClick={async () => {
                              if (!confirm(`Remove ${sub.email}?`)) return;
                              await supabase.from("email_subscribers").delete().eq("id", sub.id);
                              setSubscribers((prev) => prev.filter((s) => s.id !== sub.id));
                              toast({ title: "Subscriber removed" });
                            }}
                            className="text-destructive hover:opacity-70 p-1"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

        </main>
      </div>

      {/* WhatsApp Share Popup */}
      {lastAddedProduct && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-card border border-border rounded-2xl p-6 max-w-md w-full space-y-4 shadow-xl">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-green-500/10 flex items-center justify-center">
                <CheckCircle className="h-5 w-5 text-green-500" />
              </div>
              <div>
                <h3 className="text-base font-bold text-foreground">Product Added!</h3>
                <p className="text-xs text-muted-foreground">Share it to your WhatsApp group?</p>
              </div>
            </div>

            <div className="flex items-center gap-3 p-3 bg-secondary rounded-xl border border-border">
              {lastAddedProduct.image && (
                <img src={lastAddedProduct.image} alt="" className="w-12 h-12 rounded-lg object-contain bg-background" />
              )}
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-foreground truncate">{lastAddedProduct.title}</p>
                {Number(lastAddedProduct.price) > 0 && (
                  <p className="text-xs text-muted-foreground">
                    ${lastAddedProduct.price}
                    {Number(lastAddedProduct.originalPrice) > Number(lastAddedProduct.price) && (
                      <span className="line-through ml-1">${lastAddedProduct.originalPrice}</span>
                    )}
                  </p>
                )}
              </div>
            </div>

            <div className="flex gap-2">
              <button
                onClick={() => setLastAddedProduct(null)}
                className="flex-1 py-2.5 rounded-xl text-sm font-medium border border-border text-muted-foreground hover:bg-secondary transition-colors"
              >
                Skip
              </button>
              <button
                onClick={() => {
                  const productUrl = productShareUrl(lastAddedProduct.id);
                  // Keep the body short — title/price/description already show in the OG preview card.
                  const shareText = `🛒 Tap to grab this deal:\n👉 ${productUrl}`;
                  const waUrl = `https://wa.me/?text=${encodeURIComponent(shareText)}`;
                  window.open(waUrl, "_blank");
                  setLastAddedProduct(null);
                }}
                className="flex-1 py-2.5 rounded-xl text-sm font-semibold bg-green-600 text-white hover:bg-green-700 transition-colors flex items-center justify-center gap-2"
              >
                <MessageCircle className="h-4 w-4" /> Share to WhatsApp
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Image Enhancement Preview Modal */}
      {enhancePreview && enhancePreview.length > 0 && (
        <div className="fixed inset-0 z-[100] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setEnhancePreview(null)}>
          <div className="bg-card rounded-2xl border border-border max-w-3xl w-full max-h-[90vh] overflow-hidden flex flex-col" onClick={(e) => e.stopPropagation()}>
            <div className="p-4 border-b border-border flex items-center justify-between">
              <div>
                <h3 className="font-semibold text-foreground text-sm flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-purple-500" /> Enhanced Images Preview
                </h3>
                <p className="text-[11px] text-muted-foreground">Compare original vs. enhanced. New images are already added to your gallery.</p>
              </div>
              <button onClick={() => setEnhancePreview(null)} className="text-xs px-3 py-1.5 rounded-lg bg-secondary hover:bg-secondary/70 text-foreground">Close</button>
            </div>
            <div className="overflow-y-auto p-4 space-y-4">
              {enhancePreview.map((pair, i) => (
                <div key={i} className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <span className="text-[10px] font-semibold text-muted-foreground uppercase">Original</span>
                    <img src={pair.before} alt="before" className="w-full aspect-square object-contain rounded-lg border border-border bg-background" />
                  </div>
                  <div className="space-y-1">
                    <span className="text-[10px] font-semibold text-purple-500 uppercase">Enhanced</span>
                    <img src={pair.after} alt="after" className="w-full aspect-square object-contain rounded-lg border-2 border-purple-500/40 bg-background" />
                    <button
                      type="button"
                      onClick={() => { setAmazonLinkForm((p) => ({ ...p, image_url: pair.after })); toast({ title: "✅ Set as primary" }); }}
                      className="w-full text-[10px] font-semibold py-1.5 rounded-md bg-gradient-to-r from-purple-500 to-pink-500 text-white hover:opacity-90"
                    >
                      Set as primary
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminPanel;
