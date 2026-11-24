/** Prodigi / Pictorem — fine-art print partners using the platform account. */
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { loadSecretStatus, saveSecret } from "@/lib/secretSettings";
import { useToast } from "@/hooks/use-toast";
import { AlertCircle, CheckCircle, ExternalLink, Loader2, Frame, Send } from "lucide-react";

type P = "prodigi" | "pictorem";
const INFO: Record<P, { name: string; blurb: string; link: string; code: string; ship: string[]; guide: string[] }> = {
  prodigi: { name: "Prodigi", blurb: "Giclée prints, framed art, canvas and more from global labs", link: "https://dashboard.prodigi.com/settings/integrations",
    code: "Prodigi SKU (e.g. GLOBAL-CAN-10x10)", ship: ["Budget", "Standard", "Express", "Overnight"],
    guide: ["Sign in to the Prodigi dashboard → Settings → Integrations and copy the API key (sandbox keys never charge).", "Choose Sandbox for testing, Live for real orders, then Save and press Test.", "On each product set Print partner to Prodigi and enter its Prodigi SKU as the product code.", "Add a payment card in Prodigi so live orders can be produced."] },
  pictorem: { name: "Pictorem", blurb: "Canvas, metal, acrylic and framed fine-art prints from North America", link: "https://www.pictorem.com/profile/api",
    code: "Pictorem pre-order code (e.g. 1|canvas|stretched|horizontal|16|12|…)", ship: ["Standard", "Express"],
    guide: ["Upgrade to a Pictorem Pro/Premium account and request ArtFlow API access.", "Copy the API key from your Pictorem profile, Save and press Test.", "On each product set Print partner to Pictorem and enter its pre-order code as the product code.", "Keep a payment method on file in Pictorem so orders are produced."] },
};

