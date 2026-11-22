import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Helmet } from "react-helmet-async";
import { supabase } from "@/integrations/supabase/client";
import { useCart } from "@/hooks/useCart";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import BrandHeader from "@/components/BrandHeader";
import Footer from "@/components/Footer";
import MobileBottomNav from "@/components/MobileBottomNav";
import { Button } from "@/components/ui/button";
import CustomDesignUploader from "@/components/CustomDesignUploader";
import { functionErrorMessage } from "@/lib/functionError";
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
  country: "US",
  notes: "",
};

export default function CartPage() {
  const { items, subtotal, ownerId, setQty, remove, clear, setCustomization } = useCart();
  const formatPrice = (value: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(value);
  const { user } = useAuth();
  const { toast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [zones, setZones] = useState<Zone[]>([]);
  const [settings, setSettings] = useState<StoreSettings | null>(null);
  const [shopName, setShopName] = useState<string>("");
  const [address, setAddress] = useState(emptyAddress);
  const [verifying, setVerifying] = useState(false);
  const [verificationError, setVerificationError] = useState("");
  const [placing, setPlacing] = useState(false);
  const [placed, setPlaced] = useState<{ order_number: string; total: number } | null>(null);
  const [designRequired, setDesignRequired] = useState<Record<string, boolean>>({});
  const [quote, setQuote] = useState<{ subtotal: number; shipping_fee: number; handling: number; tax: number | null; total: number; tax_note: string; discount?: number; promo_code?: string | null; promo_error?: string | null } | null>(null);
  const [promoInput, setPromoInput] = useState("");
  const [promoCode, setPromoCode] = useState("");
  const [quoting, setQuoting] = useState(false);
  const [quoteError, setQuoteError] = useState("");
  useEffect(() => {
    if (!items.length) { setDesignRequired({}); return; }
    let active = true;
    void supabase.from("products").select("id,allow_custom_design,pod_design_url").in("id",items.map(i=>i.productId)).then(({data})=>{
      if(active) setDesignRequired(Object.fromEntries((data ?? []).map(p=>[p.id,Boolean(p.allow_custom_design && !p.pod_design_url)])));
    });
    return ()=>{active=false;};
  },[items.map(i=>i.productId).join(",")]);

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
    })();
  }, [ownerId]);

  useEffect(() => {
    const email = user?.email;
    if (email && !address.customer_email) setAddress((a) => ({ ...a, customer_email: email }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const addressReady =
    address.customer_email.includes("@") &&
    address.country === "US" &&
    address.state.trim() &&
    address.customer_name.trim() &&
    address.customer_phone.trim() &&
    address.address_line1.trim() &&
    address.city.trim() &&
    /^\d{5}(-\d{4})?$/.test(address.postal_code.trim());

  const quoteKey = JSON.stringify({ ownerId, address, promoCode, items: items.map(i => ({ product_id: i.productId, quantity: i.qty })) });
  useEffect(() => {
    let active = true;
    setQuote(null); setQuoteError("");
    if (!addressReady || !ownerId || !items.length) { setQuoting(false); return; }
    setQuoting(true);
    const timer = window.setTimeout(async () => {
      try {
        const { data, error } = await supabase.functions.invoke("stripe-shop-checkout", { body: {
          action: "quote", owner_id: ownerId, request_id: crypto.randomUUID(), address, promo_code: promoCode || undefined,
          items: items.map(i => ({ product_id: i.productId, quantity: i.qty })),
        } });
        if (error || data?.error) throw new Error(data?.error || await functionErrorMessage(error, "Delivery and tax could not be calculated. Please try again."));
        if (active) setQuote(data);
      } catch (e) { if (active) setQuoteError(e instanceof Error ? e.message : "Delivery quote unavailable."); }
      finally { if (active) setQuoting(false); }
    }, 700);
    return () => { active = false; window.clearTimeout(timer); };
  }, [quoteKey]);

  const canPlace = addressReady && quote && !quoting && items.length > 0 && !items.some(i => designRequired[i.productId] && !i.customization?.artwork_url);

  const verifyPayment = async () => {
    const sessionId = searchParams.get("stripe_session");
    if (!sessionId) return;
    setVerifying(true);
    setVerificationError("");
    try {
      const { data, error } = await supabase.functions.invoke("stripe-shop-confirm", { body: { session_id: sessionId } });
      if (error || data?.error) throw new Error(data?.error || await functionErrorMessage(error, "Payment verification is unavailable. Please check again."));
      if (!data?.paid) throw new Error("Your payment is still pending. Check again shortly; do not pay again.");
      setPlaced({ order_number: data.order_number, total: data.total });
      clear();
      setSearchParams({}, { replace: true });
    } catch (e) { setVerificationError(e instanceof Error ? e.message : "Unable to confirm payment."); }
    finally { setVerifying(false); }
  };

  useEffect(() => {
    if (searchParams.get("stripe_session")) void verifyPayment();
    if (searchParams.get("payment") === "cancelled") toast({ title: "Payment cancelled", description: "Your bag is saved. No order has been confirmed." });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const placeOrder = async () => {
    if (!canPlace || !ownerId) return;
    setPlacing(true);
    try {
      const { data, error } = await supabase.functions.invoke("stripe-shop-checkout", { body: {
        owner_id: ownerId, request_id: crypto.randomUUID(), address, promo_code: quote?.promo_code || undefined,
        items: items.map(i => ({ product_id: i.productId, quantity: i.qty,
          customization: { artwork_url: i.customization?.artwork_url, custom_text: i.customization?.custom_text } })),
      } });
      if (error || data?.error) throw new Error(data?.error || await functionErrorMessage(error, "Could not start Stripe checkout. Please try again."));
      const target = new URL(data.url);
      if (target.protocol !== "https:" || target.hostname !== "checkout.stripe.com") throw new Error("Invalid payment link.");
      window.location.assign(target.href);
    } catch (e) {
      toast({ title: "Could not start payment", description: e instanceof Error ? e.message : "Please try again.", variant: "destructive" });
    } finally { setPlacing(false); }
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
          {placed ? "Order confirmed" : "Your bag"}
        </h1>

        {verifying || verificationError ? (
          <section className="max-w-lg border border-border p-8" aria-live="polite">
            {verifying ? <p className="flex gap-2 items-center"><Loader2 className="h-4 w-4 animate-spin" /> Verifying your payment…</p> : <><p className="text-destructive mb-4">{verificationError}</p><Button onClick={verifyPayment}>Check payment</Button></>}
          </section>
        ) : placed ? (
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
                      {designRequired[i.productId] && <div className="mt-3"><CustomDesignUploader productImage={i.image} artworkUrl={i.customization?.artwork_url ?? null} customText={i.customization?.custom_text ?? ""} onArtwork={url=>setCustomization(i.productId,{ ...i.customization,artwork_url:url ?? undefined })} onText={text=>setCustomization(i.productId,{ ...i.customization,custom_text:text })} /></div>}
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
                  {field("Email", "customer_email", { type: "email", required: true })}
                  <div className="text-sm text-muted-foreground self-center">United States · USD</div>
                  <div className="sm:col-span-2">{field("Address line 1", "address_line1", { required: true })}</div>
                  <div className="sm:col-span-2">{field("Address line 2", "address_line2")}</div>
                  {field("City", "city", { required: true })}
                  {field("State / Region", "state", { required: true })}
                  {field("Postal code", "postal_code", { required: true })}
                  <div className="sm:col-span-2">{field("Delivery notes", "notes")}</div>
                </div>
              </section>

              <section>
                <h2 className="font-display text-xl text-foreground mb-4">Payment method</h2>
                <p className="text-sm font-medium text-foreground">Pay securely with Stripe</p>
                <p className="text-xs text-muted-foreground mt-2">Cards and available wallets. Payment is required before your order is confirmed.</p>
              </section>
            </div>

            {/* Right: summary */}
            <aside className="lg:sticky lg:top-28 h-fit border border-border p-6 bg-card">
              <h2 className="font-display text-xl text-foreground mb-5">Order summary</h2>
              <dl className="space-y-2.5 text-sm">
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Subtotal</dt>
                  <dd className="text-foreground">{formatPrice(quote?.subtotal ?? subtotal)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Delivery</dt>
                  <dd className="text-foreground">{quote ? formatPrice(quote.shipping_fee - quote.handling) : quoting ? "Calculating…" : "Awaiting address"}</dd>
                </div>
                {quote && (quote.discount ?? 0) > 0 && (
                  <div className="flex justify-between">
                    <dt className="text-muted-foreground">Promo {quote.promo_code}</dt>
                    <dd className="text-foreground">−{formatPrice(quote.discount ?? 0)}</dd>
                  </div>
                )}
                {quote && quote.handling > 0 && (
                  <div className="flex justify-between">
                    <dt className="text-muted-foreground">Handling</dt>
                    <dd className="text-foreground">{formatPrice(quote.handling)}</dd>
                  </div>
                )}
                  <div className="flex justify-between">
                    <dt className="text-muted-foreground">Estimated sales tax</dt>
                    <dd className="text-foreground">{quote ? quote.tax === null ? "Confirmed at payment" : formatPrice(quote.tax) : quoting ? "Calculating…" : "Awaiting address"}</dd>
                  </div>
                <div className="flex justify-between border-t border-border pt-3 mt-3">
                  <dt className="text-foreground font-medium">{quote ? quote.tax === null ? "Total before tax" : "Estimated total" : "Subtotal before delivery & tax"}</dt>
                  <dd className="text-foreground font-semibold">{formatPrice(quote?.total ?? subtotal)}</dd>
                </div>
              </dl>

              <form
                className="mt-5 flex gap-2"
                onSubmit={(e) => { e.preventDefault(); setPromoCode(promoInput.trim().toUpperCase()); }}
              >
                <label htmlFor="promo-code" className="sr-only">Promo code</label>
                <input
                  id="promo-code"
                  value={promoInput}
                  onChange={(e) => setPromoInput(e.target.value.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 30))}
                  placeholder="Promo code"
                  autoComplete="off"
                  className="min-w-0 flex-1 px-3 py-2 bg-secondary/50 border border-border text-sm uppercase text-foreground focus:outline-none focus:border-foreground"
                />
                {promoCode ? (
                  <Button type="button" variant="outline" onClick={() => { setPromoCode(""); setPromoInput(""); }}>Remove</Button>
                ) : (
                  <Button type="submit" variant="outline" disabled={!promoInput.trim()}>Apply</Button>
                )}
              </form>
              {promoCode && !quote && !quoting && (
                <p className="mt-2 text-xs text-muted-foreground">Your code is checked once the delivery address is complete.</p>
              )}
              {quote?.promo_error && <p role="alert" className="mt-2 text-xs text-destructive">{quote.promo_error}</p>}
              {quote?.promo_code && (quote.discount ?? 0) > 0 && <p className="mt-2 text-xs text-foreground">Code {quote.promo_code} applied.</p>}

              {quoteError && <p role="alert" className="mt-4 text-xs text-destructive">{quoteError}</p>}
              {quote?.tax_note && <p className="mt-4 text-xs text-muted-foreground">{quote.tax_note}</p>}

              <Button
                onClick={placeOrder}
                disabled={!canPlace || placing}
                className="mt-6 w-full inline-flex items-center justify-center gap-2 text-[11px] uppercase tracking-[0.22em] font-semibold py-3.5 bg-foreground text-background disabled:opacity-40 hover:opacity-90 transition-opacity"
              >
                {placing ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Pay with Stripe
              </Button>
              <p className="mt-3 text-xs text-muted-foreground">Sales tax is calculated at Stripe checkout. Final prices are verified before payment.</p>
              <p className="mt-3 text-[11px] text-muted-foreground">
                Fulfilled directly by {shopName || "the curator's own store"}.
              </p>
            </aside>
          </div>
        )}
      </main>

      <Footer />
      <MobileBottomNav />
    </div>
  );
}
