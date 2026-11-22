import { useAuth } from "@/hooks/useAuth";
import { useIsSubadmin, useSubadminProfile } from "@/hooks/useSubadmin";
import { dashboardLinks } from "@/lib/dashboardLinks";

// Navigation only: protected pages and server policies still enforce access.
export function useDashboardLinks() {
  const { user, isAdmin, loading } = useAuth();
  const { data: isSubadmin } = useIsSubadmin();
  const { data: shop } = useSubadminProfile();
  if (!user || loading) return [];
  return dashboardLinks(isAdmin, isSubadmin === true, shop?.is_active === true);
}