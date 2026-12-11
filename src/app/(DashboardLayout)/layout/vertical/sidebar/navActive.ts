import { NavGroup } from "@/app/(DashboardLayout)/types/layout/sidebar";

// A sidebar page is active on its own route, any route below it, and any of its `matchRoutes`.
// Panel links (href with "?", e.g. Bookkeeper > Activity) never match: the page that hosts the
// panel (Bookkeeper) stays the highlighted one.
export function isNavItemActive(item: NavGroup | undefined, path: string): boolean {
  const href = item?.href;
  if (!href || href.includes("?")) return false;

  const matches = (route: string) => path === route || path.startsWith(`${route}/`);
  return matches(href) || Boolean(item.matchRoutes?.some(matches));
}
