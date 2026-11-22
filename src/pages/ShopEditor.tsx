import { useEffect, useState } from "react";
import { useNavigate, useParams, Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import BrandHeader from "@/components/BrandHeader";
import Footer from "@/components/Footer";
import { toast } from "@/hooks/use-toast";
import { SHOP_TEMPLATES, ShopTemplateId } from "@/lib/shopTemplates";
import { ArrowLeft, Upload, Loader2, Check, ExternalLink } from "lucide-react";
import CollectionsManager from "@/components/CollectionsManager";
import BadgesEditor from "@/components/BadgesEditor";

/**
 * Shop editor — both main-admin and sub-admin curators use this page to
 * customize their public shop page (template, banner, avatar, bio, socials).
 * Route: /shop/:slug/edit  (or /shop-editor for the logged-in user's shop)
 */
export default function ShopEditor() {
  const { slug } = useParams();
  const { user, isAdmin, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingBanner, setUploadingBanner] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [profile, setProfile] = useState<any>(null);

  useEffect(() => {
    if (authLoading) return;
    (async () => {
      if (!user) {
        navigate("/admin/login");
        return;
      }
      // Re-check admin role directly to avoid race with context hydration
      const { data: adminCheck } = await supabase.rpc("has_role", {
        _user_id: user.id,
        _role: "admin",
      });
      const isAdminNow = !!adminCheck || isAdmin;

      let query = supabase.from("subadmin_profiles").select("*");
      if (slug) query = query.eq("shop_slug", slug);
      else query = query.eq("user_id", user.id);
      const { data } = await query.maybeSingle();
      if (!data) {
        // Auto-create for admin if missing
        if (isAdminNow) {
          const { data: created } = await supabase
            .from("subadmin_profiles")
            .insert({
              user_id: user.id,
              display_name: "My Shop",
              shop_slug: `shop-${user.id.slice(0, 6)}`,
              is_active: true,
            })
            .select()
            .single();
          setProfile(created);
        } else {
          toast({ title: "Shop not found", variant: "destructive" });
          navigate("/");
          return;
        }
      } else {
        // Ownership check (owner or admin)
        if (data.user_id !== user.id && !isAdminNow) {
          toast({ title: "Not authorized", variant: "destructive" });
          navigate("/");
          return;
        }
        setProfile(data);
      }
      setLoading(false);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, slug, isAdmin, authLoading]);

  const updateField = (patch: any) => setProfile((p: any) => ({ ...p, ...patch }));

  const uploadImage = async (file: File, prefix: string): Promise<string | null> => {
    const ext = file.name.split(".").pop() || "png";
    const path = `shop-${prefix}/${profile.user_id}-${Date.now()}.${ext}`;
    const { error } = await supabase.storage.from("banners").upload(path, file, {
      upsert: true,
      contentType: file.type,
    });
    if (error) {
      toast({ title: "Upload failed", description: error.message, variant: "destructive" });
      return null;
    }
    const { data } = supabase.storage.from("banners").getPublicUrl(path);
    return data.publicUrl;
  };

  const onBanner = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setUploadingBanner(true);
    const url = await uploadImage(f, "banner");
    if (url) updateField({ banner_url: url });
    setUploadingBanner(false);
  };
  const onAvatar = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setUploadingAvatar(true);
    const url = await uploadImage(f, "avatar");
    if (url) updateField({ avatar_url: url });
    setUploadingAvatar(false);
  };

  const save = async () => {
    setSaving(true);
    const socials = profile.socials || {};
    const badgesArr = Array.isArray(profile.badges)
      ? profile.badges
      : String(profile.badges || "")
          .split(",")
          .map((s: string) => s.trim())
          .filter(Boolean);
    const brandsArr = Array.isArray(profile.brands)
      ? profile.brands
      : String(profile.brands || "")
          .split(",")
          .map((s: string) => s.trim())
          .filter(Boolean);

    const { error } = await supabase
      .from("subadmin_profiles")
      .update({
        display_name: profile.display_name,
        tagline: profile.tagline,
        bio: profile.bio,
        banner_url: profile.banner_url,
        avatar_url: profile.avatar_url,
        template: profile.template || "editorial",
        accent_color: profile.accent_color,
        verified: !!profile.verified,
        follower_count: Number(profile.follower_count || 0),
        socials,
        badges: badgesArr,
        brands: brandsArr,
      } as any)
      .eq("user_id", profile.user_id);
    setSaving(false);
    if (error) {
      toast({ title: "Save failed", description: error.message, variant: "destructive" });
      return;
    }
    toast({ title: "Shop saved" });
  };

  if (loading || !profile)
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );

  const socials = profile.socials || {};
  const setSocial = (k: string, v: string) =>
    updateField({ socials: { ...(profile.socials || {}), [k]: v } });

  return (
    <div className="shop-editor min-h-screen bg-background">
      <BrandHeader />

      <div className="max-w-4xl mx-auto px-4 md:px-6 py-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div className="min-w-0">
            <Link
              to={`/shop/${profile.shop_slug}`}
              className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft className="h-3 w-3" /> Back to shop
            </Link>
            <h1 className="text-3xl md:text-4xl font-display font-bold mt-2">Shop Studio</h1>
            <p className="text-sm text-muted-foreground mt-1">
              Customize how visitors see /shop/{profile.shop_slug}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Link
              to={`/shop/${profile.shop_slug}`}
              target="_blank"
              className="inline-flex whitespace-nowrap items-center gap-1.5 px-4 py-2 rounded-full border border-border text-sm hover:bg-secondary/60"
            >
              <ExternalLink className="h-3.5 w-3.5" /> Preview
            </Link>
            <button
              onClick={save}
              disabled={saving}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-primary text-primary-foreground text-sm font-semibold hover:opacity-90 disabled:opacity-50"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
              Save changes
            </button>
          </div>
        </div>

        {/* Template picker */}
        <Section title="Template" subtitle="Pick a look. Each preview shows how your shop page will feel — banner, name, and product tiles.">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {SHOP_TEMPLATES.map((t) => {
              const active = (profile.template || "editorial") === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => updateField({ template: t.id as ShopTemplateId })}
                  className={`text-left rounded-2xl border-2 overflow-hidden transition-all bg-card ${
                    active ? "border-primary shadow-elegant ring-2 ring-primary/20" : "border-border hover:border-foreground/30"
                  }`}
                >
                  <TemplatePreview template={t} shopName={profile.display_name || "Your Shop"} />
                  <div className="p-3 border-t border-border/60 flex flex-col items-start gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-foreground flex flex-wrap items-center gap-2">
                        {t.name}
                        {active && <span className="text-[10px] uppercase tracking-wider bg-primary text-primary-foreground px-1.5 py-0.5 rounded-full">Selected</span>}
                      </p>
                      <p className="text-[11px] text-muted-foreground mt-0.5">{t.description}</p>
                    </div>
                    <span className="text-[10px] uppercase tracking-[0.15em] text-muted-foreground">{t.vibe}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </Section>

        {/* Identity */}
        <Section title="Identity" subtitle="Name, tagline, and your story.">
          <div className="grid md:grid-cols-2 gap-4">
            <Field label="Shop name">
              <input
                value={profile.display_name || ""}
                onChange={(e) => updateField({ display_name: e.target.value })}
                className={inputCls}
              />
            </Field>
            <Field label="Slug (URL)">
              <input
                value={profile.shop_slug || ""}
                disabled
                className={`${inputCls} opacity-60 cursor-not-allowed`}
              />
            </Field>
            <Field label="Tagline" className="md:col-span-2">
              <input
                value={profile.tagline || ""}
                onChange={(e) => updateField({ tagline: e.target.value })}
                placeholder="Handpicked finds for moms & little ones"
                className={inputCls}
              />
            </Field>
            <Field label="Bio" className="md:col-span-2">
              <textarea
                rows={3}
                value={profile.bio || ""}
                onChange={(e) => updateField({ bio: e.target.value })}
                placeholder="I find the best essentials that make everyday life easier, happier & more beautiful."
                className={inputCls}
              />
            </Field>
          </div>
        </Section>

        {/* Media */}
        <Section
          title="Media"
          subtitle="Banner and your profile picture / shop logo (shown in the Curators row on the home page)."
        >
          <div className="grid md:grid-cols-2 gap-4">
            <UploadBox
              label="Banner image"
              url={profile.banner_url}
              uploading={uploadingBanner}
              onChange={onBanner}
              aspect="aspect-[16/9]"
            />
            <UploadBox
              label="Profile picture / logo"
              url={profile.avatar_url}
              uploading={uploadingAvatar}
              onChange={onAvatar}
              aspect="aspect-square"
              rounded
            />
          </div>
        </Section>


        {/* Socials */}
        <Section title="Social handles" subtitle="Full URLs. Shown as icons on the banner.">
          <div className="grid md:grid-cols-2 gap-3">
            {["instagram", "youtube", "tiktok", "pinterest", "website"].map((k) => (
              <Field key={k} label={k.charAt(0).toUpperCase() + k.slice(1)}>
                <input
                  value={socials[k] || ""}
                  onChange={(e) => setSocial(k, e.target.value)}
                  placeholder={`https://${k === "website" ? "yourshop.com" : k + ".com/yourhandle"}`}
                  className={inputCls}
                />
              </Field>
            ))}
          </div>
        </Section>

        {/* Badges & brands */}
        <Section title="Badges & top brands" subtitle="Comma-separated. Shows under name and in sidebar.">
          <div className="grid md:grid-cols-2 gap-4">
            <Field label="Badges" className="md:col-span-2">
              <BadgesEditor
                value={
                  Array.isArray(profile.badges)
                    ? profile.badges
                    : String(profile.badges || "")
                        .split(",")
                        .map((s: string) => s.trim())
                        .filter(Boolean)
                }
                onChange={(next) => updateField({ badges: next })}
              />
            </Field>
            <Field label="Top brands (e.g. Philips, Pampers, Fisher-Price)">
              <input
                value={Array.isArray(profile.brands) ? profile.brands.join(", ") : profile.brands || ""}
                onChange={(e) => updateField({ brands: e.target.value })}
                className={inputCls}
              />
            </Field>
            <Field label="Follower count (display only)">
              <input
                type="number"
                value={profile.follower_count || 0}
                onChange={(e) => updateField({ follower_count: e.target.value })}
                className={inputCls}
              />
            </Field>
            {isAdmin && (
              <Field label="Verified badge">
                <label className="inline-flex items-center gap-2 mt-2">
                  <input
                    type="checkbox"
                    checked={!!profile.verified}
                    onChange={(e) => updateField({ verified: e.target.checked })}
                    className="h-4 w-4"
                  />
                  <span className="text-sm">Show verified check</span>
                </label>
              </Field>
            )}
          </div>
        </Section>

        {/* Collections */}
        <Section title="Collections" subtitle="Group your products into named collections that show up on your shop page.">
          <CollectionsManager ownerId={profile.user_id} />
        </Section>
      </div>
      <Footer />
    </div>
  );
}

const inputCls =
  "w-full px-3.5 py-2.5 rounded-xl bg-secondary border border-border text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary/60";

const Section = ({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) => (
  <section className="rounded-2xl border border-border bg-card p-5 md:p-6 mb-4">
    <div className="mb-4">
      <h2 className="text-lg font-display font-semibold">{title}</h2>
      {subtitle && <p className="text-xs text-muted-foreground mt-0.5">{subtitle}</p>}
    </div>
    {children}
  </section>
);

const Field = ({
  label,
  className = "",
  children,
}: {
  label: string;
  className?: string;
  children: React.ReactNode;
}) => (
  <div className={className}>
    <label className="block text-[11px] uppercase tracking-[0.15em] text-muted-foreground mb-1.5">
      {label}
    </label>
    {children}
  </div>
);

const UploadBox = ({
  label,
  url,
  uploading,
  onChange,
  aspect,
  rounded,
}: {
  label: string;
  url?: string;
  uploading: boolean;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  aspect: string;
  rounded?: boolean;
}) => (
  <div>
    <label className="block text-[11px] uppercase tracking-[0.15em] text-muted-foreground mb-1.5">
      {label}
    </label>
    <label
      className={`${aspect} ${rounded ? "rounded-full max-w-[180px]" : "rounded-2xl"} block relative border-2 border-dashed border-border overflow-hidden bg-secondary/40 cursor-pointer hover:border-primary transition-colors`}
    >

      {url && <img src={url} alt="" className="absolute inset-0 w-full h-full object-cover" />}
      <div
        className={`absolute inset-0 flex flex-col items-center justify-center text-center gap-1 text-xs text-muted-foreground ${
          url ? "bg-black/40 text-white opacity-0 hover:opacity-100" : ""
        } transition-opacity`}
      >
        {uploading ? (
          <Loader2 className="h-5 w-5 animate-spin" />
        ) : (
          <>
            <Upload className="h-5 w-5" />
            <span>{url ? "Replace" : "Upload image"}</span>
          </>
        )}
      </div>
      <input type="file" accept="image/*" onChange={onChange} className="hidden" />
    </label>
  </div>
);

/**
 * TemplatePreview — mini live mockup of the shop page for each template.
 * Shows a banner, avatar+name, and two faux product tiles so the user can
 * judge feel before committing.
 */
const TemplatePreview = ({
  template,
  shopName,
}: {
  template: (typeof SHOP_TEMPLATES)[number];
  shopName: string;
}) => {
  const isDark = template.id === "studio";
  const isSerif = template.headingFont === "serif";
  const nameFont = isSerif ? "font-serif" : "font-display";
  const accent = `hsl(${template.accent})`;
  return (
    <div className="relative">
      {/* Banner */}
      <div className={`${template.bannerBg} h-24 md:h-28 relative`}>
        <div className="absolute inset-0 opacity-30 mix-blend-overlay bg-[radial-gradient(circle_at_30%_50%,white,transparent_60%)]" />
        <div className="absolute bottom-2 left-3 right-3 flex items-end gap-2">
          <div
            className="h-10 w-10 rounded-full border-2 border-white shadow-md"
            style={{ background: accent }}
          />
          <div className="pb-0.5">
            <p className={`${nameFont} font-bold text-sm leading-tight ${isDark ? "text-white" : "text-foreground"}`}>
              {shopName}
            </p>
            <p className={`text-[9px] uppercase tracking-[0.15em] ${isDark ? "text-white/70" : "text-foreground/60"}`}>
              Curator · {template.vibe}
            </p>
          </div>
        </div>
      </div>
      {/* Body */}
      <div className={`px-3 py-2.5 ${isDark ? "bg-slate-900" : "bg-card"}`}>
        <div className="flex items-center justify-between mb-1.5">
          <span
            className={`text-[9px] uppercase tracking-[0.15em] ${
              isDark ? "text-white/60" : "text-muted-foreground"
            }`}
          >
            Featured picks
          </span>
          <span
            className="text-[9px] px-1.5 py-0.5 rounded-full font-semibold"
            style={{ background: accent, color: isDark ? "#fff" : "#fff" }}
          >
            Deal
          </span>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {[0, 1, 2].map((i) => (
            <div key={i} className="space-y-1">
              <div
                className={`aspect-square rounded-md ${
                  isDark ? "bg-white/10" : "bg-muted"
                }`}
                style={{
                  backgroundImage: `linear-gradient(135deg, ${accent}22, transparent)`,
                }}
              />
              <div className={`h-1 rounded ${isDark ? "bg-white/20" : "bg-foreground/10"}`} />
              <div className={`h-1 w-2/3 rounded ${isDark ? "bg-white/10" : "bg-foreground/5"}`} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
