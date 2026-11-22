import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2.45.0";
import { requireStaff } from "../_shared/caller.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version',
};

const FAL_QUEUE_URL = 'https://queue.fal.run';
const KLING_MODEL_ID = 'fal-ai/kling-video/v2.1/master/image-to-video';

function buildQueueUrl(modelId: string, requestId: string, kind: 'status' | 'result') {
  const base = `${FAL_QUEUE_URL}/${modelId}/requests/${requestId}`;
  return kind === 'status' ? `${base}/status` : base;
}

function queueUrlCandidates(modelId: string, requestId: string, kind: 'status' | 'result', preferred?: string) {
  const urls = [preferred, buildQueueUrl(modelId, requestId, kind)];
  if (modelId === 'bytedance/seedance-2.0/reference-to-video') {
    urls.push(buildQueueUrl('bytedance/seedance-2.0', requestId, kind));
  }
  const parts = modelId.split('/').filter(Boolean);
  for (let i = parts.length - 1; i >= 2; i--) {
    urls.push(buildQueueUrl(parts.slice(0, i).join('/'), requestId, kind));
  }
  return urls.filter((url): url is string => Boolean(url));
}

async function fetchFalQueueUrl(apiKey: string, urls: string[]) {
  let lastResp: Response | null = null;
  let lastBody = '';
  for (const url of Array.from(new Set(urls.filter(Boolean)))) {
    const resp = await fetch(url, { headers: { 'Authorization': `Key ${apiKey}` } });
    if (resp.ok) return { resp, url, body: '' };
    const body = await resp.text();
    lastResp = resp;
    lastBody = body;
    console.error(`[check-fal] Queue fetch failed (${resp.status}) ${url}: ${body}`);
    if (resp.status !== 404 && resp.status !== 405) break;
  }
  return { resp: lastResp, url: urls[0], body: lastBody };
}

function readableFalError(statusData: any) {
  const raw = statusData?.error || statusData?.detail || statusData?.message || statusData?.logs || statusData;
  const text = typeof raw === 'string' ? raw : JSON.stringify(raw || {});
  if (text.toLowerCase().includes('downstream_service_error')) {
    return 'The video provider failed while rendering this clip. Try again with a shorter prompt or 10 seconds.';
  }
  return text.slice(0, 500) || 'Video provider failed while rendering this clip.';
}

function isContentPolicyError(errText: string): boolean {
  try {
    const errJson = JSON.parse(errText);
    const detail = errJson?.detail?.[0];
    return detail?.type === 'content_policy_violation';
  } catch {
    return errText.toLowerCase().includes('content_policy') ||
           errText.toLowerCase().includes('policy violation');
  }
}

