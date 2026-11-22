import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Copy, KeyRound, Loader2, Plus, Plug, Trash2 } from "lucide-react";
import { CD_API_BASE, createApiKey, deleteApiKey, loadApiKeys, setApiKeyEnabled, type CdApiKey } from "@/lib/cdApi";

const ENDPOINTS: { method: string; path: string; desc: string }[] = [
  { method: "GET", path: "/products?limit=25&search=lamp", desc: "List products (newest first) with prices and affiliate links." },
  { method: "GET", path: "/products/{id}", desc: "Full detail for one product." },
  { method: "POST", path: "/import", desc: "Import from a product link (AI agents). Body: url, category_id. Rejects out-of-stock items." },
  { method: "POST", path: "/products", desc: "Create a product. Body: title, short_description, image_url, price, affiliate_url, category_id, brand_id, tags." },
  { method: "PATCH", path: "/products/{id}", desc: "Update title, description, images, category, brand, tags, hidden/featured." },
  { method: "DELETE", path: "/products/{id}", desc: "Remove a product." },
  { method: "GET", path: "/categories", desc: "All categories with their IDs." },
  { method: "GET", path: "/brands", desc: "All active brands with their IDs." },
  { method: "GET", path: "/orders?limit=25&status=pending", desc: "Recent orders with line items." },
  { method: "GET", path: "/subscribers", desc: "Email subscriber list." },
  { method: "POST", path: "/subscribers", desc: "Add an email subscriber. Body: email." },
  { method: "GET", path: "/analytics?days=7", desc: "Clicks, page views and product totals for the period." },
];

const methodTone: Record<string, string> = {
  GET: "bg-deal-green/15 text-deal-green",
  POST: "bg-primary/15 text-primary",
  PATCH: "bg-primary/15 text-primary",
  DELETE: "bg-destructive/15 text-destructive",
};

const copy = async (text: string, label = "Copied") => {
  try { await navigator.clipboard.writeText(text); toast.success(label); }
  catch { toast.error("Couldn't copy — select the text and copy it manually."); }
};

