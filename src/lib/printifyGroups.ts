export interface PrintifyGroupRow {
  id: string;
  title: string;
  pod_provider?: string | null;
  pod_account_id?: string | null;
  pod_external_product_id?: string | null;
  pod_external_variant_id?: string | null;
  pod_group_id?: string | null;
  pod_variant_title?: string | null;
  image_url?: string | null;
  is_hidden?: boolean;
  expired_at?: string | null;
  platform_listings?: { price: number; in_stock: boolean }[];
  printify_variants?: PrintifyGroupRow[];
}

/** Group presentation only; purchases still use the selected immutable variant row. */
export function groupPrintifyProducts<T extends PrintifyGroupRow>(rows: T[]): T[] {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    if (row.pod_provider !== 'printify' || !row.pod_account_id || !row.pod_external_product_id) continue;
    const key = `${row.pod_account_id}:${row.pod_external_product_id}`;
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  const seen = new Set<string>();
  return rows.flatMap(row => {
    if (row.pod_provider !== 'printify' || !row.pod_account_id || !row.pod_external_product_id) return [row];
    const key = `${row.pod_account_id}:${row.pod_external_product_id}`;
    if (seen.has(key)) return [];
    seen.add(key);
    const variants = groups.get(key) ?? [row];
    const root = variants.find(v => !v.pod_group_id) ?? row;
    return [{ ...root, title: root.title.replace(/ — .*$/, ''), printify_variants: root.printify_variants ?? variants }];
  });
}

export function printifyOptions(row: PrintifyGroupRow) {
  return (row.printify_variants ?? []).filter(v => !v.is_hidden && !v.expired_at).map(v => {
    const prices = (v.platform_listings ?? []).filter(l => l.in_stock && Number(l.price) > 0).map(l => Number(l.price));
    return { productId: v.id, title: v.pod_variant_title ?? (v.title.split(' — ').slice(1).join(' — ') || v.pod_external_variant_id || v.title),
      price: prices.length ? Math.min(...prices) : 0, image: v.image_url ?? '', available: prices.length > 0 };
  });
}