import { Link, useNavigate } from "react-router-dom";
import {
  Menu, X, LogIn, LogOut, Home, TrendingUp, Tag, Sparkles,
  ChevronRight, Bell, Heart, User, MessageCircle, Instagram, Radio, Users, Layers3,
  TrendingDown,
} from "lucide-react";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useAuth } from "@/hooks/useAuth";
import { useCategories } from "@/hooks/useData";
import { supabase } from "@/integrations/supabase/client";
import logo from "@/assets/cd-logo.png";
import { Button } from "@/components/ui/button";
import { useDashboardLinks } from "@/hooks/useDashboardLinks";

/**
 * Floating hamburger button + slide-in side drawer.
 * Used on the homepage where the BrandHeader banner replaces the full navbar
 * but we still need access to navigation, categories and account actions.
 */
const SideMenu = () => {
  const [menuOpen, setMenuOpen] = useState(false);
  const navigate = useNavigate();
  const { user, signOut } = useAuth();
  const dashboards = useDashboardLinks();
  const { data: categories } = useCategories();
  const [socialUrls, setSocialUrls] = useState<Record<string, string>>({});

  useEffect(() => {
    supabase
      .from("admin_settings")
      .select("key, value")
      .in("key", ["whatsapp_group_url", "instagram_url", "x_social_url"])
      .then(({ data }) => {
        const map: Record<string, string> = {};
        data?.forEach((row: any) => { if (row.value) map[row.key] = row.value; });
        setSocialUrls(map);
      });
  }, []);

  // Allow the editorial header to open this drawer via a global event
  useEffect(() => {
    const handler = () => setMenuOpen(true);
    window.addEventListener("nisiaura:open-menu", handler);
    return () => window.removeEventListener("nisiaura:open-menu", handler);
  }, []);

  const menuNavigate = (path: string) => {
    navigate(path);
    setMenuOpen(false);
  };

  const socials = [
    { key: "whatsapp_group_url", label: "WhatsApp", bg: "bg-[#25D366]",
      icon: <MessageCircle className="h-4 w-4 text-white" strokeWidth={2.5} /> },
    { key: "instagram_url", label: "Instagram",
      bg: "bg-gradient-to-br from-[#FCAF45] via-[#E1306C] to-[#5851DB]",
      icon: <Instagram className="h-4 w-4 text-white" strokeWidth={2.5} /> },
    { key: "x_social_url", label: "X (Twitter)", bg: "bg-foreground",
      icon: (
        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 fill-background">
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </svg>
      ) },
  ].filter((s) => socialUrls[s.key]);

  return (
    <>
      {/* Floating hamburger removed — header now triggers the drawer via the
          "nisiaura:open-menu" event. */}

      <AnimatePresence>
        {menuOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-[9998] bg-foreground/30 backdrop-blur-sm"
              onClick={() => setMenuOpen(false)}
            />
            <motion.aside
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "spring", damping: 28, stiffness: 320 }}
              className="left-nav fixed left-0 top-0 bottom-0 w-[300px] z-[9999] overflow-y-auto"
              style={{
                background: "linear-gradient(180deg, hsl(40 28% 96%) 0%, hsl(38 22% 94%) 100%)",
              }}
            >
              {/* Premium header */}
              <div className="relative p-5 overflow-hidden">
                <div className="absolute inset-0 gradient-navy-gold opacity-95" />
                <div className="absolute inset-0 backdrop-blur-sm" />
                <div className="relative flex items-center gap-3">
                  <img src={logo} alt="Curator District" className="h-10 w-auto object-contain" />
                  <div className="flex-1 min-w-0">
                    <div className="font-display text-xl font-bold leading-none text-white tracking-tight">Curator District</div>
                    <div className="text-[10px] text-white/70 font-semibold uppercase tracking-[0.15em] mt-1">Curated by people · Linked for you</div>
                  </div>
                  <button onClick={() => setMenuOpen(false)} className="p-1.5 rounded-lg hover:bg-white/15 transition-colors" aria-label="Close menu">
                    <X className="h-5 w-5 text-white" />
                  </button>
                </div>
              </div>

              {/* Navigate */}
              <div className="px-3 py-3">
                <p className="left-nav-label text-muted-foreground/70 px-3 mb-2">Navigate</p>
                {[
                  { icon: Home, label: "Home", path: "/" },
                  { icon: TrendingUp, label: "Trending Deals", path: "/search?q=trending" },
                  { icon: Sparkles, label: "Best Deals", path: "/search?q=best deals" },
                  { icon: Tag, label: "All Deals", path: "/search?q=" },
                  { icon: Layers3, label: "Shop the Look", path: "/looks" },
                  { icon: TrendingDown, label: "Price Drops", path: "/price-drops" },
                  { icon: Radio, label: "Live Shopping", path: "/live" },
                  { icon: Users, label: "Community Groups", path: "/community" },
                  { icon: Users, label: "Networking", path: "/community/networking" },
                  { icon: Bell, label: "Email Alerts", path: "/subscribe" },
                ].map((item) => (
                  <button key={item.label} onClick={() => menuNavigate(item.path)}
                    className="left-nav-item flex items-center justify-between w-full px-3 py-2.5 rounded-lg text-foreground hover:bg-white transition-all group">
                    <span className="flex items-center gap-3">
                      <span className="h-7 w-7 rounded-md bg-secondary flex items-center justify-center group-hover:bg-primary/10 transition-colors">
                        <item.icon className="h-3.5 w-3.5 text-accent" />
                      </span>
                      {item.label}
                    </span>
                    <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/30 group-hover:text-accent transition-colors" />
                  </button>
                ))}
              </div>

              {categories && categories.length > 0 && (
                <div className="px-3 py-1">
                  <div className="h-px bg-gradient-to-r from-transparent via-border to-transparent mx-2 mb-3" />
                  <p className="left-nav-label text-muted-foreground/70 px-3 mb-2">Categories</p>
                  {categories.map((cat) => (
                    <button key={cat.id} onClick={() => menuNavigate(`/search?q=${encodeURIComponent(cat.name)}`)}
                      className="left-nav-item flex items-center justify-between w-full px-3 py-2 rounded-lg text-foreground hover:bg-white transition-all group">
                      <span className="flex items-center gap-3">
                        <span className="h-2 w-2 rounded-full bg-accent/60 group-hover:bg-accent transition-colors" />
                        {cat.name}
                      </span>
                      <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/30 group-hover:text-accent transition-colors" />
                    </button>
                  ))}
                </div>
              )}

              <div className="px-3 py-3">
                <div className="h-px bg-gradient-to-r from-transparent via-border to-transparent mx-2 mb-3" />
                {user ? (
                  <>
                    <button onClick={() => menuNavigate("/wishlist")} className="left-nav-item flex items-center justify-between w-full px-3 py-2.5 rounded-lg text-foreground hover:bg-white transition-all group">
                      <span className="flex items-center gap-3">
                        <span className="h-7 w-7 rounded-md bg-rose-50 flex items-center justify-center">
                          <Heart className="h-3.5 w-3.5 text-rose-500" />
                        </span>
                        My Wishlist
                      </span>
                      <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/30 group-hover:text-accent transition-colors" />
                    </button>
                    <button onClick={() => menuNavigate("/profile")} className="left-nav-item flex items-center justify-between w-full px-3 py-2.5 rounded-lg text-foreground hover:bg-white transition-all group">
                      <span className="flex items-center gap-3">
                        <span className="h-7 w-7 rounded-md bg-primary/5 flex items-center justify-center">
                          <User className="h-3.5 w-3.5 text-primary" />
                        </span>
                        Profile
                      </span>
                      <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/30 group-hover:text-accent transition-colors" />
                    </button>
                    {dashboards.map(dashboard => (
                      <Button key={dashboard.to} variant="ghost" onClick={() => menuNavigate(dashboard.to)} className="left-nav-item flex items-center justify-between w-full px-3 py-2.5 rounded-lg text-primary hover:bg-background transition-all group">
                        <span className="flex items-center gap-3">
                          <span className="h-7 w-7 rounded-md bg-primary/5 flex items-center justify-center">
                            <Sparkles className="h-3.5 w-3.5 text-accent" />
                          </span>
                          {dashboard.label}
                        </span>
                        <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/30 group-hover:text-accent transition-colors" />
                      </Button>
                    ))}
                    <button onClick={() => { signOut(); setMenuOpen(false); }} className="left-nav-item flex items-center gap-3 w-full px-3 py-2.5 rounded-lg text-destructive hover:bg-destructive/5 transition-all mt-1">
                      <span className="h-7 w-7 rounded-md bg-destructive/5 flex items-center justify-center">
                        <LogOut className="h-3.5 w-3.5" />
                      </span>
                      Sign Out
                    </button>
                  </>
                ) : (
                  <button onClick={() => menuNavigate("/login")} className="flex items-center gap-2.5 w-full bg-gradient-to-r from-primary to-primary-glow text-primary-foreground justify-center py-3 rounded-xl text-sm font-bold mt-1 hover:opacity-95 active:scale-[0.98] transition-all shadow-elegant">
                    <LogIn className="h-4 w-4" /> Sign in / Sign up
                  </button>
                )}
              </div>

              {socials.length > 0 && (
                <div className="px-4 py-4">
                  <div className="h-px bg-gradient-to-r from-transparent via-border to-transparent mx-0 mb-3" />
                  <p className="left-nav-label text-muted-foreground/70 mb-3">Follow Us</p>
                  <div className="flex items-center gap-2.5">
                    {socials.map((s) => (
                      <a key={s.key} href={socialUrls[s.key]} target="_blank" rel="noopener noreferrer" aria-label={s.label}
                        className={`${s.bg} h-9 w-9 rounded-lg flex items-center justify-center shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all`}>
                        {s.icon}
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </>
  );
};

export default SideMenu;
