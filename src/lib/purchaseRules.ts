export function needsDesignBeforePurchase(product: { storeType: string; allowCustomDesign: boolean }, artworkUrl?: string | null) {
  return product.storeType === 'own' && product.allowCustomDesign && !artworkUrl;
}