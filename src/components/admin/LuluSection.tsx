import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { callLulu } from '@/lib/luluClient';
import { Loader2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import BookPrintSetup from './BookPrintSetup';
export default function LuluSection() {
  const { toast } = useToast();
  const [configured,setConfigured] = useState(false);
  const [mode,setMode] = useState('manual');
  const [shipping,setShipping] = useState('GROUND');
  const [email,setEmail] = useState('');
  const [busy,setBusy] = useState('');
  const [error,setError] = useState('');
  const [result,setResult] = useState('');
  useEffect(()=>{ void callLulu({ action:'status' }).then(d=>{setConfigured(d.configured);setMode(d.mode);setShipping(d.shipping_level);setEmail(d.contact_email);}).catch(e=>setError(e.message)); },[]);
  async function run(action:string) {
    setBusy(action);setError('');setResult('');
    try {
      await callLulu({ action,...(action==='save_settings' ? { mode,shipping_level:shipping,contact_email:email } : {}) });
      const message = action==='test' ? 'Lulu production account verified — no print order was placed.' : action==='enable_tracking' ? 'Automatic Lulu shipment updates connected.' : action==='test_tracking' ? 'Lulu test notification requested.' : 'Lulu settings saved.';
      setResult(message);toast({ title:message });
    } catch(e) {setError(e instanceof Error ? e.message : 'Lulu request failed');}
    finally {setBusy('');}
  }
  const input='w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground';
  return <section className="space-y-4 border-b border-border py-5">
    <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-lg font-semibold text-foreground">Lulu · Printed books</h3><span className="text-sm text-muted-foreground">Live account · {configured ? 'Credentials saved' : 'Not configured'}</span></div>
    <div className="flex flex-wrap gap-2"><Button variant="outline" disabled={Boolean(busy)||!configured} onClick={()=>void run('test')}>{busy==='test'&&<Loader2 className="animate-spin" />}Test live Lulu account</Button><Button variant="outline" disabled={Boolean(busy)||!configured} onClick={()=>void run('enable_tracking')}>{busy==='enable_tracking'&&<Loader2 className="animate-spin" />}Connect automatic tracking</Button><Button variant="outline" disabled={Boolean(busy)||!configured} onClick={()=>void run('test_tracking')}>Test tracking notification</Button></div>
    <label className="block space-y-1 text-sm"><span>Book order submission</span><select aria-label="Book order submission" className={input} value={mode} onChange={e=>setMode(e.target.value)}><option value="manual">Manual — send paid orders from Orders</option><option value="auto">Automatic — submit after verified Stripe payment</option></select></label>
    <label className="block space-y-1 text-sm"><span>Shipping service</span><select aria-label="Lulu shipping service" className={input} value={shipping} onChange={e=>setShipping(e.target.value)}>{['GROUND','MAIL','PRIORITY_MAIL','GROUND_HD','GROUND_BUS','EXPEDITED'].map(v=><option key={v}>{v}</option>)}</select></label>
    <label className="block space-y-1 text-sm"><span>Order contact email</span><input aria-label="Lulu order contact email" type="email" className={input} value={email} onChange={e=>setEmail(e.target.value)} /></label>
    <p className="text-sm text-muted-foreground">Lulu bills printing and delivery to your Lulu account; submitting a live print job may charge your saved payment method. MAIL may not include tracking.</p>
    <Button disabled={Boolean(busy)||!email.trim()} onClick={()=>void run('save_settings')}>Save Lulu settings</Button>
    {result&&<p role="status" className="text-sm text-foreground">{result}</p>}{error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
    <BookPrintSetup />
  </section>;
}