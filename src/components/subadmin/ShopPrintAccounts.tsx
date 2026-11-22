import { useEffect, useRef, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { useQueryClient } from '@tanstack/react-query';
import { Download, Link2, Loader2, Unplug, RefreshCw } from 'lucide-react';
import { Switch } from '@/components/ui/switch';

type Provider = 'printify' | 'printful';
type Status = { connected: boolean; shop_name: string; mode: 'draft' | 'auto'; eligible?: boolean; daily_sync_enabled?: boolean; last_sync_at?: string | null; last_sync_error?: string | null; last_sync_imported?: number; sync_started_at?: string | null };
async function call(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke('shop-pod-account', { body });
  if (error) {
    const details = error.context instanceof Response ? await error.context.clone().json().catch(() => null) : null;
    throw new Error(details?.error || error.message);
  }
  if (data?.error) throw new Error(data.error);
  return data;
}
function Account({ provider, ownerId }: { provider: Provider; ownerId: string }) {
  const name = provider === 'printify' ? 'Printify' : 'Printful';
  const { toast } = useToast();
  const qc = useQueryClient();
  const [status, setStatus] = useState<Status | null>(null);
  const [token, setToken] = useState('');
  const [shops, setShops] = useState<{ id: string; name: string }[]>([]);
  const [shopId, setShopId] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [progress, setProgress] = useState<{ imported: number; skipped: number; failed: number; errors: string[] } | null>(null);
  const [resumePage, setResumePage] = useState<number | null>(null);
  const stopped = useRef(false);
  useEffect(() => { stopped.current = false; void load(); return () => { stopped.current = true; }; }, [provider]);
  useEffect(() => {
    if (!status?.sync_started_at) return;
    const timer = window.setInterval(() => { void load(); void qc.invalidateQueries({ queryKey: ['subadmin-products', ownerId] }); }, 5000);
    return () => window.clearInterval(timer);
  }, [status?.sync_started_at, ownerId, qc]);
  async function load() {
    try { const result = await call({ action: 'status', provider }); if (!stopped.current) setStatus(result); }
    catch (e) { if (!stopped.current) setError(e instanceof Error ? e.message : 'Could not load connection'); }
  }
  async function action(kind: string, extra: Record<string, unknown> = {}) {
    setBusy(kind); setError('');
    try {
      const result = await call({ action: kind, provider, ...extra });
      if (kind === 'test') { setShops(result.shops); setShopId(result.shops[0]?.id || ''); }
      else { setToken(''); setShops([]); await load(); toast({ title: kind === 'check' ? 'Checking for new products' : kind === 'daily' ? 'Daily check updated' : kind === 'disconnect' ? `${name} disconnected` : `${name} connection saved` }); }
    } catch (e) { setError(e instanceof Error ? e.message : 'Request failed'); }
    finally { setBusy(''); }
  }
  async function importAll() {
    setBusy('import'); setError('');
    const totals = resumePage && progress ? { ...progress, errors: [...progress.errors] } : { imported: 0, skipped: 0, failed: 0, errors: [] as string[] };
    let page: number | null = resumePage || 1;
    try {
      while (page !== null && !stopped.current) {
        setResumePage(page);
        const result = await call({ action: 'import', provider, page });
        totals.imported += result.imported; totals.skipped += result.skipped; totals.failed += result.failed;
        totals.errors = [...new Set([...totals.errors, ...result.errors])].slice(0,10);
        setProgress({ ...totals }); page = result.next_page; setResumePage(page);
      }
      if (!stopped.current) toast({ title: 'Import complete', description: `${totals.imported} options imported · ${totals.skipped} skipped · ${totals.failed} failed` });
    } catch (e) { setError(e instanceof Error ? e.message : 'Import stopped. Retry to continue.'); }
    finally {
      setBusy('');
      void qc.invalidateQueries({ queryKey: ['subadmin-products',ownerId] });
      void qc.invalidateQueries({ queryKey: ['products'] });
    }
  }
  return <section className="min-w-0 space-y-4 border-b border-border py-5">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="text-lg font-semibold text-foreground">{name}</h3>
      <span className="text-sm text-muted-foreground">{status?.connected ? status.shop_name : 'Not connected'}</span>
    </div>
    {status?.eligible === false ? <p className="text-sm text-muted-foreground">Ask the main administrator to enable own-product sales for your shop before connecting a print account.</p> : status?.connected ? <>
      <label className="block space-y-1 text-sm text-foreground"><span>Order submission</span>
        <select aria-label={`${name} order submission`} className="w-full rounded-md border border-input bg-background px-3 py-2" value={status.mode} disabled={Boolean(busy)} onChange={e => void action('mode',{ mode: e.target.value })}>
          <option value="draft">Draft — review at {name}</option><option value="auto">Automatic — send to production</option>
        </select>
      </label>
      <div className="flex flex-wrap gap-2">
        {provider === 'printify' && <Button variant="outline" disabled={Boolean(busy) || Boolean(status.sync_started_at && Date.now() - Date.parse(status.sync_started_at) < 15 * 60 * 1000)} onClick={() => void action('check')}><RefreshCw />Check for new products</Button>}
        <Button disabled={Boolean(busy)} onClick={() => void importAll()}>{busy === 'import' ? <Loader2 className="animate-spin" /> : <Download />}{resumePage ? 'Continue import' : 'Import all products'}</Button>
        <Button variant="outline" disabled={Boolean(busy)} onClick={() => { if (window.confirm(`Disconnect ${name}? Existing products stay in CD, but orders cannot be fulfilled until you reconnect.`)) void action('disconnect'); }}><Unplug /> Disconnect</Button>
      </div>
      {provider === 'printify' && <div className="space-y-2">
        <label className="flex items-center justify-between gap-3 text-sm text-foreground"><span>Daily automatic check</span><Switch aria-label="Daily automatic Printify check" checked={status.daily_sync_enabled ?? true} disabled={Boolean(busy)} onCheckedChange={enabled => void action('daily', { enabled })} /></label>
        {status.sync_started_at && <p role="status" className="text-sm text-muted-foreground">{Date.now() - Date.parse(status.sync_started_at) < 15 * 60 * 1000 ? 'Checking Printify…' : 'Previous check interrupted. Check again.'}</p>}
        {status.last_sync_at && <p className="text-sm text-muted-foreground">Last successful check: {new Date(status.last_sync_at).toLocaleString()} · {status.last_sync_imported ?? 0} new options</p>}
        {status.last_sync_error && <p role="alert" className="text-sm text-destructive">{status.last_sync_error}</p>}
      </div>}
      {progress && <div role="status" className="text-sm text-muted-foreground">{progress.imported} imported · {progress.skipped} already imported / unavailable · {progress.failed} failed
        {progress.errors.map(message => <p key={message} className="mt-1 break-words text-destructive">{message}</p>)}
      </div>}
    </> : <>
      <label className="block space-y-1 text-sm text-foreground"><span>{name} access token</span>
        <input aria-label={`${name} access token`} type="password" autoComplete="off" value={token} disabled={Boolean(busy)} onChange={e => { setToken(e.target.value); setShops([]); }} className="w-full rounded-md border border-input bg-background px-3 py-2" />
      </label>
      <Button variant="outline" disabled={Boolean(busy) || !token.trim()} onClick={() => void action('test',{ token })}>{busy === 'test' && <Loader2 className="animate-spin" />} Test account</Button>
      {shops.length > 0 && <>
        <label className="block space-y-1 text-sm text-foreground"><span>{name} store</span><select aria-label={`${name} store`} value={shopId} disabled={Boolean(busy)} onChange={e => setShopId(e.target.value)} className="w-full rounded-md border border-input bg-background px-3 py-2">{shops.map(shop => <option key={shop.id} value={shop.id}>{shop.name}</option>)}</select></label>
        <Button disabled={Boolean(busy) || !shopId} onClick={() => void action('connect',{ token, shop_id: shopId })}>{busy === 'connect' ? <Loader2 className="animate-spin" /> : <Link2 />} Connect {name}</Button>
      </>}
      <details className="text-sm text-muted-foreground"><summary className="cursor-pointer">Get your {name} access token</summary>
        {provider === 'printify' ? <p className="mt-2">In Printify, open your profile → Connections → API and generate a personal access token with shop, product and order permissions. <a className="text-primary underline" href="https://developers.printify.com/docs/" target="_blank" rel="noreferrer">Printify instructions</a></p> : <p className="mt-2">In the Printful Developer Portal, create a private token with store, product and order access. Use a token for your own account. <a className="text-primary underline" href="https://developers.printful.com/" target="_blank" rel="noreferrer">Printful Developer Portal</a></p>}
      </details>
    </>}
    {error && <p role="alert" className="break-words text-sm text-destructive">{error}</p>}
  </section>;
}
export default function ShopPrintAccounts({ ownerId }: { ownerId: string }) {
  return <div className="max-w-2xl space-y-2">
    <h2 className="text-xl font-bold text-foreground">Print accounts</h2>
    <p className="text-sm text-muted-foreground">Your existing designs, product images and selling prices. Printify sizes and colours are grouped under one product. Re-importing skips existing options. Orders use your connected account; print and delivery charges are billed by the partner.</p>
    <p className="text-sm text-muted-foreground">Imports currently require USD selling prices. Products using the platform print account and your own account must be ordered separately.</p>
    <Account provider="printify" ownerId={ownerId} /><Account provider="printful" ownerId={ownerId} />
  </div>;
}