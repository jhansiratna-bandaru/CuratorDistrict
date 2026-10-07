/**
 * BrandSelect — dropdown listing brands so a product can be tagged to a brand
 * at creation/edit time. Used by the admin add-product forms.
 */
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type Brand = { id: string; name: string; logo_url: string | null };

export const useBrandsList = () =>
  useQuery({
    queryKey: ["brands", "list"],
    queryFn: async (): Promise<Brand[]> => {
      const { data } = await supabase
        .from("brands" as any)
        .select("id, name, logo_url")
        .order("name");
      return ((data || []) as any[]).map((b) => ({ id: b.id, name: b.name, logo_url: b.logo_url ?? null }));
    },
  });

interface BrandSelectProps {
  value: string;
  onChange: (v: string) => void;
  label?: string;
}

const BrandSelect = ({ value, onChange, label = "Brand" }: BrandSelectProps) => {
  const { data: brands } = useBrandsList();
  return (
    <div>
      <label className="text-xs font-medium text-muted-foreground mb-1 block">{label}</label>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 text-foreground"
      >
        <option value="">— No brand —</option>
        {(brands || []).map((b) => (
          <option key={b.id} value={b.id}>{b.name}</option>
        ))}
      </select>
    </div>
  );
};

export default BrandSelect;
