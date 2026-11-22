export type PodCatalogueShop = {
  is_active: boolean;
  is_customizable: boolean;
  pod_catalogue_mode: string;
};

export function canBrowsePodCatalogue(isAdmin: boolean, isSubadmin: boolean, shop: PodCatalogueShop | null): boolean {
  return isAdmin || (isSubadmin && shop?.is_active === true && shop.is_customizable === true && shop.pod_catalogue_mode === 'all');
}