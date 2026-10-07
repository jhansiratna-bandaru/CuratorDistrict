import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { supabase } from "@/integrations/supabase/client";
import { useCart } from "@/hooks/useCart";
import { useCurrency } from "@/hooks/useCurrency";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import BrandHeader from "@/components/BrandHeader";
import Footer from "@/components/Footer";
import { loadRazorpay, openRazorpayCheckout, type RazorpaySession } from "@/lib/razorpay";
import { Loader2, Minus, Plus, Trash2, Truck, CheckCircle2, ShoppingBag } from "lucide-react";

interface Zone {
  id: string;
  name: string;
  regions: string[];
  postcode_prefixes: string[];
  rate: number;
  free_over: number | null;
  eta: string | null;
  is_active: boolean;
}

interface StoreSettings {
  owner_id: string;
  cod_enabled: boolean;
  online_enabled: boolean;
  tax_percent: number;
  handling_fee: number;
  default_rate: number;
  tracking_note: string | null;
}

const emptyAddress = {
  customer_name: "",
  customer_email: "",
  customer_phone: "",
  address_line1: "",
  address_line2: "",
  city: "",
  state: "",
  postal_code: "",
  country: "IN",
  notes: "",
};

export default function CartPage() {
  const { items, subtotal, ownerId, setQty, remove, clear } = useCart();
  const { formatPrice } = useCurrency();
  const { user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [zones, setZones] = useState<Zone[]>([]);
  const [settings, setSettings] = useState<StoreSettings | null>(null);
  const [shopName, setShopName] = useState<string>("");
  const [address, setAddress] = useState(emptyAddress);
  const [payment, setPayment] = useState<"cod" | "online">("cod");
  const [placing, setPlacing] = useState(false);
  const [placed, setPlaced] = useState<{ order_number: string; total: number } | null>(null);

  useEffect(() => {
    if (!ownerId) return;
    (async () => {
      const [{ data: z }, { data: s }, { data: p }] = await Promise.all([
        supabase.from("shipping_zones").select("*").eq("owner_id", ownerId).eq("is_active", true).order("display_order"),
        supabase.from("store_settings").select("*").eq("owner_id", ownerId).maybeSingle(),
        supabase.from("subadmin_profiles").select("display_name").eq("user_id", ownerId).maybeSingle(),
      ]);
      setZones((z as any) ?? []);
      setSettings((s as any) ?? null);
      setShopName((p as any)?.display_name ?? "");
      if ((s as any)?.cod_enabled === false && (s as any)?.online_enabled) setPayment("online");
    })();
  }, [ownerId]);

  useEffect(() => {
    if (user?.email && !address.customer_email) setAddress((a) => ({ ...a, customer_email: user.email! }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const matchedZone = useMemo(() => {
    const pc = address.postal_code.trim();
    const region = `${address.state} ${address.city}`.toLowerCase();
    const byPin = zones.find((z) =>
      (z.postcode_prefixes || []).some((p) => p && pc.startsWith(p.trim())),
    );
    if (byPin) return byPin;
    return (
      zones.find((z) => (z.regions || []).some((r) => r && region.includes(r.trim().toLowerCase()))) ?? null
    );
  }, [zones, address.postal_code, address.state, address.city]);

  const shippingFee = useMemo(() => {
    const base = matchedZone ? Number(matchedZone.rate) : Number(settings?.default_rate ?? 0);
    const freeOver = matchedZone?.free_over ? Number(matchedZone.free_over) : null;
    if (freeOver && subtotal >= freeOver) return 0;
    return base;
  }, [matchedZone, settings, subtotal]);

  const handling = Number(settings?.handling_fee ?? 0);
  const tax = ((subtotal + shippingFee + handling) * Number(settings?.tax_percent ?? 0)) / 100;
  const total = subtotal + shippingFee + handling + tax;

  const canPlace =
    items.length > 0 &&
    address.customer_name.trim() &&
    address.customer_phone.trim() &&
    address.address_line1.trim() &&
    address.city.trim() &&
    address.postal_code.trim();

  const startRazorpay = async (orderId: string, orderNumber: string, orderTotal: number) => {
    const ok = await loadRazorpay();
    if (!ok) throw new Error("Could not load the secure payment window. Check your connection and try again.");

    const { data: session, error } = await supabase.functions.invoke("razorpay-create-order", {
      body: { order_id: orderId },
    });
    if (error) throw new Error((error as any)?.message ?? "Could not start the payment");
    if ((session as any)?.error) throw new Error((session as any).error);

    return new Promise<void>((resolve, reject) => {
      openRazorpayCheckout(session as RazorpaySession, {
        name: shopName || "Curator District",
        onDismiss: () => reject(new Error("Payment cancelled before it was completed.")),
        onSuccess: async (res) => {
          try {
            const { data: v, error: vErr } = await supabase.functions.invoke("razorpay-verify-payment", {
              body: { order_id: orderId, ...res },
            });
            if (vErr) throw new Error((vErr as any)?.message ?? "Payment verification failed");
            if ((v as any)?.error) throw new Error((v as any).error);
            setPlaced({ order_number: orderNumber, total: orderTotal });
            clear();
            resolve();
          } catch (e: any) {
            reject(e);
          }
        },
      });
    });
  };

  const placeOrder = async () => {
    if (!canPlace || !ownerId) return;
    setPlacing(true);
    try {
      const { data: order, error } = await supabase
        .from("orders")
        .insert({
          owner_id: ownerId,
          user_id: user?.id ?? null,
          status: "pending",
          payment_method: payment,
          payment_status: payment === "cod" ? "unpaid" : "pending",
          customer_name: address.customer_name,
          customer_email: address.customer_email || null,
          customer_phone: address.customer_phone,
          address_line1: address.address_line1,
          address_line2: address.address_line2 || null,
          city: address.city,
          state: address.state || null,
          postal_code: address.postal_code,
          country: address.country || "IN",
          subtotal,
          shipping_fee: shippingFee + handling,
          tax,
          total,
          shipping_zone_id: matchedZone?.id ?? null,
          notes: address.notes || null,
        } as any)
        .select("id, order_number, total")
        .single();
      if (error) throw error;

      const { error: itemsErr } = await supabase.from("order_items").insert(
        items.map((i) => ({
          order_id: (order as any).id,
          product_id: i.productId,
          title: i.title,
          image_url: i.image,
          unit_price: i.price,
          quantity: i.qty,
          line_total: i.price * i.qty,
          customization: i.customization ?? {},
        })) as any,
      );
      if (itemsErr) throw itemsErr;

      if (payment === "online") {
        await startRazorpay((order as any).id, (order as any).order_number, Number((order as any).total));
        return;
      }

      // Made-to-order items go to the print partner when the store is set to automatic.
      if (items.some((i) => i.customization?.artwork_url)) {
        supabase.functions
          .invoke("printify-fulfill", { body: { action: "auto_submit", order_id: (order as any).id } })
          .catch(() => undefined);
      }

      setPlaced({ order_number: (order as any).order_number, total: Number((order as any).total) });
      clear();
    } catch (e: any) {
      toast({ title: "Could not place order", description: e?.message ?? String(e), variant: "destructive" });
    } finally {
      setPlacing(false);
    }
  };


  const field = (label: string, key: keyof typeof emptyAddress, opts: { required?: boolean; placeholder?: string; type?: string } = {}) => (
    <div>
      <label className="block text-[10px] uppercase tracking-[0.18em] text-muted-foreground mb-1.5">
        {label} {opts.required && <span className="text-destructive">*</span>}
      </label>
      <input
        type={opts.type || "text"}
        value={address[key]}
        placeholder={opts.placeholder}
        onChange={(e) => setAddress({ ...address, [key]: e.target.value })}
        className="w-full px-3.5 py-2.5 bg-secondary/50 border border-border text-sm text-foreground focus:outline-none focus:border-foreground transition-colors"
      />
    </div>
  );

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <Helmet>
        <title>Your Cart — Curator District</title>
        <meta name="description" content="Review your bag, add a delivery address and place your order." />
      </Helmet>
      <BrandHeader />

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 md:px-8 pt-28 pb-20">
        <h1 className="font-display text-3xl md:text-5xl text-foreground mb-8">
          {placed ? "Order placed" : "Your bag"}
        </h1>

        {placed ? (
          <div className="max-w-lg border border-border p-8 bg-card">
            <CheckCircle2 className="h-10 w-10 text-foreground mb-4" />
            <p className="font-display text-2xl text-foreground mb-2">Thank you — we've got it.</p>
            <p className="text-sm text-muted-foreground">
              Order <span className="text-foreground font-medium">{placed.order_number}</span> for{" "}
              <span className="text-foreground font-medium">{formatPrice(placed.total)}</span> has been sent to{" "}
              {shopName || "the store"}. You'll get tracking updates by phone or email.
            </p>
            {settings?.tracking_note && (
              <p className="mt-3 text-xs text-muted-foreground">{settings.tracking_note}</p>
            )}
            <Link to="/" className="inline-block mt-6 text-[11px] uppercase tracking-[0.22em] border border-foreground px-5 py-2.5 hover:bg-foreground hover:text-background transition-colors">
              Continue shopping
            </Link>
          </div>
        ) : items.length === 0 ? (
          <div className="text-center py-20">
            <ShoppingBag className="h-10 w-10 mx-auto text-muted-foreground mb-4" />
            <p className="text-muted-foreground mb-6">Your bag is empty.</p>
            <Link to="/" className="text-[11px] uppercase tracking-[0.22em] border border-foreground px-5 py-2.5 hover:bg-foreground hover:text-background transition-colors">
              Browse the edit
            </Link>
          </div>
        ) : (
          <div className="grid lg:grid-cols-[1fr_380px] gap-10">
            {/* Left: items + address */}
            <div className="space-y-10">
              <section className="space-y-4">
                {items.map((i) => (
                  <div key={i.productId} className="flex gap-4 border-b border-border pb-4">
                    <img src={i.image} alt={i.title} className="w-20 h-24 object-cover bg-secondary" />
                    <div className="flex-1 min-w-0">
                      <p className="font-display text-sm text-foreground line-clamp-2">{i.title}</p>
                      <p className="text-sm text-foreground mt-1">{formatPrice(i.price)}</p>
                      {i.customization?.artwork_url && (
                        <div className="mt-1.5 flex items-center gap-2">
                          <img src={i.customization.artwork_url} alt="Your design" className="h-8 w-8 object-contain border border-border bg-secondary" />
                          <span className="text-[11px] text-muted-foreground">
                            Your design{i.customization.custom_text ? ` · “${i.customization.custom_text}”` : ""}
                          </span>
                        </div>
                      )}
                      <div className="flex items-center gap-3 mt-2">
                        <div className="flex items-center border border-border">
                          <button onClick={() => setQty(i.productId, i.qty - 1)} className="p-1.5 hover:bg-secondary" aria-label="Decrease quantity">
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="px-3 text-xs">{i.qty}</span>
                          <button onClick={() => setQty(i.productId, i.qty + 1)} className="p-1.5 hover:bg-secondary" aria-label="Increase quantity">
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>
                        <button onClick={() => remove(i.productId)} className="text-muted-foreground hover:text-destructive" aria-label="Remove item">
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <p className="text-sm font-medium text-foreground">{formatPrice(i.price * i.qty)}</p>
                  </div>
                ))}
              </section>

              <section>
                <h2 className="font-display text-xl text-foreground mb-4">Delivery address</h2>
                <div className="grid sm:grid-cols-2 gap-4">
                  {field("Full name", "customer_name", { required: true })}
                  {field("Phone", "customer_phone", { required: true, type: "tel" })}
                  {field("Email", "customer_email", { type: "email" })}
                  {field("Country", "country", { placeholder: "IN" })}
                  <div className="sm:col-span-2">{field("Address line 1", "address_line1", { required: true })}</div>
                  <div className="sm:col-span-2">{field("Address line 2", "address_line2")}</div>
                  {field("City", "city", { required: true })}
                  {field("State / Region", "state")}
                  {field("Postal code", "postal_code", { required: true })}
                  <div className="sm:col-span-2">{field("Delivery notes", "notes")}</div>
                </div>
              </section>

              <section>
                <h2 className="font-display text-xl text-foreground mb-4">Payment method</h2>
                <div className="space-y-3">
                  {(settings?.cod_enabled ?? true) && (
                    <label className={`flex items-start gap-3 border p-4 cursor-pointer transition-colors ${payment === "cod" ? "border-foreground" : "border-border"}`}>
                      <input type="radio" checked={payment === "cod"} onChange={() => setPayment("cod")} className="mt-1" />
                      <span>
                        <span className="block text-sm text-foreground font-medium">Cash on delivery</span>
                        <span className="block text-xs text-muted-foreground">Pay the courier when your order arrives.</span>
                      </span>
                    </label>
                  )}
                  {settings?.online_enabled && (
                    <label className={`flex items-start gap-3 border p-4 cursor-pointer transition-colors ${payment === "online" ? "border-foreground" : "border-border"}`}>
                      <input type="radio" checked={payment === "online"} onChange={() => setPayment("online")} className="mt-1" />
                      <span>
                        <span className="block text-sm text-foreground font-medium">Pay online · Razorpay</span>
                        <span className="block text-xs text-muted-foreground">
                          UPI, cards, netbanking and wallets. You'll pay securely on Razorpay before the order is confirmed.
                        </span>

                      </span>
                    </label>
                  )}
                </div>
              </section>
            </div>

            {/* Right: summary */}
            <aside className="lg:sticky lg:top-28 h-fit border border-border p-6 bg-card">
              <h2 className="font-display text-xl text-foreground mb-5">Order summary</h2>
              <dl className="space-y-2.5 text-sm">
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Subtotal</dt>
                  <dd className="text-foreground">{formatPrice(subtotal)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Delivery {matchedZone ? `· ${matchedZone.name}` : ""}</dt>
                  <dd className="text-foreground">{shippingFee > 0 ? formatPrice(shippingFee) : "Free"}</dd>
                </div>
                {handling > 0 && (
                  <div className="flex justify-between">
                    <dt className="text-muted-foreground">Handling</dt>
                    <dd className="text-foreground">{formatPrice(handling)}</dd>
                  </div>
                )}
                {tax > 0 && (
                  <div className="flex justify-between">
                    <dt className="text-muted-foreground">Tax ({settings?.tax_percent}%)</dt>
                    <dd className="text-foreground">{formatPrice(tax)}</dd>
                  </div>
                )}
                <div className="flex justify-between border-t border-border pt-3 mt-3">
                  <dt className="text-foreground font-medium">Total</dt>
                  <dd className="text-foreground font-semibold">{formatPrice(total)}</dd>
                </div>
              </dl>

              {matchedZone?.eta && (
                <p className="mt-4 flex items-center gap-2 text-xs text-muted-foreground">
                  <Truck className="h-3.5 w-3.5" /> {matchedZone.eta}
                </p>
              )}
              {!matchedZone && address.postal_code && zones.length > 0 && (
                <p className="mt-4 text-xs text-muted-foreground">
                  No delivery zone matched this postcode — the store's standard rate is applied.
                </p>
              )}

              <button
                onClick={placeOrder}
                disabled={!canPlace || placing}
                className="mt-6 w-full inline-flex items-center justify-center gap-2 text-[11px] uppercase tracking-[0.22em] font-semibold py-3.5 bg-foreground text-background disabled:opacity-40 hover:opacity-90 transition-opacity"
              >
                {placing ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Place order
              </button>
              <p className="mt-3 text-[11px] text-muted-foreground">
                Fulfilled directly by {shopName || "the curator's own store"}.
              </p>
            </aside>
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}
