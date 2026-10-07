import { useState } from 'react';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Camera, Film, Palette, X, ChevronUp, ChevronDown, Wand2 } from 'lucide-react';

/* ─────────────────────────────────────────────────────────────
 * Direction settings — Genre / Style / Camera wheels.
 * Everything defaults to "Auto"; only overrides reach the prompt.
 * ──────────────────────────────────────────────────────────── */

export interface DirectionState {
  genre: string;
  palette: string;
  lighting: string;
  moveset: string;
  camera: string;
  lens: string;
  focal: string;
  aperture: string;
}

export const DIRECTION_DEFAULT: DirectionState = {
  genre: 'Auto', palette: 'Auto', lighting: 'Auto', moveset: 'Auto',
  camera: 'Auto', lens: 'Auto', focal: 'Auto', aperture: 'Auto',
};

type Opt = { v: string; img?: string };
const AUTO: Opt = { v: 'Auto' };

const GENRES: Opt[] = [AUTO, { v: 'Drama' }, { v: 'Action' }, { v: 'Horror' }, { v: 'Romance' }, { v: 'Sci-Fi' }, { v: 'Epic Fantasy' }];
const PALETTES: Opt[] = [AUTO, { v: 'Naturalistic Clean' }, { v: 'Teal & Orange' }, { v: 'Bleached Warm' }, { v: 'Monochrome' }];
const LIGHTINGS: Opt[] = [AUTO, { v: 'Soft Cross' }, { v: 'Contre Jour' }, { v: 'Rembrandt Soft' }, { v: 'Neon Spill' }];
const MOVESETS: Opt[] = [AUTO, { v: 'Classic Static' }, { v: 'Slow Push' }, { v: 'Handheld Doc' }, { v: 'Crane Orbit' }];
const CAMERAS: Opt[] = [AUTO, { v: 'Raw 16mm' }, { v: 'ARRI Alexa 35' }, { v: 'RED Komodo' }, { v: 'Vintage Super 8' }];
const LENSES: Opt[] = [AUTO, { v: 'Clinical Sharp' }, { v: 'Anamorphic Flare' }, { v: 'Vintage Glow' }, { v: 'Soft Portrait' }];
const FOCALS: Opt[] = [AUTO, { v: '16' }, { v: '24' }, { v: '35' }, { v: '50' }, { v: '85' }, { v: '135' }];
const APERTURES: Opt[] = [AUTO, { v: 'f/1.4 Dreamy' }, { v: 'f/2.8 Cinematic' }, { v: 'f/5.6 Balanced' }, { v: 'f/11 Deep Focus' }];

function summarize(vals: string[]) {
  const set = vals.filter(v => v && v !== 'Auto');
  return set.length ? set.join(' · ') : 'Auto';
}

export function directionDirective(d: DirectionState): string {
  const bits: string[] = [];
  if (d.genre !== 'Auto') bits.push(`genre ${d.genre}`);
  if (d.palette !== 'Auto') bits.push(`color palette ${d.palette}`);
  if (d.lighting !== 'Auto') bits.push(`lighting ${d.lighting}`);
  if (d.moveset !== 'Auto') bits.push(`camera moveset ${d.moveset}`);
  if (d.camera !== 'Auto') bits.push(`shot on ${d.camera}`);
  if (d.lens !== 'Auto') bits.push(`${d.lens} lens rendering`);
  if (d.focal !== 'Auto') bits.push(`${d.focal}mm focal length`);
  if (d.aperture !== 'Auto') bits.push(d.aperture);
  return bits.length ? `\n[Direction] ${bits.join(', ')}.` : '';
}