const ApiWebhooksTab = () => {
  const [keys, setKeys] = useState<CdApiKey[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [newName, setNewName] = useState("");
  const [justCreated, setJustCreated] = useState<string | null>(null);

  const reload = () =>
    loadApiKeys()
      .then(setKeys)
      .catch((e) => toast.error(`Couldn't load API keys: ${e.message}`))
      .finally(() => setLoading(false));

  useEffect(() => { reload(); }, []);

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setSaving(true);
    try { await fn(); toast.success(ok); await reload(); }
    catch (e: any) { toast.error(e?.message || "Could not save"); }
    finally { setSaving(false); }
  };

  const addKey = () =>
    run(async () => {
      const full = await createApiKey(newName.trim() || `Key ${keys.length + 1}`);
      setJustCreated(full);
      setNewName("");
    }, "Key created — copy it now");

  const sample = justCreated || "YOUR_API_KEY";

  const curlExample = `curl -X POST "${CD_API_BASE}/products" \\
  -H "x-api-key: ${sample}" \\
  -H "Content-Type: application/json" \\
  -d '{"title":"Ceramic Table Lamp","price":2499,"affiliate_url":"https://amzn.to/xxxx","image_url":"https://..."}'`;

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground py-12">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading…
      </div>
    );
  }

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h2 className="text-xl md:text-2xl font-bold text-foreground flex items-center gap-2">
          <Plug className="h-5 w-5 text-primary" /> API & Webhooks
        </h2>
        <p className="text-xs text-muted-foreground mt-1 max-w-xl">
          Connect Curator District to n8n, Make or any automation tool. Use an API key below with n8n's{" "}
          <strong>HTTP Request</strong> node to read and write products, orders and subscribers. Outgoing webhooks
          (Curator District → n8n) are set up on the n8n Automation page.
        </p>
      </div>

      {/* Base URL */}
      <div className="bg-card rounded-2xl border border-border p-4 space-y-2">
        <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Base URL</p>
        <div className="flex items-center gap-2">
          <code className="flex-1 text-xs font-mono bg-secondary rounded-xl px-3 py-2.5 break-all text-foreground">
            {CD_API_BASE}
          </code>
          <button onClick={() => copy(CD_API_BASE, "Base URL copied")} className="p-2.5 rounded-xl border border-border hover:bg-secondary">
            <Copy className="h-4 w-4" />
          </button>
        </div>
        <p className="text-[11px] text-muted-foreground">
          Every request needs the header <code className="font-mono">x-api-key: your key</code>. Responses are JSON.
        </p>
      </div>

      {/* Keys */}
      <div className="bg-card rounded-2xl border border-border p-4 space-y-3">
        <p className="text-sm font-semibold text-foreground flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-primary" /> API keys
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Name for the new key (e.g. n8n workflows)"
            aria-label="New key name"
            className="flex-1 min-w-[12rem] px-3 py-2 rounded-lg bg-secondary border border-border text-sm text-foreground outline-none"
          />
          <button
            onClick={addKey}
            disabled={saving}
            className="inline-flex items-center gap-1.5 bg-primary text-primary-foreground px-3.5 py-2 rounded-xl text-xs font-semibold hover:opacity-90 disabled:opacity-50"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />} New key
          </button>
        </div>

        {justCreated && (
          <div className="rounded-xl border border-primary/40 bg-primary/5 p-3 space-y-2">
            <p className="text-xs font-semibold text-foreground">Copy your new key now — for safety it won't be shown again.</p>
            <div className="flex items-center gap-2">
              <code className="flex-1 text-[11px] font-mono bg-secondary rounded-lg px-3 py-2 break-all text-foreground">{justCreated}</code>
              <button onClick={() => copy(justCreated, "Key copied")} aria-label="Copy new key" className="p-2 rounded-lg border border-border hover:bg-secondary">
                <Copy className="h-3.5 w-3.5" />
              </button>
            </div>
            <button onClick={() => setJustCreated(null)} className="text-xs text-muted-foreground underline">I've copied it</button>
          </div>
        )}

        {keys.length === 0 && (
          <p className="text-xs text-muted-foreground py-6 text-center">
            No keys yet — create one to start calling the API from n8n.
          </p>
        )}

        {keys.map((k) => (
          <div key={k.id} className="rounded-xl border border-border p-3 flex flex-wrap items-center gap-2">
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-foreground truncate">{k.name}</p>
              <p className="text-[11px] font-mono text-muted-foreground">{k.hint}{k.created_at ? ` · created ${new Date(k.created_at).toLocaleDateString()}` : ""}</p>
            </div>
            <button
              onClick={() => run(() => setApiKeyEnabled(k.id, !k.enabled), k.enabled ? "Key turned off" : "Key turned on")}
              disabled={saving}
              title={k.enabled ? "On — click to turn off" : "Off — click to turn on"}
              aria-label={k.enabled ? `Turn off ${k.name}` : `Turn on ${k.name}`}
              className={`w-11 h-6 rounded-full relative transition-colors shrink-0 ${k.enabled ? "bg-primary" : "bg-muted"}`}
            >
              <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-card shadow transition-all ${k.enabled ? "right-0.5" : "left-0.5"}`} />
            </button>
            <button
              onClick={() => { if (confirm(`Delete "${k.name}"? Anything using it will stop working.`)) run(() => deleteApiKey(k.id), "Key deleted"); }}
              disabled={saving}
              aria-label={`Delete ${k.name}`}
              className="p-2 rounded-lg text-destructive hover:bg-destructive/10"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>

      {/* Endpoints */}
      <div className="bg-card rounded-2xl border border-border p-4 space-y-2">
        <p className="text-sm font-semibold text-foreground">Endpoints</p>
        {ENDPOINTS.map((e) => (
          <div key={e.method + e.path} className="flex items-start gap-2 py-2 border-b border-border/60 last:border-0">
            <span className={`text-[10px] font-bold px-2 py-1 rounded-md shrink-0 ${methodTone[e.method]}`}>{e.method}</span>
            <div className="min-w-0">
              <button
                onClick={() => copy(`${CD_API_BASE}${e.path.split("?")[0]}`, "Endpoint copied")}
                className="text-xs font-mono text-foreground break-all text-left hover:underline"
              >
                {e.path}
              </button>
              <p className="text-[11px] text-muted-foreground mt-0.5">{e.desc}</p>
            </div>
          </div>
        ))}
      </div>

      {/* n8n how-to */}
      <div className="bg-card rounded-2xl border border-border p-4 space-y-3">
        <p className="text-sm font-semibold text-foreground">Using it in n8n</p>
        <ol className="text-xs text-muted-foreground space-y-1.5 list-decimal pl-4">
          <li>Add an <strong>HTTP Request</strong> node.</li>
          <li>Method: pick from the list above. URL: base URL + endpoint.</li>
          <li>Under Headers, add <code className="font-mono">x-api-key</code> with your key (store it as an n8n Header Auth credential to reuse it).</li>
          <li>For POST/PATCH set Body Content Type to <strong>JSON</strong>.</li>
          <li>To have Curator District start a workflow instead, open <strong>n8n Automation</strong> and paste your n8n Webhook URL there — new products and publishes are POSTed to it.</li>
        </ol>
        <div className="relative">
          <pre className="text-[11px] font-mono bg-secondary rounded-xl p-3 overflow-x-auto text-foreground whitespace-pre">{curlExample}</pre>
          <button
            onClick={() => copy(curlExample, "Example copied")}
            className="absolute top-2 right-2 p-1.5 rounded-lg bg-card border border-border hover:bg-secondary"
          >
            <Copy className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};

export default ApiWebhooksTab;
