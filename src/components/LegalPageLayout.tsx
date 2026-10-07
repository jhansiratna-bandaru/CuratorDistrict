import { ReactNode } from "react";
import BrandHeader from "@/components/BrandHeader";
import SideMenu from "@/components/SideMenu";
import Footer from "@/components/Footer";
import MobileBottomNav from "@/components/MobileBottomNav";

interface Props {
  eyebrow: string;
  title: ReactNode;
  intro?: string;
  updated?: string;
  children: ReactNode;
}

const LegalPageLayout = ({ eyebrow, title, intro, updated, children }: Props) => (
  <div className="min-h-screen flex flex-col pb-16 md:pb-0 bg-background">
    <SideMenu />
    <BrandHeader />
    <main className="flex-1">
      <section className="hero-bg text-[hsl(var(--hero-ink))] py-14 md:py-20">
        <div className="container mx-auto px-6 md:px-10 max-w-3xl">
          <p className="editorial-eyebrow text-[hsl(var(--hero-ink))]/60 mb-3">{eyebrow}</p>
          <h1 className="font-serif text-3xl md:text-5xl leading-[1.08]">{title}</h1>
          {intro && (
            <p className="mt-5 text-sm md:text-base text-[hsl(var(--hero-ink))]/75">{intro}</p>
          )}
          {updated && (
            <p className="mt-4 text-[11px] uppercase tracking-[0.18em] text-[hsl(var(--hero-ink))]/55">
              Last updated {updated}
            </p>
          )}
        </div>
      </section>

      <section className="py-12 md:py-20">
        <div className="container mx-auto px-6 md:px-10 max-w-3xl space-y-10 text-sm md:text-[15px] leading-relaxed text-muted-foreground">
          {children}
        </div>
      </section>
    </main>
    <Footer />
    <MobileBottomNav />
  </div>
);

export const LegalSection = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className="space-y-3">
    <h2 className="font-serif text-xl md:text-2xl text-foreground">{title}</h2>
    {children}
  </div>
);

export default LegalPageLayout;
