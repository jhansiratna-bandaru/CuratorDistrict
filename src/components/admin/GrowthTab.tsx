import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { SubTabs } from "@/components/admin/ui/AdminKit";
import { Trash2, Download } from "lucide-react";

type Section = "promos" | "flash" | "customers" | "payouts" | "audit";
const db = supabase as any;
const inputCls = "w-full px-3 py-2 rounded-lg bg-secondary border border-border text-sm text-foreground";

async function audit(action: string, target: string, details: Record<string, unknown> = {}) {
  const { data } = await supabase.auth.getUser();
  if (data.user) await db.from("admin_audit_log").insert({ actor_id: data.user.id, action, target, details });
}

function useRows(table: string, order = "created_at") {
  const [rows, setRows] = useState<any[]>([]);
  const { toast } = useToast();
  const load = async () => {
    const { data, error } = await db.from(table).select("*").order(order, { ascending: false }).limit(300);
    if (error) toast({ title: "Could not load", description: error.message, variant: "destructive" });
    setRows(data ?? []);
  };
  useEffect(() => { load(); }, [table]);
  return { rows, load };
}

function run(toast: any, p: PromiseLike<{ error: any }>, ok: string, after: () => void) {
  Promise.resolve(p).then(({ error }) => {
    if (error) toast({ title: "Save failed", description: error.message, variant: "destructive" });
    else { toast({ title: ok }); after(); }
  });
}

function Promos() {
  const { toast } = useToast();
  const { rows, load } = useRows("promo_codes");
  const [f, setF] = useState({ code: "", discount_type: "percent", amount: "10", min_spend: "0", max_uses: "", ends_at: "" });
  const add = () => {
    const code = f.code.trim().toUpperCase();
    if (!/^[A-Z0-9_-]{3,30}$/.test(code)) return toast({ title: "Use 3–30 letters, numbers, - or _", variant: "destructive" });
    run(toast, db.from("promo_codes").insert({ code, discount_type: f.discount_type, amount: Number(f.amount), min_spend: Number(f.min_spend) || 0, max_uses: f.max_uses ? Number(f.max_uses) : null, ends_at: f.ends_at ? new Date(f.ends_at).toISOString() : null }), "Promo code created", () => { audit("promo.create", code); setF({ ...f, code: "" }); load(); });
  };
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-6 gap-2 items-end">
        <input className={inputCls} placeholder="CODE" value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} />
        <select className={inputCls} value={f.discount_type} onChange={(e) => setF({ ...f, discount_type: e.target.value })}><option value="percent">% off</option><option value="fixed">Fixed off</option></select>
        <input className={inputCls} type="number" min="0" placeholder="Amount" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} />
        <input className={inputCls} type="number" min="0" placeholder="Min spend" value={f.min_spend} onChange={(e) => setF({ ...f, min_spend: e.target.value })} />
        <input className={inputCls} type="number" min="1" placeholder="Max uses" value={f.max_uses} onChange={(e) => setF({ ...f, max_uses: e.target.value })} />
        <input className={inputCls} type="datetime-local" value={f.ends_at} onChange={(e) => setF({ ...f, ends_at: e.target.value })} />
      </div>
      <Button onClick={add}>Create promo code</Button>
      <div className="divide-y divide-border border border-border rounded-xl">
        {rows.length === 0 && <p className="p-4 text-sm text-muted-foreground">No promo codes yet.</p>}
        {rows.map((r) => (
          <div key={r.id} className="p-3 flex flex-wrap items-center gap-3 text-sm">
            <span className="font-mono font-semibold">{r.code}</span>
            <span>{r.discount_type === "percent" ? `${r.amount}% off` : `${r.amount} off`}</span>
            <span className="text-muted-foreground">min {r.min_spend} · used {r.used_count}{r.max_uses ? `/${r.max_uses}` : ""}{r.ends_at ? ` · ends ${new Date(r.ends_at).toLocaleDateString()}` : ""}</span>
            <label className="ml-auto flex items-center gap-1"><input type="checkbox" checked={r.is_active} onChange={() => run(toast, db.from("promo_codes").update({ is_active: !r.is_active }).eq("id", r.id), "Updated", load)} />Active</label>
            <Button size="icon" variant="ghost" aria-label="Delete" onClick={() => confirm(`Delete ${r.code}?`) && run(toast, db.from("promo_codes").delete().eq("id", r.id), "Deleted", () => { audit("promo.delete", r.code); load(); })}><Trash2 className="w-4 h-4" /></Button>
          </div>
        ))}
      </div>
    </div>
  );
}

