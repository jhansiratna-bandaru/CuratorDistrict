import { Helmet } from "react-helmet-async";
import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import BrandHeader from "@/components/BrandHeader";
import Footer from "@/components/Footer";
import MobileBottomNav from "@/components/MobileBottomNav";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { uniqueSlug } from "@/lib/liveCommunity";
import MediaUploadButton from "@/components/community/MediaUploadButton";
import { Users, Lock, Globe, Plus, Loader2, X, Network } from "lucide-react";

export default function CommunityPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ name: "", description: "", cover_url: "", join_policy: "public" });
  const [search, setSearch] = useState("");

  const { data, isLoading } = useQuery({
    queryKey: ["community-groups"],
    queryFn: async () => {
      const { data: groups } = await supabase
        .from("community_groups")
        .select("id, slug, name, description, cover_url, join_policy, owner_id, created_at")
        .eq("is_active", true)
        .order("created_at", { ascending: false });
      const rows = groups ?? [];
      const ids = rows.map((g: any) => g.id);
      const { data: members } = ids.length
        ? await supabase.from("community_members").select("group_id, user_id, status").in("group_id", ids)
        : { data: [] as any[] };
      const counts: Record<string, number> = {};
      const mine: Record<string, string> = {};
      (members ?? []).forEach((m: any) => {
        if (m.status === "approved") counts[m.group_id] = (counts[m.group_id] ?? 0) + 1;
        if (user && m.user_id === user.id) mine[m.group_id] = m.status;
      });
      return rows.map((g: any) => ({ ...g, memberCount: counts[g.id] ?? 0, myStatus: mine[g.id] ?? null }));
    },
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return data ?? [];
    return (data ?? []).filter((g: any) => `${g.name} ${g.description ?? ""}`.toLowerCase().includes(q));
  }, [data, search]);

  const createGroup = async () => {
    if (!user) return navigate("/login");
    if (!form.name.trim()) return;
    setBusy(true);
    const slug = uniqueSlug(form.name);
    const { data: group, error } = await supabase
      .from("community_groups")
      .insert({
        owner_id: user.id,
        slug,
        name: form.name.trim(),
        description: form.description.trim() || null,
        cover_url: form.cover_url.trim() || null,
        join_policy: form.join_policy,
      })
      .select()
      .single();
    if (error || !group) {
      setBusy(false);
      return toast({ title: "Couldn't create the group", description: error?.message, variant: "destructive" });
    }
    await supabase.from("community_members").insert({ group_id: group.id, user_id: user.id, role: "owner", status: "approved" });
    setBusy(false);
    setCreating(false);
    qc.invalidateQueries({ queryKey: ["community-groups"] });
    navigate(`/community/${slug}`);
  };

  const join = async (g: any) => {
    if (!user) return navigate("/login");
    const status = g.join_policy === "public" ? "approved" : "pending";
    const { error } = await supabase.from("community_members").insert({ group_id: g.id, user_id: user.id, status });
    if (error) return toast({ title: "Couldn't join", description: error.message, variant: "destructive" });
    toast({ title: status === "approved" ? "You joined the group" : "Request sent", description: status === "approved" ? g.name : "The group owner will review it." });
    qc.invalidateQueries({ queryKey: ["community-groups"] });
  };

  return (
    <div className="min-h-screen bg-background pb-24 md:pb-0">
      <Helmet><title>Community · Curator District</title></Helmet>
      <BrandHeader />
      <main className="max-w-7xl mx-auto px-4 md:px-8 pt-8">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
          <div>
            <p className="text-[11px] uppercase tracking-[0.25em] text-muted-foreground">Curator District</p>
            <h1 className="font-display text-4xl md:text-5xl text-foreground mt-2">Curator Community</h1>
            <p className="text-sm text-muted-foreground mt-2 max-w-xl">
              Join groups, swap finds, and team up with other curators on collaborations.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/community/networking"
              className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-5 py-2.5 text-sm font-medium text-foreground hover:bg-secondary"
            >
              <Network className="h-4 w-4" /> Networking
            </Link>
            <button
              onClick={() => (user ? setCreating(true) : navigate("/login"))}
              className="inline-flex items-center gap-2 rounded-full bg-foreground text-background px-5 py-2.5 text-sm font-medium"
            >
              <Plus className="h-4 w-4" /> Create a group
            </button>
          </div>
        </div>

        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search groups"
          className="w-full md:max-w-sm mb-8 rounded-full border border-border bg-card px-5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-ring"
        />

        {isLoading ? (
          <p className="text-sm text-muted-foreground py-16 text-center">Loading groups…</p>
        ) : filtered.length === 0 ? (
          <div className="text-center py-20 border border-dashed border-border rounded-3xl">
            <Users className="h-8 w-8 mx-auto text-muted-foreground mb-3" />
            <p className="font-display text-xl text-foreground">No groups yet</p>
            <p className="text-sm text-muted-foreground mt-1">Be the first to start one.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {filtered.map((g: any) => (
              <div key={g.id} className="rounded-2xl border border-border bg-card overflow-hidden flex flex-col">
                <Link to={`/community/${g.slug}`} className="block aspect-[16/7] bg-secondary overflow-hidden">
                  {g.cover_url ? (
                    <img src={g.cover_url} alt={g.name} loading="lazy" className="h-full w-full object-cover" />
                  ) : (
                    <div className="h-full w-full flex items-center justify-center text-muted-foreground">
                      <Users className="h-7 w-7" />
                    </div>
                  )}
                </Link>
                <div className="p-4 flex-1 flex flex-col">
                  <Link to={`/community/${g.slug}`} className="font-display text-lg text-foreground hover:underline">
                    {g.name}
                  </Link>
                  <p className="text-xs text-muted-foreground mt-1 line-clamp-2 flex-1">{g.description}</p>
                  <div className="mt-3 flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
                      {g.join_policy === "public" ? <Globe className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
                      {g.memberCount} member{g.memberCount === 1 ? "" : "s"}
                    </span>
                    {g.myStatus === "approved" ? (
                      <Link to={`/community/${g.slug}`} className="text-xs font-medium text-primary hover:underline">
                        Open
                      </Link>
                    ) : g.myStatus === "pending" ? (
                      <span className="text-xs text-muted-foreground">Request pending</span>
                    ) : (
                      <button onClick={() => join(g)} className="rounded-full bg-foreground text-background px-3.5 py-1.5 text-xs font-medium">
                        {g.join_policy === "public" ? "Join" : "Request to join"}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      {creating && (
        <div className="fixed inset-0 z-[9999] bg-foreground/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-background border border-border p-5">
            <div className="flex items-center justify-between mb-4">
              <p className="font-display text-xl text-foreground">Create a group</p>
              <button onClick={() => setCreating(false)} className="p-1.5 rounded-lg hover:bg-secondary">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3">
              <input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Group name"
                className="w-full rounded-xl border border-border bg-card px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-ring"
              />
              <textarea
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="What is this group about?"
                rows={3}
                className="w-full rounded-xl border border-border bg-card px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-ring"
              />
              <div className="flex items-center gap-3">
                {form.cover_url ? (
                  <img src={form.cover_url} alt="" className="h-14 w-24 rounded-lg border border-border object-cover" />
                ) : (
                  <div className="h-14 w-24 rounded-lg border border-dashed border-border bg-card" />
                )}
                <MediaUploadButton
                  accept="image"
                  multiple={false}
                  label="Upload cover photo"
                  onUploaded={(items) => setForm((f) => ({ ...f, cover_url: items[0]?.url ?? f.cover_url }))}
                />
                {form.cover_url && (
                  <button onClick={() => setForm({ ...form, cover_url: "" })} className="text-xs text-muted-foreground hover:text-destructive">
                    Remove
                  </button>
                )}
              </div>
              <div className="flex gap-2">
                {[
                  { id: "public", label: "Anyone can join" },
                  { id: "approval", label: "Approve requests" },
                ].map((o) => (
                  <button
                    key={o.id}
                    onClick={() => setForm({ ...form, join_policy: o.id })}
                    className={`flex-1 rounded-xl border px-3 py-2 text-xs ${
                      form.join_policy === o.id ? "bg-foreground text-background border-foreground" : "bg-card text-muted-foreground border-border"
                    }`}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
              <button
                onClick={createGroup}
                disabled={busy || !form.name.trim()}
                className="w-full rounded-xl bg-foreground text-background py-2.5 text-sm font-medium disabled:opacity-50 inline-flex items-center justify-center gap-2"
              >
                {busy && <Loader2 className="h-4 w-4 animate-spin" />} Create group
              </button>
            </div>
          </div>
        </div>
      )}

      <Footer />
      <MobileBottomNav />
    </div>
  );
}
