import { INSTAGRAM_REDIRECT_URI } from "@/lib/instagramRedirect";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Copy, Instagram, Loader2, Bot, Download, Unplug } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { CD_API_BASE } from "@/lib/cdApi";
import { functionErrorMessage } from "@/lib/functionError";

type Media = { id: string; caption?: string; media_type: string; media_url?: string; thumbnail_url?: string; permalink: string; timestamp: string };
type Draft = { affiliate_url: string; price: string; category_id: string };

const call = async (body: Record<string, unknown>) => {
  const { data, error } = await supabase.functions.invoke("meta-instagram", { body });
  if (error) throw new Error(await functionErrorMessage(error, "Instagram request failed"));
  if (data?.error) throw new Error(data.error);
  return data;
};

const copy = async (t: string) => {
  try { await navigator.clipboard.writeText(t); toast.success("Copied"); }
  catch { toast.error("Couldn't copy — select the text and copy it manually."); }
};

const AGENT_INSTRUCTIONS = `You help me add products to my Curator District shop.
When I share or ask for products, call importProduct with the product link.
Use listCategories first and pass the best matching category_id.
If the API answers 409 "out of stock", tell me and skip that product.
Never invent links — only use real product page URLs.`;

export const startInstagramSignIn = async () => {
  const state = crypto.randomUUID();
  sessionStorage.setItem("ig_oauth_state", state);
  sessionStorage.setItem("ig_oauth_return", window.location.pathname + window.location.search);
  const d = await call({ action: "oauth_url", state, redirect_uri: INSTAGRAM_REDIRECT_URI });
  window.location.href = d.url;
};

const MetaAppSetup = ({ onSaved }: { onSaved?: (ready: boolean) => void }) => {
  const [cfg, setCfg] = useState<{ app_id: string; has_secret: boolean } | null>(null);
  const [appId, setAppId] = useState("");
  const [secret, setSecret] = useState("");
  const [saving, setSaving] = useState(false);
  const redirect = INSTAGRAM_REDIRECT_URI;
  useEffect(() => { call({ action: "get_config" }).then((c) => { setCfg(c); setAppId(c.app_id || ""); }).catch(() => setCfg({ app_id: "", has_secret: false })); }, []);
  const save = async () => {
    setSaving(true);
    try { await call({ action: "save_config", app_id: appId, app_secret: secret }); setSecret(""); const hasSecret = cfg?.has_secret || !!secret; setCfg({ app_id: appId, has_secret: hasSecret }); onSaved?.(!!appId && hasSecret); toast.success("Meta app saved"); }
    catch (e: any) { toast.error(e.message); }
    setSaving(false);
  };
  return (
    <section className="bg-card rounded-2xl border border-border p-4 space-y-3">
      <p className="font-semibold text-sm">Meta app setup (Connect Instagram for shops)</p>
      <ol className="text-xs text-muted-foreground list-decimal pl-4 space-y-1">
        <li>Go to developers.facebook.com → My Apps → your Curator District app.</li>
        <li>Add the product <strong>Instagram</strong> → "API setup with Instagram login".</li>
        <li>Under "Set up Instagram business login", add this as a valid redirect URL (add one per domain you use, e.g. www.curatordistrict.com):</li>
      </ol>
      <div className="relative">
        <pre className="text-[11px] font-mono bg-secondary rounded-xl p-3 pr-10 overflow-x-auto">{redirect}</pre>
        <button onClick={() => copy(redirect)} className="absolute top-2 right-2 p-1.5 rounded-lg bg-card border border-border"><Copy className="h-3.5 w-3.5" /></button>
      </div>
      <ol start={4} className="text-xs text-muted-foreground list-decimal pl-4 space-y-1">
        <li>Copy the <strong>Instagram app ID</strong> and <strong>Instagram app secret</strong> from that same page (not the Facebook app ID) and paste them below.</li>
        <li>Permission needed: <code>instagram_business_basic</code>. Until Meta approves it in App Review, only accounts added as Instagram testers can connect.</li>
        <li>Shops then open their dashboard → <strong>Instagram</strong> → Connect Instagram.</li>
      </ol>
      <div className="grid gap-2 sm:grid-cols-2">
        <input value={appId} onChange={(e) => setAppId(e.target.value)} placeholder="Instagram app ID" className="rounded-xl border border-border bg-background px-3 py-2 text-sm" />
        <input type="password" value={secret} onChange={(e) => setSecret(e.target.value)} placeholder={cfg?.has_secret ? "App secret saved — enter to replace" : "Instagram app secret"} className="rounded-xl border border-border bg-background px-3 py-2 text-sm" />
      </div>
      <button disabled={saving || !appId} onClick={save} className="rounded-xl bg-primary text-primary-foreground px-4 py-2 text-sm disabled:opacity-50">{saving ? "Saving…" : "Save Meta app"}</button>
      {cfg && <p className="text-xs text-muted-foreground">Status: {cfg.app_id && cfg.has_secret ? "Ready — shops can connect" : "Not set up yet"}</p>}
    </section>
  );
};

