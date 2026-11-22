import { supabase } from '@/integrations/supabase/client';
export async function callLulu(body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke('lulu-fulfill',{ body });
  if (error) {
    const details = error.context instanceof Response ? await error.context.clone().json().catch(() => null) : null;
    throw new Error(details?.error || error.message);
  }
  if (data?.error) throw new Error(data.error);
  return data;
}