function OptCard({ opt, center, onClick }: { opt: Opt; center: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={`group relative w-full rounded-2xl overflow-hidden border transition-all duration-300 ${
        center ? 'h-[112px] opacity-100 scale-100 shadow-[0_18px_40px_-18px_rgba(0,0,0,0.9)]' : 'h-[74px] opacity-40 scale-[0.93] hover:opacity-75'
      }`}
      style={{ borderColor: center ? 'hsl(0 0% 100% / 0.55)' : 'hsl(0 0% 100% / 0.08)' }}
    >
      {opt.img ? (
        <img src={opt.img} alt={opt.v} loading="lazy" width={320} height={320}
          className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-105" />
      ) : (
        <span className="absolute inset-0 flex items-center justify-center"
          style={{ background: 'radial-gradient(circle at 50% 30%, hsl(0 0% 100% / 0.14), hsl(0 0% 8%))' }}>
          <Wand2 className="w-5 h-5 opacity-70" />
        </span>
      )}
      <span className="absolute inset-0" style={{ background: 'linear-gradient(180deg, transparent 40%, hsl(0 0% 0% / 0.82))' }} />
      {center && (
        <span className="absolute top-2 right-2 w-2 h-2 rounded-full" style={{ background: 'hsl(var(--studio-accent-warm, 84 80% 55%))' }} />
      )}
      <span className={`absolute inset-x-0 bottom-0 px-2 pb-2 block truncate ${center ? 'text-xs font-semibold' : 'text-[10px]'}`}>
        {opt.v}
      </span>
    </button>
  );
}

