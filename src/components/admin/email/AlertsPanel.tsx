import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDownRight, Bell, Mail, ShoppingBag, UserPlus, XCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import { Panel } from "../analytics/AnalyticsParts";
import { Recipient, saveAdminSetting, useAdminSetting, useEmailStatus } from "./emailApi";

const ALERTS = [
  { key: "new_application", label: "New curator application" },
  { key: "new_order", label: "New paid order" },
  { key: "new_subscriber", label: "New deal-alert subscriber" },
  { key: "failed_email", label: "An email could not be sent" },
  { key: "deal_watchdog", label: "An Amazon price drop or stock change is detected" },
] as const;

type Prefs = { recipient: string } & Record<(typeof ALERTS)[number]["key"], boolean>;

export default function AlertsPanel({ onReply, onNavigate }: { onReply: (r: Recipient) => void; onNavigate: (tab: string) => void }) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const { data: status } = useEmailStatus();
  const { data: saved } = useAdminSetting("email_alert_prefs");
  const [prefs, setPrefs] = useState<Prefs>({ recipient: "", new_application: true, new_order: true, new_subscriber: false, failed_email: true, deal_watchdog: true });
  useEffect(() => { if (saved) { try { setPrefs((p) => ({ ...p, ...JSON.parse(saved) })); } catch { /* ignore */ } } }, [saved]);

  const since = new Date(Date.now() - 14 * 864e5).toISOString();
  const { data: feed } = useQuery({
    queryKey: ["admin-alert-feed"],
    queryFn: async () => {
      const [apps, orders, failed, subs, watchdog] = await Promise.all([
        supabase.from("curator_applications").select("id, full_name, email, desired_shop_name, status, created_at").gte("created_at", since).order("created_at", { ascending: false }).limit(20),
        supabase.from("orders").select("id, order_number, customer_name, total, currency, created_at").eq("payment_status", "paid").in("status", ["confirmed", "packed"]).order("created_at", { ascending: false }).limit(20),
        supabase.from("admin_email_messages").select("id, recipient_email, subject, error, created_at").eq("status", "failed").gte("created_at", since).order("created_at", { ascending: false }).limit(20),
        supabase.from("email_subscribers").select("id, email, created_at").gte("created_at", since).order("created_at", { ascending: false }).limit(20),
        supabase.from("deal_watchdog_events").select("id, kind, previous_price, current_price, drop_percent, created_at, products(title)").gte("created_at", since).order("created_at", { ascending: false }).limit(20),
      ]);
      const items = [
        ...(apps.data || []).map((a: any) => ({ id: `a-${a.id}`, at: a.created_at, icon: UserPlus, title: `${a.full_name} applied${a.desired_shop_name ? ` for “${a.desired_shop_name}”` : ""}`, sub: `${a.email} · ${a.status}`, reply: { email: a.email, name: a.full_name, shop_name: a.desired_shop_name } as Recipient, tab: "curators" })),
        ...(orders.data || []).map((o: any) => ({ id: `o-${o.id}`, at: o.created_at, icon: ShoppingBag, title: `Order ${o.order_number} is paid and waiting to ship`, sub: `${o.customer_name} · ${o.currency} ${Number(o.total).toFixed(2)}`, tab: "orders" })),
        ...(failed.data || []).map((m: any) => ({ id: `m-${m.id}`, at: m.created_at, icon: XCircle, title: `Email to ${m.recipient_email} wasn't sent`, sub: m.error || m.subject })),
        ...(subs.data || []).map((s: any) => ({ id: `s-${s.id}`, at: s.created_at, icon: Mail, title: "New deal-alert subscriber", sub: s.email })),
        ...(watchdog.data || []).map((d: any) => ({
          id: `d-${d.id}`, at: d.created_at, icon: ArrowDownRight, tab: "watchdog",
          title: d.kind === "price_drop" ? `${d.products?.title || "Amazon product"} dropped ${Number(d.drop_percent || 0).toFixed(1)}%` : `${d.products?.title || "Amazon product"} is ${d.kind === "out_of_stock" ? "out of stock" : "back in stock"}`,
          sub: d.kind === "price_drop" ? `${Number(d.previous_price).toFixed(2)} → ${Number(d.current_price).toFixed(2)}` : "Open the deal watchdog",
        })),
      ];
      return items.sort((a, b) => b.at.localeCompare(a.at));
    },
    refetchInterval: 60_000,
  });

  const save = async () => {
    if (prefs.recipient && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(prefs.recipient)) { toast({ title: "Enter a valid alert email", variant: "destructive" }); return; }
    try { await saveAdminSetting("email_alert_prefs", JSON.stringify(prefs)); toast({ title: "Alert settings saved" }); qc.invalidateQueries({ queryKey: ["admin-setting", "email_alert_prefs"] }); }
    catch (e: any) { toast({ title: "Couldn't save", description: e.message, variant: "destructive" }); }
  };

  return (
    <div className="admin-grid-2-1">
      <Panel title="Activity in the last 14 days">
        {!feed?.length ? <p className="admin-empty text-muted-foreground">Nothing new in the last 14 days.</p> : (
          <ul className="admin-feed">
            {feed.map((f: any) => (
              <li key={f.id}>
                <f.icon className="h-4 w-4 text-primary shrink-0" />
                <div className="min-w-0 flex-1"><p className="text-foreground text-sm">{f.title}</p><p className="text-xs text-muted-foreground truncate">{f.sub} · {new Date(f.at).toLocaleDateString()}</p></div>
                {f.reply && <Button size="sm" variant="outline" onClick={() => onReply(f.reply)}>Reply</Button>}
                {f.tab && !f.reply && <Button size="sm" variant="ghost" onClick={() => onNavigate(f.tab)}>Open</Button>}
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <Panel title="Email me when…">
        <div className="admin-stack-sm">
          {!status?.sender_ready && <p className="admin-notice text-sm"><Bell className="h-4 w-4 inline mr-1" />Alert emails start once sending is active. The activity list works now.</p>}
          <label className="text-xs text-muted-foreground" htmlFor="alert-recipient">Send alerts to</label>
          <Input id="alert-recipient" type="email" placeholder="you@example.com" value={prefs.recipient} onChange={(e) => setPrefs({ ...prefs, recipient: e.target.value })} />
          {ALERTS.map((a) => (
            <div key={a.key} className="admin-switch-row">
              <span className="text-sm text-foreground">{a.label}</span>
              <Switch checked={prefs[a.key]} onCheckedChange={(v) => setPrefs({ ...prefs, [a.key]: v })} aria-label={a.label} />
            </div>
          ))}
          <p className="text-xs text-muted-foreground">One short summary email is sent the moment something new happens.</p>
          <Button onClick={save}>Save alert settings</Button>
        </div>
      </Panel>
    </div>
  );
}
