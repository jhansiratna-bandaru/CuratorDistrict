import { useState } from "react";
import { AlertCircle, ClipboardList, Eye, Link2, Mail, MousePointerClick, Package, RefreshCw, ShoppingBag, Store, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { resolveRange, RangeId } from "@/lib/analyticsRange";
import { useAdminAnalytics } from "@/hooks/useAdminAnalytics";
import { BarList, Kpi, PageHeading, Panel, RangePicker, TrendChart, countryName, flag, money } from "./analytics/AnalyticsParts";

type Go = (tab: string) => void;

export default function DashboardTab({ onNavigate, userEmail }: { onNavigate: Go; userEmail?: string | null }) {
  const [range, setRange] = useState<RangeId>("7d");
  const [cf, setCf] = useState("");
  const [ct, setCt] = useState("");
  const { from, to } = resolveRange(range, new Date(), cf, ct);
  const { data, isLoading, error, refetch, isFetching } = useAdminAnalytics(from, to);
  const b = data?.business;
  const ctr = data && data.visitors ? ((data.clicks / data.visitors) * 100).toFixed(1) : "0.0";
  const revenue = b?.revenue?.length ? b.revenue.map((r) => money(Number(r.total), r.currency)).join(" + ") : money(0);
  const greeting = (() => { const h = new Date().getHours(); return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"; })();

  const todo = [
    b?.pending_applications ? { label: `${b.pending_applications} curator application${b.pending_applications === 1 ? "" : "s"} waiting for review`, tab: "curators", icon: Users } : null,
    b?.awaiting_shipment ? { label: `${b.awaiting_shipment} paid order${b.awaiting_shipment === 1 ? "" : "s"} waiting to ship`, tab: "orders", icon: ShoppingBag } : null,
    b?.hidden_products ? { label: `${b.hidden_products} hidden or expired product${b.hidden_products === 1 ? "" : "s"}`, tab: "expired", icon: AlertCircle } : null,
  ].filter(Boolean) as { label: string; tab: string; icon: any }[];

  return (
    <div className="admin-stack">
      <PageHeading
        title={`${greeting}`}
        description={userEmail ? `Signed in as ${userEmail}. Here is how Curator District is doing.` : "Here is how Curator District is doing."}
        actions={<Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}><RefreshCw className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`} /> Refresh</Button>}
      />
      <RangePicker value={range} onChange={setRange} from={cf} to={ct} onFrom={setCf} onTo={setCt} />

      {error && <p className="admin-alert">Couldn't load the numbers: {(error as Error).message}</p>}

      <div className="admin-kpi-grid">
        <Kpi label="Visitors" icon={Users} loading={isLoading} value={(data?.visitors ?? 0).toLocaleString()} current={data?.visitors} previous={data?.prev_visitors} hint={`${data?.live_visitors ?? 0} online now`} />
        <Kpi label="Page views" icon={Eye} loading={isLoading} value={(data?.views ?? 0).toLocaleString()} current={data?.views} previous={data?.prev_views} hint="vs previous period" />
        <Kpi label="Deal clicks" icon={MousePointerClick} loading={isLoading} value={(data?.clicks ?? 0).toLocaleString()} current={data?.clicks} previous={data?.prev_clicks} hint={`${ctr}% of visitors`} />
        <Kpi label="Paid orders" icon={ShoppingBag} loading={isLoading} value={(b?.paid_orders ?? 0).toLocaleString()} hint={revenue} />
      </div>

      <div className="admin-grid-2-1">
        <Panel title="Traffic & clicks" action={<Button variant="link" size="sm" onClick={() => onNavigate("analytics")}>Click details</Button>}>
          <TrendChart data={data?.series || []} bucket={data?.bucket || "day"} series={[
            { key: "visitors", label: "Visitors", color: "hsl(var(--foreground))" },
            { key: "clicks", label: "Deal clicks", color: "hsl(var(--primary))" },
          ]} />
        </Panel>
        <Panel title="Needs your attention">
          {todo.length ? (
            <ul className="admin-todo">
              {todo.map((t) => (
                <li key={t.tab}><Button variant="ghost" onClick={() => onNavigate(t.tab)}><t.icon className="h-4 w-4 text-primary" /><span>{t.label}</span></Button></li>
              ))}
            </ul>
          ) : <p className="admin-empty text-muted-foreground">All caught up. Nothing is waiting for you.</p>}
          <div className="admin-mini-stats">
            <div><span className="text-muted-foreground">Live products</span><strong className="text-foreground">{(b?.products ?? 0).toLocaleString()}</strong></div>
            <div><span className="text-muted-foreground">Active shops</span><strong className="text-foreground">{b?.active_shops ?? 0}</strong></div>
            <div><span className="text-muted-foreground">New applications</span><strong className="text-foreground">{b?.new_applications ?? 0}</strong></div>
            <div><span className="text-muted-foreground">New subscribers</span><strong className="text-foreground">{b?.new_subscribers ?? 0}</strong></div>
          </div>
        </Panel>
      </div>

      <div className="admin-grid-2">
        <Panel title="Most clicked products">
          {data?.top_products?.length ? (
            <ol className="admin-rank">
              {data.top_products.slice(0, 6).map((p, i) => (
                <li key={(p.id || "x") + i}>
                  <span className="admin-rank-n text-muted-foreground">{i + 1}</span>
                  {p.image_url ? <img src={p.image_url} alt="" loading="lazy" /> : <span className="admin-rank-img" />}
                  <span className="truncate text-foreground">{p.title}</span>
                  <strong className="text-foreground">{p.clicks}</strong>
                </li>
              ))}
            </ol>
          ) : <p className="admin-empty text-muted-foreground">No deal clicks in this period yet.</p>}
        </Panel>
        <Panel title="Top pages" action={<Button variant="link" size="sm" onClick={() => onNavigate("page-analytics")}>All pages</Button>}>
          <BarList rows={(data?.top_pages || []).slice(0, 6)} />
        </Panel>
        <Panel title="Where visitors come from">
          <BarList rows={(data?.countries || []).slice(0, 6)} suffix="visitors" format={(c) => `${flag(c)}  ${countryName(c)}`} />
        </Panel>
        <Panel title="Traffic sources">
          <BarList rows={(data?.referrers || []).slice(0, 6)} suffix="visitors" />
        </Panel>
      </div>

      <Panel title="Quick actions">
        <div className="admin-quick">
          {[
            { label: "Add a product", tab: "links", icon: Link2 },
            { label: "Manage products", tab: "products", icon: Package },
            { label: "Orders", tab: "orders", icon: ShoppingBag },
            { label: "Curator outreach", tab: "curators", icon: ClipboardList },
            { label: "Emails & alerts", tab: "emails", icon: Mail },
            { label: "Shops", tab: "subadmins", icon: Store },
          ].map((q) => (
            <Button key={q.tab} variant="outline" onClick={() => onNavigate(q.tab)}><q.icon className="h-4 w-4" />{q.label}</Button>
          ))}
        </div>
      </Panel>
    </div>
  );
}
