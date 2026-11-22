import { LULU_API, luluShipments } from './lulu-rules.ts';
export async function luluToken() {
  const key = Deno.env.get('LULU_CLIENT_KEY');
  const secret = Deno.env.get('LULU_CLIENT_SECRET');
  if (!key || !secret) throw new Error('Lulu is not configured — add LULU_CLIENT_KEY and LULU_CLIENT_SECRET to secrets.');
  const response = await fetch(`${LULU_API}/auth/realms/glasstree/protocol/openid-connect/token`, {
    method: 'POST', signal: AbortSignal.timeout(15000), headers: { Authorization: `Basic ${btoa(`${key}:${secret}`)}`, 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'grant_type=client_credentials',
  });
  if (!response.ok) { console.error('Lulu production authentication failed', response.status); throw new Error(`Lulu production authentication failed (${response.status}). Check production credentials, not sandbox credentials.`); }
  const body = await response.json();
  if (!body.access_token) throw new Error('Lulu did not authorize this account');
  return body.access_token as string;
}
export async function luluRequest(token: string, path: string, init: RequestInit = {}) {
  const response = await fetch(`${LULU_API}${path}`, { ...init, signal: AbortSignal.timeout(15000), headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } });
  if (!response.ok) { console.error('Lulu production request failed', response.status); throw new Error(`Lulu returned ${response.status}. Check the book files, print configuration and account billing in Lulu.`); }
  return response.json();
}
export async function syncLulu(admin: any, token: string, orderId: string, jobId: string) {
  const [job, status] = await Promise.all([luluRequest(token, `/print-jobs/${encodeURIComponent(jobId)}/`), luluRequest(token, `/print-jobs/${encodeURIComponent(jobId)}/status/`)]);
  if (String(job.external_id) !== orderId) throw new Error('Lulu job does not match this order');
  const shipments = luluShipments(job, status);
  const name = String(status.name ?? job.status?.name ?? 'UNKNOWN');
  const { error } = await admin.from('lulu_fulfillments').update({ job_id: jobId, status: name, shipments, last_error: null, updated_at: new Date().toISOString() }).eq('order_id', orderId);
  if (error) throw new Error('Could not save Lulu tracking');
  // Do not claim delivery for mixed-provider orders until all items are fulfilled.
  const { data: order } = await admin.from('orders').select('status,order_items(customization)').eq('id', orderId).single();
  if (order?.status !== 'cancelled' && order?.order_items?.every((i: any) => i.customization?.pod === 'lulu') && ['SHIPPED','DELIVERED'].includes(name)) {
    await admin.from('orders').update({ status: name.toLowerCase() }).eq('id', orderId);
  }
  return { ok: true, job_id: jobId, status: name, shipments };
}