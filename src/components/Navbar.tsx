import { Link, useNavigate } from "react-router-dom";
import {
  Search, Menu, X, LogIn, LogOut, Home, TrendingUp, Tag, Sparkles,
  ChevronRight, Bell, Heart, User, MessageCircle, Instagram, Layers3,
  TrendingDown,
} from "lucide-react";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useAuth } from "@/hooks/useAuth";
import { useCategories } from "@/hooks/useData";
import { supabase } from "@/integrations/supabase/client";
import { MagnificationDock } from "@/components/ui/magnification-dock";
import logo from "@/assets/cd-logo.png";

/**
 * Single unified header — replaces the old navbar + brand banner.
 * Layout:  [☰] [logo] [tagline ............................] [search] [Follow Us icons]
 * The hamburger opens a slide-in side drawer with primary nav + categories
 * (works the same on desktop AND mobile).
 */
const Navbar = () => {
  const [searchQuery, setSearchQuery] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const navigate = useNavigate();
  const { user, isAdmin, signOut } = useAuth();
  const { data: categories } = useCategories();
  const [socialUrls, setSocialUrls] = useState<Record<string, string>>({});

  useEffect(() => {
    supabase
      .from("admin_settings")
      .select("key, value")
      .in("key", [
        "whatsapp_group_url",
        "instagram_url",
        "x_social_url",
      ])
      .then(({ data }) => {
        const map: Record<string, string> = {};
        data?.forEach((row: any) => { if (row.value) map[row.key] = row.value; });
        setSocialUrls(map);
      });
  }, []);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      navigate(`/search?q=${encodeURIComponent(searchQuery.trim())}`);
      setSearchQuery("");
      setMenuOpen(false);
    }
  };

  const menuNavigate = (path: string) => {
    navigate(path);
    setMenuOpen(false);
  };

  // Header social row: WhatsApp + Instagram + X (Twitter).
  const socials = [
    {
      key: "whatsapp_group_url", label: "WhatsApp", bg: "bg-[#25D366]",
      icon: <MessageCircle className="h-4 w-4 text-white" strokeWidth={2.5} />,
    },
    {
      key: "instagram_url", label: "Instagram",
      bg: "bg-gradient-to-br from-[#FCAF45] via-[#E1306C] to-[#5851DB]",
      icon: <Instagram className="h-4 w-4 text-white" strokeWidth={2.5} />,
    },
    {
      key: "x_social_url", label: "X (Twitter)", bg: "bg-foreground",
      icon: (
        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 fill-background">
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </svg>
      ),
    },
  ].filter((s) => socialUrls[s.key]);

  const openSocialLink = (url: string) => {
    const newWindow = window.open(url, "_blank", "noopener,noreferrer");
    if (newWindow) newWindow.opener = null;
  };

  return (
    <>
      <header className="sticky top-0 z-50 bg-gradient-to-r from-background via-secondary/40 to-background border-b border-border shadow-sm backdrop-blur-xl">
        <div className="container mx-auto px-3 md:px-6">
          <div className="flex items-center gap-2 md:gap-4 py-2.5 md:py-3">
            {/* Hamburger — opens side drawer with menu + categories */}
            <button
              aria-label="Open menu"
              onClick={() => setMenuOpen(true)}
              className="shrink-0 h-10 w-10 md:h-11 md:w-11 rounded-xl bg-primary/10 hover:bg-primary/15 text-primary flex items-center justify-center transition-colors"
            >
              <Menu className="h-5 w-5 md:h-5.5 md:w-5.5" strokeWidth={2.5} />
            </button>

            {/* Logo */}
            <Link to="/" className="shrink-0 flex items-center gap-2.5">
              <img
                src={logo}
                alt="Curator District — Smart Collection, Curated by people. Linked for you."
                className="h-11 w-11 md:h-16 md:w-16 rounded-full object-contain ring-2 ring-primary/80 bg-white shadow-warm"
              />
              <span className="hidden sm:flex flex-col leading-none">
                <span className="font-display text-base md:text-2xl font-extrabold text-primary tracking-tight">
                  Curator District
                </span>
                <span className="hidden md:block text-[10px] font-bold text-accent uppercase tracking-wider mt-0.5">
                  Curated by people · Linked for you
                </span>
              </span>
            </Link>

            {/* Tagline (desktop) */}
            <div className="hidden lg:flex flex-1 min-w-0 px-4">
              <h2 className="font-display text-base xl:text-lg font-bold text-foreground truncate">
                Curated for you. <span className="text-primary">Bigger savings every day.</span>
              </h2>
            </div>

            {/* Search */}
            <form onSubmit={handleSearch} className="flex-1 lg:flex-none lg:w-72 min-w-0">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search deals..."
                  className="w-full pl-9 pr-3 py-2 md:py-2.5 rounded-xl bg-card border border-border text-sm focus:outline-none focus:ring-2 focus:ring-accent/30 focus:border-accent/30 transition-all text-foreground placeholder:text-muted-foreground"
                />
              </div>
            </form>

            {/* Social icons */}
            {socials.length > 0 && (
              <div className="hidden md:flex shrink-0 items-center gap-1.5">
                <span className="font-display italic text-[10px] text-primary font-bold tracking-wider mr-1">
                  Follow
                </span>
                <MagnificationDock
                  items={socials.map((social) => ({
                    icon: social.icon,
                    label: social.label,
                    onClick: () => openSocialLink(socialUrls[social.key]),
                    className: social.bg,
                  }))}
                />
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Slide-in side drawer (desktop + mobile) */}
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
              className="fixed left-0 top-0 bottom-0 w-[300px] z-[9999] overflow-y-auto"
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
                <p className="text-[10px] font-bold text-muted-foreground/70 uppercase tracking-[0.18em] px-3 mb-2">Navigate</p>
                {[
                  { icon: Home, label: "Home", path: "/" },
                  { icon: TrendingUp, label: "Trending Deals", path: "/search?q=trending" },
                  { icon: Sparkles, label: "Best Deals", path: "/search?q=best deals" },
                  { icon: Tag, label: "All Deals", path: "/search?q=" },
                  { icon: Layers3, label: "Shop the Look", path: "/looks" },
                  { icon: TrendingDown, label: "Price Drops", path: "/price-drops" },
                  { icon: Bell, label: "Email Alerts", path: "/subscribe" },
                ].map((item) => (
                  <button key={item.label} onClick={() => menuNavigate(item.path)}
                    className="flex items-center justify-between w-full px-3 py-2.5 rounded-lg text-sm font-medium text-foreground hover:bg-white transition-all group">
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

              {/* Categories */}
              {categories && categories.length > 0 && (
                <div className="px-3 py-1">
                  <div className="h-px bg-gradient-to-r from-transparent via-border to-transparent mx-2 mb-3" />
                  <p className="text-[10px] font-bold text-muted-foreground/70 uppercase tracking-[0.18em] px-3 mb-2">Categories</p>
                  {categories.map((cat) => (
                    <button key={cat.id} onClick={() => menuNavigate(`/search?q=${encodeURIComponent(cat.name)}`)}
                      className="flex items-center justify-between w-full px-3 py-2 rounded-lg text-sm font-medium text-foreground hover:bg-white transition-all group">
                      <span className="flex items-center gap-3">
                        <span className="h-2 w-2 rounded-full bg-accent/60 group-hover:bg-accent transition-colors" />
                        {cat.name}
                      </span>
                      <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/30 group-hover:text-accent transition-colors" />
                    </button>
                  ))}
                </div>
              )}

              {/* Account */}
              <div className="px-3 py-3">
                <div className="h-px bg-gradient-to-r from-transparent via-border to-transparent mx-2 mb-3" />
                {user ? (
                  <>
                    <button onClick={() => menuNavigate("/wishlist")} className="flex items-center justify-between w-full px-3 py-2.5 rounded-lg text-sm font-semibold text-foreground hover:bg-white transition-all group">
                      <span className="flex items-center gap-3">
                        <span className="h-7 w-7 rounded-md bg-rose-50 flex items-center justify-center">
                          <Heart className="h-3.5 w-3.5 text-rose-500" />
                        </span>
                        My Wishlist
                      </span>
                      <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/30 group-hover:text-accent transition-colors" />
                    </button>
                    <button onClick={() => menuNavigate("/profile")} className="flex items-center justify-between w-full px-3 py-2.5 rounded-lg text-sm font-semibold text-foreground hover:bg-white transition-all group">
                      <span className="flex items-center gap-3">
                        <span className="h-7 w-7 rounded-md bg-primary/5 flex items-center justify-center">
                          <User className="h-3.5 w-3.5 text-primary" />
                        </span>
                        Profile
                      </span>
                      <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/30 group-hover:text-accent transition-colors" />
                    </button>
                    {isAdmin && (
                      <button onClick={() => menuNavigate("/admin")} className="flex items-center justify-between w-full px-3 py-2.5 rounded-lg text-sm font-semibold text-primary hover:bg-white transition-all group">
                        <span className="flex items-center gap-3">
                          <span className="h-7 w-7 rounded-md bg-primary/5 flex items-center justify-center">
                            <Sparkles className="h-3.5 w-3.5 text-accent" />
                          </span>
                          Admin Panel
                        </span>
                        <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/30 group-hover:text-accent transition-colors" />
                      </button>
                    )}
                    <button onClick={() => { signOut(); setMenuOpen(false); }} className="flex items-center gap-3 w-full px-3 py-2.5 rounded-lg text-sm font-medium text-destructive hover:bg-destructive/5 transition-all mt-1">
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

              {/* Social row in drawer */}
              {socials.length > 0 && (
                <div className="px-4 py-4">
                  <div className="h-px bg-gradient-to-r from-transparent via-border to-transparent mx-0 mb-3" />
                  <p className="text-[10px] font-bold text-muted-foreground/70 uppercase tracking-[0.18em] mb-3">Follow Us</p>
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

export default Navbar;
