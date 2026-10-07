import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import {
  Loader2, RefreshCw, Check, Image as ImageIcon, Facebook, Instagram, Twitter,
  MessageCircle, Film, Link2,
} from "lucide-react";

type PlatformId = "instagram" | "facebook" | "pinterest" | "twitter" | "whatsapp" | "tiktok";

const PLATFORMS: { id: PlatformId; name: string; icon: any; accent: string; targetLabel?: string; targetHelp?: string }[] = [
  { id: "instagram", name: "Instagram", icon: Instagram, accent: "text-pink-500" },
  { id: "facebook", name: "Facebook Page", icon: Facebook, accent: "text-blue-600" },
  { id: "pinterest", name: "Pinterest", icon: ImageIcon, accent: "text-red-500", targetLabel: "Board ID", targetHelp: "Required so pins land on the right board." },
  { id: "twitter", name: "X / Twitter", icon: Twitter, accent: "text-foreground" },
  { id: "tiktok", name: "TikTok", icon: Film, accent: "text-foreground" },
  { id: "whatsapp", name: "WhatsApp Channel", icon: MessageCircle, accent: "text-green-600", targetLabel: "Channel ID", targetHelp: "New deals broadcast to this channel." },
];

type SettingsMap = Record<PlatformId, { account_id: string; target_id: string }>;

const empty = (): SettingsMap => ({
  instagram: { account_id: "", target_id: "" },
  facebook: { account_id: "", target_id: "" },
  pinterest: { account_id: "", target_id: "" },
  twitter: { account_id: "", target_id: "" },
  whatsapp: { account_id: "", target_id: "" },
  tiktok: { account_id: "", target_id: "" },
});

/**
 * Curator-facing social account connection page.
 * Uses the publishing connection the main admin configured for this store —
 * the provider and its API key are never exposed here.
 */
