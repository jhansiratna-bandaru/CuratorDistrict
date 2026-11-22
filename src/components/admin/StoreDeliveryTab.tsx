import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { Loader2, Plus, Trash2, Truck } from "lucide-react";

interface Props {
  ownerId: string;
}

interface Zone {
  id?: string;
  owner_id: string;
  name: string;
  regions: string[];
  postcode_prefixes: string[];
  rate: number;
  free_over: number | null;
  eta: string;
  is_active: boolean;
  display_order: number;
}

const blankZone = (ownerId: string, order: number): Zone => ({
  owner_id: ownerId,
  name: "",
  regions: [],
  postcode_prefixes: [],
  rate: 0,
  free_over: null,
  eta: "",
  is_active: true,
  display_order: order,
});

/** Delivery charges, zones and order-tracking setup for own stores. */
const StoreDeliveryTab = ({ ownerId }: Props) => {
  const { toast } = useToast();
  const [zones, setZones] = useState<Zone[]>([]);
  const [settings, setSettings] = useState({
    cod_enabled: false,
    online_enabled: true,
    tax_percent: 0,
    handling_fee: 0,
    default_rate: 0,
    tracking_note: "",
    return_policy: "",
    support_phone: "",
    support_email: "",
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      setLoading(true);
      const [{ data: z }, { data: s }] = await Promise.all([
        supabase.from("shipping_zones").select("*").eq("owner_id", ownerId).order("display_order"),
        supabase.from("store_settings").select("*").eq("owner_id", ownerId).maybeSingle(),
      ]);
      setZones(((z as any) ?? []).map((r: any) => ({ ...r, eta: r.eta ?? "" })));
      if (s) {
        const r = s as any;
        setSettings({
          cod_enabled: false,
          online_enabled: true,
          tax_percent: 0,
          handling_fee: Number(r.handling_fee),
          default_rate: Number(r.default_rate),
          tracking_note: r.tracking_note ?? "",
          return_policy: r.return_policy ?? "",
          support_phone: r.support_phone ?? "",
          support_email: r.support_email ?? "",
        });
      }
      setLoading(false);
    })();
  }, [ownerId]);

  const saveSettings = async () => {
    setSaving(true);
    const { error } = await supabase
      .from("store_settings")
      .upsert({ owner_id: ownerId, ...settings, cod_enabled: false, online_enabled: true, tax_percent: 0 } as any, { onConflict: "owner_id" });
    setSaving(false);
    toast(
      error
        ? { title: "Could not save", description: error.message, variant: "destructive" }
        : { title: "✅ Store settings saved" },
    );
  };

  const saveZone = async (zone: Zone, idx: number) => {
    if (!zone.name.trim()) {
      toast({ title: "Zone needs a name", variant: "destructive" });
      return;
    }
    const payload = { ...zone, eta: zone.eta || null };
    const { data, error } = await supabase
      .from("shipping_zones")
      .upsert(payload as any)
      .select()
      .single();
    if (error) {
      toast({ title: "Could not save zone", description: error.message, variant: "destructive" });
      return;
    }
    setZones((prev) => prev.map((z, i) => (i === idx ? { ...(data as any), eta: (data as any).eta ?? "" } : z)));
    toast({ title: `✅ Zone "${zone.name}" saved` });
  };

  const deleteZone = async (zone: Zone, idx: number) => {
    if (zone.id) {
      if (!window.confirm(`Delete the "${zone.name || "unnamed"}" delivery zone?`)) return;
      const { error } = await supabase.from("shipping_zones").delete().eq("id", zone.id);
      if (error) { toast({ title: "Could not delete zone", description: error.message, variant: "destructive" }); return; }
    }
    setZones((prev) => prev.filter((_, i) => i !== idx));
  };

  const patchZone = (idx: number, values: Partial<Zone>) =>
    setZones((prev) => prev.map((z, i) => (i === idx ? { ...z, ...values } : z)));

  if (loading)
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground py-10 justify-center">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading delivery setup…
      </div>
    );

  return (
    <div className="space-y-8">
      {/* Store settings */}
      <section className="bg-card rounded-2xl border border-border p-5">
        <h3 className="text-base font-bold text-foreground mb-4 flex items-center gap-2">
          <Truck className="h-4 w-4" /> Checkout & payment
        </h3>
        <div className="grid sm:grid-cols-2 gap-4">
          <p className="sm:col-span-2 text-sm text-foreground">Stripe online payment · USD · United States</p>
          {([
            ["default_rate", "Standard delivery rate", "Used when no zone matches"],
            ["handling_fee", "Handling fee", "Added to every order"],
          ] as const).map(([key, label, hint]) => (
            <div key={key}>
              <label className="block text-xs font-medium text-muted-foreground mb-1.5">{label}</label>
              <input
                type="number"
                step="0.01"
                value={settings[key]}
                onChange={(e) => setSettings({ ...settings, [key]: Number(e.target.value) })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground"
              />
              <p className="text-[10px] text-muted-foreground mt-1">{hint}</p>
            </div>
          ))}

          {([
            ["support_phone", "Support phone"],
            ["support_email", "Support email"],
          ] as const).map(([key, label]) => (
            <div key={key}>
              <label className="block text-xs font-medium text-muted-foreground mb-1.5">{label}</label>
              <input
                value={settings[key]}
                onChange={(e) => setSettings({ ...settings, [key]: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground"
              />
            </div>
          ))}

          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-muted-foreground mb-1.5">Order tracking note (shown to buyers)</label>
            <textarea
              value={settings.tracking_note}
              onChange={(e) => setSettings({ ...settings, tracking_note: e.target.value })}
              rows={2}
              placeholder="We ship within 24h and send a tracking link over WhatsApp."
              className="w-full px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-muted-foreground mb-1.5">Return policy</label>
            <textarea
              value={settings.return_policy}
              onChange={(e) => setSettings({ ...settings, return_policy: e.target.value })}
              rows={2}
              className="w-full px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground"
            />
          </div>
        </div>
        <Button
          onClick={saveSettings}
          disabled={saving}
          className="mt-4 px-4 py-2.5 rounded-xl bg-primary text-primary-foreground text-sm font-semibold disabled:opacity-50"
        >
          {saving ? "Saving…" : "Save settings"}
        </Button>
      </section>

      {/* Zones */}
      <section className="bg-card rounded-2xl border border-border p-5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-base font-bold text-foreground">Delivery zones</h3>
          <Button
            onClick={() => setZones([...zones, blankZone(ownerId, zones.length)])}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-secondary border border-border text-xs font-medium text-foreground"
          >
            <Plus className="h-3.5 w-3.5" /> Add zone
          </Button>
        </div>

        {zones.length === 0 && (
          <p className="text-sm text-muted-foreground">
            No zones yet — every order uses your standard delivery rate.
          </p>
        )}

        <div className="space-y-4">
          {zones.map((z, idx) => (
            <div key={z.id ?? `new-${idx}`} className="border border-border rounded-xl p-4 grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-muted-foreground mb-1">Zone name</label>
                <input
                  value={z.name}
                  onChange={(e) => patchZone(idx, { name: e.target.value })}
                  placeholder="Metro cities"
                  className="w-full px-3 py-2 rounded-lg bg-secondary border border-border text-sm text-foreground"
                />
              </div>
              <div>
                <label className="block text-[11px] text-muted-foreground mb-1">Delivery time</label>
                <input
                  value={z.eta}
                  onChange={(e) => patchZone(idx, { eta: e.target.value })}
                  placeholder="2–4 business days"
                  className="w-full px-3 py-2 rounded-lg bg-secondary border border-border text-sm text-foreground"
                />
              </div>
              <div>
                <label className="block text-[11px] text-muted-foreground mb-1">Regions / cities (comma separated)</label>
                <input
                  defaultValue={z.regions.join(", ")}
                  onBlur={(e) => patchZone(idx, { regions: e.target.value.split(",").map((s) => s.trim()).filter(Boolean) })}
                  placeholder="Karnataka, Mumbai, Delhi"
                  className="w-full px-3 py-2 rounded-lg bg-secondary border border-border text-sm text-foreground"
                />
              </div>
              <div>
                <label className="block text-[11px] text-muted-foreground mb-1">Postcode prefixes (comma separated)</label>
                <input
                  defaultValue={z.postcode_prefixes.join(", ")}
                  onBlur={(e) => patchZone(idx, { postcode_prefixes: e.target.value.split(",").map((s) => s.trim()).filter(Boolean) })}
                  placeholder="560, 400, 110"
                  className="w-full px-3 py-2 rounded-lg bg-secondary border border-border text-sm text-foreground"
                />
              </div>
              <div>
                <label className="block text-[11px] text-muted-foreground mb-1">Delivery charge</label>
                <input
                  type="number"
                  step="0.01"
                  value={z.rate}
                  onChange={(e) => patchZone(idx, { rate: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-lg bg-secondary border border-border text-sm text-foreground"
                />
              </div>
              <div>
                <label className="block text-[11px] text-muted-foreground mb-1">Free delivery over (blank = never)</label>
                <input
                  type="number"
                  step="0.01"
                  value={z.free_over ?? ""}
                  onChange={(e) => patchZone(idx, { free_over: e.target.value === "" ? null : Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-lg bg-secondary border border-border text-sm text-foreground"
                />
              </div>
              <div className="sm:col-span-2 flex items-center justify-between">
                <label className="flex items-center gap-2 text-xs text-muted-foreground">
                  <input type="checkbox" checked={z.is_active} onChange={(e) => patchZone(idx, { is_active: e.target.checked })} />
                  Active
                </label>
                <div className="flex items-center gap-2">
                  <Button
                    onClick={() => deleteZone(z, idx)}
                    className="p-2 rounded-lg text-muted-foreground hover:text-destructive"
                    aria-label="Delete zone"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                  <Button
                    onClick={() => saveZone(z, idx)}
                    className="px-3 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-semibold"
                  >
                    Save zone
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};

export default StoreDeliveryTab;
