import { decryptPodToken, podRequest, importedVariants, type PodProvider } from './shop-pod.ts';

export async function importPodPage(admin: any, account: any, page: number) {
    const provider: PodProvider = account.provider;
    const token = await decryptPodToken(account.token_ciphertext);
    const limit = 5;
    const response = await podRequest(provider, token, account.external_shop_id, provider === 'printify' ? `/shops/${account.external_shop_id}/products.json?page=${page}&limit=${limit}` : `/sync/products?offset=${(page - 1) * limit}&limit=${limit}`);
    const list = provider === 'printify' ? response.data : response.result;
    if (!Array.isArray(list)) throw new Error('Could not read partner products');
    let { data: platform } = await admin.from('platforms').select('id').eq('name','Own Store').maybeSingle();
    if (!platform) { const r = await admin.from('platforms').insert({ name: 'Own Store' }).select('id').single(); if (r.error) throw new Error('Could not create own-store listing'); platform = r.data; }
    if (!platform) throw new Error('Own-store listing unavailable');
    let imported = 0, skipped = 0, failed = 0; const errors: string[] = [];
    for (const entry of list) {
      try {
        const detail = await podRequest(provider, token, account.external_shop_id, provider === 'printify' ? `/shops/${account.external_shop_id}/products/${encodeURIComponent(entry.id)}.json` : `/sync/products/${entry.id}`);
        const product = provider === 'printify' ? detail : detail.result;
        const name = String(product.title || product.sync_product?.name || entry.name || '');
        const externalId = String(entry.id);
        const images = provider === 'printify' ? (product.images ?? []).map((i: any) => i.src).filter(Boolean) : [product.sync_product?.thumbnail_url, ...(product.sync_variants ?? []).flatMap((v: any) => (v.files ?? []).map((f: any) => f.preview_url))].filter(Boolean);
        const variants = importedVariants(provider, product);
        if (!variants.length) { skipped++; continue; }
        for (const variant of variants) {
          if (variant.currency !== 'USD') { failed++; errors.push(`${name}: ${variant.currency || 'unknown'} pricing needs conversion to CD's USD prices before import.`); continue; }
          const { data: existing, error: ee } = await admin.from('products').select('id').eq('pod_account_id', account.id).eq('pod_external_product_id', externalId).eq('pod_external_variant_id', variant.id).maybeSingle();
          if (ee) throw new Error('Could not check existing import');
          if (existing) { skipped++; continue; }
          const title = `${name} — ${variant.title}`;
          const { data: saved, error: se } = await admin.from('products').insert({ title, short_description: provider === 'printify' ? String(product.description || '').replace(/<[^>]*>/g,'').slice(0,300) : null, full_description: provider === 'printify' ? String(product.description || '').replace(/<[^>]*>/g,'') : null, image_url: images[0] ?? null, image_urls: [...new Set(images)], owner_id: account.owner_id, store_type: 'own', pod_provider: provider, printify_enabled: provider === 'printify', allow_custom_design: false, pod_account_id: account.id, pod_external_product_id: externalId, pod_external_variant_id: variant.id, slug: `${title.toLowerCase().replace(/[^a-z0-9]+/g,'-').slice(0,70)}-${crypto.randomUUID().slice(0,8)}` }).select('id').single();
          if (se?.code === '23505') { skipped++; continue; }
          if (se || !saved) { failed++; errors.push(`${name}: could not save this option.`); continue; }
          const { error: le } = await admin.from('platform_listings').insert({ product_id: saved.id, platform_id: platform.id, price: variant.price, in_stock: true, delivery_time: 'Made to order' });
          if (le) { await admin.from('products').delete().eq('id', saved.id); failed++; errors.push(`${name}: could not save its selling price.`); continue; }
          imported++;
        }
      } catch { failed++; errors.push(`${entry.title || entry.name || entry.id}: could not import. Check partner product and retry.`); }
    }
    const hasMore = provider === 'printify' ? (response.last_page ? page < response.last_page : Boolean(response.next_page_url)) : (page - 1) * limit + list.length < Number(response.paging?.total ?? 0);
    return { imported, skipped, failed, errors: [...new Set(errors)].slice(0,10), next_page: hasMore ? page + 1 : null };
}