const SocialAccountsTab = () => {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [enabled, setEnabled] = useState(true);
  const [settings, setSettings] = useState<SettingsMap>(empty());
  const [accounts, setAccounts] = useState<{ id: string; platform: string; name: string; avatar?: string | null }[]>([]);
  const [loadingAccounts, setLoadingAccounts] = useState(false);
  const [savingId, setSavingId] = useState<PlatformId | null>(null);

  useEffect(() => {
    (async () => {
      setLoading(true);
      const { data } = await supabase.functions.invoke("zernio-push", { body: { action: "get_settings" } });
      if (data?.settings) setSettings({ ...empty(), ...data.settings });
      setEnabled(data?.success !== false);
      setLoading(false);
      if (data?.success !== false) loadAccounts();
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadAccounts = async () => {
    setLoadingAccounts(true);
    const { data } = await supabase.functions.invoke("zernio-push", { body: { action: "list_accounts" } });
    if (data?.success && Array.isArray(data.accounts)) {
      setAccounts(data.accounts);
    } else if (data?.success === false) {
      setEnabled(false);
    }
    setLoadingAccounts(false);
  };

  const [connectingId, setConnectingId] = useState<PlatformId | null>(null);

  const connect = async (p: PlatformId) => {
    setConnectingId(p);
    // Open the tab first so the browser doesn't treat it as a popup.
    const win = window.open("", "_blank");
    const { data } = await supabase.functions.invoke("zernio-push", {
      body: { action: "connect_platform", platform: p, redirect_url: window.location.href },
    });
    setConnectingId(null);
    if (data?.success && data?.auth_url) {
      if (win) win.location.href = data.auth_url;
      else window.location.href = data.auth_url;
      toast({ title: "Finish in the new tab", description: "Approve access, then come back and tap Refresh accounts." });
      return;
    }
    win?.close();
    toast({
      title: "Couldn't start authorisation",
      description: data?.message || "This platform may not be available for your store yet.",
      variant: "destructive",
    });
  };

  const save = async (p: PlatformId) => {
    setSavingId(p);
    const { data } = await supabase.functions.invoke("zernio-push", {
      body: { action: "save_settings", platform: p, ...settings[p] },
    });
    setSavingId(null);
    toast({
      title: data?.success ? "✅ Account connected" : "Couldn't save",
      description: data?.success ? undefined : data?.message || "Try again",
      variant: data?.success ? undefined : "destructive",
    });
  };

  if (loading) {
    return <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</div>;
  }

  if (!enabled) {
    return (
      <div className="bg-card border border-border rounded-2xl p-8 text-center">
        <Link2 className="h-6 w-6 text-muted-foreground mx-auto mb-3" />
        <p className="text-base font-semibold text-foreground mb-1">Social publishing isn't enabled yet</p>
        <p className="text-sm text-muted-foreground">
          Your store hasn't been set up for social posting. Please contact the Curator District team to activate it.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h2 className="text-xl font-bold text-foreground">Social Accounts</h2>
          <p className="text-sm text-muted-foreground mt-0.5">
            Connect the accounts you want your products published to. Authorise each account, then pick it below and save.
          </p>
        </div>
        <button
          onClick={loadAccounts}
          disabled={loadingAccounts}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-border text-sm font-medium disabled:opacity-50"
        >
          {loadingAccounts ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />} Refresh accounts
        </button>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {PLATFORMS.map((p) => {
          const Icon = p.icon;
          const options = accounts.filter((a) => a.platform === p.id);
          const connected = !!settings[p.id].account_id;
          return (
            <div key={p.id} className="bg-card border border-border rounded-2xl p-4 space-y-3">
              <div className="flex items-center gap-2.5">
                <Icon className={`h-4.5 w-4.5 ${p.accent}`} />
                <span className="text-sm font-semibold text-foreground">{p.name}</span>
                <span className={`ml-auto inline-block h-2 w-2 rounded-full ${connected ? "bg-green-500" : "bg-muted-foreground/40"}`} />
              </div>

              {p.id !== "whatsapp" && (
                <button
                  onClick={() => connect(p.id)}
                  disabled={connectingId === p.id}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-primary/40 bg-primary/5 text-primary text-sm font-semibold disabled:opacity-50"
                >
                  {connectingId === p.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Link2 className="h-4 w-4" />}
                  {options.length ? `Authorise another ${p.name}` : `Authorise ${p.name}`}
                </button>
              )}

              <div>
                <label className="block text-[11px] uppercase tracking-[0.15em] text-muted-foreground mb-1.5">Account</label>
                {options.length ? (
                  <select
                    value={settings[p.id].account_id}
                    onChange={(e) => setSettings((s) => ({ ...s, [p.id]: { ...s[p.id], account_id: e.target.value } }))}
                    className="w-full px-3 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground"
                  >
                    <option value="">Not connected</option>
                    {options.map((a) => (
                      <option key={a.id} value={a.id}>{a.name}</option>
                    ))}
                  </select>
                ) : (
                  <input
                    value={settings[p.id].account_id}
                    onChange={(e) => setSettings((s) => ({ ...s, [p.id]: { ...s[p.id], account_id: e.target.value } }))}
                    placeholder="Authorise this account, then refresh"
                    className="w-full px-3 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground"
                  />
                )}
              </div>

              {p.targetLabel && (
                <div>
                  <label className="block text-[11px] uppercase tracking-[0.15em] text-muted-foreground mb-1.5">{p.targetLabel}</label>
                  <input
                    value={settings[p.id].target_id}
                    onChange={(e) => setSettings((s) => ({ ...s, [p.id]: { ...s[p.id], target_id: e.target.value } }))}
                    className="w-full px-3 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground"
                  />
                  {p.targetHelp && <p className="text-[11px] text-muted-foreground mt-1">{p.targetHelp}</p>}
                </div>
              )}

              <button
                onClick={() => save(p.id)}
                disabled={savingId === p.id}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-semibold disabled:opacity-50"
              >
                {savingId === p.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Save
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default SocialAccountsTab;