function Wheel({ label, options, value, onChange }: { label: string; options: Opt[]; value: string; onChange: (v: string) => void }) {
  const idx = Math.max(0, options.findIndex(o => o.v === value));
  const step = (dir: number) => {
    const next = Math.min(options.length - 1, Math.max(0, idx + dir));
    onChange(options[next].v);
  };
  return (
    <div className="flex-1 min-w-0 flex flex-col items-center gap-2 px-2">
      <div className="text-[10px] tracking-[0.18em] opacity-60 uppercase text-center">{label}</div>
      <button onClick={() => step(-1)} disabled={idx === 0}
        className="w-7 h-7 rounded-full border flex items-center justify-center disabled:opacity-20 hover:bg-white/10 transition"
        style={{ borderColor: 'hsl(0 0% 100% / 0.14)' }}>
        <ChevronUp className="w-3.5 h-3.5" />
      </button>
      <div className="w-full flex flex-col items-center gap-2">
        {[idx - 1, idx, idx + 1].map((i, k) => {
          const opt = options[i];
          if (!opt) return <div key={k} className="h-[74px] w-full" />;
          return <OptCard key={opt.v} opt={opt} center={k === 1} onClick={() => onChange(opt.v)} />;
        })}
      </div>
      <button onClick={() => step(1)} disabled={idx === options.length - 1}
        className="w-7 h-7 rounded-full border flex items-center justify-center disabled:opacity-20 hover:bg-white/10 transition"
        style={{ borderColor: 'hsl(0 0% 100% / 0.14)' }}>
        <ChevronDown className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

function SettingsModal({ open, onOpenChange, title, subtitle, children }:
  { open: boolean; onOpenChange: (v: boolean) => void; title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[900px] p-0 border-0 overflow-hidden rounded-[28px] text-white"
        style={{ background: 'hsl(0 0% 7% / 0.98)', backdropFilter: 'blur(28px)' }}>
        <div className="flex items-center justify-between px-6 py-4">
          <div>
            <div className="text-sm font-semibold">{title}</div>
            <div className="text-[11px] opacity-50">{subtitle}</div>
          </div>
          <button onClick={() => onOpenChange(false)}
            className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-white/10 transition">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="px-4 pb-6 flex gap-1">{children}</div>
      </DialogContent>
    </Dialog>
  );
}

function Tile({ icon, label, value, thumb, onClick }:
  { icon: React.ReactNode; label: string; value: string; thumb?: string; onClick: () => void }) {
  const isAuto = value === 'Auto';
  return (
    <button onClick={onClick}
      className="group relative flex-1 min-w-0 h-[62px] rounded-xl border overflow-hidden px-3 flex items-center gap-2.5 text-left hover:bg-white/[0.06] transition"
      style={{ borderColor: isAuto ? 'hsl(0 0% 100% / 0.1)' : 'hsl(var(--studio-accent-warm, 84 80% 55%) / 0.55)' }}>
      {thumb && <img src={thumb} alt="" loading="lazy" width={320} height={320}
        className="absolute inset-0 w-full h-full object-cover opacity-30 group-hover:opacity-45 transition" />}
      <span className="absolute inset-0" style={{ background: 'linear-gradient(90deg, hsl(0 0% 5% / 0.92), hsl(0 0% 5% / 0.55))' }} />
      <span className="relative w-8 h-8 shrink-0 rounded-lg flex items-center justify-center border group-hover:scale-105 transition"
        style={{ borderColor: 'hsl(0 0% 100% / 0.14)', background: 'hsl(0 0% 100% / 0.05)' }}>
        {icon}
      </span>
      <span className="relative min-w-0">
        <span className="block text-[9px] tracking-[0.16em] uppercase opacity-55">{label}</span>
        <span className="block text-[11px] font-medium truncate">{value}</span>
      </span>
    </button>
  );
}

const thumbOf = (opts: Opt[], v: string) => opts.find(o => o.v === v)?.img;

export function DirectionSettings({ value, onChange }: { value: DirectionState; onChange: (v: DirectionState) => void }) {
  const [openPanel, setOpenPanel] = useState<null | 'genre' | 'style' | 'camera'>(null);
  const set = (patch: Partial<DirectionState>) => onChange({ ...value, ...patch });

  return (
    <>
      <div className="flex gap-2">
        <Tile icon={<Film className="w-4 h-4" />} label="Genre" value={value.genre}
          thumb={thumbOf(GENRES, value.genre)} onClick={() => setOpenPanel('genre')} />
        <Tile icon={<Palette className="w-4 h-4" />} label="Style"
          value={summarize([value.palette, value.lighting, value.moveset])}
          thumb={thumbOf(PALETTES, value.palette) || thumbOf(LIGHTINGS, value.lighting) || thumbOf(MOVESETS, value.moveset)}
          onClick={() => setOpenPanel('style')} />
        <Tile icon={<Camera className="w-4 h-4" />} label="Camera"
          value={summarize([value.camera, value.lens, value.focal !== 'Auto' ? `${value.focal}mm` : 'Auto', value.aperture])}
          thumb={thumbOf(CAMERAS, value.camera) || thumbOf(LENSES, value.lens) || thumbOf(APERTURES, value.aperture)}
          onClick={() => setOpenPanel('camera')} />
      </div>
      <p className="mt-2 text-[10px] opacity-55">
        Everything is on <span className="opacity-90">Auto</span> — the engine decides. Override any dial to lock it into the prompt.
      </p>

      <SettingsModal open={openPanel === 'genre'} onOpenChange={(v) => !v && setOpenPanel(null)}
        title="Genre" subtitle="Sets the storytelling register of the shot.">
        <Wheel label="Genre" options={GENRES} value={value.genre} onChange={(v) => set({ genre: v })} />
      </SettingsModal>

      <SettingsModal open={openPanel === 'style'} onOpenChange={(v) => !v && setOpenPanel(null)}
        title="Style Settings" subtitle="Grade, light and movement language.">
        <Wheel label="Color Palette" options={PALETTES} value={value.palette} onChange={(v) => set({ palette: v })} />
        <Wheel label="Lighting" options={LIGHTINGS} value={value.lighting} onChange={(v) => set({ lighting: v })} />
        <Wheel label="Camera Moveset Style" options={MOVESETS} value={value.moveset} onChange={(v) => set({ moveset: v })} />
      </SettingsModal>

      <SettingsModal open={openPanel === 'camera'} onOpenChange={(v) => !v && setOpenPanel(null)}
        title="Camera Settings" subtitle="Body, glass and optical character.">
        <Wheel label="Camera" options={CAMERAS} value={value.camera} onChange={(v) => set({ camera: v })} />
        <Wheel label="Lens" options={LENSES} value={value.lens} onChange={(v) => set({ lens: v })} />
        <Wheel label="Focal Length" options={FOCALS} value={value.focal} onChange={(v) => set({ focal: v })} />
        <Wheel label="Aperture" options={APERTURES} value={value.aperture} onChange={(v) => set({ aperture: v })} />
      </SettingsModal>
    </>
  );
}
