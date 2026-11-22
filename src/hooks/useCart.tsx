import { createContext, useContext, useEffect, useMemo, useState, ReactNode } from "react";

export interface CartCustomization {
  /** Public URL of the design the shopper uploaded. */
  artwork_url?: string;
  /** Optional personalisation text printed with the design. */
  custom_text?: string;
  /** Print partner for made-to-order items. */
  pod?: "printify" | "printful" | "prodigi";
}

export interface CartItem {
  productId: string;
  title: string;
  image: string;
  price: number;
  ownerId: string | null;
  qty: number;
  customization?: CartCustomization;
}

interface CartCtx {
  items: CartItem[];
  ownerId: string | null;
  count: number;
  subtotal: number;
  add: (item: Omit<CartItem, "qty">, qty?: number) => { replaced: boolean };
  setQty: (productId: string, qty: number) => void;
  setCustomization: (productId: string, customization: CartCustomization) => void;
  remove: (productId: string) => void;
  clear: () => void;
}

const KEY = "cd-cart";
const Ctx = createContext<CartCtx | null>(null);

export const CartProvider = ({ children }: { children: ReactNode }) => {
  const [items, setItems] = useState<CartItem[]>(() => {
    try {
      const raw = localStorage.getItem(KEY);
      return raw ? (JSON.parse(raw) as CartItem[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify(items));
  }, [items]);

  const ownerId = items[0]?.ownerId ?? null;

  const add: CartCtx["add"] = (item, qty = 1) => {
    let replaced = false;
    setItems((prev) => {
      // A cart can only hold products from one store (one checkout, one delivery).
      if (prev.length && prev[0].ownerId !== item.ownerId) {
        replaced = true;
        return [{ ...item, qty }];
      }
      const existing = prev.find((i) => i.productId === item.productId);
      if (existing) {
        // A newly uploaded design replaces the one already on that line.
        return prev.map((i) =>
          i.productId === item.productId
            ? { ...i, qty: i.qty + qty, customization: item.customization ?? i.customization }
            : i,
        );
      }
      return [...prev, { ...item, qty }];
    });
    return { replaced };
  };

  const setQty = (productId: string, qty: number) =>
    setItems((prev) =>
      qty <= 0
        ? prev.filter((i) => i.productId !== productId)
        : prev.map((i) => (i.productId === productId ? { ...i, qty } : i)),
    );

  const remove = (productId: string) => setItems((prev) => prev.filter((i) => i.productId !== productId));
  const setCustomization = (productId: string, customization: CartCustomization) => setItems(prev=>prev.map(item=>item.productId === productId ? { ...item,customization } : item));
  const clear = () => setItems([]);

  const value = useMemo<CartCtx>(
    () => ({
      items,
      ownerId,
      count: items.reduce((n, i) => n + i.qty, 0),
      subtotal: items.reduce((n, i) => n + i.qty * i.price, 0),
      add,
      setQty,
      setCustomization,
      remove,
      clear,
    }),
    [items, ownerId],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
};

export const useCart = () => {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useCart must be used inside CartProvider");
  return ctx;
};
