import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { callLulu } from '@/lib/luluClient';
import { BookOpen, Loader2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
export default function BookPrintSetup({ ownerId }: { ownerId?: string }) {
  const { toast } = useToast();
  const [products,setProducts] = useState<{ id:string;title:string }[]>([]);
  const [productId,setProductId] = useState('');
  const [interior,setInterior] = useState<File | null>(null);
  const [cover,setCover] = useState<File | null>(null);
  const [packageId,setPackageId] = useState('');
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  useEffect(() => {
    let query = supabase.from('products').select('id,title').eq('store_type','own').is('pod_account_id',null).order('created_at',{ ascending:false });
    if (ownerId) query = query.eq('owner_id',ownerId);
    void query.then(({ data }) => setProducts(data ?? []));
  },[ownerId]);
  async function save() {
    if (!interior || !cover || !productId) return;
    setBusy(true);setError('');
    try {
      const { data } = await supabase.auth.getUser();
      if (!data.user) throw new Error('Sign in to upload book files');
      const paths = [];
      for (const [kind,file] of [['interior',interior],['cover',cover]] as const) {
        if (file.size > 50 * 1024 * 1024 || await file.slice(0,5).text() !== '%PDF-') throw new Error('Upload valid PDFs, each under 50 MB');
        const path = `${data.user.id}/${crypto.randomUUID()}/${kind}.pdf`;
        const { error } = await supabase.storage.from('book-print-files').upload(path,file,{ contentType:'application/pdf' });
        if (error) throw error;
        paths.push(path);
      }
      await callLulu({ action:'save_book',product_id:productId,interior_path:paths[0],cover_path:paths[1],pod_package_id:packageId.trim() });
      toast({ title:'Lulu book files saved' });
    } catch(e) { setError(e instanceof Error ? e.message : 'Could not save book'); }
    finally { setBusy(false); }
  }
  const input = 'w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground';
  return <section className="space-y-4 border-b border-border py-5">
    <h3 className="flex items-center gap-2 text-lg font-semibold text-foreground"><BookOpen /> Book print files</h3>
    <label className="block space-y-1 text-sm"><span>Own-shop book</span><select aria-label="Own-shop book" value={productId} onChange={e=>setProductId(e.target.value)} className={input}><option value="">Choose a book product</option>{products.map(p=><option key={p.id} value={p.id}>{p.title}</option>)}</select></label>
    <label className="block space-y-1 text-sm"><span>Interior PDF</span><input aria-label="Interior PDF" type="file" accept="application/pdf,.pdf" onChange={e=>setInterior(e.target.files?.[0] ?? null)} className={input} /></label>
    <label className="block space-y-1 text-sm"><span>Cover PDF</span><input aria-label="Cover PDF" type="file" accept="application/pdf,.pdf" onChange={e=>setCover(e.target.files?.[0] ?? null)} className={input} /></label>
    <label className="block space-y-1 text-sm"><span>Lulu POD package ID</span><input aria-label="Lulu POD package ID" value={packageId} onChange={e=>setPackageId(e.target.value)} className={input} /></label>
    <a href="https://developers.lulu.com/" target="_blank" rel="noreferrer" className="text-sm text-primary underline">Lulu print specifications</a>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    <Button onClick={()=>void save()} disabled={busy || !productId || !interior || !cover || !packageId.trim()}>{busy && <Loader2 className="animate-spin" />}Save book print files</Button>
  </section>;
}