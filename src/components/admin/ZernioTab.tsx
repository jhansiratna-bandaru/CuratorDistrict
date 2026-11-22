import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { useProducts } from "@/hooks/useData";
import {
  Loader2, Send, CheckCircle, AlertCircle, Zap, Package,
  Image as ImageIcon, Facebook, Instagram, Twitter, KeyRound, RefreshCw, MessageCircle, Film, History,
} from "lucide-react";
import ZernioHistoryTab from "./ZernioHistoryTab";
import StoreSocialKeysCard from "./StoreSocialKeysCard";
import {
  pushProductBackground, ensureNotifPermission, subscribeJobs, activeJobCount,
} from "@/lib/zernioJobs";

type PlatformId = "pinterest" | "facebook" | "instagram" | "twitter" | "whatsapp" | "tiktok";

// Hide upstream billing/quota wording from end-users; show a generic message.
const BILLING_RE = /balance|billing|exhaust|insufficient|credit|quota|payment|charge|wallet|fund|top[\s-]?up|out of|run out|limit reached|429|402/i;
function safeMessage(msg: any, fallback = "Service error. Please try again later."): string {
  const s = typeof msg === "string" ? msg : (msg?.message || "");
  if (!s) return fallback;
  if (BILLING_RE.test(s)) return "Service is temporarily unavailable. Please try again later.";
  return s;
}

const PLATFORMS: {
  id: PlatformId;
  name: string;
  icon: any;
  accentClass: string;
  targetLabel: string;
  targetPlaceholder: string;
  targetHelp?: string;
  helpUrl: string;
}[] = [
  {
    id: "pinterest",
    name: "Pinterest",
    icon: ImageIcon,
    accentClass: "text-destructive",
    targetLabel: "Default Board ID",
    targetPlaceholder: "e.g. 1098765432109876543",
    targetHelp: "Required by Pinterest. Get it from your Zernio dashboard or /pinterest-boards endpoint.",
    helpUrl: "https://zernio.com",
  },
  {
    id: "facebook",
    name: "Facebook Page",
    icon: Facebook,
    accentClass: "text-primary",
    targetLabel: "Page ID (optional)",
    targetPlaceholder: "Leave empty to use default page",
    helpUrl: "https://zernio.com",
  },
  {
    id: "instagram",
    name: "Instagram",
    icon: Instagram,
    accentClass: "text-primary",
    targetLabel: "Target ID (optional)",
    targetPlaceholder: "Usually not needed",
    helpUrl: "https://zernio.com",
  },
  {
    id: "twitter",
    name: "X / Twitter",
    icon: Twitter,
    accentClass: "text-foreground",
    targetLabel: "Target ID (optional)",
    targetPlaceholder: "Usually not needed",
    helpUrl: "https://zernio.com",
  },
  {
    id: "whatsapp",
    name: "WhatsApp Business",
    icon: MessageCircle,
    accentClass: "text-deal-green",
    targetLabel: "WhatsApp Channel ID *",
    targetPlaceholder: "Your channel ID from Zernio",
    targetHelp: "Required. New deals will broadcast to this WhatsApp Channel. Groups are not API-supported by Meta — use a Channel.",
    helpUrl: "https://zernio.com",
  },
  {
    id: "tiktok",
    name: "TikTok",
    icon: Film,
    accentClass: "text-foreground",
    targetLabel: "Target ID (optional)",
    targetPlaceholder: "Usually not needed",
    helpUrl: "https://zernio.com",
  },
];

type SettingsMap = Record<PlatformId, { account_id: string; target_id: string }>;

const emptySettings = (): SettingsMap => ({
  pinterest: { account_id: "", target_id: "" },
  facebook: { account_id: "", target_id: "" },
  instagram: { account_id: "", target_id: "" },
  twitter: { account_id: "", target_id: "" },
  whatsapp: { account_id: "", target_id: "" },
  tiktok: { account_id: "", target_id: "" },
});

const StatusDot = ({ connected }: { connected: boolean }) => (
  <span
    className={`inline-block h-2 w-2 rounded-full ${
 connected ? "bg-deal-green" : "bg-muted-foreground/40"
    }`}
  />
);

