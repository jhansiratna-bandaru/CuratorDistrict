import { useState, useEffect } from "react";
import { useAuth } from "@/hooks/useAuth";
import { Navigate, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useProducts, useCategories, usePlatforms, useClickStats } from "@/hooks/useData";
import { useQueryClient, useQuery } from "@tanstack/react-query";
import {
  ShoppingBag, Plus, Trash2, LogOut, LayoutDashboard, Package, Tag, Edit, Link2, ExternalLink, Layers3,
  Store, Send, CheckCircle, AlertCircle, Loader2, RefreshCw, Wand2, TreePine, BarChart3, TrendingUp, MapPin, MousePointer, MessageCircle, Settings, Globe, Mail, Image as ImageIcon, Zap, Film, Sparkles, Check, Users, Bot,
  Truck, Megaphone, Workflow, Activity, ShieldCheck, Plug, Radio, Search, ChevronDown, Menu, X,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import GlobalAmazonTab from "@/components/admin/GlobalAmazonTab";
import AiProductChatTab from "@/components/admin/AiProductChatTab";
import BannersTab from "@/components/admin/BannersTab";
import DiscoveryTilesTab from "@/components/admin/DiscoveryTilesTab";
import BrandsTab from "@/components/admin/BrandsTab";
import ZernioTab from "@/components/admin/ZernioTab";
import InstagramTab from "@/components/admin/InstagramTab";
import IntegrationsTab from "@/components/admin/IntegrationsTab";
import SubAdminsTab from "@/components/admin/SubAdminsTab";
import SubUserAccessTab from "@/components/admin/SubUserAccessTab";
import ManagedShopsTab from "@/components/admin/ManagedShopsTab";
import { SubTabs } from "@/components/admin/ui/AdminKit";
import AdminShopPicker from "@/components/admin/AdminShopPicker";
import ProductVideoUploader from "@/components/admin/ProductVideoUploader";
import { useManagedShops, useAllShops, useMainShop } from "@/hooks/useManagedShops";
import DashboardTab from "@/components/admin/DashboardTab";
import ClickAnalyticsTab from "@/components/admin/ClickAnalyticsTab";
import EmailsTab from "@/components/admin/EmailsTab";
import EmailSetupTab from "@/components/admin/EmailSetupTab";
import ExpiredProductsTab from "@/components/admin/ExpiredProductsTab";
import DealWatchdogTab from "@/components/admin/DealWatchdogTab";
import ShopTheLookTab from "@/components/admin/ShopTheLookTab";
import CuratorAppsTab from "@/components/admin/CuratorAppsTab";
import PageAnalyticsTab from "@/components/admin/PageAnalyticsTab";
import CardDesignTab from "@/components/admin/CardDesignTab";
import EnhancePromptsTab from "@/components/admin/EnhancePromptsTab";
import { useEnhanceStyles } from "@/hooks/useEnhanceStyles";
import SubshopAnalyticsTab from "@/components/admin/SubshopAnalyticsTab";
import { autoPushProductIfEnabled } from "@/lib/zernioAutoPush";
import { runN8nWorkflows } from "@/lib/n8n";
import AiPostSettingsTab from "@/components/admin/AiPostSettingsTab";
import N8nTab from "@/components/admin/N8nTab";
import ApiWebhooksTab from "@/components/admin/ApiWebhooksTab";
import MetaIntegrationTab from "@/components/admin/MetaIntegrationTab";
import ReelWebhooksTab from "@/components/admin/ReelWebhooksTab";
import VideoAdsAdminTab from "@/components/admin/VideoAdsAdminTab";
import VideoAdsTab from "@/components/subadmin/VideoAdsTab";
import PrintOnDemandTab from "@/components/admin/PrintOnDemandTab";
import SendToStudioButton from "@/components/admin/SendToStudioButton";
import WhatsAppTab from "@/components/admin/WhatsAppTab";
import { rewriteAffiliateTag } from "@/hooks/useSubadmin";
import { productShareUrl } from "@/lib/shareUrl";
import StorePicker from "@/components/StorePicker";
import CollectionsManager from "@/components/CollectionsManager";
import CollectionSelect, { linkProductToCollection } from "@/components/CollectionSelect";
import BrandSelect from "@/components/BrandSelect";
import AiPostPublishButton from "@/components/admin/AiPostPublishButton";
import AiPostPreviewDialog from "@/components/admin/AiPostPreviewDialog";
import OrdersManager from "@/components/admin/OrdersManager";
import StoreDeliveryTab from "@/components/admin/StoreDeliveryTab";
import OwnProductTab from "@/components/admin/OwnProductTab";
import GrowthTab from "@/components/admin/GrowthTab";
import MerchandisingTab from "@/components/admin/MerchandisingTab";
import LiveShowsTab from "@/components/subadmin/LiveShowsTab";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import logoIcon from "@/assets/cd-logo.png";
import "@/styles/reference-ui.css";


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


type AdminTab = "dashboard" | "analytics" | "page-analytics" | "products" | "orders" | "own-products" | "delivery" | "categories" | "brands" | "links" | "ai-assistant" | "amazon-account" | "amazon-global" | "zernio" | "instagram" | "post-settings" | "n8n" | "api" | "meta" | "reel-webhooks" | "video-ads" | "make-video-ads" | "whatsapp" | "linktree" | "banners" | "seasons-moods" | "live" | "integrations" | "print-on-demand" | "subadmins" | "sub-access" | "managed-shops" | "subshop-analytics" | "curators" | "expired" | "watchdog" | "card-design" | "enhance-prompts" | "merchandising" | "shop-looks" | "growth" | "emails" | "email-setup" | "settings";
const ADMIN_TAB_IDS = new Set<string>(["dashboard", "analytics", "page-analytics", "products", "orders", "own-products", "delivery", "categories", "brands", "links", "ai-assistant", "amazon-account", "amazon-global", "zernio", "instagram", "post-settings", "n8n", "api", "meta", "reel-webhooks", "video-ads", "make-video-ads", "whatsapp", "linktree", "banners", "seasons-moods", "live", "integrations", "print-on-demand", "subadmins", "sub-access", "managed-shops", "subshop-analytics", "curators", "expired", "watchdog", "card-design", "enhance-prompts", "merchandising", "shop-looks", "growth", "emails", "email-setup", "settings"]);
// Pages whose own component has no page title; the admin shell shows it for them.
const TITLED_BY_SHELL: string[] = ["orders", "delivery", "live", "brands"];
// Related pages shown as one menu entry with sections. Each section keeps its own ?tab= id so old links still work.
const MERGED_PAGES: { label: string; hint: string; sections: { id: AdminTab; label: string }[] }[] = [
  { label: "Analytics", hint: "Clicks, visitors and shop stats", sections: [{ id: "analytics", label: "Clicks" }, { id: "page-analytics", label: "Visitors & pages" }, { id: "subshop-analytics", label: "Shop stats" }] },
  { label: "Amazon & Linktree", hint: "Amazon connection, global deals and Linktree import", sections: [{ id: "amazon-account", label: "Amazon account" }, { id: "amazon-global", label: "Global deals" }, { id: "linktree", label: "Linktree" }] },
  { label: "AI & post settings", hint: "Brand voice, Master Skills, AI keys, video engines and music", sections: [{ id: "post-settings", label: "Posts & Master Skills" }, { id: "integrations", label: "AI, video & music" }] },
  { label: "Shops", hint: "Create shops, choose their pages and pick your main shop", sections: [{ id: "subadmins", label: "Shops" }, { id: "sub-access", label: "Page access" }, { id: "managed-shops", label: "Your managed shops" }] },
  { label: "API & webhooks", hint: "API keys, endpoints and the reel studio connection", sections: [{ id: "api", label: "API keys" }, { id: "reel-webhooks", label: "Reel studio" }] },
  { label: "Video ads", hint: "Make video ads for your shops, and review seller videos", sections: [{ id: "video-ads", label: "Review & queue" }, { id: "make-video-ads", label: "Make video ads" }] },
];
const mergedFor = (tab: string) => MERGED_PAGES.find((m) => m.sections.some((x) => x.id === tab));
const HIDDEN_IN_MENU = new Set<string>(MERGED_PAGES.flatMap((m) => m.sections.slice(1).map((x) => x.id)));

const tabFromUrl = (v: string | null): AdminTab => (v && ADMIN_TAB_IDS.has(v) ? (v as AdminTab) : "dashboard");

const AdminPanel = () => {
  const { user, isAdmin, loading, signOut } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [searchParams, setSearchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState<AdminTab>(() => tabFromUrl(searchParams.get("tab")));
  useEffect(() => { setActiveTab(tabFromUrl(searchParams.get("tab"))); }, [searchParams]);
  const [sectionQuery, setSectionQuery] = useState("");
  const [openGroups, setOpenGroups] = useState<string[]>(["Overview"]);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const { data: products } = useProducts();
  const { data: categories } = useCategories();
  const { data: platforms } = usePlatforms();
  const { data: clicks } = useClickStats();

  const [productCategoryFilter, setProductCategoryFilter] = useState<string | null>(null);
  const [productStoreFilter, setProductStoreFilter] = useState<string>("");
  const [productSearch, setProductSearch] = useState("");
  const [productStatus, setProductStatus] = useState<"all" | "active" | "expired" | "featured">("all");
  const [productLimit, setProductLimit] = useState(30);
  useEffect(() => { setProductLimit(30); }, [productSearch, productStatus, productStoreFilter, productCategoryFilter]);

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
  const [amazonVideos, setAmazonVideos] = useState<string[]>([]);
  const [productVideos, setProductVideos] = useState<string[]>([]);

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
  const { data: mainShop } = useMainShop();
  const mainShopOwnerId = mainShop?.user_id || null;

  // Shop picker: which sub-shop new data is added to
  const { shops: managedShops } = useManagedShops();
  const { data: everyShop = [] } = useAllShops();
  const [pickedShopId, setPickedShopId] = useState("");
  const mainShopRow = everyShop.find((x) => x.user_id === mainShopOwnerId) || mainShop || undefined;
  const pickerShops = [
    ...(activeTab === "own-products" && user ? [{ user_id: user.id, display_name: "Admin store", shop_slug: "admin", store_type: "own", is_active: true }] : []),
    ...(activeTab !== "own-products" && mainShopRow ? [mainShopRow] : []),
    ...managedShops.filter((x) => x.user_id !== mainShopOwnerId && x.user_id !== user?.id),
  ];
  const targetOwnerId = (pickerShops.some((x) => x.user_id === pickedShopId) ? pickedShopId : pickerShops[0]?.user_id) || mainShopOwnerId || null;
  const showShopPicker = ["links", "products", "own-products", "shop-looks", "make-video-ads"].includes(activeTab);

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
  const { styles: enhanceStyles } = useEnhanceStyles();
  const [enhanceStyleId, setEnhanceStyleId] = useState("");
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
  const [linktreeUrl, setLinktreeUrl] = useState("");
  const [linktreeProducts, setLinktreeProducts] = useState<any[]>([]);
  const [linktreeLoading, setLinktreeLoading] = useState(false);
  const [linktreeSyncing, setLinktreeSyncing] = useState(false);

  // WhatsApp state
  const [whatsappUrl, setWhatsappUrl] = useState("");
  const [whatsappSaving, setWhatsappSaving] = useState(false);
  const [lastAddedProduct, setLastAddedProduct] = useState<{ id: string; title: string; price: string; originalPrice: string; image: string; slug?: string | null } | null>(null);
  const [postProductId, setPostProductId] = useState<string | null>(null);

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
        .in("key", ["whatsapp_group_url", "x_social_url", "instagram_url", "facebook_url", "pinterest_url", "header_banner_enabled", "price_refresh_schedule", "price_refresh_last_run", "home_spotlight_product_id", "linktree_url"])
        .then(({ data }) => {
          data?.forEach((row: any) => {
            if (row.key === "whatsapp_group_url") setWhatsappUrl(row.value || "");
            if (row.key === "x_social_url") setXSocialUrl(row.value || "");
            if (row.key === "instagram_url") setInstagramUrl(row.value || "");
            if (row.key === "facebook_url") setFacebookUrl(row.value || "");
            if (row.key === "pinterest_url") setPinterestUrl(row.value || "");
            if (row.key === "linktree_url") setLinktreeUrl(row.value || "");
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
      const { error } = await supabase.from("admin_settings").upsert(
        { key: "price_refresh_schedule", value: next },
        { onConflict: "key" }
      );
      if (error) throw error;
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
      const { error } = await supabase.from("admin_settings").upsert(rows, { onConflict: "key" });
      if (error) throw error;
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
      const { error } = await supabase
        .from("admin_settings")
        .upsert({ key: "header_banner_enabled", value: next ? "true" : "false" }, { onConflict: "key" });
      if (error) throw error;
      toast({ title: next ? "Header banner enabled" : "Header banner hidden" });
    } catch (e: any) {
      setHeaderBannerEnabled(!next);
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
      video_urls: productVideos,
      category_id: autoCategoryId || null,
      is_featured: productForm.is_featured,
      tags: productForm.tags ? productForm.tags.split(",").map((t) => t.trim()) : [],
      rating: Number(productForm.rating) || 0,
      review_count: Number(productForm.review_count) || 0,
      brand_id: productBrandId || null,
    };
    let error;
    let newId: string | null = null;
    if (editingProduct) {
      ({ error } = await supabase.from("products").update(payload).eq("id", editingProduct.id));
    } else {
      // Admin-added products go to the shop chosen in the shop picker.
      if (targetOwnerId) payload.owner_id = targetOwnerId;
      const res = await supabase.from("products").insert(payload).select("id").single();
      error = res.error;
      newId = res.data?.id ?? null;
    }
    if (error) {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "Success", description: editingProduct ? "Product updated" : "Product created" });
      if (!editingProduct) {
        const newProducts = newId ? [{ id: newId }] : [];
        if (newProducts[0]) {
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
      setProductVideos([]);
      setQuickDescSeed("");
      queryClient.invalidateQueries({ queryKey: ["products"] });
    }
  };

  const handleDeleteProduct = async (id: string) => {
    if (!window.confirm("Delete this product? This can't be undone.")) return;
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
          video_urls: amazonVideos,
          category_id: amazonLinkForm.category_id || autoDetectCategory(amazonLinkForm.title, amazonLinkForm.short_description) || null,
          is_featured: false,
          ...(amazonBrandId ? { brand_id: amazonBrandId } : {}),
          ...(targetOwnerId ? { owner_id: targetOwnerId } : {}),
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
      setAmazonVideos([]);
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
    setProductVideos(((p.video_urls || []) as string[]));
    setShowProductForm(true);
  };

  const tabGroups: { title: string; icon: any; items: { id: AdminTab; label: string; icon: any; hint: string }[] }[] = [
    { title: "Overview", icon: LayoutDashboard, items: [
      { id: "dashboard", label: "Dashboard", icon: LayoutDashboard, hint: "Today's numbers and what needs attention" },
      { id: "analytics", label: "Click analytics", icon: BarChart3, hint: "View Deal clicks by product, store and country" },
      { id: "page-analytics", label: "Page analytics", icon: Activity, hint: "Visitors, pages and traffic sources" },
      { id: "subshop-analytics", label: "Shop stats", icon: TrendingUp, hint: "Products and clicks per curator shop" },
    ] },
    { title: "Catalog", icon: Package, items: [
      { id: "products", label: "Products", icon: Package, hint: "Edit, hide and promote every product" },
      { id: "links", label: "Add products", icon: Plus, hint: "Paste a link to add a product" },
      { id: "ai-assistant", label: "Product assistant", icon: Bot, hint: "Add many products by chatting" },
      { id: "own-products", label: "Own-store products", icon: ShoppingBag, hint: "Products you sell and ship yourself" },
      { id: "categories", label: "Categories", icon: Tag, hint: "Product categories" },
      { id: "brands", label: "Brands", icon: Tag, hint: "Brands and logos" },
      { id: "expired", label: "Expired deals", icon: AlertCircle, hint: "Hidden deals and price checks" },
      { id: "watchdog", label: "Deal watchdog", icon: Zap, hint: "Amazon price drops, stock alerts and Hot Deals" },
    ] },
    { title: "Import sources", icon: Globe, items: [
      { id: "amazon-account", label: "Amazon", icon: Store, hint: "Amazon Associates connection" },
      { id: "amazon-global", label: "Global Amazon deals", icon: Globe, hint: "Fetch trending deals by country" },
      { id: "linktree", label: "Linktree", icon: TreePine, hint: "Import products from a Linktree shop" },
      { id: "print-on-demand", label: "Print on demand", icon: Package, hint: "Printify, Printful and Lulu" },
    ] },
    { title: "Storefront", icon: ImageIcon, items: [
      { id: "banners", label: "Banners", icon: ImageIcon, hint: "Homepage and in-feed banners" },
      { id: "seasons-moods", label: "Seasons & moods", icon: Sparkles, hint: "Browse-by-season and mood tiles" },
      { id: "merchandising", label: "Merchandising", icon: Sparkles, hint: "Featured and boosted homepage products" },
      { id: "shop-looks", label: "Shop the Look", icon: Layers3, hint: "Curated 2–5 product bundles for each shop" },
      { id: "growth", label: "Sales & growth", icon: TrendingUp, hint: "Promo codes, flash sales, customers, payouts, activity log" },
      { id: "card-design", label: "Card design", icon: LayoutDashboard, hint: "How product cards look" },
      { id: "live", label: "Live shows", icon: Radio, hint: "Official Curator District live shows" },
    ] },
    { title: "Marketing", icon: Megaphone, items: [
      { id: "instagram", label: "Social posts", icon: Film, hint: "Create and publish posts, reels and carousels" },
      { id: "post-settings", label: "Post settings", icon: Megaphone, hint: "Brand voice, Master Skills and AI chat keys" },
      { id: "zernio", label: "Social accounts", icon: Zap, hint: "Connected social accounts and publish history" },
      { id: "whatsapp", label: "WhatsApp", icon: MessageCircle, hint: "Share products to WhatsApp" },
      { id: "enhance-prompts", label: "Image styles", icon: Wand2, hint: "Image enhancement prompts" },
    ] },
    { title: "Emails", icon: Mail, items: [
      { id: "emails", label: "Emails & alerts", icon: Mail, hint: "Compose emails, templates and alerts" },
      { id: "email-setup", label: "Email setup", icon: Settings, hint: "Sending status, rules and signature" },
    ] },
    { title: "Sales", icon: ShoppingBag, items: [
      { id: "orders", label: "Orders", icon: ShoppingBag, hint: "Payments, fulfilment and tracking" },
      { id: "delivery", label: "Delivery", icon: Truck, hint: "Shipping zones and rates" },
    ] },
    { title: "Curators & shops", icon: Users, items: [
      { id: "curators", label: "Curator outreach", icon: Users, hint: "Applications, referrals and follow-ups" },
      { id: "subadmins", label: "Shops", icon: Store, hint: "Create and manage curator shops" },
      { id: "sub-access", label: "Shop access", icon: ShieldCheck, hint: "Which pages each shop can use" },
      { id: "managed-shops", label: "Managed shops", icon: Store, hint: "Your main shop and shops you manage" },
    ] },
    { title: "Automations & API", icon: Workflow, items: [
      { id: "n8n", label: "n8n automation", icon: Workflow, hint: "Run n8n workflows on new products" },
      { id: "api", label: "API & webhooks", icon: Plug, hint: "API keys and endpoints" },
      { id: "reel-webhooks", label: "Reel studio", icon: Film, hint: "Send products to the reel studio" },
      { id: "video-ads", label: "Video ads", icon: Film, hint: "Make video ads for your shops, approve and check seller videos" },
      { id: "make-video-ads", label: "Make video ads", icon: Film, hint: "Make video ads for your own shops" },
      { id: "meta", label: "Meta & AI agents", icon: Plug, hint: "Instagram import and AI agent access" },
      { id: "integrations", label: "AI & video providers", icon: Sparkles, hint: "Video engines, music and AI keys" },
    ] },
    { title: "Settings", icon: Settings, items: [
      { id: "settings", label: "Settings", icon: Settings, hint: "Social links, price refresh and subscribers" },
    ] },
  ];

  const tabs = tabGroups.flatMap((g) => g.items);
  const activeMerged = mergedFor(activeTab);
  const menuTabId = activeMerged ? activeMerged.sections[0].id : activeTab;
  // Sidebar shows one entry per combined page, labelled with the combined name.
  const menuGroups = tabGroups.map((g) => ({
    ...g,
    items: g.items.filter((i) => !HIDDEN_IN_MENU.has(i.id)).map((i) => {
      const m = mergedFor(i.id);
      return m ? { ...i, label: m.label, hint: `${m.hint} ${m.sections.map((x) => x.label).join(" ")}` } : i;
    }),
  }));
  const activeGroup = tabGroups.find((g) => g.items.some((i) => i.id === menuTabId));
  const activeItem = tabs.find((i) => i.id === activeTab);
  const goTo = (tab: AdminTab) => {
    if (!tabs.some((t) => t.id === tab)) return;
    setActiveTab(tab);
    setSearchParams((prev) => { const next = new URLSearchParams(prev); if (tab === "dashboard") next.delete("tab"); else next.set("tab", tab); return next; }, { replace: false });
    setMobileMenuOpen(false);
    const menuId = mergedFor(tab)?.sections[0].id ?? tab;
    const g = tabGroups.find((x) => x.items.some((i) => i.id === menuId));
    if (g) setOpenGroups((cur) => (cur.includes(g.title) ? cur : [...cur, g.title]));
    window.scrollTo({ top: 0 });
  };


  const StatusBadge = ({ status }: { status: string }) => (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full ${
 status === "connected" ? "bg-deal-green/15 text-deal-green" :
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
      <header className="admin-header bg-card border-b border-border">
        <div className="flex items-center gap-2 min-w-0">
          <Button variant="ghost" size="icon" className="admin-menu-btn" aria-label={mobileMenuOpen ? "Close menu" : "Open menu"} aria-expanded={mobileMenuOpen} onClick={() => setMobileMenuOpen(!mobileMenuOpen)}>{mobileMenuOpen ? <X /> : <Menu />}</Button>
          <img src={logoIcon} alt="" className="h-8 w-10 object-contain shrink-0" />
          <span className="admin-brand-name text-foreground truncate">Curator<span className="text-primary"> District</span> <span className="admin-brand-role text-muted-foreground">Admin</span></span>
        </div>
        <div className="flex items-center gap-1.5 md:gap-2 shrink-0">
          <span className="text-xs text-muted-foreground hidden lg:inline">{user.email}</span>
          <Button asChild variant="outline" size="sm" className="hidden sm:inline-flex"><a href="/">View site</a></Button>
          {mainShop ? (
            <Button asChild size="sm"><a href={`/shop/${mainShop.shop_slug}/edit`}><Store className="h-3.5 w-3.5" /> <span className="hidden sm:inline">Edit shop</span></a></Button>
          ) : (
            <Button size="sm" variant="outline" onClick={() => goTo("managed-shops")}><Store className="h-3.5 w-3.5" /> <span className="hidden sm:inline">Choose main shop</span></Button>
          )}
          <Button variant="ghost" size="icon" aria-label="Sign out" onClick={async () => { await signOut(); window.location.href = "/admin/login"; }} className="text-muted-foreground">
            <LogOut className="h-4 w-4" />
          </Button>
        </div>
      </header>

      <div className="admin-layout">
        {mobileMenuOpen && <button type="button" aria-label="Close menu" className="admin-backdrop" onClick={() => setMobileMenuOpen(false)} />}
        <nav aria-label="Admin sections" className={`admin-sidebar ${mobileMenuOpen ? "admin-sidebar--open" : ""}`}>
          <div className="admin-section-search">
            <Search className="h-4 w-4 text-muted-foreground" />
            <input aria-label="Find a section" placeholder="Find a page…" value={sectionQuery} onChange={(event) => setSectionQuery(event.target.value)} />
            {sectionQuery && <button type="button" aria-label="Clear search" onClick={() => setSectionQuery("")}><X className="h-3.5 w-3.5 text-muted-foreground" /></button>}
          </div>
          {menuGroups.map((group) => {
            const q = sectionQuery.toLowerCase();
            const filtered = group.items.filter((item) => `${group.title} ${item.label} ${item.hint}`.toLowerCase().includes(q));
            if (!filtered.length) return null;
            const expanded = Boolean(sectionQuery) || openGroups.includes(group.title) || group === activeGroup;
            const GroupIcon = group.icon;
            return (
              <div key={group.title} className="admin-nav-group">
                <Button variant="ghost" className="admin-group-toggle" aria-expanded={expanded} onClick={() => setOpenGroups((current) => current.includes(group.title) ? current.filter((title) => title !== group.title) : [...current, group.title])}>
                  <GroupIcon className="text-muted-foreground" strokeWidth={1.6} />
                  <span>{group.title}</span><span className="admin-group-count">{group.items.length}</span>
                  <ChevronDown className={expanded ? "" : "-rotate-90"} />
                </Button>
                {expanded && <div className="admin-group-items">
                  {filtered.map((tab) => { const Icon = tab.icon; return (
                    <Button variant="ghost" key={tab.id} aria-current={menuTabId === tab.id ? "page" : undefined} className={`admin-nav-item ${menuTabId === tab.id ? "admin-nav-item--active" : ""}`} onClick={() => goTo(tab.id)}>
                      <Icon className="admin-nav-icon" strokeWidth={1.6} /><span>{tab.label}</span>
                    </Button>
                  ); })}
                </div>}
              </div>
            );
          })}
          {sectionQuery && !menuGroups.some((g) => g.items.some((item) => `${g.title} ${item.label} ${item.hint}`.toLowerCase().includes(sectionQuery.toLowerCase()))) && <p className="text-sm text-muted-foreground px-2">No matching pages.</p>}
        </nav>

        <main className="admin-main flex-1 min-w-0">
          <div className="admin-context">
            <p className="admin-breadcrumb text-muted-foreground">{activeGroup?.title} <span aria-hidden="true">/</span> {activeMerged && <>{activeMerged.label} <span aria-hidden="true">/</span> </>}<span className="text-foreground">{activeMerged?.sections.find((x) => x.id === activeTab)?.label ?? activeItem?.label}</span></p>
          </div>
          {activeMerged && (
            <div className="mb-5">
              <SubTabs value={activeTab} onChange={(t) => goTo(t)} tabs={activeMerged.sections} />
            </div>
          )}
          {TITLED_BY_SHELL.includes(activeTab) && activeItem && (
            <div className="admin-page-heading mb-4">
              <div className="min-w-0"><h2 className="text-foreground">{activeItem.label}</h2><p className="text-muted-foreground">{activeItem.hint}</p></div>
            </div>
          )}

          {showShopPicker && (
            <AdminShopPicker shops={pickerShops} value={targetOwnerId || ""} onChange={setPickedShopId} onManage={() => goTo("managed-shops")} />
          )}

          {activeTab === "dashboard" && <DashboardTab userEmail={user.email} onNavigate={(t) => goTo(t as AdminTab)} />}
          {activeTab === "analytics" && <ClickAnalyticsTab />}
          {activeTab === "emails" && <EmailsTab onNavigate={(t) => goTo(t as AdminTab)} />}
          {activeTab === "email-setup" && <EmailSetupTab onNavigate={(t) => goTo(t as AdminTab)} />}

          {activeTab === "amazon-account" && (
            <div>
              <div className="flex items-center justify-between mb-2">
                <h2 className="text-2xl font-bold text-foreground">Amazon</h2>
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
                        <CheckCircle className="h-4 w-4 text-deal-green" /> Connection Status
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
                          ✅ Account connected. Go to <button onClick={() => goTo("links")} className="underline font-semibold">Add products</button> to add Amazon affiliate products.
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
          {activeTab === "seasons-moods" && <DiscoveryTilesTab />}
          {activeTab === "live" && user && <LiveShowsTab ownerId={user.id} platform />}
          {activeTab === "brands" && <BrandsTab />}

          {/* Amazon Links / Add Products */}
          {activeTab === "links" && (
            <div>
              <h2 className="text-2xl font-bold text-foreground mb-2">Add products</h2>
              <p className="text-sm text-muted-foreground mb-6">Add products with your Amazon affiliate links.</p>

              <div className="bg-primary/5 border border-primary/20 rounded-2xl p-4 mb-6 max-w-2xl flex items-center justify-between gap-4">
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
                        className="ml-auto inline-flex items-center gap-1 text-[10px] font-bold px-2 py-1 rounded-md bg-primary text-primary-foreground hover:opacity-90 disabled:opacity-50 transition">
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
                        <p className="text-[10px] text-muted-foreground">Tap to set primary · ✓ = show on customer card · ✨ = select for Enhance</p>
                        <div className="flex gap-3 overflow-x-auto pt-2 pl-2 pr-2 pb-2">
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
 isDisplayed ? "bg-deal-green text-primary-foreground" : "bg-background border border-border text-muted-foreground hover:bg-deal-green/10"
                                  }`}
                                  title={isDisplayed ? "Shown on product card" : "Hidden from product card"}>
                                  {isDisplayed ? <Check className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
                                </button>
                                <button type="button" onClick={() => toggleEnhanceImage(imgUrl)}
                                  className={`absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full flex items-center justify-center shadow-md transition ${
 isSelected ? "bg-primary text-primary-foreground" : "bg-background border border-border text-muted-foreground hover:bg-primary/10"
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

                      {selectedEnhanceImages.length === 0 && (
                        <button type="button" onClick={() => setSelectedEnhanceImages(amazonLinkForm.image_url ? [amazonLinkForm.image_url] : [amazonLinkForm.image_urls[0]])}
                          className="mt-2 w-full inline-flex items-center justify-center gap-1.5 py-2.5 rounded-lg border border-primary/40 bg-primary/5 text-xs font-bold text-foreground">
                          <Sparkles className="h-3.5 w-3.5 text-primary" /> Enhance image with AI
                        </button>
                      )}
                      {selectedEnhanceImages.length > 0 && (
                        <div className="mt-3 p-3 rounded-xl border border-primary/30 bg-primary/5 space-y-2">
                          <div className="space-y-1">
                            <label className="text-[10px] font-semibold text-foreground">Enhancement style</label>
                            <select value={enhanceStyleId}
                              onChange={(e) => { setEnhanceStyleId(e.target.value); const st = enhanceStyles.find((x) => x.id === e.target.value); if (st) setEnhancePrompt(st.prompt); }}
                              className="w-full px-3 py-2.5 rounded-lg bg-background border border-border text-sm text-foreground">
                              <option value="">Choose a style…</option>
                              {enhanceStyles.map((st) => <option key={st.id} value={st.id}>{st.label}</option>)}
                            </select>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                              <Sparkles className="h-3.5 w-3.5 text-primary" />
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
                                className="flex-1 px-3 py-2 rounded-lg bg-background border border-border text-xs text-foreground outline-none focus:ring-2 focus:ring-primary/30"
                              />
                              <button
                                type="button"
                                onClick={handleAiWriteImagePrompt}
                                disabled={aiPromptWriting}
                                className="shrink-0 inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-2 rounded-lg bg-primary text-primary-foreground hover:opacity-90 disabled:opacity-50"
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
                            className="w-full px-3 py-2 rounded-lg bg-background border border-border text-xs text-foreground outline-none focus:ring-2 focus:ring-primary/30"
                          />
                          <div className="grid grid-cols-2 gap-2">
                            <button type="button" onClick={() => handleEnhanceSelected("auto")} disabled={enhancingImages}
                              className="bg-primary text-primary-foreground py-2 rounded-lg text-xs font-bold hover:opacity-90 disabled:opacity-50 flex items-center justify-center gap-1.5">
                              {enhancingImages ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />} Auto Enhance
                            </button>
                            <button type="button" onClick={() => handleEnhanceSelected("manual")} disabled={enhancingImages || !enhancePrompt.trim()}
                              className="bg-primary text-primary-foreground py-2 rounded-lg text-xs font-bold hover:opacity-90 disabled:opacity-50 flex items-center justify-center gap-1.5">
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
                  <ProductVideoUploader videos={amazonVideos} onChange={setAmazonVideos} />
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
                    ownerId={targetOwnerId}
                    value={amazonCollectionId}
                    onChange={setAmazonCollectionId}
                  />
                  <div className="rounded-xl border border-primary/30 bg-primary/5 p-3">
                    <label className="text-[11px] font-bold text-foreground mb-1.5 flex items-center gap-1.5">
                       <Sparkles className="h-3 w-3 text-primary" /> Quick description
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={quickDescSeedAmazon}
                        onChange={(e) => setQuickDescSeedAmazon(e.target.value)}
                        placeholder="e.g. fast charging, 65W, USB-C"
                        className="flex-1 px-3 py-2 rounded-lg bg-background border border-border text-xs text-foreground outline-none focus:ring-2 focus:ring-primary/30"
                      />
                      <button type="button" onClick={() => handleQuickDescription("amazon")} disabled={quickDescBusy === "amazon"}
                        className="shrink-0 inline-flex items-center gap-1 text-[11px] font-bold px-3 py-2 rounded-lg bg-primary text-primary-foreground hover:opacity-90 disabled:opacity-50">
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
                        className="ml-auto inline-flex items-center gap-1 text-[10px] font-bold px-2 py-1 rounded-md bg-primary text-primary-foreground hover:opacity-90 disabled:opacity-50 transition">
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
              {(() => {
                const amazon = (products || []).filter((p: any) => p.platform_listings?.some((l: any) => l.platforms?.name?.toLowerCase().includes("amazon")));
                return (
                  <section className="admin-panel mt-6">
                    <header><h3 className="text-foreground">Recently added Amazon products</h3>{amazon.length > 8 && <Button variant="outline" size="sm" onClick={() => goTo("products")}>See all {amazon.length.toLocaleString()}</Button>}</header>
                    <div className="admin-panel-body space-y-2">
                      {amazon.slice(0, 8).map((p: any) => (
                        <div key={p.id} className="flex items-center gap-3 rounded-lg border border-border bg-card p-3">
                          <img src={p.image_url || "/placeholder.svg"} alt="" loading="lazy" className="h-12 w-12 shrink-0 rounded-lg border border-border bg-secondary object-contain" />
                          <div className="flex-1 min-w-0">
                            <h4 className="font-semibold text-foreground text-sm truncate">{p.title}</h4>
                            <p className="text-xs text-muted-foreground">{shopNameFor(p.owner_id)} · {p.platform_listings?.length || 0} store link(s)</p>
                          </div>
                          <div className="flex gap-1 shrink-0">
                            <Button variant="ghost" size="icon" aria-label="Edit product" title="Edit" onClick={() => { goTo("products"); openEditProduct(p); }}><Edit className="h-4 w-4" /></Button>
                            <Button variant="ghost" size="icon" aria-label="Delete product" title="Delete" className="hover:text-destructive" onClick={() => handleDeleteProduct(p.id)}><Trash2 className="h-4 w-4" /></Button>
                          </div>
                        </div>
                      ))}
                      {amazon.length === 0 && <p className="text-sm text-muted-foreground text-center py-6">No Amazon products added yet.</p>}
                    </div>
                  </section>
                );
              })()}
            </div>
          )}

          {/* Zernio Integration */}
          {activeTab === "zernio" && <ZernioTab />}

          {activeTab === "instagram" && <InstagramTab />}
          {activeTab === "post-settings" && <AiPostSettingsTab />}
          {activeTab === "n8n" && <N8nTab />}
          {activeTab === "api" && <ApiWebhooksTab />}
          {activeTab === "meta" && <MetaIntegrationTab />}
          {activeTab === "reel-webhooks" && <ReelWebhooksTab />}
          {activeTab === "video-ads" && <VideoAdsAdminTab />}
          {activeTab === "make-video-ads" && user && <VideoAdsTab key={targetOwnerId || user.id} userId={user.id} products={(products ?? []).filter((p: any) => (p.ownerId ?? p.owner_id) === (targetOwnerId || user.id))} />}
          {activeTab === "whatsapp" && <WhatsAppTab />}

          {activeTab === "integrations" && <IntegrationsTab />}
          {activeTab === "print-on-demand" && <PrintOnDemandTab />}
          {activeTab === "subadmins" && <SubAdminsTab />}
          {activeTab === "sub-access" && <SubUserAccessTab />}
          {activeTab === "managed-shops" && <ManagedShopsTab />}
          {activeTab === "subshop-analytics" && <SubshopAnalyticsTab />}
          {activeTab === "page-analytics" && <PageAnalyticsTab />}
          {activeTab === "curators" && <CuratorAppsTab />}
          {activeTab === "expired" && <ExpiredProductsTab />}
          {activeTab === "watchdog" && <DealWatchdogTab />}
          {activeTab === "card-design" && <CardDesignTab />}
          {activeTab === "enhance-prompts" && <EnhancePromptsTab />}
          {activeTab === "orders" && <OrdersManager />}
          {activeTab === "own-products" && user && <OwnProductTab key={targetOwnerId || user.id} ownerId={targetOwnerId || user.id} />}
          {activeTab === "growth" && <GrowthTab products={products ?? []} />}
          {activeTab === "merchandising" && <MerchandisingTab products={products ?? []} userId={user?.id} isAdmin />}
          {activeTab === "shop-looks" && <ShopTheLookTab products={products ?? []} ownerId={targetOwnerId} />}
          {activeTab === "delivery" && user && <StoreDeliveryTab ownerId={user.id} />}

          {/* Linktree Sync */}
          {activeTab === "linktree" && (
            <div>
              <h2 className="text-2xl font-bold text-foreground mb-2">Linktree</h2>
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
                        if (!error && data?.success) {
                          const { error: urlErr } = await supabase.from("admin_settings").upsert({ key: "linktree_url", value: linktreeUrl.trim() }, { onConflict: "key" });
                          if (urlErr) console.warn("Linktree address not remembered", urlErr.message);
                        }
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
                  <p className="text-[10px] text-muted-foreground">Your last scanned Linktree is remembered. Click Scan to preview products before importing.</p>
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
          {activeTab === "products" && (() => {
            const clickCounts = new Map<string, number>();
            const titleToId = new Map<string, string>((products || []).map((p: any) => [p.title, p.id]));
            for (const c of (clicks || []) as any[]) {
              const id = c.product_id || titleToId.get(c.platform_listings?.products?.title);
              if (id) clickCounts.set(id, (clickCounts.get(id) || 0) + 1);
            }
            const q = productSearch.trim().toLowerCase();
            const filtered = (products || [])
              .filter((p: any) => !productCategoryFilter || p.category_id === productCategoryFilter)
              .filter((p: any) => !productStoreFilter || shopNameFor(p.owner_id) === productStoreFilter)
              .filter((p: any) => productStatus === "all" || (productStatus === "active" ? !p.is_hidden : productStatus === "expired" ? p.is_hidden : p.is_featured))
              .filter((p: any) => !q || String(p.title || "").toLowerCase().includes(q) || String(p.brands?.name || "").toLowerCase().includes(q))
              .map((p: any, i: number) => ({ p, i, shop: shopNameFor(p.owner_id) }))
              .sort((x, y) => x.shop.localeCompare(y.shop) || x.i - y.i)
              .map((x) => x.p);
            const visible = filtered.slice(0, productLimit);
            const shopCounts = filtered.reduce((acc: Record<string, number>, p: any) => { const k = shopNameFor(p.owner_id); acc[k] = (acc[k] || 0) + 1; return acc; }, {});
            const hiddenCount = (products || []).filter((p: any) => p.is_hidden).length;
            return (
            <div className="admin-stack">
              <div className="admin-page-heading">
                <div className="min-w-0">
                  <h2 className="text-foreground">Products</h2>
                  <p className="text-muted-foreground">Edit, hide and promote every product. Newest first within each shop.</p>
                </div>
                <div className="admin-page-actions">
                  <Button variant="outline" size="sm" onClick={refreshPricesNow} disabled={priceRefreshing} title="Check current prices and discounts for all active products">
                    {priceRefreshing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />} Refresh prices
                  </Button>
                  <Button size="sm" onClick={() => { setShowProductForm(true); setEditingProduct(null); setDisplayImagesProduct([]); setProductVideos([]); setQuickDescSeed(""); setProductBrandId(""); setProductForm({ title: "", short_description: "", full_description: "", image_url: "", image_urls: [], category_id: productCategoryFilter || "", is_featured: false, tags: "", rating: "0", review_count: "0" }); }}>
                    <Plus className="h-4 w-4" /> Add product
                  </Button>
                </div>
              </div>

              <div className="admin-kpi-grid">
                <div className="admin-kpi"><div className="admin-kpi-top"><span className="text-muted-foreground">Products</span><Package className="h-4 w-4 text-muted-foreground" /></div><p className="admin-kpi-value text-foreground">{(products?.length || 0).toLocaleString()}</p></div>
                <div className="admin-kpi"><div className="admin-kpi-top"><span className="text-muted-foreground">Showing to shoppers</span><CheckCircle className="h-4 w-4 text-muted-foreground" /></div><p className="admin-kpi-value text-foreground">{((products?.length || 0) - hiddenCount).toLocaleString()}</p></div>
                <div className="admin-kpi"><div className="admin-kpi-top"><span className="text-muted-foreground">Expired / hidden</span><AlertCircle className="h-4 w-4 text-muted-foreground" /></div><p className="admin-kpi-value text-foreground">{hiddenCount.toLocaleString()}</p></div>
                <div className="admin-kpi"><div className="admin-kpi-top"><span className="text-muted-foreground">View Deal clicks</span><MousePointer className="h-4 w-4 text-muted-foreground" /></div><p className="admin-kpi-value text-foreground">{(clicks?.length || 0).toLocaleString()}</p></div>
              </div>

              <div className="admin-product-toolbar">
                <label className="admin-product-search">
                  <Search className="h-4 w-4 text-muted-foreground" />
                  <input type="search" aria-label="Search products" placeholder="Search by product or brand" value={productSearch} onChange={(e) => setProductSearch(e.target.value)} />
                </label>
                <select aria-label="Shop" value={productStoreFilter} onChange={(e) => setProductStoreFilter(e.target.value)}>
                  <option value="">All shops</option>
                  {Array.from(new Set((products || []).map((p: any) => shopNameFor(p.owner_id)))).sort((x, y) => String(x).localeCompare(String(y))).map((name) => (
                    <option key={String(name)} value={String(name)}>{String(name)}</option>
                  ))}
                </select>
                <select aria-label="Category" value={productCategoryFilter || ""} onChange={(e) => setProductCategoryFilter(e.target.value || null)}>
                  <option value="">All categories</option>
                  {categories?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
                <select aria-label="Status" value={productStatus} onChange={(e) => setProductStatus(e.target.value as typeof productStatus)}>
                  <option value="all">Any status</option>
                  <option value="active">Showing</option>
                  <option value="expired">Expired / hidden</option>
                  <option value="featured">Featured</option>
                </select>
              </div>
              <p className="text-xs text-muted-foreground -mt-2">{filtered.length.toLocaleString()} {filtered.length === 1 ? "product" : "products"} match{filtered.length === 1 ? "es" : ""}{(q || productStoreFilter || productCategoryFilter || productStatus !== "all") && <> · <button type="button" className="underline" onClick={() => { setProductSearch(""); setProductStoreFilter(""); setProductCategoryFilter(null); setProductStatus("all"); }}>Clear filters</button></>}</p>

              {showProductForm && (
                <div className="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setShowProductForm(false)}>
                  <div className="bg-card rounded-2xl border border-border p-6 w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-elevated" onClick={(e) => e.stopPropagation()}>
                    <h3 className="text-lg font-bold text-foreground mb-5">{editingProduct ? "Edit Product" : "Add Product"}</h3>
                    <div className="space-y-3">
                      <InputField label="Title" placeholder="Product title" value={productForm.title} onChange={(e: any) => setProductForm({ ...productForm, title: e.target.value })} />
                      {/* Quick AI description */}
                      <div className="rounded-xl border border-primary/30 bg-primary/5 p-3">
                        <label className="text-[11px] font-bold text-foreground mb-1.5 flex items-center gap-1.5">
                          <Sparkles className="h-3 w-3 text-primary" /> Quick description
                        </label>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={quickDescSeed}
                            onChange={(e) => setQuickDescSeed(e.target.value)}
                            placeholder="e.g. wireless gaming mouse, 8000 dpi, RGB"
                            className="flex-1 px-3 py-2 rounded-lg bg-background border border-border text-xs text-foreground outline-none focus:ring-2 focus:ring-primary/30"
                          />
                          <button type="button" onClick={() => handleQuickDescription("product")} disabled={quickDescBusy === "product"}
                            className="shrink-0 inline-flex items-center gap-1 text-[11px] font-bold px-3 py-2 rounded-lg bg-primary text-primary-foreground hover:opacity-90 disabled:opacity-50">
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
                                      className={`absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full flex items-center justify-center shadow-md transition ${isDisplayed ? "bg-primary text-primary-foreground" : "bg-background border border-border text-muted-foreground hover:bg-primary/10"}`}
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

                      <ProductVideoUploader videos={productVideos} onChange={setProductVideos} />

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
                          ownerId={targetOwnerId}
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

              <div className="admin-product-list">
                {visible.map((p: any, idx: number) => {
                  const listing = p.platform_listings?.[0];
                  const price = listing ? Number(listing.price) : 0;
                  const shop = shopNameFor(p.owner_id);
                  const newGroup = idx === 0 || shopNameFor(visible[idx - 1].owner_id) !== shop;
                  const setField = async (patch: Record<string, unknown>) => {
                    const { error } = await supabase.from("products").update(patch as any).eq("id", p.id);
                    if (error) toast({ title: "Couldn't save", description: error.message, variant: "destructive" });
                    queryClient.invalidateQueries({ queryKey: ["products"] });
                  };
                  return (
                    <div key={p.id} className="contents">
                      {newGroup && (
                        <div className="admin-product-group">
                          <Store className="h-4 w-4 text-primary" /><h3 className="text-foreground">{shop}</h3>
                          <span className="admin-subtab-count">{shopCounts[shop] || 0}</span>
                        </div>
                      )}
                      <article className="admin-product-row">
                        <div className="admin-product-thumb">
                          <img src={p.image_url || "/placeholder.svg"} alt="" loading="lazy" decoding="async" onError={(e) => { (e.target as HTMLImageElement).src = "/placeholder.svg"; }} />
                        </div>
                        <div className="admin-product-info">
                          <h4 className="text-foreground">{p.title}</h4>
                          <div className="admin-product-meta text-muted-foreground">
                            <span>{p.categories?.name || "No category"}</span>
                            {p.is_featured && <span className="admin-pill admin-pill--warn">Featured</span>}
                            {p.is_hidden && <span className="admin-pill admin-pill--bad">Expired</span>}
                            <span className="inline-flex items-center gap-1"><MousePointer className="h-3 w-3" />{clickCounts.get(p.id) || 0} clicks</span>
                          </div>
                          {listing && (
                            <p className="admin-product-price text-foreground">
                              ${price.toFixed(2)}
                              {listing.original_price && Number(listing.original_price) > price && <span className="text-muted-foreground line-through">${Number(listing.original_price).toFixed(2)}</span>}
                            </p>
                          )}
                          {p.printify_variants?.length > 0 && <details className="text-xs text-muted-foreground"><summary className="cursor-pointer">{p.printify_variants.length} options</summary><ul className="mt-1 space-y-1">{p.printify_variants.map((v: any) => <li key={v.id}>{v.pod_variant_title || v.title} · ${v.platform_listings?.[0]?.price ?? "—"}</li>)}</ul></details>}
                        </div>
                        <div className="admin-product-controls">
                          <label className="admin-product-switch text-muted-foreground">
                            {p.is_hidden ? "Hidden" : "Showing"}
                            <Switch checked={!p.is_hidden} onCheckedChange={(v) => setField({ is_hidden: !v })} aria-label={p.is_hidden ? "Show this product" : "Hide this product"} />
                          </label>
                          <label className="admin-product-switch text-muted-foreground">
                            Preview
                            <select value={p.visualize_mode || "auto"} onChange={(e) => setField({ visualize_mode: e.target.value })} aria-label="Try On / View in Room">
                              <option value="auto">Auto</option>
                              <option value="tryon">Try On</option>
                              <option value="room">View in Room</option>
                              <option value="off">Off</option>
                            </select>
                          </label>
                        </div>
                        <div className="admin-product-actions">
                          <Button variant="ghost" size="icon" title="Edit" aria-label="Edit product" onClick={() => openEditProduct(p)}><Edit className="h-4 w-4" /></Button>
                          <Button variant="ghost" size="icon" title="Add another store link" aria-label="Add another store link" onClick={() => { setListingProductId(p.id); setShowListingForm(true); }}><Plus className="h-4 w-4" /></Button>
                          <Button variant="ghost" size="icon" title="Refresh price" aria-label="Refresh price" disabled={refreshingProductId === p.id} onClick={() => refreshSingleProduct(p.id)}>{refreshingProductId === p.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}</Button>
                          <Button variant="ghost" size="icon" title="Copy share link" aria-label="Copy share link" onClick={async () => {
                            try { await navigator.clipboard.writeText(productShareUrl(p.id)); toast({ title: "Share link copied", description: "The preview shows the image with price and savings." }); }
                            catch { toast({ title: "Couldn't copy", description: productShareUrl(p.id) }); }
                          }}><Link2 className="h-4 w-4" /></Button>
                          <Button variant="ghost" size="icon" title="Preview share image" aria-label="Preview share image" onClick={() => window.open(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/share-product?id=${p.id}&og=1`, "_blank", "noopener")}><ImageIcon className="h-4 w-4" /></Button>
                          <Button variant="ghost" size="icon" title="Make a short animated ad" aria-label="Make a short animated ad" disabled={generatingVideo === p.id} className={adVideos[p.id]?.status === "ready" && adVideos[p.id]?.url?.includes("-anim-") ? "text-primary" : ""} onClick={() => handleGenerateAdVideo(p.id, "animated")}>{generatingVideo === p.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Zap className="h-4 w-4" />}</Button>
                          <Button variant="ghost" size="icon" title="Delete" aria-label="Delete product" className="hover:text-destructive" onClick={() => handleDeleteProduct(p.id)}><Trash2 className="h-4 w-4" /></Button>
                          <div className="admin-product-publish"><AiPostPublishButton productId={p.id} variant="full" /><SendToStudioButton productId={p.id} compact /></div>
                        </div>
                      </article>
                    </div>
                  );
                })}
                {filtered.length === 0 && (
                  <div className="admin-emptystate">
                    <Package className="h-6 w-6 text-muted-foreground" />
                    <p className="text-foreground font-medium">{products?.length ? "No products match these filters" : "No products yet"}</p>
                    <p className="text-sm text-muted-foreground">{products?.length ? "Try another search or clear the filters." : "Add your first product to start tracking."}</p>
                  </div>
                )}
                {filtered.length > visible.length && (
                  <Button variant="outline" className="w-full" onClick={() => setProductLimit((n) => n + 30)}>Show more ({(filtered.length - visible.length).toLocaleString()} left)</Button>
                )}
              </div>
            </div>
            );
          })()}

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
                          onClick={() => { setProductCategoryFilter(c.id); goTo("products"); }}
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
                    <MessageCircle className="h-4 w-4 text-deal-green" /> WhatsApp Group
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
                          const { error } = await supabase.from("admin_settings").upsert({ key: "whatsapp_group_url", value: whatsappUrl.trim() }, { onConflict: "key" });
                          if (error) throw error;
                          toast({ title: "WhatsApp link saved!" });
                        } catch {
                          toast({ title: "Failed to save", variant: "destructive" });
                        }
                        setWhatsappSaving(false);
                      }}
                      disabled={whatsappSaving}
                      className="bg-primary text-primary-foreground px-5 py-2.5 rounded-xl text-sm font-semibold hover:bg-primary/90 transition-colors disabled:opacity-50"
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
                          const { error } = await supabase.from("admin_settings").upsert({ key: "x_social_url", value: xSocialUrl.trim() }, { onConflict: "key" });
                          if (error) throw error;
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
                        className={`inline-block h-5 w-5 transform rounded-full bg-card shadow transition-transform ${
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
        <div className="fixed inset-0 bg-foreground/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-card border border-border rounded-2xl p-6 max-w-md w-full space-y-4 shadow-xl">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-deal-green/10 flex items-center justify-center">
                <CheckCircle className="h-5 w-5 text-deal-green" />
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

            <button
              onClick={() => { setPostProductId(lastAddedProduct.id); setLastAddedProduct(null); }}
              className="w-full py-2.5 rounded-xl text-sm font-semibold bg-primary text-primary-foreground hover:opacity-90 transition-opacity flex items-center justify-center gap-2"
            >
              <Sparkles className="h-4 w-4" /> AI Post &amp; Publish
            </button>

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
                className="flex-1 py-2.5 rounded-xl text-sm font-semibold bg-deal-green text-primary-foreground hover:bg-deal-green/90 transition-colors flex items-center justify-center gap-2"
              >
                <MessageCircle className="h-4 w-4" /> Share to WhatsApp
              </button>
            </div>
          </div>
        </div>
      )}

      {postProductId && (
        <AiPostPreviewDialog productId={postProductId} onClose={() => setPostProductId(null)} />
      )}

      {/* Image Enhancement Preview Modal */}
      {enhancePreview && enhancePreview.length > 0 && (
        <div className="fixed inset-0 z-[100] bg-foreground/70 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setEnhancePreview(null)}>
          <div className="bg-card rounded-2xl border border-border max-w-3xl w-full max-h-[90vh] overflow-hidden flex flex-col" onClick={(e) => e.stopPropagation()}>
            <div className="p-4 border-b border-border flex items-center justify-between">
              <div>
                <h3 className="font-semibold text-foreground text-sm flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-primary" /> Enhanced Images Preview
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
                    <span className="text-[10px] font-semibold text-primary uppercase">Enhanced</span>
                    <img src={pair.after} alt="after" className="w-full aspect-square object-contain rounded-lg border-2 border-primary/40 bg-background" />
                    <button
                      type="button"
                      onClick={() => { setAmazonLinkForm((p) => ({ ...p, image_url: pair.after })); toast({ title: "✅ Set as primary" }); }}
                      className="w-full text-[10px] font-semibold py-1.5 rounded-md bg-primary text-primary-foreground hover:opacity-90"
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
