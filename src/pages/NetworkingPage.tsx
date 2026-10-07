import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import BrandHeader from "@/components/BrandHeader";
import Footer from "@/components/Footer";
import MobileBottomNav from "@/components/MobileBottomNav";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { loadProfiles } from "@/lib/liveCommunity";
import { Network, Handshake, Check, X, Loader2, Store, Search, UserPlus } from "lucide-react";

const NICHES = ["Fashion", "Beauty", "Home", "Tech", "Fitness", "Travel", "Food", "Parenting", "Gaming", "Pets"];
const LOOKING_FOR = ["Collabs", "Co-hosting live shows", "Cross-promotion", "Brand deals", "Product bundles", "Mentoring"];

type NetProfile = {
  user_id: string;
  headline: string | null;
  bio: string | null;
  niches: string[];
  looking_for: string[];
  open_to_collab: boolean;
  location: string | null;
  website: string | null;
  is_visible: boolean;
};

export default function NetworkingPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [niche, setNiche] = useState<string | null>(null);
  const [onlyOpen, setOnlyOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [pitch, setPitch] = useState<{ to: string; name: string; message: string } | null>(null);
  const [form, setForm] = useState<NetProfile>({
    user_id: "",
    headline: "",
    bio: "",
    niches: [],
    looking_for: [],
    open_to_collab: true,
    location: "",
    website: "",
    is_visible: true,
  });

  const { data, isLoading } = useQuery({
    queryKey: ["network-directory"],
    queryFn: async () => {
      const { data: rows } = await supabase
        .from("network_profiles")
        .select("*")
        .eq("is_visible", true)
        .order("updated_at", { ascending: false });
      const list = (rows ?? []) as NetProfile[];
      const profs = await loadProfiles(supabase, list.map((r) => r.user_id));
      const { data: shops } = await supabase
        .from("subadmin_profiles")
        .select("user_id, display_name, shop_slug, avatar_url, tagline, follower_count")
        .eq("is_active", true);
      const shopMap: Record<string, any> = {};
      (shops ?? []).forEach((s: any) => (shopMap[s.user_id] = s));
      return list.map((r) => ({ ...r, profile: profs[r.user_id] ?? null, shop: shopMap[r.user_id] ?? null }));
    },
  });

  const { data: connections } = useQuery({
    queryKey: ["network-connections", user?.id],
    queryFn: async () => {
      const { data } = await supabase.from("network_connections").select("*");
      const rows = data ?? [];
      const profs = await loadProfiles(supabase, rows.flatMap((r: any) => [r.requester_id, r.addressee_id]));
      return rows.map((r: any) => ({ ...r, profiles: profs }));
    },
    enabled: !!user,
  });

  const myProfile = useMemo(() => (data ?? []).find((p: any) => p.user_id === user?.id) ?? null, [data, user]);

  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data } = await supabase.from("network_profiles").select("*").eq("user_id", user.id).maybeSingle();
      if (data) setForm(data as NetProfile);
      else setForm((f) => ({ ...f, user_id: user.id }));
    })();
  }, [user]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data ?? []).filter((p: any) => {
      if (onlyOpen && !p.open_to_collab) return false;
      if (niche && !p.niches?.includes(niche)) return false;
      if (!q) return true;
      return `${p.profile?.display_name ?? ""} ${p.headline ?? ""} ${p.bio ?? ""} ${(p.niches ?? []).join(" ")}`.toLowerCase().includes(q);
    });
  }, [data, search, niche, onlyOpen]);

  const statusWith = (id: string) =>
    (connections ?? []).find((c: any) => c.requester_id === id || c.addressee_id === id) ?? null;

  const saveProfile = async () => {
    if (!user) return navigate("/login");
    setSaving(true);
    const payload = {
      user_id: user.id,
      headline: form.headline?.trim() || null,
      bio: form.bio?.trim() || null,
      niches: form.niches,
      looking_for: form.looking_for,
      open_to_collab: form.open_to_collab,
      location: form.location?.trim() || null,
      website: form.website?.trim() || null,
      is_visible: form.is_visible,
    };
    const { error } = await supabase.from("network_profiles").upsert(payload, { onConflict: "user_id" });
    setSaving(false);
    if (error) return toast({ title: "Couldn't save", description: error.message, variant: "destructive" });
    setEditing(false);
    toast({ title: "Your networking profile is live" });
    qc.invalidateQueries({ queryKey: ["network-directory"] });
  };

  const sendRequest = async () => {
    if (!user || !pitch) return;
    const { error } = await supabase.from("network_connections").insert({
      requester_id: user.id,
      addressee_id: pitch.to,
      message: pitch.message.trim() || null,
    });
    if (error) return toast({ title: "Couldn't send", description: error.message, variant: "destructive" });
    setPitch(null);
    toast({ title: "Request sent", description: `${pitch.name} will see your message.` });
    qc.invalidateQueries({ queryKey: ["network-connections", user.id] });
  };

  const respond = async (c: any, status: string) => {
    await supabase.from("network_connections").update({ status }).eq("id", c.id);
    qc.invalidateQueries({ queryKey: ["network-connections", user?.id] });
  };

  const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  const incoming = (connections ?? []).filter((c: any) => c.addressee_id === user?.id && c.status === "pending");
  const accepted = (connections ?? []).filter((c: any) => c.status === "accepted");

  return (
    <div className="min-h-screen bg-background pb-24 md:pb-0">
      <BrandHeader />
      <main className="max-w-7xl mx-auto px-4 md:px-8 pt-8">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
          <div>
            <p className="text-[11px] uppercase tracking-[0.25em] text-muted-foreground">Curator District</p>
            <h1 className="font-display text-4xl md:text-5xl text-foreground mt-2 inline-flex items-center gap-3">
              <Network className="h-8 w-8" /> Networking
            </h1>
            <p className="text-sm text-muted-foreground mt-2 max-w-xl">
              Find curators to collaborate with, co-host live shows and cross-promote your shops.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link to="/community" className="rounded-full border border-border bg-card px-5 py-2.5 text-sm text-foreground hover:bg-secondary">
              Groups
            </Link>
            <button
              onClick={() => (user ? setEditing(true) : navigate("/login"))}
              className="rounded-full bg-foreground text-background px-5 py-2.5 text-sm font-medium inline-flex items-center gap-2"
            >
              <UserPlus className="h-4 w-4" /> {myProfile ? "Edit my profile" : "Join the network"}
            </button>
          </div>
        </div>

        {/* Requests */}
        {!!incoming.length && (
          <div className="rounded-2xl border border-border bg-card p-4 mb-6">
            <p className="text-sm font-medium text-foreground mb-3">Connection requests</p>
            {incoming.map((c: any) => (
              <div key={c.id} className="flex flex-wrap items-center justify-between gap-3 py-2">
                <div>
                  <p className="text-sm text-foreground">{c.profiles?.[c.requester_id]?.display_name ?? "Curator"}</p>
                  {c.message && <p className="text-xs text-muted-foreground">{c.message}</p>}
                </div>
                <div className="flex gap-2">
                  <button onClick={() => respond(c, "accepted")} className="rounded-full bg-foreground text-background px-3 py-1.5 text-xs inline-flex items-center gap-1">
                    <Check className="h-3.5 w-3.5" /> Accept
                  </button>
                  <button onClick={() => respond(c, "declined")} className="rounded-full border border-border px-3 py-1.5 text-xs text-muted-foreground">
                    Decline
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2 mb-6">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search curators, niches or skills"
              className="w-full rounded-full border border-border bg-card pl-11 pr-5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-ring"
            />
          </div>
          <button
            onClick={() => setOnlyOpen((v) => !v)}
            className={`rounded-full px-4 py-2 text-xs border ${onlyOpen ? "bg-foreground text-background border-foreground" : "bg-card text-muted-foreground border-border"}`}
          >
            Open to collab
          </button>
        </div>
        <div className="flex flex-wrap gap-2 mb-8">
          <button
            onClick={() => setNiche(null)}
            className={`rounded-full px-3.5 py-1.5 text-xs border ${!niche ? "bg-foreground text-background border-foreground" : "bg-card text-muted-foreground border-border"}`}
          >
            All niches
          </button>
          {NICHES.map((n) => (
            <button
              key={n}
              onClick={() => setNiche(niche === n ? null : n)}
              className={`rounded-full px-3.5 py-1.5 text-xs border ${niche === n ? "bg-foreground text-background border-foreground" : "bg-card text-muted-foreground border-border"}`}
            >
              {n}
            </button>
          ))}
        </div>

        {isLoading ? (
          <p className="text-sm text-muted-foreground py-16 text-center">Loading curators…</p>
        ) : filtered.length === 0 ? (
          <div className="text-center py-20 border border-dashed border-border rounded-3xl">
            <Network className="h-8 w-8 mx-auto text-muted-foreground mb-3" />
            <p className="font-display text-xl text-foreground">No one here yet</p>
            <p className="text-sm text-muted-foreground mt-1">Add your networking profile and be the first.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {filtered.map((p: any) => {
              const conn = statusWith(p.user_id);
              const name = p.shop?.display_name ?? p.profile?.display_name ?? "Curator";
              const avatar = p.shop?.avatar_url ?? p.profile?.avatar_url;
              return (
                <div key={p.user_id} className="rounded-2xl border border-border bg-card p-5 flex flex-col">
                  <div className="flex items-center gap-3">
                    <span className="h-12 w-12 rounded-full bg-secondary overflow-hidden flex items-center justify-center text-sm">
                      {avatar ? <img src={avatar} alt="" className="h-full w-full object-cover" /> : name[0]}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-foreground truncate">{name}</p>
                      <p className="text-[11px] text-muted-foreground truncate">{p.headline || p.shop?.tagline || "Curator"}</p>
                    </div>
                  </div>

                  {p.bio && <p className="text-xs text-muted-foreground mt-3 line-clamp-3">{p.bio}</p>}

                  {!!(p.niches ?? []).length && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {p.niches.map((n: string) => (
                        <span key={n} className="rounded-full bg-secondary px-2.5 py-1 text-[10px] text-foreground">
                          {n}
                        </span>
                      ))}
                    </div>
                  )}

                  {!!(p.looking_for ?? []).length && (
                    <p className="text-[11px] text-muted-foreground mt-3 inline-flex items-start gap-1.5">
                      <Handshake className="h-3.5 w-3.5 mt-0.5 shrink-0" /> {p.looking_for.join(" · ")}
                    </p>
                  )}

                  <div className="mt-4 pt-3 border-t border-border flex items-center justify-between gap-2">
                    {p.shop?.shop_slug ? (
                      <Link to={`/shop/${p.shop.shop_slug}`} className="text-[11px] text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5">
                        <Store className="h-3.5 w-3.5" /> Visit shop
                      </Link>
                    ) : (
                      <span className="text-[11px] text-muted-foreground">{p.location || ""}</span>
                    )}
                    {p.user_id === user?.id ? (
                      <span className="text-[11px] text-muted-foreground">This is you</span>
                    ) : conn ? (
                      <span className="text-[11px] text-muted-foreground capitalize">{conn.status}</span>
                    ) : (
                      <button
                        onClick={() => (user ? setPitch({ to: p.user_id, name, message: "" }) : navigate("/login"))}
                        className="rounded-full bg-foreground text-background px-3.5 py-1.5 text-xs font-medium"
                      >
                        Connect
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {!!accepted.length && (
          <div className="mt-10 rounded-2xl border border-border bg-card p-4">
            <p className="text-sm font-medium text-foreground mb-2">Your connections</p>
            <div className="flex flex-wrap gap-2">
              {accepted.map((c: any) => {
                const other = c.requester_id === user?.id ? c.addressee_id : c.requester_id;
                return (
                  <span key={c.id} className="rounded-full bg-secondary px-3 py-1.5 text-xs text-foreground">
                    {c.profiles?.[other]?.display_name ?? "Curator"}
                  </span>
                );
              })}
            </div>
          </div>
        )}
      </main>

      {/* Edit profile */}
      {editing && (
        <div className="fixed inset-0 z-[9999] bg-foreground/50 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-lg rounded-2xl bg-background border border-border p-5 my-8">
            <div className="flex items-center justify-between mb-4">
              <p className="font-display text-xl text-foreground">Your networking profile</p>
              <button onClick={() => setEditing(false)} className="p-1.5 rounded-lg hover:bg-secondary">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3">
              <input
                value={form.headline ?? ""}
                onChange={(e) => setForm({ ...form, headline: e.target.value })}
                placeholder="Headline — e.g. Beauty curator, 40k on Instagram"
                className="w-full rounded-xl border border-border bg-card px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-ring"
              />
              <textarea
                value={form.bio ?? ""}
                onChange={(e) => setForm({ ...form, bio: e.target.value })}
                rows={3}
                placeholder="What do you curate, and who is your audience?"
                className="w-full rounded-xl border border-border bg-card px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-ring"
              />
              <div>
                <p className="text-xs text-muted-foreground mb-2">Your niches</p>
                <div className="flex flex-wrap gap-1.5">
                  {NICHES.map((n) => (
                    <button
                      key={n}
                      onClick={() => setForm({ ...form, niches: toggle(form.niches, n) })}
                      className={`rounded-full px-3 py-1.5 text-[11px] border ${
                        form.niches.includes(n) ? "bg-foreground text-background border-foreground" : "bg-card text-muted-foreground border-border"
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <p className="text-xs text-muted-foreground mb-2">Looking for</p>
                <div className="flex flex-wrap gap-1.5">
                  {LOOKING_FOR.map((n) => (
                    <button
                      key={n}
                      onClick={() => setForm({ ...form, looking_for: toggle(form.looking_for, n) })}
                      className={`rounded-full px-3 py-1.5 text-[11px] border ${
                        form.looking_for.includes(n) ? "bg-foreground text-background border-foreground" : "bg-card text-muted-foreground border-border"
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input
                  value={form.location ?? ""}
                  onChange={(e) => setForm({ ...form, location: e.target.value })}
                  placeholder="Location"
                  className="rounded-xl border border-border bg-card px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-ring"
                />
                <input
                  value={form.website ?? ""}
                  onChange={(e) => setForm({ ...form, website: e.target.value })}
                  placeholder="Website or social link"
                  className="rounded-xl border border-border bg-card px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-ring"
                />
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => setForm({ ...form, open_to_collab: !form.open_to_collab })}
                  className={`flex-1 rounded-xl border px-3 py-2 text-xs ${
                    form.open_to_collab ? "bg-foreground text-background border-foreground" : "bg-card text-muted-foreground border-border"
                  }`}
                >
                  Open to collab
                </button>
                <button
                  onClick={() => setForm({ ...form, is_visible: !form.is_visible })}
                  className={`flex-1 rounded-xl border px-3 py-2 text-xs ${
                    form.is_visible ? "bg-foreground text-background border-foreground" : "bg-card text-muted-foreground border-border"
                  }`}
                >
                  Listed in directory
                </button>
              </div>
              <button
                onClick={saveProfile}
                disabled={saving}
                className="w-full rounded-xl bg-foreground text-background py-2.5 text-sm font-medium disabled:opacity-50 inline-flex items-center justify-center gap-2"
              >
                {saving && <Loader2 className="h-4 w-4 animate-spin" />} Save profile
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Connect */}
      {pitch && (
        <div className="fixed inset-0 z-[9999] bg-foreground/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-background border border-border p-5">
            <div className="flex items-center justify-between mb-4">
              <p className="font-display text-xl text-foreground">Connect with {pitch.name}</p>
              <button onClick={() => setPitch(null)} className="p-1.5 rounded-lg hover:bg-secondary">
                <X className="h-4 w-4" />
              </button>
            </div>
            <textarea
              value={pitch.message}
              onChange={(e) => setPitch({ ...pitch, message: e.target.value })}
              rows={4}
              placeholder="Say what you have in mind — a collab, a live show, a swap…"
              className="w-full rounded-xl border border-border bg-card px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-ring"
            />
            <button onClick={sendRequest} className="mt-3 w-full rounded-xl bg-foreground text-background py-2.5 text-sm font-medium">
              Send request
            </button>
          </div>
        </div>
      )}

      <Footer />
      <MobileBottomNav />
    </div>
  );
}
