import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Loader2, Plus, Save, Trash2, Play, Workflow, Zap } from "lucide-react";
import {
  loadN8nWorkflows,
  saveN8nWorkflows,
  triggerN8nWorkflow,
  type N8nWorkflow,
  type N8nEvent,
} from "@/lib/n8n";
import { supabase } from "@/integrations/supabase/client";

const EVENTS: { id: N8nEvent; label: string; hint: string }[] = [
  { id: "on_product_add", label: "When a product is added", hint: "Fires right after a new product is saved." },
  { id: "on_publish", label: "When a product is published", hint: "Fires with Studio Post & Publish." },
  { id: "manual", label: "Manual only", hint: "Runs only when you press Run." },
];

const blank = (): N8nWorkflow => ({
  id: crypto.randomUUID(),
  name: "",
  webhook_url: "",
  event: "on_product_add",
  mode: "auto",
  enabled: true,
  extra: "",
});

const N8nTab = () => {
  const [list, setList] = useState<N8nWorkflow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [running, setRunning] = useState<string | null>(null);
  const [testProduct, setTestProduct] = useState<string>("");
  const [products, setProducts] = useState<any[]>([]);

  useEffect(() => {
    loadN8nWorkflows()
      .then((l) => { setList(l); setLoaded(true); })
      .catch((e) => toast.error(`Couldn't load workflows: ${e.message}. Reload before saving so nothing is overwritten.`))
      .finally(() => setLoading(false));
    supabase
      .from("products")
      .select("id, title")
      .order("created_at", { ascending: false })
      .limit(25)
      .then(({ data }) => {
        setProducts(data || []);
        if (data?.[0]) setTestProduct(data[0].id);
      });
  }, []);

  const update = (id: string, patch: Partial<N8nWorkflow>) =>
    setList((l) => l.map((w) => (w.id === id ? { ...w, ...patch } : w)));

  const save = async (next = list) => {
    setSaving(true);
    try {
      await saveN8nWorkflows(next);
      toast.success("Workflows saved");
    } catch (e: any) {
      toast.error(e?.message || "Could not save");
    } finally {
      setSaving(false);
    }
  };

  const remove = async (id: string) => {
    const next = list.filter((w) => w.id !== id);
    setList(next);
    await save(next);
  };

  const run = async (wf: N8nWorkflow) => {
    if (!wf.webhook_url) return toast.error("Add a webhook URL first");
    setRunning(wf.id);
    try {
      await triggerN8nWorkflow(wf, testProduct || undefined);
      toast.success(`${wf.name || "Workflow"} triggered`);
    } catch (e: any) {
      toast.error(e?.message || "Workflow failed");
    } finally {
      setRunning(null);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground py-12">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading workflows…
      </div>
    );
  }

  return (
    <div className="max-w-3xl space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-xl md:text-2xl font-bold text-foreground flex items-center gap-2">
            <Workflow className="h-5 w-5 text-primary" /> n8n automation
          </h2>
          <p className="text-xs text-muted-foreground mt-1 max-w-xl">
            Link your n8n <strong>Webhook</strong> node URLs here. We POST the product JSON (title, price,
            image, affiliate link, product URL) to them — e.g. your WhatsApp broadcast workflow.
          </p>
        </div>
        <button
          onClick={() => setList((l) => [...l, blank()])}
          className="shrink-0 inline-flex items-center gap-1.5 bg-primary text-primary-foreground px-4 py-2.5 rounded-xl text-sm font-semibold hover:opacity-90"
        >
          <Plus className="h-4 w-4" /> Add
        </button>
      </div>

      <div className="bg-card rounded-2xl border border-border p-4">
        <label className="text-xs font-medium text-muted-foreground mb-1 block">Test product (used by Run)</label>
        <select
          value={testProduct}
          onChange={(e) => setTestProduct(e.target.value)}
          className="w-full px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground outline-none"
        >
          <option value="">No product (empty payload)</option>
          {products.map((p) => (
            <option key={p.id} value={p.id}>{p.title}</option>
          ))}
        </select>
      </div>

      {list.length === 0 && (
        <div className="text-center py-14 border border-dashed border-border rounded-2xl">
          <Zap className="h-10 w-10 text-muted-foreground/20 mx-auto mb-3" />
          <p className="text-sm font-medium text-muted-foreground">No workflows linked yet</p>
          <p className="text-xs text-muted-foreground/70 mt-1">Add your n8n webhook URL to automate posts and messages.</p>
        </div>
      )}

      {list.map((wf) => (
        <div key={wf.id} className="bg-card rounded-2xl border border-border p-5 space-y-3">
          <div className="flex items-center gap-2">
            <input
              value={wf.name}
              onChange={(e) => update(wf.id, { name: e.target.value })}
              placeholder="Workflow name (e.g. WhatsApp broadcast)"
              className="flex-1 px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground outline-none focus:ring-2 focus:ring-primary/30"
            />
            <button
              onClick={() => update(wf.id, { enabled: !wf.enabled })}
              title={wf.enabled ? "Enabled" : "Disabled"}
              className={`w-11 h-6 rounded-full relative transition-colors shrink-0 ${wf.enabled ? "bg-deal-green" : "bg-muted"}`}
            >
              <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-card shadow transition-all ${wf.enabled ? "right-0.5" : "left-0.5"}`} />
            </button>
          </div>

          <input
            value={wf.webhook_url}
            onChange={(e) => update(wf.id, { webhook_url: e.target.value })}
            placeholder="https://your-n8n.app/webhook/xxxxx"
            className="w-full px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-xs font-mono text-foreground outline-none focus:ring-2 focus:ring-primary/30"
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">Trigger</label>
              <select
                value={wf.event}
                onChange={(e) => update(wf.id, { event: e.target.value as N8nEvent })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground outline-none"
              >
                {EVENTS.map((e) => (
                  <option key={e.id} value={e.id}>{e.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">Mode</label>
              <select
                value={wf.mode}
                onChange={(e) => update(wf.id, { mode: e.target.value as "auto" | "manual" })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground outline-none"
              >
                <option value="auto">Automatic</option>
                <option value="manual">Manual (Run button only)</option>
              </select>
            </div>
          </div>
          <p className="text-[11px] text-muted-foreground">{EVENTS.find((e) => e.id === wf.event)?.hint}</p>

          <div>
            <label className="text-xs font-medium text-muted-foreground mb-1 block">Extra JSON payload (optional)</label>
            <textarea
              rows={2}
              value={wf.extra || ""}
              onChange={(e) => update(wf.id, { extra: e.target.value })}
              placeholder='{"channel":"whatsapp-deals"}'
              className="w-full px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-xs font-mono text-foreground outline-none focus:ring-2 focus:ring-primary/30"
            />
          </div>

          <div className="flex gap-2 pt-1">
            <button
              onClick={() => run(wf)}
              disabled={running === wf.id}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border text-xs font-semibold text-foreground hover:bg-secondary disabled:opacity-50"
            >
              {running === wf.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />} Run now
            </button>
            <button
              onClick={() => save()}
              disabled={saving || !loaded}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 disabled:opacity-50"
            >
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />} Save
            </button>
            <button
              onClick={() => remove(wf.id)}
              className="ml-auto inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-destructive hover:bg-destructive/10"
            >
              <Trash2 className="h-3.5 w-3.5" /> Delete
            </button>
          </div>
        </div>
      ))}
    </div>
  );
};

export default N8nTab;
