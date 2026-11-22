import { Store } from "lucide-react";
import type { ShopRow } from "@/hooks/useManagedShops";

interface Props {
  shops: ShopRow[];
  value: string;
  onChange: (id: string) => void;
  onManage: () => void;
}

export default function AdminShopPicker({ shops, value, onChange, onManage }: Props) {
  return (
    <div className="flex flex-wrap items-center gap-2 mb-4 p-3 rounded-xl border border-border bg-card">
      <Store className="w-4 h-4 text-muted-foreground" />
      <label htmlFor="admin-shop-picker" className="text-sm font-medium text-foreground">Adding to shop</label>
      <select
        id="admin-shop-picker"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="min-w-[12rem] px-3 py-2 rounded-lg bg-secondary border border-border text-sm text-foreground"
      >
        {shops.length === 0 && <option value="">Main shop (default)</option>}
        {shops.map((s) => (
          <option key={s.user_id} value={s.user_id}>{s.display_name || s.shop_slug}</option>
        ))}
      </select>
      <button onClick={onManage} className="text-xs underline text-muted-foreground">Manage shop list</button>
    </div>
  );
}
