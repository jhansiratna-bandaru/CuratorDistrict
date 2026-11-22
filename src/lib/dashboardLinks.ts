export function dashboardLinks(isAdmin: boolean, isSubadmin: boolean, hasActiveShop: boolean) {
  const links: Array<{ to: string; label: string }> = [];
  if (isAdmin) links.push({ to: "/admin", label: "Admin Panel" });
  if (isSubadmin && hasActiveShop) links.push({ to: "/subadmin", label: "Shop Dashboard" });
  return links;
}