async function downloadAndStoreVideo(
  supabase: ReturnType<typeof createClient>,
  videoUrl: string,
  projectId: string,
  sceneId: string,
  engine: string,
  clipIndex: number,
) {
  const videoResp = await fetch(videoUrl);
  if (!videoResp.ok) throw new Error(`Failed to download clip: ${videoResp.status}`);
  const bytes = new Uint8Array(await videoResp.arrayBuffer());
  const filePath = `previz-video/${projectId || 'standalone'}/${sceneId || 'standalone'}/${engine}-clip-${clipIndex}-${Date.now()}.mp4`;
  const { error: uploadError } = await supabase.storage
    .from('ad-videos')
    .upload(filePath, bytes, { contentType: 'video/mp4', upsert: true });
  if (uploadError) throw new Error(`Failed to store clip: ${uploadError.message}`);
  const { data: urlData } = supabase.storage.from('ad-videos').getPublicUrl(filePath);
  return urlData.publicUrl;
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });

  const caller = await requireStaff(req);
  if (caller instanceof Response) return caller;

  try {
    const FAL_API_KEY = Deno.env.get('FAL_API_KEY') || Deno.env.get('FAL_KEY');
    if (!FAL_API_KEY) throw new Error('FAL_API_KEY not configured');

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, serviceRoleKey);

    const { animaticId } = await req.json();
    if (!animaticId) {
      return new Response(JSON.stringify({ error: 'animaticId is required' }), {
        status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { data: animatic, error: fetchErr } = await supabase
      .from('animatics')
      .select('id, user_id, status, project_id, scene_id, frame_timings')
      .eq('id', animaticId)
      .single();
    // Only the animatic's owner (or an admin) may poll and update it.
    if (fetchErr || !animatic || (!caller.isAdmin && animatic.user_id !== caller.userId)) {
      return new Response(JSON.stringify({ error: 'Animatic not found' }), {
        status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (animatic.status !== 'generating') {
      return new Response(JSON.stringify({
        status: animatic.status,
        progress: (animatic.frame_timings as any)?.progress || 0,
      }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const ft = animatic.frame_timings as any;
    if (!ft?.pendingRequests || ft.pendingRequests.length === 0) {
      return new Response(JSON.stringify({
        status: 'generating', progress: ft?.progress || 0,
        message: 'No pending requests found',
      }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const engine = ft.engine || 'seedance';
    const projectId = animatic.project_id;
    const sceneId = animatic.scene_id;
    const clips = ft.clips || [];
    let completedCount = 0;

    for (const pending of ft.pendingRequests) {
      if (pending.status === 'completed' || pending.status === 'failed') {
        if (pending.status === 'completed') completedCount++;
        continue;
      }

      const statusUrl = pending.statusUrl ||
        buildQueueUrl(pending.modelId, pending.requestId, 'status');

      try {
        const { resp: statusResp, body: statusErrorBody } = await fetchFalQueueUrl(
          FAL_API_KEY,
          queueUrlCandidates(pending.modelId, pending.requestId, 'status', statusUrl),
        );

        if (!statusResp?.ok) {
          console.error(`[check-fal] Status check failed (${statusResp?.status || 'unknown'}): ${statusErrorBody}`);
          const code = statusResp?.status || 0;
          pending.pollFailures = (pending.pollFailures || 0) + 1;
          pending.lastPollError = { status: code, body: String(statusErrorBody || '').slice(0, 300), at: new Date().toISOString() };
          if ((code === 404 || code === 405) && pending.pollFailures >= 3) {
            const queueError = `Queue blocked: the provider queue dropped this request (status endpoint returned ${code} NOT_FOUND). Requeue the shot.`;
            pending.status = 'failed';
            pending.error = queueError;
            if (clips[pending.clipIndex]) {
              clips[pending.clipIndex].status = 'failed';
              clips[pending.clipIndex].error = queueError;
            }
          }
          continue;
        }
        pending.pollFailures = 0;

        const statusData = await statusResp.json();
        console.log(`[check-fal] Request ${pending.requestId}: ${statusData.status}`);

        if (['FAILED', 'ERROR', 'CANCELLED'].includes(statusData.status)) {
          const userError = readableFalError(statusData);
          pending.status = 'failed';
          pending.error = userError;
          if (clips[pending.clipIndex]) {
            clips[pending.clipIndex].status = 'failed';
            clips[pending.clipIndex].error = userError;
          }
          console.error(`[check-fal] Clip ${pending.clipIndex} provider failed: ${userError}`);
          continue;
        }

        if (statusData.status === 'COMPLETED') {
          if (statusData.error) {
            pending.status = 'failed';
            pending.error = readableFalError(statusData);
            console.error(`[check-fal] Clip ${pending.clipIndex} error: ${pending.error}`);
            if (clips[pending.clipIndex]) {
              clips[pending.clipIndex].status = 'failed';
              clips[pending.clipIndex].error = pending.error;
            }
            continue;
          }

          const responseUrl = pending.responseUrl || buildQueueUrl(pending.modelId, pending.requestId, 'result');

          try {
            const { resp: resultResp, body: resultErrorBody } = await fetchFalQueueUrl(
              FAL_API_KEY,
              queueUrlCandidates(pending.modelId, pending.requestId, 'result', responseUrl),
            );
            if (!resultResp?.ok) {
              const errText = resultErrorBody;
              let userError = `Generation failed (${resultResp?.status || 'unknown'})`;
              let isPolicyViolation = false;

              try {
                const errJson = JSON.parse(errText);
                const detail = errJson?.detail?.[0];
                if (detail?.type === 'content_policy_violation') {
                  isPolicyViolation = true;
                  userError = 'Content policy violation detected';
                } else if (detail?.msg) {
                  userError = detail.msg;
                }
              } catch { /* use default */ }

              if (!isPolicyViolation) isPolicyViolation = isContentPolicyError(errText);

              if (isPolicyViolation) {
                console.warn(`[check-fal] Content policy violation on clip ${pending.clipIndex} — NOT falling back (user picked ${pending.modelId || 'seedance'}).`);
              }

              console.error(`[check-fal] Clip ${pending.clipIndex} result error (${resultResp?.status}): ${errText}`);
              throw new Error(isPolicyViolation
                ? 'Content policy violation: the source images or prompt were blocked by the model. Adjust the reference images / prompt and retry.'
                : userError);
            }

            const result = await resultResp.json();
            const videoUrl = result?.video?.url;
            if (!videoUrl) throw new Error('No video URL in result payload');

            const actualEngine = pending.fallbackEngine || engine;
            const storedUrl = await downloadAndStoreVideo(
              supabase, videoUrl, projectId, sceneId!, actualEngine, pending.clipIndex
            );

            pending.status = 'completed';
            pending.videoUrl = storedUrl;
            completedCount++;

            if (clips[pending.clipIndex]) {
              clips[pending.clipIndex].url = storedUrl;
              clips[pending.clipIndex].status = 'completed';
            } else {
              clips[pending.clipIndex] = {
                url: storedUrl, status: 'completed', shotIndex: pending.clipIndex,
                prompt: pending.prompt || '', duration: pending.duration || 10,
                model: pending.modelId, requestId: pending.requestId,
                startFrameUrl: pending.startFrameUrl || null,
                endFrameUrl: pending.endFrameUrl || null,
                sourceShotId: pending.sourceShotId || null,
                targetShotId: pending.targetShotId || null,
                fallbackEngine: pending.fallbackEngine || null,
              };
            }
            console.log(`[check-fal] Clip ${pending.clipIndex} stored (engine: ${actualEngine}): ${storedUrl}`);
          } catch (err) {
            pending.status = 'failed';
            pending.error = (err as Error).message;
            console.error(`[check-fal] Clip ${pending.clipIndex} failed:`, (err as Error).message);
            if (clips[pending.clipIndex]) {
              clips[pending.clipIndex].status = 'failed';
              clips[pending.clipIndex].error = (err as Error).message;
            }
          }
        }
      } catch (err) {
        console.error(`[check-fal] Error checking request ${pending.requestId}:`, err);
      }
    }

    const totalPending = ft.pendingRequests.length;
    const progress = totalPending > 0 ? Math.round((completedCount / totalPending) * 90) + 5 : 5;
    const allRequestsDone = ft.pendingRequests.every(
      (p: any) => p.status === 'completed' || p.status === 'failed'
    );

    if (allRequestsDone) {
      const successClips = clips.filter((c: any) => c?.url && c.status === 'completed');
      const totalDuration = successClips.reduce((sum: number, c: any) => sum + Number(c.duration || 0), 0);
      const hasFallbacks = successClips.some((c: any) => c.fallbackEngine);
      const failedClips = clips.filter((c: any) => c?.status === 'failed' && c?.error);
      const failedPending = ft.pendingRequests.filter((p: any) => p.status === 'failed' && p.error);
      const failureReasons = Array.from(new Set([
        ...failedClips.map((c: any) => String(c.error)),
        ...failedPending.map((p: any) => String(p.error)),
      ])).filter(Boolean);
      const errorMessage = successClips.length === 0 && failureReasons.length > 0
        ? failureReasons.join(' | ')
        : null;

      await supabase.from('animatics').update({
        status: successClips.length > 0 ? 'completed' : 'failed',
        duration_seconds: totalDuration,
        video_url: successClips.length === 1 ? successClips[0].url : null,
        thumbnail_url: ft.thumbnailUrl || null,
        frame_timings: {
          ...ft, clips, pendingRequests: ft.pendingRequests,
          progress: 100,
          currentStatus: successClips.length > 0 ? 'completed' : 'failed',
          totalDuration,
          hasFallbacks,
          mergeStatus: successClips.length > 1 ? 'pending' :
            successClips.length === 1 ? 'completed' : 'failed',
          errorMessage,
          failureReasons,
        },
      }).eq('id', animaticId);

      console.log(`[check-fal] Animatic ${animaticId} finalized: ${successClips.length}/${totalPending} clips`);
    } else {
      await supabase.from('animatics').update({
        frame_timings: {
          ...ft, clips, pendingRequests: ft.pendingRequests,
          progress,
          currentStatus: 'rendering_motion',
          currentShot: completedCount,
        },
      }).eq('id', animaticId);
    }

    return new Response(JSON.stringify({
      status: allRequestsDone
        ? (clips.some((c: any) => c?.url && c.status === 'completed') ? 'completed' : 'failed')
        : 'generating',
      progress: allRequestsDone ? 100 : progress,
      completedClips: completedCount,
      totalClips: totalPending,
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error) {
    console.error('[check-fal] Error:', error);
    return new Response(JSON.stringify({ error: (error as Error).message }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
