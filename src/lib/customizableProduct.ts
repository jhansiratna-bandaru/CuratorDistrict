export function isCustomizableProduct(product: { allowCustomDesign: boolean; printifyEnabled: boolean; podProvider: string | null }): boolean {
  return product.allowCustomDesign || product.printifyEnabled || product.podProvider === 'printify' || product.podProvider === 'printful';
}