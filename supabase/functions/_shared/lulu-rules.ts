export const LULU_API = 'https://api.lulu.com';
export function canFulfillBook(order: any) {
  return order?.payment_status === 'paid' && order?.payment_method === 'online' && order?.country === 'US' && order?.status !== 'cancelled';
}
export function luluShipments(job: any, status: any) {
  const rows = [...(status?.line_item_statuses ?? []), ...(job?.line_items ?? [])];
  const seen = new Set<string>();
  return rows.flatMap((row: any) => {
    const message = row.messages ?? row.status?.messages ?? row;
    const urls = message.tracking_urls ?? row.tracking_urls ?? [];
    const numbers = message.tracking_id ?? row.tracking_id ?? '';
    const number = Array.isArray(numbers) ? numbers.join(', ') : String(numbers);
    const safeUrls = (Array.isArray(urls) ? urls : [urls]).filter((u: unknown) => typeof u === 'string' && /^https:\/\//i.test(u));
    if (!number && !safeUrls.length) return [];
    const key = `${number}:${safeUrls.join(',')}`;
    if (seen.has(key)) return [];
    seen.add(key);
    return [{ item_id: String(row.line_item_id ?? row.id ?? ''), carrier: String(message.carrier_name ?? row.carrier_name ?? ''), tracking_number: number, tracking_urls: safeUrls }];
  });
}
export function bookLine(item: any, interiorUrl: string, coverUrl: string) {
  const spec = item.customization?.lulu_book;
  if (!spec?.pod_package_id || !Number.isInteger(item.quantity) || item.quantity < 1) throw new Error('Book print configuration is missing');
  return { external_id: item.id, title: item.title, quantity: item.quantity, printable_normalization: {
    pod_package_id: spec.pod_package_id, interior: { source_url: interiorUrl }, cover: { source_url: coverUrl },
  } };
}