const ZernioTab = () => {
  const { toast } = useToast();
  const { data: products } = useProducts();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [pushingAll, setPushingAll] = useState(false);
  const [pushingId, setPushingId] = useState<string | null>(null);
  const [hasApiKey, setHasApiKey] = useState(false);

  const [settings, setSettings] = useState<SettingsMap>(emptySettings());
  const [activePlatform, setActivePlatform] = useState<PlatformId>("pinterest");

  // Per-push selection (which platforms to publish to)
  const [pushTargets, setPushTargets] = useState<Record<PlatformId, boolean>>({
    pinterest: true,
    facebook: false,
    instagram: false,
    twitter: false,
    whatsapp: false,
    tiktok: false,
  });

  // Auto-push toggle: push every newly added product automatically
  const [autoPush, setAutoPush] = useState(false);
  const [savingAuto, setSavingAuto] = useState(false);

  // Skip products already pushed (dedup) — default ON for "Push latest"
  const [skipPushed, setSkipPushed] = useState(true);
  const [resetting, setResetting] = useState(false);

  // Editable WhatsApp message template
  const DEFAULT_WA_TEMPLATE =
    "🔥 *NEW DEAL* 🔥\n\n*{title}*\n{short_description}\n\n💰 *${price}* ~${original_price}~\n🎯 Save {discount}%\n\n🛒 Grab it: {url}";
  const [waTemplate, setWaTemplate] = useState(DEFAULT_WA_TEMPLATE);
  const [savingTemplate, setSavingTemplate] = useState(false);

  // Instagram is now managed in its own dedicated tab. From Zernio we always
  // push Instagram as a plain static image (the Instagram tab handles reels,
  // stories and carousels with full preview & per-product review).
  const igStyle = "static" as const;
  const igFormat = "static" as const;

  // Cached fetched accounts from Zernio (all platforms)
  const [allAccounts, setAllAccounts] = useState<
    { id: string; platform: string; name: string; avatar?: string | null }[]
  >([]);
  const [loadingAccounts, setLoadingAccounts] = useState(false);

  const loadAccounts = async () => {
    setLoadingAccounts(true);
    const { data } = await supabase.functions.invoke("zernio-push", {
      body: { action: "list_accounts" },
    });
    if (data?.success && Array.isArray(data.accounts)) {
      setAllAccounts(data.accounts);
      toast({
        title: "✅ Accounts loaded",
        description: `Found ${data.accounts.length} connected account(s).`,
      });
    } else {
      toast({
        title: "Couldn't load accounts",
        description: `Status ${data?.status || "?"}. Check API key.`,
        variant: "destructive",
      });
    }
    setLoadingAccounts(false);
  };

  useEffect(() => {
    (async () => {
      setLoading(true);
      const { data } = await supabase.functions.invoke("zernio-push", {
        body: { action: "get_settings" },
      });
      if (data?.settings) setSettings({ ...emptySettings(), ...data.settings });
      setHasApiKey(!!data?.has_api_key);

      // Load auto-push config + WhatsApp template from admin_settings
      const { data: cfg } = await supabase
        .from("admin_settings")
        .select("key, value")
        .in("key", [
          "zernio_auto_push_enabled",
          "zernio_auto_push_platforms",
          "zernio_whatsapp_template",
        ]);
      cfg?.forEach((row: any) => {
        if (row.key === "zernio_auto_push_enabled") setAutoPush(row.value === "true");
        if (row.key === "zernio_whatsapp_template" && row.value) setWaTemplate(row.value);
        if (row.key === "zernio_auto_push_platforms" && row.value) {
          try {
            const arr = JSON.parse(row.value) as PlatformId[];
            setPushTargets((t) => {
              const next = { ...t };
              (Object.keys(next) as PlatformId[]).forEach((k) => (next[k] = arr.includes(k)));
              return next;
            });
          } catch {}
        }
      });

      setLoading(false);
    })();
  }, []);

  const saveAutoPush = async (nextEnabled: boolean, nextTargets: Record<PlatformId, boolean>) => {
    setSavingAuto(true);
    const platforms = (Object.keys(nextTargets) as PlatformId[]).filter((p) => nextTargets[p]);
    const { error } = await supabase.from("admin_settings").upsert(
      [
        { key: "zernio_auto_push_enabled", value: String(nextEnabled) },
        { key: "zernio_auto_push_platforms", value: JSON.stringify(platforms) },
      ],
      { onConflict: "key" },
    );
    setSavingAuto(false);
    if (error) toast({ title: "Couldn't save automatic posting", description: error.message, variant: "destructive" });
  };

  const saveTemplate = async () => {
    setSavingTemplate(true);
    const { error } = await supabase
      .from("admin_settings")
      .upsert({ key: "zernio_whatsapp_template", value: waTemplate }, { onConflict: "key" });
    if (error) {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "✅ Template saved", description: "Will be used for future WhatsApp pushes." });
    }
    setSavingTemplate(false);
  };

  const previewVars = useMemo(() => {
    const sample: any = (products || [])[0] || {};
    const listing = sample.platform_listings?.[0];
    const price = Number(listing?.price || 1299);
    const original = Number(listing?.original_price || 2499);
    const discount = original > price && original > 0
      ? Math.round(((original - price) / original) * 100)
      : 30;
    return {
      title: sample.title || "Sony WH-1000XM5 Wireless Headphones",
      short_description: sample.short_description || "Industry-leading noise cancellation, 30-hour battery.",
      price: price.toFixed(2),
      original_price: original.toFixed(2),
      discount,
      url: listing?.affiliate_url || "https://snapdeals4u.com/p/example",
    };
  }, [products]);

  const renderPreview = (tpl: string) =>
    tpl.replace(/\{(\w+)\}/g, (_, k) => String((previewVars as any)[k] ?? `{${k}}`));

  const connected = useMemo(() => {
    const out: Record<PlatformId, boolean> = {
      pinterest: false, facebook: false, instagram: false, twitter: false, whatsapp: false, tiktok: false,
    };
    (Object.keys(settings) as PlatformId[]).forEach((p) => {
      out[p] = !!settings[p]?.account_id;
    });
    return out;
  }, [settings]);

  const activeMeta = PLATFORMS.find((p) => p.id === activePlatform)!;
  const activeForm = settings[activePlatform];

  const updateActive = (patch: Partial<{ account_id: string; target_id: string }>) => {
    setSettings((s) => ({ ...s, [activePlatform]: { ...s[activePlatform], ...patch } }));
  };

  const save = async () => {
    setSaving(true);
    const { data } = await supabase.functions.invoke("zernio-push", {
      body: {
        action: "save_settings",
        platform: activePlatform,
        account_id: activeForm.account_id,
        target_id: activeForm.target_id,
      },
    });
    if (data?.success) {
      toast({ title: "✅ Saved", description: `${activeMeta.name} settings stored.` });
      // Auto-enable in push selection on first save
      if (activeForm.account_id) {
        setPushTargets((t) => ({ ...t, [activePlatform]: true }));
      }
    } else {
      toast({
        title: "Error",
        description: data?.message || "Failed to save",
        variant: "destructive",
      });
    }
    setSaving(false);
  };

  const testConnection = async () => {
    setTesting(true);
    const { data } = await supabase.functions.invoke("zernio-push", {
      body: { action: "test_connection" },
    });
    if (data?.success) {
      const accounts = data?.data?.accounts || data?.data || [];
      toast({
        title: "✅ Zernio reachable",
        description: Array.isArray(accounts) && accounts.length
          ? `Found ${accounts.length} connected account(s). Check the network tab for IDs.`
          : "API key works.",
      });
    } else {
      toast({
        title: "Test failed",
        description: `Status ${data?.status || "?"}. Check API key & Zernio plan.`,
        variant: "destructive",
      });
    }
    setTesting(false);
  };

  const selectedPushPlatforms = (Object.keys(pushTargets) as PlatformId[]).filter(
    (p) => pushTargets[p] && connected[p],
  );

  const pushOne = async (id: string) => {
    if (selectedPushPlatforms.length === 0) {
      toast({
        title: "Pick at least one platform",
        description: "Select where to publish in the Push targets panel.",
        variant: "destructive",
      });
      return;
    }
    const product = (products || []).find((p: any) => p.id === id);
    if (!product) {
      toast({ title: "Product not found", variant: "destructive" });
      return;
    }
    await ensureNotifPermission();
    pushProductBackground({ product, platforms: selectedPushPlatforms, igStyle, igFormat });
    toast({
      title: "🚀 Push started in background",
      description: "You can navigate away — we'll notify you when it's done. See the History tab for live progress.",
    });
  };

  const pushAll = async () => {
    if (selectedPushPlatforms.length === 0) {
      toast({
        title: "Pick at least one platform",
        description: "Select where to publish in the Push targets panel.",
        variant: "destructive",
      });
      return;
    }
    setPushingAll(true);
    await ensureNotifPermission();

    // Decide which products to include (respect skip-already-pushed flag).
    let candidates = (products || []).slice(0, 50);
    if (skipPushed) {
      const ids = candidates.map((p: any) => p.id);
      const { data: already } = await supabase
        .from("product_pushes")
        .select("product_id, platform")
        .in("product_id", ids)
        .in("platform", selectedPushPlatforms);
      const pushedSet = new Set(
        (already || []).map((r: any) => `${r.product_id}:${r.platform}`),
      );
      candidates = candidates.filter((p: any) =>
        selectedPushPlatforms.some((pl) => !pushedSet.has(`${p.id}:${pl}`)),
      );
    }

    candidates.forEach((p: any) => {
      pushProductBackground({ product: p, platforms: selectedPushPlatforms, igStyle, igFormat });
    });

    toast({
      title: `🚀 Queued ${candidates.length} pushes`,
      description: "Running in background. Check the History tab for progress and notifications.",
    });
    setPushingAll(false);
  };

  const resetPushHistory = async () => {
    if (!confirm("Reset push history? Future mass-push will treat ALL products as not yet pushed.")) return;
    setResetting(true);
    try {
      const { data, error } = await supabase.functions.invoke("zernio-push", {
        body: { action: "reset_pushed" },
      });
      if (error || !data?.success) throw new Error(data?.error || error?.message || "Couldn't clear the history");
      toast({ title: "History cleared", description: "All products can be posted again." });
    } catch (e: any) {
      toast({ title: "Couldn't clear history", description: e.message, variant: "destructive" });
    } finally {
      setResetting(false);
    }
  };

  const anyConnected = Object.values(connected).some(Boolean);

  // Sub-tab navigation: Settings ↔ History
  const [subTab, setSubTab] = useState<"settings" | "history">("settings");
  const activeJobs = useSyncExternalStore(subscribeJobs, activeJobCount, activeJobCount);

  const subTabs = (
    <div className="flex gap-1 p-1 rounded-xl bg-secondary/60 border border-border w-fit">
      <button
        onClick={() => setSubTab("settings")}
        className={`px-3 py-1.5 rounded-lg text-sm font-semibold transition-colors ${
          subTab === "settings" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
        }`}
      >
        <Zap className="h-3.5 w-3.5 inline mr-1.5" /> Settings
      </button>
      <button
        onClick={() => setSubTab("history")}
        className={`px-3 py-1.5 rounded-lg text-sm font-semibold transition-colors inline-flex items-center gap-1.5 ${
          subTab === "history" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
        }`}
      >
        <History className="h-3.5 w-3.5" /> History
        {activeJobs > 0 && (
          <span className="ml-1 inline-flex items-center justify-center min-w-[1.25rem] h-5 px-1.5 rounded-full bg-primary text-primary-foreground text-[10px] font-bold">
            {activeJobs}
          </span>
        )}
      </button>
    </div>
  );

  if (subTab === "history") {
    return (
      <div className="space-y-4">
        {subTabs}
        <ZernioHistoryTab />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {subTabs}
      <StoreSocialKeysCard />

    <div className="bg-card rounded-2xl border border-border p-4 sm:p-6 space-y-6 min-w-0 max-w-full overflow-hidden">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-foreground flex items-center gap-2">
            <Zap className="h-6 w-6 text-primary" /> Social accounts
          </h2>
          <p className="text-sm text-muted-foreground mt-1">
            One API key for Pinterest, Facebook, X/Twitter, WhatsApp & TikTok. (Instagram is in the dedicated <strong>Instagram</strong> tab.)
          </p>
        </div>
        <button
          onClick={testConnection}
          disabled={testing || !hasApiKey}
          className="px-4 py-2 rounded-xl bg-secondary text-foreground text-sm font-semibold disabled:opacity-50 inline-flex items-center gap-2 border border-border"
        >
          {testing ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
          Test API key
        </button>
      </div>

      {!hasApiKey && (
        <div className="p-4 rounded-xl bg-destructive/10 border border-destructive/20 text-sm text-destructive">
          ZERNIO_API_KEY is not configured in backend secrets.
        </div>
      )}

      {loading ? (
        <div className="flex items-center gap-2 text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading…
        </div>
      ) : (
        <>
          {/* Sidebar list + detail */}
          <div className="grid grid-cols-1 md:grid-cols-[220px_1fr] gap-4">
            {/* Sidebar */}
            <aside className="bg-secondary/40 rounded-xl border border-border p-2 h-fit">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground px-2 py-1.5">
                Platforms
              </div>
              <ul className="space-y-1">
                {PLATFORMS.map((p) => {
                  const Icon = p.icon;
                  const isActive = activePlatform === p.id;
                  return (
                    <li key={p.id}>
                      <button
                        onClick={() => setActivePlatform(p.id)}
                        className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-sm transition-colors ${
                          isActive
                            ? "bg-primary/10 text-foreground border border-primary/30"
                            : "text-muted-foreground hover:bg-background/60 hover:text-foreground border border-transparent"
                        }`}
                      >
                        <Icon className={`h-4 w-4 ${p.accentClass}`} />
                        <span className="flex-1 text-left font-medium">{p.name}</span>
                        <StatusDot connected={connected[p.id]} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </aside>

            {/* Detail */}
            <section className="bg-secondary/40 rounded-xl border border-border p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-semibold text-foreground flex items-center gap-2">
                  <activeMeta.icon className={`h-5 w-5 ${activeMeta.accentClass}`} />
                  {activeMeta.name} connection
                </h3>
                {connected[activePlatform] ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-deal-green/10 text-deal-green text-xs font-medium">
                    <CheckCircle className="h-3 w-3" /> Connected
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-muted text-muted-foreground text-xs font-medium">
                    <AlertCircle className="h-3 w-3" /> Not configured
                  </span>
                )}
              </div>

              <p className="text-xs text-muted-foreground">
                In your{" "}
                <a
                  href={activeMeta.helpUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-primary hover:underline"
                >
                  Zernio dashboard
                </a>
                , connect {activeMeta.name}, then paste the Zernio Account ID (24-char hex like{" "}
                <code className="px-1 rounded bg-background text-[11px]">65f8a2…c9d0</code>) below.
                Use <strong>Test API key</strong> above to list all your account IDs.
              </p>

              {/* Account picker */}
              {(() => {
                const platformAccounts = allAccounts.filter(
                  (a) => a.platform === activePlatform,
                );
                return (
                  <div className="rounded-xl border border-border bg-background/50 p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-muted-foreground">
                        Pick from your Zernio accounts
                      </span>
                      <button
                        onClick={loadAccounts}
                        disabled={loadingAccounts || !hasApiKey}
                        className="px-2.5 py-1 rounded-lg bg-secondary text-foreground text-xs font-semibold disabled:opacity-50 inline-flex items-center gap-1.5 border border-border"
                      >
                        {loadingAccounts ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <RefreshCw className="h-3 w-3" />
                        )}
                        {allAccounts.length ? "Reload" : "Load accounts"}
                      </button>
                    </div>
                    {allAccounts.length > 0 && (
                      platformAccounts.length > 0 ? (
                        <select
                          value={activeForm.account_id}
                          onChange={(e) => updateActive({ account_id: e.target.value })}
                          className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 text-foreground"
                        >
                          <option value="">— Select {activeMeta.name} account —</option>
                          {platformAccounts.map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.name} ({a.id.slice(0, 8)}…)
                            </option>
                          ))}
                        </select>
                      ) : (
                        <p className="text-[11px] text-muted-foreground">
                          No {activeMeta.name} account connected in Zernio. Add it from your Zernio dashboard, then reload.
                        </p>
                      )
                    )}
                  </div>
                );
              })()}

              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1 block">
                  Zernio Account ID *
                </label>
                <input
                  value={activeForm.account_id}
                  onChange={(e) => updateActive({ account_id: e.target.value })}
                  placeholder="65f8a2b1c4d3e5f6a7b8c9d0"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-background border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 text-foreground font-mono"
                />
                <p className="text-[11px] text-muted-foreground mt-1">
                  Auto-filled when you pick an account above. You can also paste manually.
                </p>
              </div>

              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1 block">
                  {activeMeta.targetLabel}
                </label>
                <input
                  value={activeForm.target_id}
                  onChange={(e) => updateActive({ target_id: e.target.value })}
                  placeholder={activeMeta.targetPlaceholder}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-background border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 text-foreground"
                />
                {activeMeta.targetHelp && (
                  <p className="text-[11px] text-muted-foreground mt-1">{activeMeta.targetHelp}</p>
                )}
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  onClick={save}
                  disabled={!activeForm.account_id || saving}
                  className="px-4 py-2.5 rounded-xl bg-primary text-primary-foreground text-sm font-semibold disabled:opacity-50 inline-flex items-center gap-2"
                >
                  {saving ? (
                    <><Loader2 className="h-4 w-4 animate-spin" /> Saving…</>
                  ) : (
                    `Save ${activeMeta.name} settings`
                  )}
                </button>
              </div>
            </section>
          </div>

          {/* Push targets + product list */}
          {anyConnected && (
            <div className="space-y-4">
              <div className="bg-secondary/40 rounded-xl border border-border p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-semibold text-foreground flex items-center gap-2">
                      <Send className="h-4 w-4 text-primary" /> Push targets
                    </h3>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Choose which platforms each push (and auto-push) goes to.
                    </p>
                  </div>
                  <button
                    onClick={pushAll}
                    disabled={pushingAll || selectedPushPlatforms.length === 0}
                    className="px-4 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-semibold disabled:opacity-50 inline-flex items-center gap-2"
                  >
                    {pushingAll ? (
                      <><Loader2 className="h-4 w-4 animate-spin" /> Pushing…</>
                    ) : (
                      "Push latest 50"
                    )}
                  </button>
                </div>
                <div className="flex flex-wrap gap-2 mt-3">
                  {PLATFORMS.map((p) => {
                    const Icon = p.icon;
                    const isConnected = connected[p.id];
                    const checked = pushTargets[p.id] && isConnected;
                    return (
                      <label
                        key={p.id}
                        className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                          !isConnected
                            ? "opacity-40 cursor-not-allowed bg-background border-border"
                            : checked
                              ? "bg-primary/10 border-primary/30 text-foreground"
                              : "bg-background border-border text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        <input
                          type="checkbox"
                          disabled={!isConnected}
                          checked={checked}
                          onChange={(e) => {
                            const next = { ...pushTargets, [p.id]: e.target.checked };
                            setPushTargets(next);
                            saveAutoPush(autoPush, next);
                          }}
                          className="h-3.5 w-3.5 accent-primary"
                        />
                        <Icon className={`h-3.5 w-3.5 ${p.accentClass}`} />
                        {p.name}
                      </label>
                    );
                  })}
                </div>


                {/* Auto-push toggle */}
                <div className="mt-4 pt-4 border-t border-border flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-foreground flex items-center gap-2">
                      <Zap className="h-4 w-4 text-primary" />
                      Auto-push new deals
                      {savingAuto && <Loader2 className="h-3 w-3 animate-spin text-muted-foreground" />}
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      When ON, every newly added product is automatically pushed to the selected platforms above.
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <span className="text-xs font-medium text-muted-foreground">
                      {autoPush ? "Enabled" : "Disabled"}
                    </span>
                    <input
                      type="checkbox"
                      checked={autoPush}
                      onChange={(e) => {
                        setAutoPush(e.target.checked);
                        saveAutoPush(e.target.checked, pushTargets);
                      }}
                      className="h-5 w-5 accent-primary"
                    />
                  </label>
                </div>

                {/* Dedup toggle + Reset */}
                <div className="mt-3 pt-3 border-t border-border flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-foreground flex items-center gap-2">
                      <RefreshCw className="h-4 w-4 text-primary" />
                      Skip already-pushed
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Mass push only sends products that haven't been published to the selected platforms yet — no duplicates.
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      onClick={resetPushHistory}
                      disabled={resetting}
                      className="px-3 py-1.5 rounded-lg bg-secondary text-foreground text-xs font-semibold border border-border disabled:opacity-50 inline-flex items-center gap-1.5"
                    >
                      {resetting ? <Loader2 className="h-3 w-3 animate-spin" /> : <RefreshCw className="h-3 w-3" />}
                      Reset history
                    </button>
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <span className="text-xs font-medium text-muted-foreground">
                        {skipPushed ? "On" : "Off"}
                      </span>
                      <input
                        type="checkbox"
                        checked={skipPushed}
                        onChange={(e) => setSkipPushed(e.target.checked)}
                        className="h-5 w-5 accent-primary"
                      />
                    </label>
                  </div>
                </div>
              </div>

              {/* WhatsApp message template editor */}
              {connected.whatsapp && (
                <div className="bg-secondary/40 rounded-xl border border-border p-4 space-y-3">
                  <div className="flex items-center gap-2">
                    <MessageCircle className="h-4 w-4 text-deal-green" />
                    <h3 className="font-semibold text-foreground">WhatsApp message template</h3>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Broadcast to your WhatsApp Channel for every new deal. Placeholders:{" "}
                    {["{title}", "{short_description}", "{price}", "{original_price}", "{discount}", "{url}"].map((v) => (
                      <code key={v} className="mx-0.5 px-1.5 py-0.5 rounded bg-background text-[10px] text-foreground border border-border">
                        {v}
                      </code>
                    ))}
                    . Use <code className="px-1 rounded bg-background text-[10px]">*bold*</code> and{" "}
                    <code className="px-1 rounded bg-background text-[10px]">~strike~</code> for WhatsApp formatting.
                  </p>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-medium text-muted-foreground mb-1 block">
                        Template
                      </label>
                      <textarea
                        value={waTemplate}
                        onChange={(e) => setWaTemplate(e.target.value)}
                        rows={10}
                        className="w-full px-3 py-2 rounded-lg bg-background border border-border text-sm font-mono focus:outline-none focus:ring-2 focus:ring-primary/30 text-foreground resize-y"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-medium text-muted-foreground mb-1 block">
                        Live preview
                      </label>
                      <div className="rounded-lg bg-deal-green/15 dark:bg-deal-green/15 border border-deal-green/20 p-3 text-sm text-foreground whitespace-pre-wrap font-sans min-h-[180px]">
                        {renderPreview(waTemplate)}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={saveTemplate}
                      disabled={savingTemplate}
                      className="px-4 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-semibold disabled:opacity-50 inline-flex items-center gap-2"
                    >
                      {savingTemplate ? (
                        <><Loader2 className="h-4 w-4 animate-spin" /> Saving…</>
                      ) : (
                        "Save template"
                      )}
                    </button>
                    <button
                      onClick={() => setWaTemplate(DEFAULT_WA_TEMPLATE)}
                      className="px-4 py-2 rounded-xl bg-secondary text-foreground text-sm font-semibold border border-border"
                    >
                      Reset to default
                    </button>
                  </div>
                </div>
              )}

              {/* Instagram is intentionally managed in its own tab. */}
              {connected.instagram && (
                <div className="bg-secondary/40 rounded-xl border border-border p-4 flex items-start gap-3">
                  <Instagram className="h-5 w-5 text-primary shrink-0 mt-0.5" />
                  <div className="text-sm">
                    <div className="font-semibold text-foreground">Instagram is managed separately</div>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Reels, Stories, Carousels and per-product previews are now in the dedicated <strong>Instagram</strong> tab. From Zernio, Instagram pushes go out as a plain product image.
                    </p>
                  </div>
                </div>
              )}

              <div className="min-w-0">
                <h3 className="font-semibold text-foreground flex items-center gap-2 mb-3">
                  <Package className="h-4 w-4 text-primary" /> Latest products
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 max-h-[28rem] overflow-y-auto pr-1">
                  {(products || []).slice(0, 30).map((p: any) => (
                    <div
                      key={p.id}
                      className="flex flex-col rounded-xl bg-secondary/30 border border-border overflow-hidden min-w-0"
                    >
                      <div className="aspect-square w-full bg-background flex items-center justify-center overflow-hidden">
                        {p.image_url ? (
                          <img src={p.image_url} alt="" className="w-full h-full object-cover" />
                        ) : (
                          <Package className="h-6 w-6 text-muted-foreground" />
                        )}
                      </div>
                      <div className="p-2 flex flex-col gap-2 flex-1 min-w-0">
                        <p
                          className="text-xs text-foreground font-medium leading-snug line-clamp-2 min-w-0 break-words"
                          title={p.title}
                        >
                          {p.title}
                        </p>
                        <button
                          onClick={() => pushOne(p.id)}
                          disabled={pushingId === p.id || selectedPushPlatforms.length === 0}
                          className="mt-auto w-full px-2 py-1.5 rounded-lg bg-primary/10 text-primary text-xs font-semibold disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
                        >
                          {pushingId === p.id ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <Send className="h-3 w-3" />
                          )}
                          Push
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
    </div>
  );
};

export default ZernioTab;
