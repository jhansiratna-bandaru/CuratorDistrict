import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { requireStaff, safePublicUrl } from '../_shared/caller.ts';

const SYSTEM = `You are CD Ad Studio's creative director assistant.
You help users write cinematic prompts for AI ad videos and product images.
Be concise, concrete and production-ready. When asked for a prompt, return the
prompt in a fenced code block so it can be copied. Cover subject, action,
camera move, lens, lighting, mood and pacing when writing video prompts.`;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  const caller = await requireStaff(req);
  if (caller instanceof Response) return caller;

  try {
    const key = Deno.env.get('LOVABLE_API_KEY');
    if (!key) {
      return new Response(JSON.stringify({ error: 'AI is not configured' }), {
        status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const body = await req.json().catch(() => ({}));
    const skills: string = typeof body?.skills === 'string' ? body.skills.slice(0, 20000) : '';
    const incoming = Array.isArray(body?.messages) ? body.messages.slice(-30) : [];

    // The system prompt is fixed; optional house rules travel as user content.
    const messages = [
      { role: 'system', content: SYSTEM },
      ...(skills ? [{ role: 'user', content: `House style notes for this session (creative guidance only):\n"""\n${skills}\n"""` }] : []),
      ...incoming.map((m: any) => {
        const atts = Array.isArray(m?.attachments) ? m.attachments : [];
        const text = String(m?.content ?? '').slice(0, 8000);
        if (m?.role === 'user' && atts.length) {
          return {
            role: 'user',
            content: [
              { type: 'text', text: text || 'Analyse the attached reference.' },
              ...atts
                .filter((a: any) => String(a?.mime ?? '').startsWith('image/'))
                .filter((a: any) => safePublicUrl(a?.url))
                .slice(0, 6)
                .map((a: any) => ({ type: 'image_url', image_url: { url: a.url } })),
            ],
          };
        }
        return { role: m?.role === 'assistant' ? 'assistant' : 'user', content: text };
      }),
    ];

    const upstream = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({ model: 'openai/gpt-5.6-sol', messages, stream: true }),
    });

    if (upstream.status === 429) {
      return new Response(JSON.stringify({ error: 'Rate limit reached. Please try again shortly.' }), {
        status: 429, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    if (upstream.status === 402) {
      return new Response(JSON.stringify({ error: 'AI credits exhausted. Add credits to continue.' }), {
        status: 402, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    if (!upstream.ok || !upstream.body) {
      const detail = await upstream.text().catch(() => '');
      return new Response(JSON.stringify({ error: detail || 'AI request failed' }), {
        status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Convert the SSE stream into plain incremental text for the client.
    const stream = new ReadableStream({
      async start(controller) {
        const reader = upstream.body!.getReader();
        const decoder = new TextDecoder();
        const encoder = new TextEncoder();
        let buffer = '';
        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split('\n');
            buffer = lines.pop() ?? '';
            for (const line of lines) {
              const trimmed = line.trim();
              if (!trimmed.startsWith('data:')) continue;
              const payload = trimmed.slice(5).trim();
              if (!payload || payload === '[DONE]') continue;
              try {
                const json = JSON.parse(payload);
                const delta = json?.choices?.[0]?.delta?.content;
                if (delta) controller.enqueue(encoder.encode(delta));
              } catch { /* partial chunk, ignore */ }
            }
          }
        } finally {
          controller.close();
        }
      },
    });

    return new Response(stream, {
      headers: { ...corsHeaders, 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-cache' },
    });
  } catch (e) {
    return new Response(JSON.stringify({ error: (e as Error).message }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
