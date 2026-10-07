const SCRIPT_SRC = "https://checkout.razorpay.com/v1/checkout.js";

export const loadRazorpay = (): Promise<boolean> =>
  new Promise((resolve) => {
    if (typeof window === "undefined") return resolve(false);
    if ((window as any).Razorpay) return resolve(true);
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${SCRIPT_SRC}"]`);
    if (existing) {
      existing.addEventListener("load", () => resolve(true));
      existing.addEventListener("error", () => resolve(false));
      return;
    }
    const s = document.createElement("script");
    s.src = SCRIPT_SRC;
    s.async = true;
    s.onload = () => resolve(true);
    s.onerror = () => resolve(false);
    document.body.appendChild(s);
  });

export interface RazorpaySession {
  key_id: string;
  razorpay_order_id: string;
  amount: number;
  currency: string;
  order_number: string;
  prefill: { name: string; email: string; contact: string };
}

export const openRazorpayCheckout = (
  session: RazorpaySession,
  opts: {
    name: string;
    description?: string;
    onSuccess: (r: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => void;
    onDismiss: () => void;
  },
) => {
  const rzp = new (window as any).Razorpay({
    key: session.key_id,
    amount: session.amount,
    currency: session.currency,
    order_id: session.razorpay_order_id,
    name: opts.name,
    description: opts.description ?? `Order ${session.order_number}`,
    prefill: session.prefill,
    theme: { color: "#1b1b1b" },
    modal: { ondismiss: opts.onDismiss },
    handler: opts.onSuccess,
  });
  rzp.on("payment.failed", (res: any) => {
    console.error("razorpay payment failed", res?.error);
  });
  rzp.open();
};