const MetaIntegrationTab = ({ shopMode = false }: { shopMode?: boolean }) => {
  const [status, setStatus] = useState<any>(null);
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [media, setMedia] = useState<Media[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [cats, setCats] = useState<{ id: string; name: string }[]>([]);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [importing, setImporting] = useState<string | null>(null);

  const loadMedia = async (after?: string) => {
    setBusy(true);
    try {
      const d = await call({ action: "list_media", after });
      setMedia((m) => (after ? [...m, ...d.media] : d.media));
      setNext(d.next);
    } catch (e: any) { toast.error(e.message); }
    setBusy(false);
  };

  useEffect(() => {
    call({ action: "status" }).then((s) => { setStatus(s); if (s.connected) loadMedia(); }).catch((e) => setStatus({ connected: false, error: e.message }));
    supabase.from("categories").select("id, name").order("name").then(({ data }) => setCats(data || []));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const connect = async () => {
    setBusy(true);
    try {
      const s = await call({ action: "save_token", token });
      setStatus(s); setToken("");
      toast.success(`Connected @${s.username}`);
      await loadMedia();
    } catch (e: any) { toast.error(e.message); }
    setBusy(false);
  };

  const disconnect = async () => {
    setBusy(true);
    try {
      await call({ action: "disconnect" });
      setStatus({ connected: false }); setMedia([]);
      toast.success("Instagram disconnected");
    } catch (e: any) { toast.error(e.message || "Couldn't disconnect"); }
    setBusy(false);
  };

  const importPost = async (m: Media) => {
    const d = drafts[m.id] || { affiliate_url: "", price: "", category_id: "" };
    setImporting(m.id);
    try {
      const r = await call({ action: "import_media", media_id: m.id, affiliate_url: d.affiliate_url || undefined, price: d.price || undefined, category_id: d.category_id || undefined });
      toast.success(r.hidden ? "Imported as hidden — add a shop link in Products to publish" : "Imported and live");
    } catch (e: any) { toast.error(e.message); }
    setImporting(null);
  };

  const setDraft = (id: string, patch: Partial<Draft>) =>
    setDrafts((s) => ({ ...s, [id]: { affiliate_url: "", price: "", category_id: "", ...s[id], ...patch } }));

  const schemaUrl = `${CD_API_BASE}/openapi.json`;
  const curl = `curl -X POST "${CD_API_BASE}/import" \\
  -H "x-api-key: YOUR_KEY" -H "Content-Type: application/json" \\
  -d '{"url":"https://www.amazon.com/dp/B0XXXXXXX","category_id":"CATEGORY_ID"}'`;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-foreground">{shopMode ? "Instagram" : "Meta & AI agents"}</h2>
        <p className="text-sm text-muted-foreground">{shopMode ? "Connect your Instagram and import your own posts as products." : "Bring Instagram posts into Curator District, and let AI assistants add products for you."}</p>
      </div>
      {!shopMode && <MetaAppSetup onSaved={(ready) => setStatus((st: any) => (st ? { ...st, signin_ready: ready } : st))} />}

      {/* Instagram */}
      <section className="bg-card rounded-2xl border border-border p-4 space-y-4">
        <div className="flex items-center gap-2"><Instagram className="h-4 w-4" /><p className="font-semibold text-sm">Instagram posts & Reels</p></div>
        {status === null ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : status.connected ? (
          <div className="flex items-center justify-between text-sm">
            <span>Connected as <strong>@{status.username}</strong> · {status.media_count ?? "–"} posts</span>
            <button onClick={disconnect} className="inline-flex items-center gap-1 text-xs text-destructive"><Unplug className="h-3.5 w-3.5" />Disconnect</button>
          </div>
        ) : (
          <div className="space-y-2">
            <button disabled={status.signin_ready === false} onClick={() => startInstagramSignIn().catch((e) => toast.error(e.message))} className="inline-flex items-center gap-2 rounded-xl bg-primary text-primary-foreground px-4 py-2 text-sm disabled:opacity-50"><Instagram className="h-4 w-4" />Connect Instagram</button>
            {status.signin_ready === false && (
              <p className="text-xs text-destructive">
                {shopMode
                  ? "Instagram sign-in isn't available yet. The Curator District team is setting it up."
                  : "Save the Instagram app ID and app secret in Meta app setup above to turn this on."}
              </p>
            )}
            <p className="text-xs text-muted-foreground">Needs an Instagram Business or Creator account.</p>
            {!shopMode && <><p className="text-xs text-muted-foreground pt-2">Or paste a token manually:</p><ol className="text-xs text-muted-foreground list-decimal pl-4 space-y-1">
              <li>Make your Instagram a Business or Creator account.</li>
              <li>In Meta for Developers, create an app and add "Instagram API with Instagram Login".</li>
              <li>Grant <code>instagram_business_basic</code>, add your account, and generate an access token.</li>
              <li>Paste the token below.</li>
            </ol>
            {status.error && <p className="text-xs text-destructive">{status.error}</p>}
            <div className="flex gap-2">
              <input type="password" value={token} onChange={(e) => setToken(e.target.value)} placeholder="Instagram access token" className="flex-1 rounded-xl border border-border bg-background px-3 py-2 text-sm" />
              <button disabled={busy || !token} onClick={connect} className="rounded-xl bg-primary text-primary-foreground px-4 text-sm disabled:opacity-50">{busy ? "…" : "Connect"}</button>
            </div></>}
          </div>
        )}

        {status?.connected && (
          <>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
              {media.map((m) => {
                const d = drafts[m.id];
                return (
                  <div key={m.id} className="rounded-xl border border-border overflow-hidden flex flex-col">
                    <a href={m.permalink} target="_blank" rel="noreferrer" className="relative block aspect-square bg-secondary">
                      <img src={m.media_type === "VIDEO" ? m.thumbnail_url : m.media_url} alt="" className="w-full h-full object-cover" loading="lazy" />
                      <span className="absolute top-1 left-1 text-[10px] rounded bg-background/80 px-1.5">{m.media_type === "VIDEO" ? "Reel" : m.media_type === "CAROUSEL_ALBUM" ? "Carousel" : "Photo"}</span>
                    </a>
                    <div className="p-2 space-y-1.5 text-xs flex-1 flex flex-col">
                      <p className="line-clamp-2 text-muted-foreground">{m.caption || "No caption"}</p>
                      <input value={d?.affiliate_url || ""} onChange={(e) => setDraft(m.id, { affiliate_url: e.target.value })} placeholder="Shop link (optional)" className="w-full rounded-lg border border-border bg-background px-2 py-1" />
                      <div className="flex gap-1">
                        <input value={d?.price || ""} onChange={(e) => setDraft(m.id, { price: e.target.value })} placeholder="Price" inputMode="decimal" className="w-16 rounded-lg border border-border bg-background px-2 py-1" />
                        <select value={d?.category_id || ""} onChange={(e) => setDraft(m.id, { category_id: e.target.value })} className="flex-1 min-w-0 rounded-lg border border-border bg-background px-1 py-1">
                          <option value="">Category</option>
                          {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                        </select>
                      </div>
                      <button onClick={() => importPost(m)} disabled={importing === m.id} className="mt-auto inline-flex items-center justify-center gap-1 rounded-lg bg-primary text-primary-foreground py-1.5 disabled:opacity-50">
                        {importing === m.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <Download className="h-3 w-3" />}Import to CD
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
            {next && <button onClick={() => loadMedia(next)} disabled={busy} className="text-sm underline">{busy ? "Loading…" : "Load more"}</button>}
          </>
        )}
      </section>

      {/* AI agents */}
      {!shopMode && <section className="bg-card rounded-2xl border border-border p-4 space-y-3">
        <div className="flex items-center gap-2"><Bot className="h-4 w-4" /><p className="font-semibold text-sm">Meta AI, ChatGPT & other agents</p></div>
        <p className="text-xs text-muted-foreground">Agents send a product link; Curator District fetches the details, checks it has a live price (in stock), and adds it — no admin password needed. Create an API key on the API & Webhooks page.</p>
        <ol className="text-xs text-muted-foreground list-decimal pl-4 space-y-1">
          <li>For a Custom GPT: Actions → Import from URL → paste the schema link, then set Authentication to API key, header <code>x-api-key</code>.</li>
          <li>For n8n / Make (or a Meta AI flow through them): HTTP request to the import link below.</li>
          <li>Paste the instructions into the agent.</li>
        </ol>
        {[["Schema link", schemaUrl], ["Agent instructions", AGENT_INSTRUCTIONS], ["Example request", curl]].map(([label, val]) => (
          <div key={label} className="relative">
            <p className="text-[11px] font-medium mb-1">{label}</p>
            <pre className="text-[11px] font-mono bg-secondary rounded-xl p-3 pr-10 overflow-x-auto whitespace-pre-wrap">{val}</pre>
            <button onClick={() => copy(val)} className="absolute top-6 right-2 p-1.5 rounded-lg bg-card border border-border"><Copy className="h-3.5 w-3.5" /></button>
          </div>
        ))}
      </section>}
    </div>
  );
};

export default MetaIntegrationTab;
