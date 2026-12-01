import "@/styles/reference-ui.css";
import BrandHeader from "@/components/BrandHeader";
import SideMenu from "@/components/SideMenu";
import HeroSection from "@/components/HeroSection";
import HomeProductMarketplace from "@/components/HomeProductMarketplace";
import FeaturedCurators from "@/components/FeaturedCurators";
import ShopByCategoryTiles from "@/components/ShopByCategoryTiles";
import BrandsSection from "@/components/BrandsSection";
import Footer from "@/components/Footer";
import MobileBottomNav from "@/components/MobileBottomNav";
import ExtensionCTA from "@/components/ExtensionCTA";
import CollabSection from "@/components/CollabSection";
import AiDiscoveryStrip from "@/components/AiDiscoveryStrip";
import SeasonalEdit from "@/components/SeasonalEdit";
import TrendingLooksSection from "@/components/TrendingLooksSection";
import PriceDropsSection from "@/components/PriceDropsSection";
import { Link } from "react-router-dom";

const Index = () => {
  return (
    <div className="home-reference min-h-screen flex flex-col pb-16 md:pb-0 bg-background">
      <SideMenu />
      <BrandHeader />
      <main className="flex-1">
        <HeroSection />
        <AiDiscoveryStrip />
        <HomeProductMarketplace
          beforeUnderFifty={
            <>
              <BrandsSection />
            </>
          }
        />
        <TrendingLooksSection />
        <PriceDropsSection />
        <SeasonalEdit />
        <FeaturedCurators />
        <ShopByCategoryTiles />
        <ExtensionCTA />
        <CollabSection />


        {/* Pricing teaser */}
        <section className="py-14 md:py-20 bg-gradient-to-b from-transparent via-secondary/40 to-transparent">
          <div className="w-full px-4 md:px-8 max-w-5xl text-center">
            <p className="editorial-eyebrow text-primary mb-3">Pricing</p>
            <h2 className="font-display text-2xl md:text-4xl text-foreground">
              Start free. Make it yours.
            </h2>
            <p className="mt-3 text-sm text-muted-foreground max-w-xl mx-auto">
              Deep links, the Chrome extension and your curator shop — free forever. Social posts and cinematic reels unlock on Pro.
            </p>
            <div className="mt-8 grid md:grid-cols-3 gap-4 text-left">
              <div className="rounded-2xl border border-border bg-card p-6 shadow-card">
                <p className="text-[10px] uppercase tracking-[0.22em] text-muted-foreground">Free</p>
                <p className="mt-2 text-3xl font-bold text-foreground">$0<span className="text-sm font-normal text-muted-foreground">/mo</span></p>
                <ul className="mt-4 space-y-1.5 text-sm text-muted-foreground">
                  <li>• Unlimited deep links</li>
                  <li>• Chrome extension</li>
                  <li>• Curator subshop</li>
                </ul>
              </div>
              <div className="rounded-2xl border-2 border-primary bg-card p-6 md:-translate-y-3 shadow-elegant">
                <p className="text-[10px] uppercase tracking-[0.22em] text-primary font-bold">Pro · Most Popular</p>
                <p className="mt-2 text-3xl font-bold text-foreground">$20<span className="text-sm font-normal text-muted-foreground">/mo</span></p>
                <ul className="mt-4 space-y-1.5 text-sm text-muted-foreground">
                  <li>• Social posts</li>
                  <li>• Reels & story videos</li>
                  <li>• Full analytics</li>
                </ul>
              </div>
              <div className="rounded-2xl border border-border bg-card p-6 shadow-card">
                <p className="text-[10px] uppercase tracking-[0.22em] text-muted-foreground">Enterprise</p>
                <p className="mt-2 text-3xl font-bold text-foreground">$99<span className="text-sm font-normal text-muted-foreground">/mo</span></p>
                <ul className="mt-4 space-y-1.5 text-sm text-muted-foreground">
                  <li>• Priority support</li>
                  <li>• SLAs & dedicated CSM</li>
                  <li>• Custom integrations</li>
                </ul>
              </div>
            </div>
            <Link
              to="/pricing"
              className="inline-block mt-8 px-8 py-3 rounded-full bg-primary text-primary-foreground text-xs uppercase tracking-[0.18em] font-semibold hover:opacity-90 transition"
            >
              See full pricing
            </Link>
          </div>
        </section>

        {/* Curator CTA */}
        <section className="py-14 md:py-20">
          <div className="w-full px-4 md:px-8 max-w-5xl">
            <div className="rounded-3xl gradient-curator p-8 md:p-12 grid md:grid-cols-2 gap-8 items-center border border-border">
              <div>
                <p className="editorial-eyebrow text-primary mb-3">For Tastemakers</p>
                <h2 className="font-display text-2xl md:text-4xl text-foreground leading-tight">
                  Open your own shop with us.
                </h2>
                <p className="mt-4 text-sm text-muted-foreground max-w-md">
                  Curate the deals you'd send to your closest friends. We handle the tech, the affiliate links, and the audience.
                </p>
              </div>
              <div className="flex md:justify-end">
                <Link
                  to="/curators/apply"
                  className="inline-block px-8 py-3.5 rounded-full bg-[#0B3472] text-white text-xs uppercase tracking-[0.18em] font-bold shadow-warm transition-colors hover:bg-[#082957] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B3472] focus-visible:ring-offset-2"
                >
                  Apply to be a curator
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>
      <Footer />
      <div className="md:hidden h-24" aria-hidden />
      <MobileBottomNav />

    </div>
  );
};

export default Index;
