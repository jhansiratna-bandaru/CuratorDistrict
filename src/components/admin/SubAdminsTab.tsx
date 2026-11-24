import { PUBLIC_SITE_URL } from "@/lib/shareUrl";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { PAGE_OPTIONS } from "@/hooks/useSubadmin";
import { Loader2, Plus, Trash2, Edit, Power, KeyRound } from "lucide-react";

interface Row {
  user_id: string;
  display_name: string;
  shop_slug: string;
  amazon_tag: string | null;
  store_type: "affiliate" | "own";
  allowed_pages: string[];
  is_customizable?: boolean;
  pod_catalogue_mode?: "approved" | "all";
  is_active: boolean;
  created_at: string;
}

export default function SubAdminsTab() {
  const { toast } = useToast();
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Row | null>(null);
  const [emails, setEmails] = useState<Record<string, string>>({});

  const [form, setForm] = useState({
    email: "",
    password: "",
    display_name: "",
    shop_slug: "",
    amazon_tag: "",
    store_type: "affiliate" as "affiliate" | "own",
    is_customizable: false,
    pod_catalogue_mode: "approved" as "approved" | "all",
    allowed_pages: ["products", "social", "analytics", "socials"] as string[],
  });

  const reset = () => {
    setForm({ email: "", password: "", display_name: "", shop_slug: "", amazon_tag: "", store_type: "affiliate", is_customizable: false, pod_catalogue_mode: "approved", allowed_pages: ["products", "social", "analytics", "socials"] });
    setEditing(null);
    setShowForm(false);
  };

  const load = async () => {
    setLoading(true);
    const { data, error } = await supabase.from("subadmin_profiles").select("*").order("created_at", { ascending: false });
    if (error) toast({ title: "Couldn't load shops", description: error.message, variant: "destructive" });
    else setRows((data as any) ?? []);
    setLoading(false);
    const { data: em } = await supabase.functions.invoke("manage-subadmin", { body: { action: "list_emails" } });
    setEmails((em as any)?.emails ?? {});
  };

  useEffect(() => { load(); }, []);

  const togglePage = (id: string) => {
    setForm((f) => ({
      ...f,
      allowed_pages: f.allowed_pages.includes(id) ? f.allowed_pages.filter((p) => p !== id) : [...f.allowed_pages, id],
    }));
  };

  const handleSave = async () => {
    setBusy(true);
    try {
      if (editing) {
        const newEmail = form.email.trim() && form.email.trim().toLowerCase() !== (emails[editing.user_id] ?? "").toLowerCase() ? form.email.trim() : undefined;
        const { data: upd, error } = await supabase.functions.invoke("manage-subadmin", {
          body: {
            action: "update",
            user_id: editing.user_id,
            email: newEmail,
            display_name: form.display_name,
            shop_slug: form.shop_slug,
            amazon_tag: form.amazon_tag,
            store_type: form.store_type,
            is_customizable: form.is_customizable,
            pod_catalogue_mode: form.pod_catalogue_mode,
            allowed_pages: form.allowed_pages,
            password: form.password || undefined,
          },
        });
        if (error) throw error;
        if ((upd as any)?.error) throw new Error((upd as any).error);
        toast({ title: "Sub-admin updated", description: newEmail ? `They now sign in with ${newEmail}` : undefined });
      } else {
        const { data, error } = await supabase.functions.invoke("manage-subadmin", {
          body: { action: "create", ...form },
        });
        if (error) throw error;
        if ((data as any)?.error) throw new Error((data as any).error);
        toast({ title: "Sub-admin created", description: `${form.email} can now log in at /admin/login` });
      }
      reset();
      await load();
    } catch (e: any) {
      toast({ title: "Error", description: e.message ?? String(e), variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (uid: string) => {
    if (!confirm("Delete this sub-admin? Their products will be transferred to main admin.")) return;
    const { error } = await supabase.functions.invoke("manage-subadmin", { body: { action: "delete", user_id: uid } });
    if (error) { toast({ title: "Error", description: error.message, variant: "destructive" }); return; }
    toast({ title: "Shop deleted" });
    load();
  };

  const handleToggleActive = async (r: Row) => {
    const { data, error } = await supabase.functions.invoke("manage-subadmin", { body: { action: "update", user_id: r.user_id, is_active: !r.is_active } });
    if (error || (data as any)?.error) { toast({ title: "Couldn't change the shop", description: (data as any)?.error || error?.message, variant: "destructive" }); return; }
    toast({ title: r.is_active ? "Shop turned off" : "Shop turned on" });
    load();
  };

  const startEdit = (r: Row) => {
    setEditing(r);
    setForm({
      email: emails[r.user_id] ?? "", password: "",
      display_name: r.display_name,
      shop_slug: r.shop_slug,
      amazon_tag: r.amazon_tag ?? "",
      store_type: (r.store_type ?? "affiliate") as "affiliate" | "own",
      is_customizable: !!r.is_customizable,
      pod_catalogue_mode: r.pod_catalogue_mode === "all" ? "all" : "approved",
      allowed_pages: r.allowed_pages,
    });
    setShowForm(true);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-foreground">Shops</h2>
          <p className="text-sm text-muted-foreground">Create sub-shops with their own Amazon Associates tag.</p>
        </div>
        <button onClick={() => { reset(); setShowForm(true); }} className="bg-primary text-primary-foreground px-4 py-2 rounded-xl text-sm font-semibold flex items-center gap-2 hover:opacity-90">
          <Plus className="h-4 w-4" /> New shop
        </button>
      </div>

      {showForm && (
        <div className="bg-card border border-border rounded-2xl p-5 space-y-4">
          <h3 className="font-semibold text-foreground">{editing ? "Edit Sub-Admin" : "Create Sub-Admin"}</h3>
          {!editing && (
            <div className="bg-secondary/40 border border-border rounded-xl p-3 space-y-3">
              <p className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">Login credentials</p>
              <div>
                <label className="text-xs font-medium text-foreground mb-1 block">Email address *</label>
                <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="subadmin@example.com" autoComplete="off" className="w-full px-3.5 py-2.5 rounded-xl bg-background border border-border text-sm text-foreground" />
                <p className="text-[10px] text-muted-foreground mt-1">Sub-admin will use this email to sign in at /admin/login</p>
              </div>
              <div>
                <label className="text-xs font-medium text-foreground mb-1 block">Password *</label>
                <input type="text" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="min 6 characters" autoComplete="new-password" className="w-full px-3.5 py-2.5 rounded-xl bg-background border border-border text-sm text-foreground" />
              </div>
            </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">Display Name *</label>
              <input value={form.display_name} onChange={(e) => setForm({ ...form, display_name: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground" />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">Shop Slug *</label>
              <input value={form.shop_slug} onChange={(e) => setForm({ ...form, shop_slug: e.target.value })} placeholder="e.g. acme" className="w-full px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground" />
              <p className="text-[10px] text-muted-foreground mt-1">Public address: {PUBLIC_SITE_URL.replace("https://", "")}/shop/{form.shop_slug || "..."}</p>
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">Store Type *</label>
              <select
                value={form.store_type}
                onChange={(e) => setForm({ ...form, store_type: e.target.value as "affiliate" | "own" })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground"
              >
                <option value="affiliate">Affiliated store (earns via affiliate links)</option>
                <option value="own">Own store (sells & ships their own products)</option>
              </select>
              <p className="text-[10px] text-muted-foreground mt-1">
                {form.store_type === "own"
                  ? "Unlocks Orders & Delivery pages in their login. Shoppers see Buy Now and checkout."
                  : "Shoppers are sent to the affiliate retailer with this curator's tag."}
              </p>
            </div>
            <label className="md:col-span-2 flex items-start gap-2 rounded-xl border border-border p-3 text-sm text-foreground">
              <input type="checkbox" className="mt-1" checked={form.is_customizable} onChange={(e) => setForm({ ...form, is_customizable: e.target.checked, store_type: e.target.checked ? "own" : form.store_type })} />
              <span>
                <span className="font-medium">Customizable products (print on demand)</span>
                <span className="block text-[11px] text-muted-foreground">This store can add made-to-order items from Printify / Printful with designs. Orders route to the print partner. Turning this on makes it an own store.</span>
              </span>
            </label>
            {form.is_customizable && (
              <div className="md:col-span-2">
                <label htmlFor="pod-catalogue-mode" className="mb-1 block text-xs font-medium text-muted-foreground">Print-on-demand catalogue</label>
                <select id="pod-catalogue-mode" value={form.pod_catalogue_mode} onChange={(e) => setForm({ ...form, pod_catalogue_mode: e.target.value as "approved" | "all" })} className="w-full rounded-lg border border-border bg-secondary px-3 py-2.5 text-sm text-foreground">
                  <option value="approved">Admin - Approved Catalogue</option>
                  <option value="all">All Available</option>
                </select>
              </div>
            )}
            <div>
              <label className="text-xs font-medium text-muted-foreground mb-1 block">Amazon Associates Tag</label>
              <input value={form.amazon_tag} onChange={(e) => setForm({ ...form, amazon_tag: e.target.value })} placeholder="yourtag-20" disabled={form.store_type === "own"} className="w-full px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground disabled:opacity-50" />
            </div>
            {editing && (
              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1 block">Registered email (login)</label>
                <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder={emails[editing.user_id] ? "" : "Loading…"} className="w-full px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground" />
                <p className="text-[10px] text-muted-foreground mt-1">Change this to update the email they sign in with.</p>
              </div>
            )}
            {editing && (
              <div>
                <label className="text-xs font-medium text-muted-foreground mb-1 block">New Password (leave blank to keep)</label>
                <input type="text" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground" />
              </div>
            )}
          </div>

          <div>
            <label className="text-xs font-medium text-muted-foreground mb-2 block">Allowed Pages</label>
            <div className="flex flex-wrap gap-2">
              {PAGE_OPTIONS.map((p) => (
                <button key={p.id} type="button" onClick={() => togglePage(p.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${form.allowed_pages.includes(p.id) ? "bg-primary text-primary-foreground border-primary" : "bg-secondary text-muted-foreground border-border"}`}>
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex gap-2 pt-2">
            <button onClick={handleSave} disabled={busy} className="bg-primary text-primary-foreground px-4 py-2 rounded-xl text-sm font-semibold flex items-center gap-2 disabled:opacity-50">
              {busy && <Loader2 className="h-4 w-4 animate-spin" />} {editing ? "Save Changes" : "Create"}
            </button>
            <button onClick={reset} className="px-4 py-2 rounded-xl text-sm font-semibold bg-secondary text-foreground">Cancel</button>
          </div>
        </div>
      )}

      <div className="bg-card border border-border rounded-2xl overflow-hidden">
        {loading ? (
          <div className="p-6 text-sm text-muted-foreground">Loading…</div>
        ) : rows.length === 0 ? (
          <div className="p-6 text-sm text-muted-foreground">No shops yet.</div>
        ) : (
          <div className="overflow-x-auto"><table className="w-full min-w-[720px] text-sm">
            <thead className="bg-secondary text-muted-foreground text-xs">
              <tr>
                <th className="text-left p-3">Name</th>
                <th className="text-left p-3">Shop</th>
                <th className="text-left p-3">Type</th>
                <th className="text-left p-3">Amazon Tag</th>
                <th className="text-left p-3">Pages</th>
                <th className="text-left p-3">Status</th>
                <th className="text-right p-3">Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.user_id} className="border-t border-border">
                  <td className="p-3 font-medium text-foreground">{r.display_name}<div className="text-xs font-normal text-muted-foreground">{emails[r.user_id] ?? ""}</div></td>
                  <td className="p-3 text-muted-foreground">/shop/{r.shop_slug}</td>
                  <td className="p-3">
                    <span className={`text-[10px] px-2 py-1 rounded-full ${r.store_type === "own" ? "bg-primary/15 text-primary" : "bg-secondary text-muted-foreground"}`}>
                      {r.store_type === "own" ? "Own store" : "Affiliate"}
                    </span>
                    {r.is_customizable && <span className="ml-1 text-[10px] px-2 py-1 rounded-full bg-accent text-accent-foreground">Customizable</span>}
                    {r.is_customizable && <div className="mt-1 text-[10px] text-muted-foreground">{r.pod_catalogue_mode === "all" ? "All Available" : "Admin - Approved Catalogue"}</div>}
                  </td>
                  <td className="p-3 text-muted-foreground">{r.amazon_tag || "—"}</td>
                  <td className="p-3 text-xs text-muted-foreground">{r.allowed_pages.join(", ")}</td>
                  <td className="p-3">
                    <span className={`text-xs px-2 py-1 rounded-full ${r.is_active ? "bg-deal-green/15 text-deal-green" : "bg-secondary text-muted-foreground"}`}>
                      {r.is_active ? "Active" : "Disabled"}
                    </span>
                  </td>
                  <td className="p-3 text-right">
                    <div className="inline-flex gap-1">
                      <button onClick={() => handleToggleActive(r)} className="p-2 rounded-lg hover:bg-secondary" title="Toggle active"><Power className="h-4 w-4" /></button>
                      <button onClick={() => startEdit(r)} className="p-2 rounded-lg hover:bg-secondary" title="Edit"><Edit className="h-4 w-4" /></button>
                      <button onClick={() => handleDelete(r.user_id)} className="p-2 rounded-lg hover:bg-destructive/15 text-destructive" title="Delete"><Trash2 className="h-4 w-4" /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table></div>
        )}
      </div>
    </div>
  );
}
