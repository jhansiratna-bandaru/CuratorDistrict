export const MIN_LOOK_PRODUCTS = 2;
export const MAX_LOOK_PRODUCTS = 5;

export function lookSlug(value: string): string {
  return value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
}

export function validateLookSelection(selectedIds: string[], availableIds: string[]): string | null {
  const unique = new Set(selectedIds);
  if (unique.size !== selectedIds.length) return "Each product can appear only once in a look.";
  if (selectedIds.length < MIN_LOOK_PRODUCTS) return `Choose at least ${MIN_LOOK_PRODUCTS} products for this look.`;
  if (selectedIds.length > MAX_LOOK_PRODUCTS) return `A look can contain up to ${MAX_LOOK_PRODUCTS} products.`;
  const available = new Set(availableIds);
  if (selectedIds.some((id) => !available.has(id))) return "Every product must belong to the selected shop and be visible.";
  return null;
}

export function toggleLookProduct(selectedIds: string[], productId: string): string[] {
  if (selectedIds.includes(productId)) return selectedIds.filter((id) => id !== productId);
  if (selectedIds.length >= MAX_LOOK_PRODUCTS) return selectedIds;
  return [...selectedIds, productId];
}
