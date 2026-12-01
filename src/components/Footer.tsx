import { Link } from "react-router-dom";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

const Footer = () => {
  const [xUrl, setXUrl] = useState<string | null>(null);
  const [igUrl, setIgUrl] = useState<string | null>(null);

  useEffect(() => {
    supabase
      .from("admin_settings")
      .select("key, value")
      .in("key", ["x_social_url", "instagram_url"])
      .then(({ data }) => {
        data?.forEach((r: any) => {
          if (r.key === "x_social_url" && r.value) setXUrl(r.value);
          if (r.key === "instagram_url" && r.value) setIgUrl(r.value);
        });
      });
  }, []);

  const columns = [
    {
      title: "For Shoppers",
      items: [
        { label: "All Deals", to: "/search?q=" },
        { label: "Trending", to: "/search?q=trending" },
        { label: "Shop the Look", to: "/looks" },
        { label: "Price Drops", to: "/price-drops" },
        { label: "Categories", to: "/search?q=" },
        { label: "Brands", to: "/search?q=" },
        { label: "Wishlist", to: "/wishlist" },
      ],
    },
    {
      title: "Explore",
      items: [
        { label: "About", to: "/" },
        { label: "Subscribe", to: "/subscribe" },
        { label: "Sign In", to: "/login" },
        { label: "Profile", to: "/profile" },
      ],
    },
    {
      title: "Support + Legal",
      items: [
        { label: "Contact", to: "/contact" },
        { label: "Privacy", to: "/privacy" },
        { label: "Terms", to: "/terms" },
        { label: "Affiliate Disclosure", to: "/affiliate-disclosure" },
      ],
    },

  ];

  return (
    <footer className="bg-[hsl(var(--hero-bg))] text-[hsl(var(--hero-ink))] mt-16">
      <div className="w-full px-6 md:px-12 py-16 md:py-20">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-10 md:gap-14">
          <div className="col-span-2 md:col-span-1">
            <Link to="/" className="font-serif text-3xl font-medium block mb-4">
              Curator District
            </Link>
            <p className="text-sm text-[hsl(var(--hero-ink))]/70 leading-relaxed max-w-xs">
              A slow edit of things actually worth buying — from Amazon
              and the corners of the web most feeds forget.
            </p>
            <div className="flex items-center gap-3 mt-6">
              {xUrl && (
                <a
                  href={xUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-9 h-9 rounded-full bg-black text-white flex items-center justify-center hover:scale-110 transition-transform shadow-sm"
                  aria-label="X"
                >
                  <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current">
                    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                  </svg>
                </a>
              )}
              {igUrl && (
                <a
                  href={igUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-9 h-9 rounded-full text-white flex items-center justify-center hover:scale-110 transition-transform shadow-sm"
                  style={{
                    background:
                      "radial-gradient(circle at 30% 110%, #FFD776 0%, #FF7A3D 25%, #E63970 50%, #C42D82 70%, #7A3FB0 100%)",
                  }}
                  aria-label="Instagram"
                >
                  <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2">
                    <rect x="3" y="3" width="18" height="18" rx="5" />
                    <circle cx="12" cy="12" r="4" />
                    <circle cx="17.5" cy="6.5" r="1" fill="currentColor" />
                  </svg>
                </a>
              )}
            </div>
          </div>

          {columns.map((col) => (
            <div key={col.title}>
              <h4 className="text-[10px] uppercase tracking-[0.24em] text-[#0B3472] mb-5 font-bold">
                {col.title}
              </h4>
              <ul className="space-y-3">
                {col.items.map((item) => (
                  <li key={item.label}>
                    <Link
                      to={item.to}
                      className="text-sm text-[hsl(var(--hero-ink))]/85 hover:text-[hsl(var(--hero-ink))] hover:underline underline-offset-4 transition-colors"
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-14 pt-8 border-t border-[hsl(var(--hero-ink))]/15 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <p className="text-[11px] text-[hsl(var(--hero-ink))]/60 max-w-2xl leading-relaxed">
            We may earn a commission as an Amazon Associate when you purchase
            through our links, at no additional cost to you.
          </p>
          <p className="text-[11px] text-[hsl(var(--hero-ink))]/60">
            © {new Date().getFullYear()} Curator District. All rights reserved.
          </p>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
