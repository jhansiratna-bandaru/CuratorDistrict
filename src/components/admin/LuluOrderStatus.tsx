import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { callLulu } from '@/lib/luluClient';
import { Loader2, RefreshCw, BookOpen } from 'lucide-react';
export default function LuluOrderStatus({ order }: { order:any }) {
  const [row,setRow] = useState<any>(null);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  async function load() { const { data,error } = await supabase.from('lulu_fulfillments').select('*').eq('order_id',order.id).maybeSingle();if(error)setError(error.message);else setRow(data); }
  useEffect(()=>{ void load(); },[order.id]);
  async function run(action:string) {
    if(action==='submit_order'&&!window.confirm('Submit this paid book order to your live Lulu account? Lulu may charge printing and shipping to your saved payment method.'))return;
    setBusy(true);setError('');
    try {await callLulu({ action,order_id:order.id });await load();}
    catch(e){setError(e instanceof Error ? e.message : 'Lulu request failed');}
    finally{setBusy(false);}
  }
  return <div className="mt-3 space-y-2 border-t border-border pt-3">
    <p className="flex items-center gap-2 text-sm font-semibold text-foreground"><BookOpen />Lulu{row ? ` · ${row.status}${row.job_id ? ` · Job ${row.job_id}` : ''}` : ' · Not submitted'}</p>
    {(row?.shipments ?? []).map((s:any,i:number)=><div key={i} className="text-sm text-muted-foreground"><span>{s.carrier} {s.tracking_number}</span>{(s.tracking_urls ?? []).map((url:string)=><a className="ml-2 text-primary underline" key={url} href={url} target="_blank" rel="noreferrer">Track shipment</a>)}</div>)}
    {row&&!row.shipments?.length&&<p className="text-xs text-muted-foreground">Tracking appears when Lulu supplies shipment details.</p>}
    <Button size="sm" variant="outline" disabled={busy||order.payment_status!=='paid'||order.status==='cancelled'} onClick={()=>void run(row ? 'sync' : 'submit_order')}>{busy?<Loader2 className="animate-spin" />:<RefreshCw />}{row ? 'Refresh Lulu tracking' : 'Send book order to Lulu'}</Button>
    {(error||row?.last_error)&&<p role="alert" className="text-sm text-destructive">{error||row.last_error}</p>}
  </div>;
}