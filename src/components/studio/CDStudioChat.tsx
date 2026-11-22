import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  Plus, X, Mic, Paperclip, Send, Loader2, Copy, Trash2, MessageSquare,
  GraduationCap, Square, Check, PanelRightClose, Sun, Moon, Sparkles,
} from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';

export type ChatAttachment = { url: string; mime: string; name: string };
type ChatMessage = { id: string; role: 'user' | 'assistant'; content: string; attachments: ChatAttachment[] };
type Thread = { id: string; title: string; messages: ChatMessage[]; updated_at: number };

const CHAT_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/cd-studio-chat`;
const ANON = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const STORE_KEY = 'cd-studio-chat-threads';

const QUICK = [
  'Write a cinematic ad prompt for this reference',
  'Break this product into 4 shots',
  'Give me 5 camera angle variations',
  'Analyse this frame and describe the lighting',
];

const THINKING_WORDS = [
  'Thinking', 'Framing the shot', 'Blocking the scene', 'Consulting the lookbook',
  'Lighting the set', 'Writing coverage', 'Storyboarding', 'Cutting the beat',
  'Composing', 'Colour grading',
];

function loadThreads(): Thread[] {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    const rows = raw ? JSON.parse(raw) : [];
    return Array.isArray(rows) ? rows : [];
  } catch { return []; }
}

/** Rotating shimmer status while the service streams. */
function ThinkingLine() {
  const [i, setI] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setI(v => (v + 1) % THINKING_WORDS.length), 2200);
    return () => clearInterval(id);
  }, []);
  return (
    <div className="flex items-center gap-2">
      <span className="studio-thinking text-[11.5px] font-medium tracking-wide">
        {THINKING_WORDS[i]}…
      </span>
      <span className="flex gap-[3px]">
        {[0, 1, 2].map(d => (
          <span key={d} className="studio-dot w-1 h-1 rounded-full"
            style={{ background: 'hsl(var(--studio-accent-a))', animationDelay: `${d * 0.14}s` }} />
        ))}
      </span>
    </div>
  );
}

/** Extracts fenced code blocks so they can be copied / pushed into the composer. */
function firstCodeBlock(text: string): string | null {
  const m = text.match(/```[a-zA-Z]*\n([\s\S]*?)```/);
  return m ? m[1].trim() : null;
}

export function CDStudioChat({ onClose, onUsePrompt }: { onClose: () => void; onUsePrompt?: (text: string) => void }) {
  const [threads, setThreads] = useState<Thread[]>(() => loadThreads());
  const [threadId, setThreadId] = useState<string | null>(() => loadThreads()[0]?.id ?? null);
  const [messages, setMessages] = useState<ChatMessage[]>(() => loadThreads()[0]?.messages ?? []);
  const [input, setInput] = useState('');
  const [pending, setPending] = useState<ChatAttachment[]>([]);
  const [streaming, setStreaming] = useState(false);
  const [listening, setListening] = useState(false);
  const [skills, setSkills] = useState('');
  const [skillsOpen, setSkillsOpen] = useState(false);
  const [listOpen, setListOpen] = useState(true);
  const [copied, setCopied] = useState<string | null>(null);
  const [chatTheme, setChatTheme] = useState<'dark' | 'light'>(
    () => ((localStorage.getItem('cd-studio-chat-theme') as 'dark' | 'light') || 'dark'),
  );

  useEffect(() => { localStorage.setItem('cd-studio-chat-theme', chatTheme); }, [chatTheme]);
  useEffect(() => { try { localStorage.setItem(STORE_KEY, JSON.stringify(threads.slice(0, 50))); } catch { /* quota */ } }, [threads]);

  const abortRef = useRef<AbortController | null>(null);
  const recogRef = useRef<any>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const skillRef = useRef<HTMLInputElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);

  const activeThread = useMemo(() => threads.find(t => t.id === threadId) ?? null, [threads, threadId]);

  useEffect(() => { taRef.current?.focus(); }, [threadId]);
  useEffect(() => { boxRef.current?.scrollTo({ top: boxRef.current.scrollHeight, behavior: 'smooth' }); }, [messages, streaming]);

  function persist(id: string | null, next: ChatMessage[], title?: string) {
    if (!id) return;
    setThreads(p => p.map(t => (t.id === id
      ? { ...t, messages: next, updated_at: Date.now(), title: title ?? t.title }
      : t)));
  }

  function selectThread(t: Thread) {
    setThreadId(t.id);
    setMessages(t.messages ?? []);
  }

  function newChat(): Thread {
    const t: Thread = { id: crypto.randomUUID(), title: 'New chat', messages: [], updated_at: Date.now() };
    setThreads(p => [t, ...p]);
    setThreadId(t.id);
    setMessages([]);
    return t;
  }

  function deleteThread(id: string) {
    setThreads(p => p.filter(t => t.id !== id));
    if (threadId === id) { setThreadId(null); setMessages([]); }
  }

  async function uploadFiles(files: FileList | null) {
    if (!files?.length) return;
    for (const f of Array.from(files).slice(0, 6)) {
      const path = `studio-chat/${Date.now()}-${f.name.replace(/[^a-zA-Z0-9.\-_]/g, '_')}`;
      const { error } = await supabase.storage.from('ad-videos').upload(path, f, { upsert: true, contentType: f.type || 'application/octet-stream' });
      if (error) { toast.error(`Upload failed: ${f.name}`); continue; }
      const { data } = supabase.storage.from('ad-videos').getPublicUrl(path);
      setPending(p => [...p, { url: data.publicUrl, mime: f.type || 'image/png', name: f.name }]);
    }
  }

  async function loadSkillFile(f?: File | null) {
    if (!f) return;
    const text = await f.text();
    setSkills((skills ? skills + '\n\n' : '') + `# ${f.name}\n${text}`.slice(0, 20000));
    toast.success(`Skill loaded: ${f.name}`);
  }

  function toggleMic() {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) { toast.error('Voice input not supported in this browser'); return; }
    if (listening) { recogRef.current?.stop(); setListening(false); return; }
    const r = new SR();
    r.continuous = true; r.interimResults = false; r.lang = 'en-US';
    r.onresult = (e: any) => {
      const txt = Array.from(e.results).slice(e.resultIndex).map((x: any) => x[0].transcript).join(' ');
      setInput(p => (p ? p + ' ' : '') + txt.trim());
    };
    r.onend = () => setListening(false);
    r.start(); recogRef.current = r; setListening(true);
  }

  function copy(text: string, id: string) {
    navigator.clipboard.writeText(text);
    setCopied(id);
    setTimeout(() => setCopied(null), 1400);
  }

  async function send() {
    const text = input.trim();
    if ((!text && !pending.length) || streaming) return;

    let tid = threadId;
    if (!tid) tid = newChat().id;

    const userMsg: ChatMessage = { id: crypto.randomUUID(), role: 'user', content: text, attachments: pending };
    const history = [...messages, userMsg];
    setMessages([...history, { id: 'streaming', role: 'assistant', content: '', attachments: [] }]);
    setInput(''); setPending([]); setStreaming(true);

    const title = messages.length ? undefined : (text || 'Reference chat').slice(0, 60);
    persist(tid, history, title);

    const ctrl = new AbortController();
    abortRef.current = ctrl;
    let acc = '';
    try {
      const { data: sess } = await supabase.auth.getSession();
      const token = sess?.session?.access_token ?? ANON;
      const res = await fetch(CHAT_URL, {
        method: 'POST',
        signal: ctrl.signal,
        headers: { 'Content-Type': 'application/json', apikey: ANON, Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          skills,
          messages: history.map(m => ({ role: m.role, content: m.content, attachments: m.attachments })),
        }),
      });
      if (!res.ok || !res.body) {
        const detail = await res.text().catch(() => '');
        let msg = 'Chat failed';
        try { msg = JSON.parse(detail)?.error || msg; } catch { msg = detail || msg; }
        throw new Error(msg);
      }
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        acc += dec.decode(value, { stream: true });
        setMessages(p => p.map(m => (m.id === 'streaming' ? { ...m, content: acc } : m)));
      }
    } catch (e: any) {
      if (e?.name !== 'AbortError') toast.error(e?.message || 'Chat failed');
    } finally {
      setStreaming(false);
      abortRef.current = null;
      const finalMsgs: ChatMessage[] = acc
        ? [...history, { id: crypto.randomUUID(), role: 'assistant' as const, content: acc, attachments: [] }]
        : history;
      setMessages(finalMsgs);
      persist(tid, finalMsgs);
      taRef.current?.focus();
    }
  }

  return (
    <aside
      className={`studio-assistant flex h-full min-h-0 min-w-0 shrink-0 w-full lg:w-[400px] xl:w-[460px] border-l ${chatTheme === 'light' ? 'studio-chat-light' : ''}`}
      style={{
        borderColor: 'hsl(var(--studio-border))',
        color: 'hsl(var(--studio-fg))',
        background: chatTheme === 'light'
          ? 'hsl(var(--studio-bg))'
          : 'radial-gradient(900px 420px at 100% -10%, hsl(var(--studio-accent-a) / 0.09), transparent 62%), hsl(var(--studio-bg))',
      }}>
      {/* thread rail */}
      {listOpen && (
        <div className="studio-thread-rail w-[132px] shrink-0 border-r flex flex-col min-h-0"
          style={{ borderColor: 'hsl(var(--studio-border))', background: 'hsl(var(--studio-panel) / 0.55)' }}>
          <button onClick={newChat} className="m-2 h-8 rounded-full studio-gradient studio-on-accent text-[11px] font-semibold flex items-center justify-center gap-1 transition hover:brightness-110">
            <Plus className="w-3.5 h-3.5" /> New
          </button>
          <div className="flex-1 overflow-y-auto px-2 pb-2 space-y-1">
            {threads.map(t => (
              <div key={t.id}
                className={`group rounded-lg px-2 py-1.5 text-[11px] cursor-pointer border transition ${t.id === threadId ? 'border-transparent' : 'border-transparent hover:bg-white/5'}`}
                style={t.id === threadId ? { background: 'hsl(var(--studio-accent-a) / 0.14)', borderColor: 'hsl(var(--studio-accent-a) / 0.5)' } : undefined}
                onClick={() => selectThread(t)}>
                <div className="flex items-start gap-1">
                  <MessageSquare className="w-3 h-3 mt-0.5 opacity-60 shrink-0" />
                  <span className="line-clamp-2 leading-snug">{t.title}</span>
                  <button onClick={(e) => { e.stopPropagation(); deleteThread(t.id); }}
                    className="opacity-0 group-hover:opacity-70 hover:opacity-100 shrink-0" title="Delete chat">
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))}
            {!threads.length && <div className="text-[10px] opacity-50 px-1 py-2">No chats yet</div>}
          </div>
        </div>
      )}

      {/* conversation */}
      <div className="min-w-0 flex-1 flex flex-col min-h-0">
        <div className="h-14 px-3 flex items-center gap-2 border-b studio-glass" style={{ borderColor: 'hsl(var(--studio-border))' }}>
          <button onClick={() => setListOpen(v => !v)} className="studio-icon-btn w-7 h-7 rounded-md flex items-center justify-center" title="Toggle chat list">
            <PanelRightClose className={`w-3.5 h-3.5 transition-transform ${listOpen ? '' : 'rotate-180'}`} />
          </button>
          <div className="w-7 h-7 rounded-lg studio-gradient studio-on-accent flex items-center justify-center shrink-0">
            <Sparkles className="w-3.5 h-3.5" />
          </div>
          <div className="min-w-0">
            <div className="text-[9.5px] tracking-[0.26em] opacity-55">PRODUCT ASSISTANT</div>
            <div className="text-[12.5px] font-semibold truncate tracking-tight">{activeThread?.title ?? 'New chat'}</div>
          </div>
          <div className="flex-1" />
          <button onClick={() => setChatTheme(t => (t === 'dark' ? 'light' : 'dark'))}
            className="studio-icon-btn w-7 h-7 rounded-md flex items-center justify-center"
            title={chatTheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}>
            {chatTheme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          </button>
          <button onClick={() => setSkillsOpen(v => !v)}
            className={`studio-icon-btn h-7 px-2 rounded-md text-[10px] flex items-center gap-1 ${skills ? 'text-[hsl(var(--studio-accent-a))]' : ''}`} title="Skills">
            <GraduationCap className="w-3.5 h-3.5" /> Skills{skills ? ' ✓' : ''}
          </button>
          <button aria-label="Close studio assistant" onClick={onClose} className="studio-icon-btn shrink-0 w-9 h-9 rounded-md flex items-center justify-center"><X className="w-3.5 h-3.5" /></button>
        </div>

        {skillsOpen && (
          <div className="p-3 border-b space-y-2" style={{ borderColor: 'hsl(var(--studio-border))' }}>
            <textarea value={skills} onChange={(e) => setSkills(e.target.value)}
              placeholder="House rules / skill file: prompt formulas, banned words, style bible…"
              className="w-full h-28 resize-none rounded-lg p-2.5 text-[11px] leading-relaxed outline-none border"
              style={{ background: 'hsl(var(--studio-panel))', borderColor: 'hsl(var(--studio-border))' }} />
            <div className="flex gap-2">
              <button onClick={() => skillRef.current?.click()} className="studio-icon-btn h-7 px-2 rounded-md text-[10px] flex items-center gap-1">
                <Paperclip className="w-3 h-3" /> Upload skill (.md/.txt)
              </button>
              <button onClick={() => setSkills('')} className="studio-icon-btn h-7 px-2 rounded-md text-[10px]">Clear</button>
            </div>
            <input ref={skillRef} type="file" accept=".md,.txt,text/plain,text/markdown" className="hidden"
              onChange={(e) => loadSkillFile(e.target.files?.[0])} />
          </div>
        )}

        {/* messages */}
        <div ref={boxRef} className="flex-1 overflow-y-auto px-3 py-4 space-y-4">
          {!messages.length && (
            <div className="space-y-3 pt-4">
              <div className="text-[13px] font-semibold tracking-tight">How should we shoot this?</div>
              <div className="text-[11.5px] opacity-60 leading-relaxed">
                Drop a reference frame or describe the product — I'll write the prompt, the shot list and the direction.
              </div>
              <div className="grid gap-1.5 pt-1">
                {QUICK.map(q => (
                  <button key={q} onClick={() => setInput(q)}
                    className="studio-tile text-left px-3 py-2 text-[11px] leading-snug">
                    {q}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map(m => {
            const isUser = m.role === 'user';
            const code = !isUser ? firstCodeBlock(m.content) : null;
            return (
              <div key={m.id} className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[92%] rounded-2xl px-3 py-2.5 text-[12px] leading-relaxed ${isUser ? 'studio-gradient studio-on-accent' : 'studio-glass-strong border'}`}
                  style={isUser ? undefined : { borderColor: 'hsl(var(--studio-border))' }}>
                  {!!m.attachments?.length && (
                    <div className="flex flex-wrap gap-1.5 mb-2">
                      {m.attachments.map(a => (
                        a.mime.startsWith('image/')
                          ? <img key={a.url} src={a.url} alt={a.name} className="w-16 h-16 object-cover rounded-lg border" style={{ borderColor: 'hsl(var(--studio-border))' }} />
                          : <span key={a.url} className="studio-chip text-[10px] px-2 py-1 rounded-md">{a.name}</span>
                      ))}
                    </div>
                  )}
                  {m.id === 'streaming' && !m.content
                    ? <ThinkingLine />
                    : <div className="studio-md whitespace-pre-wrap break-words">{m.content}</div>}
                  {!isUser && m.id !== 'streaming' && !!m.content && (
                    <div className="flex items-center gap-1.5 pt-2">
                      <button onClick={() => copy(code ?? m.content, m.id)}
                        className="studio-icon-btn h-6 px-2 rounded-md text-[10px] flex items-center gap-1">
                        {copied === m.id ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />} Copy
                      </button>
                      {onUsePrompt && (
                        <button onClick={() => { onUsePrompt(code ?? m.content); toast.success('Prompt sent to the composer'); }}
                          className="studio-icon-btn h-6 px-2 rounded-md text-[10px] flex items-center gap-1">
                          <Sparkles className="w-3 h-3" /> Use prompt
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* composer */}
        <div className="p-2.5 border-t space-y-2" style={{ borderColor: 'hsl(var(--studio-border))' }}>
          {!!pending.length && (
            <div className="flex flex-wrap gap-1.5">
              {pending.map(a => (
                <div key={a.url} className="relative">
                  {a.mime.startsWith('image/')
                    ? <img src={a.url} alt={a.name} className="w-12 h-12 object-cover rounded-lg border" style={{ borderColor: 'hsl(var(--studio-border))' }} />
                    : <span className="studio-chip text-[10px] px-2 py-1 rounded-md inline-block">{a.name}</span>}
                  <button onClick={() => setPending(p => p.filter(x => x.url !== a.url))}
                    className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full studio-icon-btn flex items-center justify-center">
                    <X className="w-2.5 h-2.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
          <div className="flex items-end gap-1.5 rounded-2xl border p-1.5 studio-glass" style={{ borderColor: 'hsl(var(--studio-border))' }}>
            <button onClick={() => fileRef.current?.click()} className="studio-icon-btn w-8 h-8 rounded-lg flex items-center justify-center shrink-0" title="Attach reference">
              <Paperclip className="w-3.5 h-3.5" />
            </button>
            <button onClick={toggleMic}
              className={`studio-icon-btn w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${listening ? 'text-[hsl(var(--studio-accent-a))]' : ''}`} title="Voice input">
              <Mic className="w-3.5 h-3.5" />
            </button>
            <textarea ref={taRef} value={input} rows={1}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
              placeholder="Ask for a prompt, a shot list, a look…"
              className="flex-1 resize-none bg-transparent outline-none text-[12px] leading-relaxed max-h-32 py-2" />
            {streaming
              ? <button onClick={() => abortRef.current?.abort()} className="studio-icon-btn w-8 h-8 rounded-lg flex items-center justify-center shrink-0" title="Stop">
                  <Square className="w-3.5 h-3.5" />
                </button>
              : <button onClick={send} disabled={!input.trim() && !pending.length}
                  className="w-8 h-8 rounded-lg studio-gradient studio-on-accent flex items-center justify-center shrink-0 disabled:opacity-40" title="Send">
                  {streaming ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                </button>}
          </div>
          <input ref={fileRef} type="file" multiple accept="image/*" className="hidden" onChange={(e) => uploadFiles(e.target.files)} />
        </div>
      </div>
    </aside>
  );
}

export default CDStudioChat;
