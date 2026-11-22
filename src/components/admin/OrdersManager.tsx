import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { Loader2, Package, Phone, MapPin, Search } from "lucide-react";
import LuluOrderStatus from "@/components/admin/LuluOrderStatus";

const STATUSES = ["pending", "confirmed", "packed", "shipped", "delivered", "cancelled"] as const;
type Status = (typeof STATUSES)[number];

interface Props {
  /** Restrict to one store. Omit for the main admin view (all orders). */
  ownerId?: string | null;
}

const OrdersManager = ({ ownerId }: Props) => {
  const { toast } = useToast();
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<Status | "all">("all");
  const [q, setQ] = useState("");
  const [savingId, setSavingId] = useState<string | null>(null);
  const [tracking, setTracking] = useState<Record<string, { carrier: string; number: string; url: string }>>({});
  const [printifyId, setPrintifyId] = useState<string | null>(null);

  const sendToPrintify = async (id: string) => {
    setPrintifyId(id);
    try {
      const order = orders.find((o) => o.id === id);
      const kinds = new Set((order?.order_items ?? []).map((it: any) => it.customization?.pod || (it.customization?.artwork_url ? "printify" : null)).filter((p: unknown) => p === "printify" || p === "printful" || p === "prodigi"));
      if (!kinds.size) kinds.add("printify");
      const patchRow: any = {};
      for (const kind of kinds) {
        const { data, error } = await supabase.functions.invoke(`${kind}-fulfill`, { body: { action: "submit_order", order_id: id } });
        if (error) throw error;
        if ((data as any)?.error) throw new Error((data as any).error);
        Object.assign(patchRow, kind === "printful"
          ? { printful_order_id: (data as any).printful_order_id, printful_status: (data as any).printful_status }
          : kind === "prodigi"
          ? { prodigi_order_id: (data as any).prodigi_order_id, prodigi_status: (data as any).prodigi_status }
          : { printify_order_id: (data as any).printify_order_id, printify_status: (data as any).printify_status });
      }
      setOrders((prev) => prev.map((o) => (o.id === id ? { ...o, ...patchRow } : o)));
      toast({ title: "Sent to print partner" });
    } catch (e: any) {
      toast({ title: "Print partner submission failed", description: e?.message, variant: "destructive" });
    } finally {
      setPrintifyId(null);
    }
  };

  const load = async () => {
    setLoading(true);
    let query = supabase
      .from("orders")
      .select("*, order_items(*)")
      .order("created_at", { ascending: false })
      .limit(300);
    if (ownerId) query = query.eq("owner_id", ownerId);
    const { data, error } = await query;
    if (error) toast({ title: "Could not load orders", description: error.message, variant: "destructive" });
    setOrders((data as any) ?? []);
    setLoading(false);
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ownerId]);

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter !== "all" && o.status !== statusFilter) return false;
      if (!term) return true;
      return (
        o.order_number?.toLowerCase().includes(term) ||
        o.customer_name?.toLowerCase().includes(term) ||
        o.customer_phone?.toLowerCase().includes(term)
      );
    });
  }, [orders, statusFilter, q]);

  const totals = useMemo(() => {
    const revenue = orders
      .filter((o) => o.status !== "cancelled")
      .reduce((s, o) => s + Number(o.total || 0), 0);
    return {
      count: orders.length,
      pending: orders.filter((o) => o.status === "pending").length,
      revenue,
    };
  }, [orders]);

  const patch = async (id: string, values: Record<string, any>) => {
    setSavingId(id);
    const { error } = await supabase.from("orders").update(values as any).eq("id", id);
    setSavingId(null);
    if (error) {
      toast({ title: "Update failed", description: error.message, variant: "destructive" });
      return;
    }
    setOrders((prev) => prev.map((o) => (o.id === id ? { ...o, ...values } : o)));
    toast({ title: "Order updated" });
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-3 gap-3">
        {[
          { label: "Orders", value: totals.count },
          { label: "Awaiting action", value: totals.pending },
          { label: "Order value", value: `$${totals.revenue.toFixed(2)}` },
        ].map((s) => (
          <div key={s.label} className="bg-card rounded-xl border border-border p-3.5 text-center">
            <p className="text-[10px] text-muted-foreground font-medium">{s.label}</p>
            <p className="text-lg font-bold text-foreground">{s.value}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[180px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search order #, name or phone"
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-secondary border border-border text-sm text-foreground"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as any)}
          className="px-3 py-2 rounded-xl bg-secondary border border-border text-sm text-foreground"
        >
          <option value="all">All statuses</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground py-10 justify-center">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading orders…
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-14 text-sm text-muted-foreground">
          <Package className="h-8 w-8 mx-auto mb-3 opacity-50" />
          No orders yet.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((o) => {
            const t = tracking[o.id] ?? {
              carrier: o.carrier ?? "",
              number: o.tracking_number ?? "",
              url: o.tracking_url ?? "",
            };
            return (
              <div key={o.id} className="bg-card rounded-2xl border border-border overflow-hidden">
                <div className="p-4 flex flex-wrap items-start gap-3 justify-between">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-foreground">{o.order_number}</p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(o.created_at).toLocaleString()} · {o.stripe_checkout_session_id ? "Stripe" : o.payment_method === "cod" ? "Legacy COD order" : "Online payment"} ·{" "}
                      <span className={o.payment_status === "paid" ? "text-deal-green" : ""}>{o.payment_status}</span>
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-base font-bold text-foreground">${Number(o.total).toFixed(2)}</p>
                    <select
                      aria-label="Order status"
                      disabled={savingId === o.id}
                      value={o.status}
                      onChange={(e) => patch(o.id, { status: e.target.value })}
                      className="px-2.5 py-1.5 rounded-lg bg-secondary border border-border text-xs text-foreground"
                    >
                      {STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                    {o.payment_status !== "paid" && o.stripe_checkout_session_id && (
                      <Button size="sm" variant="outline" disabled={savingId === o.id} onClick={async () => {
                        setSavingId(o.id);
                        const { data, error } = await supabase.functions.invoke("stripe-shop-confirm", { body: { session_id: o.stripe_checkout_session_id } });
                        setSavingId(null);
                        if (error || data?.error || !data?.paid) toast({ title: "Payment not confirmed", description: data?.error || "Stripe has not confirmed payment yet.", variant: "destructive" });
                        else { await load(); toast({ title: "Stripe payment verified" }); }
                      }}>Check Stripe payment</Button>
                    )}
                    {(o.order_items ?? []).some((it: any) => it.customization?.artwork_url || ["printify", "printful", "prodigi"].includes(it.customization?.pod)) &&
                      (o.printify_order_id || o.printful_order_id || o.prodigi_order_id ? (
                        <span className="px-2.5 py-1.5 rounded-lg bg-deal-green/15 text-deal-green text-xs font-semibold">
                          {o.prodigi_order_id
                            ? `Prodigi · ${String(o.prodigi_status || "submitted").replace("_", " ")}`
                            : `${o.printful_order_id ? "Printful" : "Printify"} · ${(o.printful_status || o.printify_status) === "in_production" ? "in production" : "draft"}`}
                        </span>
                      ) : (
                        <button
                          onClick={() => sendToPrintify(o.id)}
                          disabled={printifyId === o.id || o.payment_status !== "paid" || o.payment_method !== "online"}
                          title={o.payment_status !== "paid" ? "Available once the order is paid" : undefined}
                          className="px-2.5 py-1.5 rounded-lg bg-deal-green text-primary-foreground text-xs font-semibold disabled:opacity-50 inline-flex items-center gap-1.5"
                        >
                          {printifyId === o.id && <Loader2 className="h-3 w-3 animate-spin" />}
                          Send to print partner
                        </button>
                      ))}
                  </div>
                </div>

                <div className="px-4 pb-4 grid md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    {(o.order_items ?? []).map((it: any) => (
                      <div key={it.id} className="flex items-center gap-2.5">
                        <img src={it.image_url || "/placeholder.svg"} alt={it.title} className="w-10 h-10 object-cover rounded-lg bg-secondary" />
                        <div className="flex-1 min-w-0">
                          <p className="text-xs text-foreground line-clamp-2">{it.title}</p>
                          {it.customization?.artwork_url && (
                            <a
                              href={it.customization.artwork_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="mt-1 inline-flex items-center gap-1.5 text-[11px] text-primary hover:underline"
                            >
                              <img src={it.customization.artwork_url} alt="Customer design" className="h-6 w-6 object-contain border border-border bg-secondary" />
                              Customer design
                              {it.customization.custom_text ? ` · “${it.customization.custom_text}”` : ""}
                            </a>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground">
                          ×{it.quantity} · ${Number(it.line_total).toFixed(2)}
                        </p>
                      </div>
                    ))}
                    <p className="text-[11px] text-muted-foreground pt-1">
                      Items ${Number(o.subtotal).toFixed(2)} · Delivery ${Number(o.shipping_fee).toFixed(2)} · Tax ${Number(o.tax).toFixed(2)}
                    </p>
                    {(o.order_items ?? []).some((it: any) => it.customization?.pod === "lulu") && <LuluOrderStatus order={o} />}
                  </div>

                  <div className="text-xs text-muted-foreground space-y-1.5">
                    <p className="text-foreground font-medium">{o.customer_name}</p>
                    <p className="flex items-center gap-1.5">
                      <Phone className="h-3 w-3" /> {o.customer_phone} {o.customer_email ? `· ${o.customer_email}` : ""}
                    </p>
                    <p className="flex items-start gap-1.5">
                      <MapPin className="h-3 w-3 mt-0.5" />
                      <span>
                        {o.address_line1}
                        {o.address_line2 ? `, ${o.address_line2}` : ""}, {o.city}
                        {o.state ? `, ${o.state}` : ""} {o.postal_code}, {o.country}
                      </span>
                    </p>
                    {o.notes && <p className="italic">“{o.notes}”</p>}

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 pt-2">
                      {(["carrier", "number", "url"] as const).map((k) => (
                        <input
                          key={k}
                          value={t[k]}
                          placeholder={k === "number" ? "Tracking #" : k === "url" ? "Tracking URL" : "Carrier"}
                          onChange={(e) => setTracking({ ...tracking, [o.id]: { ...t, [k]: e.target.value } })}
                          aria-label={k === "number" ? "Tracking number" : k === "url" ? "Tracking link" : "Carrier"}
                          className="w-full min-w-0 px-2 py-1.5 rounded-lg bg-secondary border border-border text-xs text-foreground"
                        />
                      ))}
                    </div>
                    <button
                      onClick={() => patch(o.id, { carrier: t.carrier || null, tracking_number: t.number || null, tracking_url: t.url || null })}
                      disabled={savingId === o.id}
                      className="mt-1.5 px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-[11px] font-semibold disabled:opacity-50"
                    >
                      {savingId === o.id ? "Saving…" : "Save tracking"}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default OrdersManager;
