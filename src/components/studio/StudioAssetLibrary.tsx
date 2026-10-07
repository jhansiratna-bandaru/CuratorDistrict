import { useCallback, useMemo, useRef, useState, useEffect } from 'react';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Upload, Plus, X, ShieldCheck, ShieldAlert, Loader2, Star, Check, Filter } from 'lucide-react';

export type StudioAsset = {
  id: string;
  url: string;
  storage_path: string | null;
  kind: 'image' | 'video' | 'audio';
  tag: string;
  role: string;
  is_element: boolean;
  moderation_status: string;
  moderation_reason: string | null;
};

export type PickedAsset = { url: string; tag: string; kind: 'image' | 'video' | 'audio' };

const BUCKET = 'ad-videos';

const kindOf = (mimeOrUrl: string): 'image' | 'video' | 'audio' => {
  if (/^video\//.test(mimeOrUrl) || /\.(mp4|webm|mov|m4v)(\?|$)/i.test(mimeOrUrl)) return 'video';
  if (/^audio\//.test(mimeOrUrl) || /\.(mp3|wav|m4a|ogg|aac|flac)(\?|$)/i.test(mimeOrUrl)) return 'audio';
  return 'image';
};

/** Uploads a file and persists it in the media library. */
export async function uploadAndScreen(
  file: File,
  projectId?: string | null,
): Promise<StudioAsset | null> {
  const kind = kindOf(file.type || file.name);
  const ext = file.name.split('.').pop() || 'png';
  const path = `manual-studio/${projectId || 'standalone'}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;
  const { error: upErr } = await supabase.storage
    .from(BUCKET)
    .upload(path, file, { contentType: file.type || 'application/octet-stream', upsert: true });
  if (upErr) { toast.error(`${file.name}: ${upErr.message}`); return null; }
  const { data: pub } = supabase.storage.from(BUCKET).getPublicUrl(path);
  const url = pub.publicUrl;

  const status = 'approved';
  const tag = file.name.replace(/\.[^.]+$/, '').replace(/[^A-Za-z0-9_-]/g, '-').slice(0, 18) || 'ref';
  const { data: { user } } = await supabase.auth.getUser();
  let saved: StudioAsset = {
    id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    url, storage_path: path, kind, tag,
    role: kind === 'image' ? 'subject' : 'other',
    is_element: false, moderation_status: status, moderation_reason: null,
  };
  if (user) {
    const { data: row } = await (supabase as any)
      .from('studio_media_assets')
      .insert({
        user_id: user.id,
        project_id: projectId || null,
        url, storage_path: path, kind, tag,
        role: kind === 'image' ? 'subject' : 'other',
        moderation_status: status,
      })
      .select()
      .maybeSingle();
    if (row) saved = row as unknown as StudioAsset;
  }
  return saved;
}

export function StudioAssetLibrary({
  open, onOpenChange, projectId, generations = [], onPick,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  projectId?: string | null;
  generations?: Array<{ id: string; video_url?: string | null; thumbnail_url?: string | null; title?: string | null }>;
  onPick: (assets: PickedAsset[]) => void;
}) {
  const qc = useQueryClient();
  const [tab, setTab] = useState<'uploads' | 'elements' | 'videos'>('uploads');
  const [selected, setSelected] = useState<Record<string, PickedAsset>>({});
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [kindFilter, setKindFilter] = useState<'all' | 'image' | 'video' | 'audio'>('all');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { if (!open) setSelected({}); }, [open]);

  const { data: assets = [] } = useQuery({
    queryKey: ['studio-media-assets'],
    queryFn: async () => {
      const { data } = await (supabase as any)
        .from('studio_media_assets')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(300);
      return (data ?? []) as unknown as StudioAsset[];
    },
    enabled: open,
  });

  const shown = useMemo(() => {
    let list = assets.filter(a => (tab === 'elements' ? a.is_element : true));
    if (kindFilter !== 'all') list = list.filter(a => a.kind === kindFilter);
    return list;
  }, [assets, tab, kindFilter]);

  const toggle = (key: string, val: PickedAsset) =>
    setSelected(prev => {
      const next = { ...prev };
      if (next[key]) delete next[key]; else next[key] = val;
      return next;
    });

  const handleFiles = useCallback(async (files: FileList | File[]) => {
    const arr = Array.from(files);
    if (!arr.length) return;
    setBusy(true);
    let okCount = 0;
    for (const f of arr) {
      const a = await uploadAndScreen(f, projectId);
      if (a) { okCount++; }
    }
    await qc.invalidateQueries({ queryKey: ['studio-media-assets'] });
    setBusy(false);
    if (okCount) toast.success(`${okCount} file${okCount === 1 ? '' : 's'} added to your library`);
  }, [projectId, qc]);

  const markElement = async (a: StudioAsset) => {
    await (supabase as any).from('studio_media_assets').update({ is_element: !a.is_element }).eq('id', a.id);
    qc.invalidateQueries({ queryKey: ['studio-media-assets'] });
  };
  const removeAsset = async (a: StudioAsset) => {
    await (supabase as any).from('studio_media_assets').delete().eq('id', a.id);
    if (a.storage_path) await supabase.storage.from(BUCKET).remove([a.storage_path]);
    qc.invalidateQueries({ queryKey: ['studio-media-assets'] });
  };

  const picked = Object.values(selected);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-w-[980px] w-[94vw] p-0 overflow-hidden border text-white"
        style={{ background: 'hsl(var(--studio-panel, 0 0% 7%))', borderColor: 'hsl(var(--studio-border, 0 0% 100% / 0.08))' }}
      >
        <div className="flex items-center gap-1 px-3 pt-3 pb-2">
          {([['uploads', 'Uploads'], ['elements', 'Elements'], ['videos', 'Video Generations']] as const).map(([k, label]) => (
            <button key={k} onClick={() => setTab(k)}
              className={`h-9 px-4 rounded-full text-[12px] font-medium transition ${tab === k ? 'bg-white text-black' : 'hover:bg-white/10 text-white/70'}`}>
              {label}
            </button>
          ))}
          <div className="ml-auto flex items-center gap-2">
            <button onClick={() => setKindFilter(f => f === 'all' ? 'image' : f === 'image' ? 'video' : f === 'video' ? 'audio' : 'all')}
              className="h-9 px-3 rounded-lg text-[11px] flex items-center gap-1.5 border border-white/10 hover:bg-white/5 capitalize">
              <Filter className="w-3.5 h-3.5" /> {kindFilter}
            </button>
            <button onClick={() => onOpenChange(false)} className="w-9 h-9 rounded-full border border-white/10 flex items-center justify-center hover:bg-white/5">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div
          className={`px-3 pb-3 max-h-[62vh] overflow-y-auto ${dragging ? 'ring-2 ring-lime-400/70 rounded-xl' : ''}`}
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => { e.preventDefault(); setDragging(false); if (e.dataTransfer.files?.length) handleFiles(e.dataTransfer.files); }}
        >
          {tab === 'videos' ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
              {generations.filter(g => g.video_url).map(g => {
                const key = `gen-${g.id}`;
                const val: PickedAsset = { url: g.video_url as string, tag: `gen-${String(g.id).slice(0, 6)}`, kind: 'video' };
                const on = !!selected[key];
                return (
                  <button key={key} onClick={() => toggle(key, val)}
                    className={`relative rounded-xl overflow-hidden aspect-square border transition ${on ? 'border-lime-400' : 'border-white/10 hover:border-white/25'}`}>
                    <video src={g.video_url as string} muted playsInline preload="metadata" className="w-full h-full object-cover" />
                    {on && <span className="absolute top-2 left-2 w-5 h-5 rounded-full bg-lime-400 text-black flex items-center justify-center"><Check className="w-3 h-3" /></span>}
                  </button>
                );
              })}
              {!generations.some(g => g.video_url) && (
                <div className="col-span-full text-center text-xs opacity-60 py-12">No saved videos yet.</div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
              {tab === 'uploads' && (
                <button onClick={() => inputRef.current?.click()}
                  className="aspect-square rounded-xl border border-dashed border-white/15 flex flex-col items-center justify-center gap-2 hover:bg-white/5 transition">
                  {busy ? <Loader2 className="w-6 h-6 animate-spin" /> : <Plus className="w-6 h-6 opacity-70" />}
                  <div className="text-[13px] font-semibold">{busy ? 'Uploading…' : 'Upload media'}</div>
                  <div className="text-[10px] opacity-55">Images, video, audio</div>
                  <div className="text-[10px] opacity-40">Drag & drop supported</div>
                </button>
              )}
              {shown.map(a => {
                const on = !!selected[a.id];
                return (
                  <div key={a.id}
                    className={`relative rounded-xl overflow-hidden aspect-square border transition ${on ? 'border-lime-400' : 'border-white/10 hover:border-white/25'}`}>
                    <button className="absolute inset-0" onClick={() => toggle(a.id, { url: a.url, tag: a.tag, kind: a.kind })}>
                      {a.kind === 'video' ? (
                        <video src={a.url} muted playsInline preload="metadata" className="w-full h-full object-cover" />
                      ) : a.kind === 'audio' ? (
                        <div className="w-full h-full flex items-center justify-center bg-white/5 text-[11px]">audio</div>
                      ) : (
                        <img src={a.url} alt={a.tag} loading="lazy" className="w-full h-full object-cover" />
                      )}
                    </button>
                    {on && <span className="absolute top-2 left-2 w-5 h-5 rounded-full bg-lime-400 text-black flex items-center justify-center pointer-events-none"><Check className="w-3 h-3" /></span>}
                    <div className="absolute top-1.5 right-1.5 flex gap-1">
                      <button onClick={() => markElement(a)} title={a.is_element ? 'Remove from elements' : 'Save as element'}
                        className={`w-6 h-6 rounded-full flex items-center justify-center ${a.is_element ? 'bg-lime-400 text-black' : 'bg-black/60 text-white'}`}>
                        <Star className="w-3 h-3" />
                      </button>
                      <button onClick={() => removeAsset(a)} title="Delete"
                        className="w-6 h-6 rounded-full bg-black/60 flex items-center justify-center"><X className="w-3 h-3" /></button>
                    </div>
                    <div className="absolute inset-x-0 bottom-0 px-2 py-1 text-[10px] truncate bg-black/65 flex items-center gap-1">
                      {a.moderation_status === 'approved'
                        ? <ShieldCheck className="w-3 h-3 text-lime-400 shrink-0" />
                        : <ShieldAlert className="w-3 h-3 opacity-50 shrink-0" />}
                      @{a.tag}
                    </div>
                  </div>
                );
              })}
              {tab === 'elements' && shown.length === 0 && (
                <div className="col-span-full text-center text-xs opacity-60 py-12">
                  Star any upload to save it as a reusable element.
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 px-4 py-3 border-t" style={{ borderColor: 'hsl(0 0% 100% / 0.08)' }}>
          <div className="text-[11px] opacity-60">{picked.length} selected</div>
          <div className="flex items-center gap-2">
            <button onClick={() => inputRef.current?.click()}
              className="h-9 px-4 rounded-full text-[12px] border border-white/15 hover:bg-white/5 flex items-center gap-1.5">
              <Upload className="w-3.5 h-3.5" /> Upload
            </button>
            <button
              disabled={!picked.length}
              onClick={() => { onPick(picked); onOpenChange(false); }}
              className="h-9 px-5 rounded-full text-[12px] font-semibold disabled:opacity-40"
              style={{ background: 'hsl(var(--studio-accent-a, 78 90% 55%))', color: '#0a0a0a' }}>
              Use {picked.length || ''} reference{picked.length === 1 ? '' : 's'}
            </button>
          </div>
        </div>

        <input ref={inputRef} type="file" multiple hidden accept="image/*,video/*,audio/*"
          onChange={(e) => { if (e.target.files?.length) handleFiles(e.target.files); if (e.target) e.target.value = ''; }} />
      </DialogContent>
    </Dialog>
  );
}
