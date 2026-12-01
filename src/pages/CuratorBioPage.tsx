import { Helmet } from "react-helmet-async";
import { Link, useParams } from "react-router-dom";
import { useState } from "react";
import { BadgeCheck, Copy, Instagram, Youtube, Globe, Store } from "lucide-react";
import { Button } from "@/components/ui/button";
import DealCard from "@/components/DealCard";
import LookCard from "@/components/LookCard";
import LookShoppingDialog from "@/components/LookShoppingDialog";
import { useSubadminBySlug, useSubadminProducts } from "@/hooks/useSubadmin";
import { useAllLooks } from "@/hooks/useAllLooks";
import { processProducts } from "@/lib/productHelpers";
import { PUBLIC_SITE_URL } from "@/lib/shareUrl";
import { useToast } from "@/hooks/use-toast";
import type { DiscoveredLook } from "@/lib/lookDiscovery";

/** Mobile-first link-in-bio page for a curator: socials, latest looks, top picks. */
export default function CuratorBioPage() {
  const { slug } = useParams();
  const { toast } = useToast();
  const { data: shopData, isLoading } = useSubadminBySlug(slug);
  const shop = shopData as any;
  const { data: rawProducts = [] } = useSubadminProducts(shop?.user_id);
  const { data: looks = [] } = useAllLooks();
  const [selected, setSelected] = useState<DiscoveredLook | null>(null);

  if (isLoading) return <div className="min-h-screen grid place-items-center text-muted-foreground">Loading…</div>;
  if (!shop) return (
    <div className="min-h-screen grid place-items-center px-6 text-center">
      <div><h1 className="font-display text-3xl">Curator not found</h1><Link to="/" className="mt-4 inline-block text-primary underline">Go to Curator District</Link></div>
    </div>
  );

  const socials = (shop.socials ?? {}) as Record<string, string | undefined>;
  const products = processProducts(rawProducts as any).filter((p: any) => !p.is_hidden).slice(0, 8);
  const myLooks = looks.filter((l) => l.curator.ownerId === shop.user_id).slice(0, 3);
  const bioUrl = `${PUBLIC_SITE_URL}/c/${shop.shop_slug}`;
  const copy = async () => {
    try { await navigator.clipboard.writeText(bioUrl); toast({ title: "Link copied", description: "Paste it into your Instagram or TikTok bio." }); }
    catch { toast({ title: "Couldn't copy", description: bioUrl, variant: "destructive" }); }
  };
  const socialLinks = [
    { key: "instagram", label: "Instagram", Icon: Instagram },
    { key: "youtube", label: "YouTube", Icon: Youtube },
    { key: "tiktok", label: "TikTok", Icon: Globe },
    { key: "website", label: "Website", Icon: Globe },
  ].filter((s) => socials[s.key]);

  return (
    <div className="min-h-screen bg-secondary/30">
      <Helmet><title>{`${shop.display_name} · Curator District`}</title></Helmet>
      <main className="mx-auto max-w-md px-4 py-8">
        <header className="text-center">
          {shop.avatar_url
            ? <img src={shop.avatar_url} alt={shop.display_name} className="mx-auto h-24 w-24 rounded-full object-cover ring-2 ring-primary/40" />
            : <div className="mx-auto grid h-24 w-24 place-items-center rounded-full bg-primary text-3xl text-primary-foreground">{shop.display_name.charAt(0)}</div>}
          <h1 className="mt-4 flex items-center justify-center gap-1 font-display text-3xl text-foreground">
            {shop.display_name}{shop.verified && <BadgeCheck className="h-5 w-5 text-primary" aria-label="Verified" />}
          </h1>
          {shop.tagline && <p className="mt-1 text-muted-foreground">{shop.tagline}</p>}
        </header>
        <nav className="mt-6 space-y-3">
          <Button asChild className="w-full" size="lg"><Link to={`/shop/${shop.shop_slug}`}><Store className="mr-2 h-4 w-4" />Visit my full shop</Link></Button>
          {socialLinks.map(({ key, label, Icon }) => (
            <Button key={key} asChild variant="outline" className="w-full" size="lg">
              <a href={socials[key]} target="_blank" rel="noopener noreferrer"><Icon className="mr-2 h-4 w-4" />{label}</a>
            </Button>
          ))}
        </nav>
        {myLooks.length > 0 && (
          <section className="mt-10">
            <h2 className="mb-3 font-display text-2xl">Latest looks</h2>
            <div className="space-y-4">{myLooks.map((look) => <LookCard key={look.id} look={look} onShop={() => setSelected(look)} />)}</div>
          </section>
        )}
        {products.length > 0 && (
          <section className="mt-10">
            <h2 className="mb-3 font-display text-2xl">My top picks</h2>
            <div className="grid grid-cols-2 gap-3">{products.map((p, i) => <DealCard key={p.id} product={p} index={i} curatorName={shop.display_name} curatorSlug={shop.shop_slug} ownerId={shop.user_id} />)}</div>
          </section>
        )}
        <footer className="mt-10 text-center text-sm text-muted-foreground">
          <button type="button" onClick={copy} className="inline-flex items-center gap-1 underline"><Copy className="h-3.5 w-3.5" />Copy this bio link</button>
          <p className="mt-3">Curated on <Link to="/" className="font-semibold text-foreground">Curator District</Link> · <Link to="/curators" className="underline">Start your own</Link></p>
        </footer>
      </main>
      {selected && <LookShoppingDialog look={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}