function Flash({ products }: { products: any[] }) {
  const { toast } = useToast();
  const { rows, load } = useRows("flash_sales");
  const [f, setF] = useState({ product_id: "", sale_price: "", starts_at: "", ends_at: "" });
  const title = (id: string) => products.find((p) => p.id === id)?.title ?? "Product";
  const add = () => {
    if (!f.product_id || !f.sale_price || !f.ends_at) return toast({ title: "Pick a product, price and end time", variant: "destructive" });
    const s = f.starts_at ? new Date(f.starts_at) : new Date(); const e = new Date(f.ends_at);
    if (e <= s) return toast({ title: "End must be after start", variant: "destructive" });
    run(toast, db.from("flash_sales").insert({ product_id: f.product_id, sale_price: Number(f.sale_price), starts_at: s.toISOString(), ends_at: e.toISOString() }), "Flash sale scheduled", () => { audit("flash.create", title(f.product_id)); load(); });
  };
  const now = Date.now();
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
        <select className={inputCls} value={f.product_id} onChange={(e) => setF({ ...f, product_id: e.target.value })}><option value="">Choose product…</option>{products.filter((p) => !p.pod_group_id && p.store_type === "own").slice(0, 500).map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}</select>
        <input className={inputCls} type="number" min="0" placeholder="Sale price" value={f.sale_price} onChange={(e) => setF({ ...f, sale_price: e.target.value })} />
        <input className={inputCls} type="datetime-local" title="Starts" value={f.starts_at} onChange={(e) => setF({ ...f, starts_at: e.target.value })} />
        <input className={inputCls} type="datetime-local" title="Ends" value={f.ends_at} onChange={(e) => setF({ ...f, ends_at: e.target.value })} />
      </div>
      <p className="text-xs text-muted-foreground">Flash sales apply to own-shop products only (retailer prices like Amazon can't be changed). For products with size/colour options, set the new "From" price — every option gets the same amount off. Shoppers see the sale price and a countdown, and checkout charges it automatically.</p>
      <Button onClick={add}>Schedule flash sale</Button>
      <div className="divide-y divide-border border border-border rounded-xl">
        {rows.length === 0 && <p className="p-4 text-sm text-muted-foreground">No flash sales yet.</p>}
        {rows.map((r) => {
          const st = !r.is_active ? "Off" : now < +new Date(r.starts_at) ? "Scheduled" : now > +new Date(r.ends_at) ? "Ended" : "Live";
          return (
            <div key={r.id} className="p-3 flex flex-wrap items-center gap-3 text-sm">
              <span className="font-medium">{title(r.product_id)}</span><span>{r.sale_price}</span>
              <span className="text-muted-foreground">{new Date(r.starts_at).toLocaleString()} → {new Date(r.ends_at).toLocaleString()}</span>
              <span className="px-2 py-0.5 rounded-full bg-secondary text-xs">{st}</span>
              <Button className="ml-auto" size="icon" variant="ghost" aria-label="Delete" onClick={() => run(toast, db.from("flash_sales").delete().eq("id", r.id), "Deleted", load)}><Trash2 className="w-4 h-4" /></Button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function csv(name: string, rows: Record<string, unknown>[]) {
  if (!rows.length) return;
  const keys = Object.keys(rows[0]);
  const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const blob = new Blob([[keys.join(","), ...rows.map((r) => keys.map((k) => esc(r[k])).join(","))].join("\n")], { type: "text/csv" });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; a.click();
}

function Customers() {
  const { rows } = useRows("orders");
  const [q, setQ] = useState("");
  const customers = useMemo(() => {
    const m = new Map<string, any>();
    rows.forEach((o) => {
      const k = (o.customer_email || o.customer_phone || o.id).toLowerCase();
      const c = m.get(k) ?? { name: o.customer_name, email: o.customer_email, phone: o.customer_phone, orders: 0, paid: 0, abandoned: 0, spend: 0, currency: o.currency, last: o.created_at };
      c.orders++; if (o.payment_status === "paid") { c.paid++; c.spend += Number(o.total) || 0; } else c.abandoned++;
      if (o.created_at > c.last) c.last = o.created_at; m.set(k, c);
    });
    return [...m.values()].sort((a, b) => b.spend - a.spend);
  }, [rows]);
  const shown = customers.filter((c) => `${c.name} ${c.email} ${c.phone}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="space-y-3">
      <div className="flex gap-2 flex-wrap">
        <input className={inputCls + " max-w-xs"} placeholder="Search customers" value={q} onChange={(e) => setQ(e.target.value)} />
        <Button variant="outline" onClick={() => csv("orders-export.csv", rows.map((o) => ({ order: o.order_number, date: o.created_at, customer: o.customer_name, email: o.customer_email, status: o.status, payment: o.payment_status, subtotal: o.subtotal, shipping: o.shipping_fee, tax: o.tax, total: o.total, currency: o.currency })))}><Download className="w-4 h-4 mr-1" />Export orders & tax CSV</Button>
      </div>
      <div className="divide-y divide-border border border-border rounded-xl">
        {shown.length === 0 && <p className="p-4 text-sm text-muted-foreground">No customers yet.</p>}
        {shown.map((c, i) => (
          <div key={i} className="p-3 flex flex-wrap gap-3 text-sm items-center">
            <span className="font-medium">{c.name}</span><span className="text-muted-foreground">{c.email || c.phone}</span>
            <span>{c.paid} paid · {c.spend.toFixed(2)} {c.currency}</span>
            {c.abandoned > 0 && <span className="px-2 py-0.5 rounded-full bg-secondary text-xs">{c.abandoned} unpaid checkout{c.abandoned > 1 ? "s" : ""}</span>}
            {c.email && <a className="ml-auto text-primary underline" href={`/admin?tab=emails&to=${encodeURIComponent(c.email)}`}>Email</a>}
          </div>
        ))}
      </div>
    </div>
  );
}

function Payouts() {
  const { toast } = useToast();
  const { rows, load } = useRows("curator_payouts");
  const [shops, setShops] = useState<any[]>([]);
  const [f, setF] = useState({ shop_owner_id: "", amount: "", currency: "USD", period_label: "" });
  useEffect(() => { db.from("subadmin_profiles").select("user_id, display_name").then(({ data }: any) => setShops(data ?? [])); }, []);
  const name = (id: string) => shops.find((s) => s.user_id === id)?.display_name ?? "Shop";
  const totals = useMemo(() => rows.reduce((t: any, r) => { t[r.status] = (t[r.status] || 0) + Number(r.amount); return t; }, {}), [rows]);
  const add = () => {
    if (!f.shop_owner_id || !(Number(f.amount) > 0)) return toast({ title: "Pick a shop and amount", variant: "destructive" });
    run(toast, db.from("curator_payouts").insert({ ...f, amount: Number(f.amount) }), "Payout added", () => { audit("payout.create", name(f.shop_owner_id), { amount: f.amount }); load(); });
  };
  const setStatus = (r: any, status: string) => run(toast, db.from("curator_payouts").update({ status, paid_at: status === "paid" ? new Date().toISOString() : null }).eq("id", r.id), "Updated", () => { audit(`payout.${status}`, name(r.shop_owner_id), { amount: r.amount }); load(); });
  return (
    <div className="space-y-4">
      <div className="flex gap-4 text-sm">{["pending", "approved", "paid"].map((s) => <div key={s} className="px-3 py-2 rounded-lg bg-secondary"><div className="text-muted-foreground capitalize">{s}</div><div className="font-semibold">{(totals[s] || 0).toFixed(2)}</div></div>)}</div>
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
        <select className={inputCls} value={f.shop_owner_id} onChange={(e) => setF({ ...f, shop_owner_id: e.target.value })}><option value="">Choose shop…</option>{shops.map((s) => <option key={s.user_id} value={s.user_id}>{s.display_name}</option>)}</select>
        <input className={inputCls} type="number" min="0" placeholder="Amount" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} />
        <input className={inputCls} placeholder="Currency" value={f.currency} onChange={(e) => setF({ ...f, currency: e.target.value.toUpperCase() })} />
        <input className={inputCls} placeholder="Period e.g. Nov 2026" value={f.period_label} onChange={(e) => setF({ ...f, period_label: e.target.value })} />
      </div>
      <Button onClick={add}>Add payout</Button>
      <div className="divide-y divide-border border border-border rounded-xl">
        {rows.length === 0 && <p className="p-4 text-sm text-muted-foreground">No payouts yet.</p>}
        {rows.map((r) => (
          <div key={r.id} className="p-3 flex flex-wrap items-center gap-3 text-sm">
            <span className="font-medium">{name(r.shop_owner_id)}</span><span>{Number(r.amount).toFixed(2)} {r.currency}</span>
            <span className="text-muted-foreground">{r.period_label}</span>
            <span className="px-2 py-0.5 rounded-full bg-secondary text-xs capitalize">{r.status}</span>
            <div className="ml-auto flex gap-1">
              {r.status === "pending" && <Button size="sm" variant="outline" onClick={() => setStatus(r, "approved")}>Approve</Button>}
              {r.status !== "paid" && <Button size="sm" onClick={() => setStatus(r, "paid")}>Mark paid</Button>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function Audit() {
  const { rows } = useRows("admin_audit_log");
  return (
    <div className="divide-y divide-border border border-border rounded-xl">
      {rows.length === 0 && <p className="p-4 text-sm text-muted-foreground">No admin activity recorded yet.</p>}
      {rows.map((r) => <div key={r.id} className="p-3 text-sm flex flex-wrap gap-3"><span className="text-muted-foreground">{new Date(r.created_at).toLocaleString()}</span><span className="font-mono">{r.action}</span><span>{r.target}</span></div>)}
    </div>
  );
}

export default function GrowthTab({ products }: { products: any[] }) {
  const [s, setS] = useState<Section>("promos");
  return (
    <div className="space-y-4">
      <div><h2 className="text-xl font-semibold">Sales & growth</h2><p className="text-sm text-muted-foreground">Promo codes, flash sales, customers, curator payouts and admin activity.</p></div>
      <SubTabs value={s} onChange={(v) => setS(v as Section)} tabs={[{ id: "promos", label: "Promo codes" }, { id: "flash", label: "Flash sales" }, { id: "customers", label: "Customers" }, { id: "payouts", label: "Payouts" }, { id: "audit", label: "Activity log" }]} />
      {s === "promos" && <Promos />}{s === "flash" && <Flash products={products} />}{s === "customers" && <Customers />}{s === "payouts" && <Payouts />}{s === "audit" && <Audit />}
    </div>
  );
}
