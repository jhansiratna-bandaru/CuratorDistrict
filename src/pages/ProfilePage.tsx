import { Helmet } from "react-helmet-async";
import { useEffect, useState } from "react";
import { Navigate, Link } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { useCategories } from "@/hooks/useData";
import { useToast } from "@/hooks/use-toast";
import BrandHeader from "@/components/BrandHeader";
import MobileBottomNav from "@/components/MobileBottomNav";
import SideMenu from "@/components/SideMenu";
import { Loader2, Save, User, Heart, LogOut, Mail, Bell, LayoutDashboard } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useDashboardLinks } from "@/hooks/useDashboardLinks";

const CURRENCIES = ["USD", "EUR", "GBP", "INR", "AUD", "CAD", "JPY", "AED"];

const ProfilePage = () => {
  const { user, loading, signOut } = useAuth();
  const dashboards = useDashboardLinks();
  const { data: categories } = useCategories();
  const { toast } = useToast();

  const [displayName, setDisplayName] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [currency, setCurrency] = useState("USD");
  const [favCats, setFavCats] = useState<string[]>([]);
  const [emailAlerts, setEmailAlerts] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [wishlistCount, setWishlistCount] = useState(0);

  useEffect(() => {
    if (!user) return;
    (async () => {
      setLoadingProfile(true);
      const { data } = await supabase
        .from("profiles")
        .select("display_name, avatar_url, preferred_currency, favorite_categories, email_alerts_enabled")
        .eq("id", user.id)
        .maybeSingle();
      if (data) {
        setDisplayName(data.display_name || "");
        setAvatarUrl((data as any).avatar_url || "");
        setCurrency((data as any).preferred_currency || "USD");
        setFavCats((data as any).favorite_categories || []);
        setEmailAlerts((data as any).email_alerts_enabled ?? true);
      }
      const { count } = await supabase
        .from("wishlists")
        .select("*", { count: "exact", head: true })
        .eq("user_id", user.id);
      setWishlistCount(count || 0);
      setLoadingProfile(false);
    })();
  }, [user]);

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center text-muted-foreground">Loading…</div>;
  }
  if (!user) return <Navigate to="/login" replace />;

  const toggleCat = (name: string) => {
    setFavCats((s) => (s.includes(name) ? s.filter((n) => n !== name) : [...s, name]));
  };

  const handleSave = async () => {
    setSaving(true);
    const { error } = await supabase
      .from("profiles")
      .upsert(
        {
          id: user.id,
          display_name: displayName || null,
          avatar_url: avatarUrl || null,
          preferred_currency: currency,
          favorite_categories: favCats,
          email_alerts_enabled: emailAlerts,
        } as any,
        { onConflict: "id" },
      );
    setSaving(false);
    if (error) {
      toast({ title: "Save failed", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "✅ Profile saved" });
    }
  };

  const initials = (displayName || user.email || "U").slice(0, 2).toUpperCase();

  return (
    <div className="min-h-screen bg-background">
      <Helmet><title>Your profile · Curator District</title></Helmet>
      <><SideMenu /><BrandHeader /><MobileBottomNav /></>
      <div className="container mx-auto px-4 py-6 md:py-10 max-w-3xl">
        <div className="bg-card rounded-3xl border border-border shadow-card p-5 md:p-8">
          {/* Header */}
          <div className="flex items-center gap-4 pb-5 border-b border-border">
            {avatarUrl ? (
              <img src={avatarUrl} alt="" className="h-16 w-16 rounded-2xl object-cover border border-border" />
            ) : (
              <div className="h-16 w-16 rounded-2xl gradient-warm text-white flex items-center justify-center text-xl font-extrabold shadow-warm">
                {initials}
              </div>
            )}
            <div className="flex-1 min-w-0">
              <h1 className="text-xl md:text-2xl font-extrabold text-foreground truncate">
                {displayName || "Your profile"}
              </h1>
              <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                <Mail className="h-3 w-3" /> {user.email}
              </p>
            </div>
            <Link
              to="/wishlist"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-500/10 text-rose-600 text-xs font-bold hover:bg-rose-500/15 transition-colors"
            >
              <Heart className="h-3.5 w-3.5 fill-rose-500" /> {wishlistCount} saved
            </Link>
          </div>

          {dashboards.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-5">
              {dashboards.map(dashboard => (
                <Button key={dashboard.to} asChild variant="outline">
                  <Link to={dashboard.to}><LayoutDashboard />{dashboard.label}</Link>
                </Button>
              ))}
            </div>
          )}

          {loadingProfile ? (
            <div className="py-10 flex items-center justify-center text-muted-foreground gap-2">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading profile…
            </div>
          ) : (
            <div className="pt-5 space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-semibold text-muted-foreground mb-1.5 block">Display name</label>
                  <input
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="How should we greet you?"
                    className="w-full px-3 py-2.5 rounded-xl bg-background border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 text-foreground"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-muted-foreground mb-1.5 block">Avatar URL (optional)</label>
                  <input
                    value={avatarUrl}
                    onChange={(e) => setAvatarUrl(e.target.value)}
                    placeholder="https://…"
                    className="w-full px-3 py-2.5 rounded-xl bg-background border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 text-foreground"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-muted-foreground mb-1.5 block">Preferred currency</label>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  className="w-full md:w-56 px-3 py-2.5 rounded-xl bg-background border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 text-foreground"
                >
                  {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-muted-foreground mb-2 block">Favorite categories</label>
                <div className="flex flex-wrap gap-1.5">
                  {(categories || []).map((c: any) => {
                    const on = favCats.includes(c.name);
                    return (
                      <button
                        key={c.id}
                        onClick={() => toggleCat(c.name)}
                        className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                          on
                            ? "bg-primary/10 border-primary/30 text-foreground"
                            : "bg-background border-border text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        <span className="mr-1">{c.icon || "📦"}</span>{c.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-between p-3 rounded-xl bg-secondary/40 border border-border">
                <div className="flex items-center gap-2.5">
                  <Bell className="h-4 w-4 text-primary" />
                  <div>
                    <p className="text-sm font-semibold text-foreground">Email alerts</p>
                    <p className="text-[11px] text-muted-foreground">Get notified about hand-picked deals.</p>
                  </div>
                </div>
                <label className="inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={emailAlerts}
                    onChange={(e) => setEmailAlerts(e.target.checked)}
                    className="h-5 w-5 accent-primary"
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2">
                <button
                  onClick={handleSave}
                  disabled={saving}
                  className="gradient-teal text-white px-5 py-2.5 rounded-xl text-sm font-bold inline-flex items-center gap-2 hover:opacity-90 disabled:opacity-60 transition-all active:scale-[0.98]"
                >
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                  Save changes
                </button>
                <Link
                  to="/wishlist"
                  className="sm:hidden inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-rose-500/10 text-rose-600 text-xs font-bold"
                >
                  <Heart className="h-3.5 w-3.5 fill-rose-500" /> {wishlistCount} saved deals
                </Link>
                <button
                  onClick={signOut}
                  className="ml-auto inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-secondary text-foreground text-xs font-semibold border border-border hover:bg-muted transition-colors"
                >
                  <LogOut className="h-3.5 w-3.5" /> Sign out
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ProfilePage;