const FineArtPrintSection = ({ provider }: { provider: P }) => {
  const i = INFO[provider];
  const { toast } = useToast();
  const [key, setKey] = useState(""); const [has, setHas] = useState(false);
  const [env, setEnv] = useState("sandbox"); const [ship, setShip] = useState("Standard");
  const [orderNo, setOrderNo] = useState(""); const [q, setQ] = useState(""); const [hits, setHits] = useState<any[]>([]); const [codes, setCodes] = useState<Record<string, string>>({}); const [busy, setBusy] = useState("");

  useEffect(() => { (async () => {
    const { data, error } = await supabase.from("admin_settings").select("key,value").in("key", [`${provider}_environment`, `${provider}_shipping_method`]);
    if (error) toast({ title: "Could not load settings", description: error.message, variant: "destructive" });
    const g = (k: string) => data?.find((r: any) => r.key === k)?.value;
    setEnv(g(`${provider}_environment`) || "sandbox"); setShip(g(`${provider}_shipping_method`) || "Standard");
    const st = (await loadSecretStatus([`${provider}_api_key`]))[`${provider}_api_key`];
    if (st?.isSet) { setHas(true); setKey(st.hint || "••••"); }
  })(); }, [provider]);

  const run = async (label: string, fn: () => Promise<void>) => {
    setBusy(label);
    try { await fn(); } catch (e: any) { toast({ title: `${label} failed`, description: e?.message, variant: "destructive" }); }
    setBusy("");
  };
  const invoke = async (body: any) => {
    const { data, error } = await supabase.functions.invoke("fine-art-fulfill", { body: { provider, ...body } });
    if ((data as any)?.error) throw new Error((data as any).error);
    if (error) throw error;
    return data as any;
  };
  const save = () => run("Save", async () => {
    const { error } = await supabase.from("admin_settings").upsert([{ key: `${provider}_environment`, value: env }, { key: `${provider}_shipping_method`, value: ship }], { onConflict: "key" });
    if (error) throw error;
    if (key && !key.startsWith("••")) { await saveSecret(`${provider}_api_key`, key); setHas(true); setKey("••••••••" + key.trim().slice(-4)); }
    toast({ title: `${i.name} settings saved` });
  });
  const test = () => run("Test", async () => { await invoke({ action: "test" }); toast({ title: `${i.name} connected` }); });
  const send = () => run("Send order", async () => {
    const { data: o, error } = await supabase.from("orders").select("id").eq("order_number", orderNo.trim()).maybeSingle();
    if (error) throw error; if (!o) throw new Error("No order with that number");
    const r = await invoke({ action: "submit_order", order_id: o.id });
    toast({ title: `Sent to ${i.name}`, description: `Partner order ${r.external_id}` }); setOrderNo("");
  });
  const find = () => run("Search", async () => {
    const { data, error } = await supabase.from("products").select("id,title,pod_provider,pod_external_variant_id").eq("store_type", "own").ilike("title", `%${q.trim()}%`).order("created_at", { ascending: false }).limit(8);
    if (error) throw error; setHits(data ?? []);
    setCodes(Object.fromEntries((data ?? []).map((p: any) => [p.id, p.pod_provider === provider ? p.pod_external_variant_id || "" : ""])));
  });
  const link = (id: string) => run("Link", async () => {
    const code = (codes[id] || "").trim(); if (!code) throw new Error("Enter the product code");
    const { error } = await supabase.from("products").update({ pod_provider: provider, pod_external_variant_id: code }).eq("id", id);
    if (error) throw error; toast({ title: `Product linked to ${i.name}` });
    setHits((h) => h.map((p) => p.id === id ? { ...p, pod_provider: provider } : p));
  });
  const inp = "w-full px-3 py-2 rounded-lg bg-background border border-border text-sm text-foreground";

  return (
    <div className="bg-card border border-border rounded-2xl p-5 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-primary/10 flex items-center justify-center"><Frame className="h-5 w-5 text-primary" /></div>
          <div><div className="font-semibold text-foreground">{i.name} — fine-art prints</div><div className="text-xs text-muted-foreground">{i.blurb}</div></div>
        </div>
        <span className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full ${has ? "bg-primary/15 text-primary" : "bg-secondary text-muted-foreground"}`}>
          {has ? <CheckCircle className="h-3 w-3" /> : <AlertCircle className="h-3 w-3" />}{has ? "Key saved" : "Not connected"}
        </span>
      </div>
      <div className="space-y-2">
        <label className="text-xs font-medium text-muted-foreground">API key</label>
        <input type="password" value={key} onChange={(e) => setKey(e.target.value)} onFocus={() => key.startsWith("••") && setKey("")} placeholder={`${i.name} API key`} className={`${inp} font-mono`} />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {provider === "prodigi" && (
            <div className="space-y-1"><label className="text-xs font-medium text-muted-foreground">Environment</label>
              <select value={env} onChange={(e) => setEnv(e.target.value)} className={inp}><option value="sandbox">Sandbox — test, no charges</option><option value="live">Live — real orders</option></select></div>)}
          <div className="space-y-1"><label className="text-xs font-medium text-muted-foreground">Shipping speed</label>
            <select value={ship} onChange={(e) => setShip(e.target.value)} className={inp}>{i.ship.map((s) => <option key={s}>{s}</option>)}</select></div>
        </div>
        <div className="flex items-center justify-between pt-1 flex-wrap gap-2">
          <a href={i.link} target="_blank" rel="noopener noreferrer" className="text-xs text-primary hover:underline inline-flex items-center gap-1">Get your key <ExternalLink className="h-3 w-3" /></a>
          <div className="flex gap-2">
            <button onClick={test} disabled={!!busy || !has} className="px-3 py-1.5 rounded-lg border border-border text-xs font-semibold text-foreground disabled:opacity-50 inline-flex items-center gap-1.5">{busy === "Test" && <Loader2 className="h-3 w-3 animate-spin" />} Test</button>
            <button onClick={save} disabled={!!busy} className="px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-semibold disabled:opacity-50 inline-flex items-center gap-1.5">{busy === "Save" && <Loader2 className="h-3 w-3 animate-spin" />} Save</button>
          </div>
        </div>
      </div>
      <div className="space-y-2">
        <label className="text-xs font-medium text-muted-foreground">Link your shop products to {i.name}</label>
        <div className="flex gap-2">
          <input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Enter" && find()} placeholder="Search own-shop products" className={inp} />
          <button onClick={find} disabled={!!busy} className="px-3 py-1.5 rounded-lg border border-border text-xs font-semibold text-foreground shrink-0">Search</button>
        </div>
        {hits.map((p) => (
          <div key={p.id} className="flex flex-col sm:flex-row gap-2 sm:items-center border border-border rounded-lg p-2">
            <div className="text-xs text-foreground flex-1 min-w-0 truncate">{p.title}{p.pod_provider === provider && <span className="ml-2 text-primary">· linked</span>}</div>
            <input value={codes[p.id] || ""} onChange={(e) => setCodes((c) => ({ ...c, [p.id]: e.target.value }))} placeholder="Product code" className={`${inp} sm:w-64 font-mono text-xs`} />
            <button onClick={() => link(p.id)} disabled={!!busy} className="px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-semibold shrink-0">Link</button>
          </div>
        ))}
      </div>
      <div className="space-y-1">
        <label className="text-xs font-medium text-muted-foreground">Send a paid order to {i.name}</label>
        <div className="flex gap-2">
          <input value={orderNo} onChange={(e) => setOrderNo(e.target.value)} placeholder="Order number" className={inp} />
          <button onClick={send} disabled={!!busy || !orderNo.trim() || !has} className="px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-semibold disabled:opacity-50 inline-flex items-center gap-1.5 shrink-0">{busy === "Send order" ? <Loader2 className="h-3 w-3 animate-spin" /> : <Send className="h-3 w-3" />} Send</button>
        </div>
        <p className="text-[11px] text-muted-foreground">Product code format: {i.code}. Each order can be sent once.</p>
      </div>
      <div className="bg-secondary/50 rounded-xl p-4 text-xs text-muted-foreground leading-relaxed space-y-1.5">
        <div className="font-semibold text-foreground text-sm">Setup guide</div>
        {i.guide.map((g, n) => <div key={n}>{n + 1}. {g}</div>)}
      </div>
    </div>
  );
};
export default FineArtPrintSection;
