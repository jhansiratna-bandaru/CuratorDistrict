import { ArrowRight, BadgeCheck, Layers3 } from "lucide-react";
import { Link } from "react-router-dom";
import type { DiscoveredLook } from "@/lib/lookDiscovery";

export default function LookCard({ look, onShop, eager = false }: {
  look: DiscoveredLook;
  onShop: (look: DiscoveredLook) => void;
  eager?: boolean;
}) {
  const cover = look.coverUrl || look.products[0]?.image || "/placeholder.svg";
  const initials = look.curator.name.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase();

  return (
    <article className="group flex h-full min-w-0 flex-col overflow-hidden border border-border bg-card transition-shadow duration-300 hover:shadow-card">
      <button
        type="button"
        onClick={() => onShop(look)}
        className="relative block aspect-[4/3] w-full overflow-hidden bg-secondary text-left"
        aria-label={`Shop ${look.name} by ${look.curator.name}`}
      >
        <img
          src={cover}
          alt={look.name}
          loading={eager ? "eager" : "lazy"}
          className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.035]"
          onError={(event) => { event.currentTarget.src = "/placeholder.svg"; }}
        />
        <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 bg-background/95 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-foreground backdrop-blur">
          <Layers3 className="h-3 w-3" /> {look.products.length} pieces
        </span>
      </button>

      <div className="flex flex-1 flex-col p-4 md:p-5">
        <Link to={`/shop/${look.curator.slug}`} className="mb-3 flex w-fit max-w-full items-center gap-2 text-xs text-muted-foreground hover:text-foreground">
          {look.curator.avatarUrl ? (
            <img src={look.curator.avatarUrl} alt="" className="h-7 w-7 shrink-0 rounded-full border border-border object-cover" />
          ) : (
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-secondary text-[10px] font-semibold text-foreground">{initials}</span>
          )}
          <span className="truncate">Curated by <span className="font-medium text-foreground">{look.curator.name}</span></span>
          {look.curator.verified && <BadgeCheck className="h-3.5 w-3.5 shrink-0 text-primary" aria-label="Verified curator" />}
        </Link>

        <h3 className="font-display text-2xl leading-tight text-foreground">{look.name}</h3>
        {look.description && <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-muted-foreground">{look.description}</p>}

        <div className="mt-auto flex items-end justify-between gap-3 pt-5">
          <div className="flex min-w-0 -space-x-2" aria-label={`${look.products.length} products in this look`}>
            {look.products.map((product) => (
              <span key={product.id} className="h-11 w-11 overflow-hidden rounded-full border-2 border-card bg-secondary" title={product.title}>
                <img src={product.image} alt="" loading="lazy" className="h-full w-full object-cover" />
              </span>
            ))}
          </div>
          <button
            type="button"
            onClick={() => onShop(look)}
            className="inline-flex shrink-0 items-center gap-1.5 border-b border-foreground pb-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-foreground hover:text-primary hover:border-primary"
          >
            Shop the look <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </article>
  );
}
