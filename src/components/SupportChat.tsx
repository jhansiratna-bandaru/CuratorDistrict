import { useEffect, useRef, useState } from "react";
import { MessageCircle, X, Send, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";

type Msg = { role: "user" | "assistant"; content: string };
type LinkBtn = { url: string; label: string };

function extractLinks(content: string) {
  const links: LinkBtn[] = [];
  let text = content;

  // Markdown links [label](url)
  text = text.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label: string, url: string) => {
    const fullUrl = url.startsWith("http")
      ? url
      : `${window.location.origin}${url.startsWith("/") ? url : `/${url}`}`;
    links.push({ url: fullUrl, label: label.trim() || "Open link" });
    return "";
  });

  // Raw URLs
  text = text.replace(/https?:\/\/[^\s<>\)"]+/g, (url) => {
    links.push({ url, label: url.replace(/^https?:\/\//, "").split("/")[0] });
    return "";
  });

  return { text: text.replace(/\s+/g, " ").trim(), links };
}

function MessageBody({ content, isUser }: { content: string; isUser: boolean }) {
  if (isUser) return <span className="whitespace-pre-wrap">{content}</span>;
  const { text, links } = extractLinks(content);
  if (links.length === 0) return <span className="whitespace-pre-wrap">{content}</span>;
  return (
    <div className="space-y-2.5">
      {text && <p className="whitespace-pre-wrap">{text}</p>}
      <div className="flex flex-wrap gap-2">
        {links.map((link, i) => (
          <a
            key={i}
            href={link.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center px-3 py-1.5 rounded-full bg-primary text-primary-foreground text-[11px] font-medium hover:opacity-90 transition"
          >
            {link.label}
          </a>
        ))}
      </div>
    </div>
  );
}

const GREETING: Msg = {
  role: "assistant",
  content:
    "Hi — welcome to Curator District. Ask me anything about shopping here, opening your own curator shop, or request a feature.",
};

const SUGGESTIONS = [
  "How do I open my own shop?",
  "What's included in the founding offer?",
  "I'd like to request a feature",
];

export default function SupportChat() {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([GREETING]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, busy]);

  useEffect(() => {
    if (open && window.matchMedia("(min-width: 768px)").matches) inputRef.current?.focus();
  }, [open]);

  useEffect(() => { setOpen(false); }, [pathname]);
  useEffect(() => {
    if (!open) return;
    const close = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [open]);

  const send = async (text: string) => {
    const content = text.trim();
    if (!content || busy) return;
    const next = [...messages, { role: "user" as const, content }];
    setMessages(next);
    setInput("");
    setBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke("support-chat", {
        body: { messages: next.filter((m) => m !== GREETING) },
      });
      const reply = (data as any)?.reply;
      const errMsg = (data as any)?.error || error?.message;
      setMessages((m) => [
        ...m,
        {
          role: "assistant",
          content:
            reply ||
            errMsg ||
            "Sorry, I couldn't reach support right now. Please try again or use the Contact page.",
        },
      ]);
    } catch {
      setMessages((m) => [
        ...m,
        { role: "assistant", content: "Something went wrong. Please try again in a moment." },
      ]);
    } finally {
      setBusy(false);
      inputRef.current?.focus();
    }
  };

  // The admin panel has its own tools; the shopper support bubble would cover admin buttons.
  if (pathname.startsWith("/admin")) return null;

  return (
    <>
      {/* Launcher */}
      <Button size="icon"
        onClick={() => setOpen((o) => !o)}
        aria-label={open ? "Close support chat" : "Open support chat"}
        aria-expanded={open}
        aria-controls="support-chat-panel"
        className="support-launcher fixed bottom-36 md:bottom-24 right-3 z-40 h-11 w-11 rounded-full bg-primary text-primary-foreground shadow-lg flex items-center justify-center"
      >
        {open ? <X className="h-5 w-5" /> : <MessageCircle className="h-5 w-5" />}
      </Button>

      {open && (
        <div id="support-chat-panel" role="dialog" aria-label="Curator District Support" className="support-panel fixed z-40 bottom-52 md:bottom-40 right-3 left-3 sm:left-auto sm:w-[22rem] flex flex-col rounded-lg border border-border bg-card shadow-elegant overflow-hidden">
          <div className="relative shrink-0 px-4 py-3 pr-14 border-b border-border bg-secondary/50">
            <p className="font-display text-sm text-foreground">Curator District Support</p>
            <p className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground mt-0.5">
              Here to help · replies promptly
            </p>
            <Button type="button" variant="ghost" size="icon" aria-label="Close support window" onClick={() => setOpen(false)} className="absolute top-1 right-1 h-11 w-11"><X className="h-5 w-5" /></Button>
          </div>

          <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain break-words px-4 py-4 space-y-3">
            {messages.map((m, i) => (
              <div key={i} className={m.role === "user" ? "flex justify-end" : ""}>
                <div
                  className={
                    m.role === "user"
                      ? "max-w-[85%] rounded-2xl bg-primary text-primary-foreground px-3.5 py-2 text-sm"
                      : "max-w-[95%] text-sm text-foreground"
                  }
                >
                  <MessageBody content={m.content} isUser={m.role === "user"} />
                </div>
              </div>
            ))}
            {busy && (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> One moment…
              </div>
            )}
            {messages.length === 1 && !busy && (
              <div className="flex flex-wrap gap-2 pt-1">
                {SUGGESTIONS.map((s) => (
                  <Button variant="outline"
                    key={s}
                    onClick={() => send(s)}
                    className="text-[11px] px-3 py-1.5 rounded-full border border-border text-muted-foreground hover:text-foreground hover:border-foreground transition"
                  >
                    {s}
                  </Button>
                ))}
              </div>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              send(input);
            }}
            className="shrink-0 border-t border-border p-2.5 flex items-end gap-2"
          >
            <textarea
              ref={inputRef}
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  send(input);
                }
              }}
              placeholder="Ask us anything…"
              aria-label="Support message"
              className="min-w-0 flex-1 resize-none bg-transparent text-sm text-foreground placeholder:text-muted-foreground outline-none max-h-28 px-2 py-2"
            />
            <Button size="icon"
              type="submit"
              disabled={busy || !input.trim()}
              aria-label="Send message"
              className="h-9 w-9 shrink-0 rounded-full bg-primary text-primary-foreground flex items-center justify-center disabled:opacity-40"
            >
              <Send className="h-4 w-4" />
            </Button>
          </form>
        </div>
      )}
    </>
  );
}
