import { Link, useNavigate, useLocation } from "react-router-dom";
import { Search, Menu, Store, Palette } from "lucide-react";
import { useTheme } from "@/contexts/ThemeContext";
import { useEffect, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import logoIcon from "@/assets/cd-logo.png";
import { Button } from "@/components/ui/button";
import { useDashboardLinks } from "@/hooks/useDashboardLinks";

/**
 * Editorial top navigation.
 * Logo + wordmark, underline-on-hover nav links, social icons, search + menu.
 * On the home page the header is transparent until the user scrolls, then it
 * locks into a white background so it stays readable over the hero banner.
 */
const BrandHeader = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const isHome = location.pathname === "/";
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const { user } = useAuth();
  const dashboards = useDashboardLinks();
  const dashboard = dashboards[0];

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 10);
    window.addEventListener("scroll", handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const { data: shops = [] } = useQuery({
    queryKey: ["header-curators"],
    queryFn: async () => {
      const { data } = await supabase
        .from("subadmin_profiles")
        .select("display_name, shop_slug, avatar_url")
        .eq("is_active", true)
        .order("display_name", { ascending: true });
      return (data as Array<{ display_name: string; shop_slug: string; avatar_url: string | null }>) ?? [];
    },
    staleTime: 5 * 60 * 1000,
  });


  const { data: social } = useQuery({
    queryKey: ["header-social-urls"],
    queryFn: async () => {
      const { data } = await supabase
        .from("admin_settings")
        .select("key, value")
        .in("key", ["whatsapp_group_url", "x_social_url", "instagram_url"]);
      const map: Record<string, string> = {};
      (data || []).forEach((r: any) => {
        if (r.value) map[r.key] = r.value;
      });
      return map;
    },
    staleTime: 5 * 60 * 1000,
  });

  const submitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    navigate(`/search?q=${encodeURIComponent(query.trim())}`);
    setSearchOpen(false);
  };

  // Grouped menus: related destinations live under one hover dropdown.
  const navGroups: Array<{
    label: string;
    items: Array<{ label: string; to: string; hint: string }>;
  }> = [
    {
      label: "Discover",
      items: [
        { label: "Shop the Look", to: "/looks", hint: "Complete edits from every curator" },
        { label: "Categories", to: "/search?q=", hint: "Browse the full catalogue" },
        { label: "Guided Discovery", to: "/ai", hint: "Let AI find your match" },
      ],
    },
    {
      label: "Community",
      items: [
        { label: "Groups & Feed", to: "/community", hint: "Groups, posts, chat & collabs" },
        { label: "Networking", to: "/community/networking", hint: "Meet curators & partner up" },
      ],
    },
  ];

  const navItems: Array<{ label: string; to: string }> = [
    { label: "Live Shopping", to: "/live" },
    { label: "Pricing", to: "/pricing" },
  ];

  // Shared underline-on-hover styling for all nav links — uses currentColor so it adapts to header text color
  const navLinkClass =
    "relative text-[15px] 2xl:text-[17px] font-medium whitespace-nowrap transition-colors py-2 " +
    "after:content-[''] after:absolute after:left-0 after:-bottom-0.5 after:h-[2px] after:w-full after:bg-current " +
    "after:scale-x-0 after:origin-right after:transition-transform after:duration-300 " +
    "hover:after:scale-x-100 hover:after:origin-left";

  // On the home page, before scrolling, the header sits over the rotating hero.
  // mix-blend-mode:difference makes text-only elements auto-invert against any background
  // while branded social icons and the colored wordmark stay untouched.
  const atTop = isHome && !scrolled;
  const blend = atTop ? "[mix-blend-mode:difference] text-white" : "text-foreground";

  return (
    <header
      className={
        `${isHome ? "fixed" : "sticky"} top-0 left-0 right-0 z-40 transition-all duration-300 ` +
        (atTop
          ? "bg-transparent"
          : "bg-background/95 backdrop-blur-xl border-b border-border")
      }
    >
      <div className="w-full px-3 md:px-8 2xl:px-12">
        <div className="flex items-center justify-between gap-2 h-16 md:h-[92px]">
          {/* Icon + wordmark */}
          <Link to="/" className="flex items-center shrink-0 group" aria-label="Curator District home">
            <img
              src={logoIcon}
              alt=""
              className="h-9 md:h-14 2xl:h-16 w-auto object-contain mr-2 md:mr-3 animate-[logo-float_4s_ease-in-out_infinite] transition-transform duration-500 group-hover:scale-110 group-hover:rotate-3"
            />

            <span
              className="font-display text-[20px] md:text-[28px] 2xl:text-[31px] font-medium tracking-[-0.01em] leading-none whitespace-nowrap"
              style={{
                textShadow: atTop ? "0 1px 5px rgba(255,255,255,0.28)" : "none",
              }}
            >
              <span className="font-extrabold text-[#0B3472] [text-shadow:0_1px_2px_rgba(255,255,255,0.45)]">Curator</span>
              <span className="ml-1.5 font-normal tracking-[0.02em] text-[#D5A62B]">
                District
              </span>
            </span>

          </Link>



          {/* Center nav (desktop) */}
          <nav className={`hidden xl:flex items-center gap-6 2xl:gap-9 ${blend}`}>
            <Link to="/" className={navLinkClass}>
              Home
            </Link>
            <div className="relative group">
              <button type="button" className={navLinkClass}>
                Curator Shops

              </button>
              <div className="absolute left-1/2 -translate-x-1/2 top-full pt-3 opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-200 z-50 [mix-blend-mode:normal]">
                <div className="w-72 bg-background border border-border rounded-2xl shadow-2xl overflow-hidden">
                  <div className="px-5 py-3 border-b border-border/60">
                    <p className="text-[10px] uppercase tracking-[0.25em] text-muted-foreground">Curator Shops</p>
                    <p className="text-xs text-muted-foreground/80 mt-0.5">Step inside their shop</p>
                  </div>
                  <div className="max-h-80 overflow-y-auto py-2">
                    {shops.length === 0 ? (
                      <p className="px-5 py-4 text-xs text-muted-foreground">No curators yet.</p>
                    ) : (
                      shops.map((s) => (
                        <Link
                          key={s.shop_slug}
                          to={`/shop/${s.shop_slug}`}
                          className="flex items-center gap-3 px-5 py-2.5 hover:bg-secondary/70 transition-colors group/item"
                        >
                          {s.avatar_url ? (
                            <img
                              src={s.avatar_url}
                              alt={`${s.display_name} shop logo`}
                              loading="lazy"
                              className="h-9 w-9 rounded-full object-cover border border-border shrink-0"
                            />
                          ) : (
                            <span className="h-9 w-9 rounded-full bg-secondary flex items-center justify-center text-[11px] font-medium text-foreground/70 group-hover/item:bg-foreground group-hover/item:text-background transition-colors shrink-0">
                              {s.display_name?.trim()?.charAt(0)?.toUpperCase() || <Store className="h-3.5 w-3.5" />}
                            </span>
                          )}
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-foreground truncate">{s.display_name}</p>
                            <p className="text-[11px] text-muted-foreground truncate">/shop/{s.shop_slug}</p>
                          </div>
                        </Link>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>
            {navGroups.map((group) => (
              <div key={group.label} className="relative group">
                <button type="button" className={navLinkClass}>
                  {group.label}
                </button>
                <div className="absolute left-1/2 -translate-x-1/2 top-full pt-3 opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-200 z-50 [mix-blend-mode:normal]">
                  <div className="w-64 bg-background border border-border rounded-2xl shadow-2xl overflow-hidden py-2">
                    {group.items.map((item) => (
                      <Link
                        key={item.to}
                        to={item.to}
                        className="block px-5 py-2.5 hover:bg-secondary/70 transition-colors"
                      >
                        <p className="text-sm font-medium text-foreground">{item.label}</p>
                        <p className="text-[11px] text-muted-foreground">{item.hint}</p>
                      </Link>
                    ))}
                  </div>
                </div>
              </div>
            ))}
            {navItems.map((item) => (
              <Link key={item.label} to={item.to} className={navLinkClass}>
                {item.label}
              </Link>
            ))}
          </nav>

          {/* Right cluster */}
          <div className="flex items-center gap-1 md:gap-2 shrink-0">
            {/* Social icons (desktop) — keep brand colors, no blend */}
            <div className="hidden 2xl:flex items-center gap-2 mr-1">
              {social?.instagram_url && (
                <a
                  href={social.instagram_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Instagram"
                  className="h-9 w-9 flex items-center justify-center rounded-full text-white shadow-sm hover:scale-110 transition-transform"
                  style={{
                    background:
                      "radial-gradient(circle at 30% 110%, #FFD776 0%, #FF7A3D 25%, #E63970 50%, #C42D82 70%, #7A3FB0 100%)",
                  }}
                >
                  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
                    <rect x="3" y="3" width="18" height="18" rx="5" />
                    <circle cx="12" cy="12" r="4" />
                    <circle cx="17.5" cy="6.5" r="1" fill="currentColor" />
                  </svg>
                </a>
              )}
              {social?.x_social_url && (
                <a
                  href={social.x_social_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="X"
                  className="h-9 w-9 flex items-center justify-center rounded-full bg-black text-white shadow-sm hover:scale-110 transition-transform"
                >
                  <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 fill-current" aria-hidden="true">
                    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                  </svg>
                </a>
              )}
              {social?.whatsapp_group_url && (
                <a
                  href={social.whatsapp_group_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="WhatsApp"
                  className="h-9 w-9 flex items-center justify-center rounded-full text-white shadow-sm hover:scale-110 transition-transform"
                  style={{ backgroundColor: "#25D366" }}
                >
                  <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
                    <path d="M.057 24l1.687-6.163a11.867 11.867 0 01-1.587-5.946C.16 5.335 5.495 0 12.05 0a11.817 11.817 0 018.413 3.488 11.824 11.824 0 013.48 8.414c-.003 6.555-5.338 11.89-11.893 11.89a11.9 11.9 0 01-5.688-1.448L.057 24zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884a9.86 9.86 0 001.51 5.26l-.999 3.648 3.978-.607zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413z" />
                  </svg>
                </a>
              )}
            </div>

            <ThemeToggle />

            <button
              onClick={() => setSearchOpen((v) => !v)}
              aria-label="Search"
              className={`h-9 w-9 md:h-10 md:w-10 flex items-center justify-center rounded-full border transition-colors ${
                atTop
                  ? "[mix-blend-mode:difference] text-white border-white/60 hover:bg-white/10"
                  : "text-foreground border-foreground/20 hover:bg-foreground hover:text-background hover:border-foreground"
              }`}
            >
              <Search className="h-4 w-4" />
            </button>
            <Button
              variant="ghost"
              onClick={() => navigate(user ? (dashboard?.to ?? "/profile") : "/login")}
              aria-label={user ? (dashboard?.label ?? "Account") : "Sign In"}
              className={`hidden md:flex h-10 2xl:h-11 px-4 2xl:px-5 items-center gap-2 rounded-full border transition-colors text-[13px] 2xl:text-[15px] uppercase tracking-[0.14em] 2xl:tracking-[0.18em] ${
                atTop
                  ? "[mix-blend-mode:difference] text-white border-white hover:bg-white/10"
                  : "text-foreground border-foreground hover:bg-foreground hover:text-background"
              }`}
            >
              {user ? (dashboard ? (dashboard.to === "/admin" ? "Admin" : "Shop Admin") : "Account") : "Sign In"}
            </Button>
            <button
              aria-label="Menu"
              onClick={() => {
                const evt = new CustomEvent("nisiaura:open-menu");
                window.dispatchEvent(evt);
              }}
              className={`h-9 w-9 md:h-10 md:w-10 flex items-center justify-center rounded-full transition-colors ${
                atTop
                  ? "[mix-blend-mode:difference] text-white hover:bg-white/10"
                  : "text-foreground hover:bg-foreground/5"
              }`}
            >
              <Menu className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Inline search drawer */}
        {searchOpen && (
          <form onSubmit={submitSearch} className="pb-4">
            <div className="relative">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="What are you shopping for?"
                className="w-full bg-secondary/60 border border-border rounded-full pl-12 pr-5 py-3 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-foreground"
              />
            </div>
          </form>
        )}
      </div>
    </header>
  );
};

const ThemeToggle = () => {
  const { theme, setTheme } = useTheme();
  return (
    <button
      onClick={() => setTheme("beige")}
      aria-label="Theme: Beige aesthetic"
      title="Theme: Beige aesthetic"
      className="hidden sm:flex h-9 w-9 md:h-10 md:w-10 items-center justify-center rounded-full border border-border text-foreground/80 hover:bg-foreground hover:text-background hover:border-foreground transition-colors"
    >
      <Palette className="h-4 w-4" />
    </button>
  );
};

export default BrandHeader;
