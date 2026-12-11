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

// The sidebar link of a sub-department (e.g. "Commercial 1"): opens its first page the user can see
// (children are already permission-filtered) and is active on any of its pages.
export function subDepartmentLink(item: NavGroup): NavGroup {
  const tabs = item.children ?? [];
  const pages = tabs.filter((tab) => tab.href && !tab.href.includes("?"));
  return {
    ...item,
    href: (pages[0] ?? tabs[0])?.href ?? item.href,
    matchRoutes: pages.flatMap((tab) => [tab.href as string, ...(tab.matchRoutes ?? [])]),
  };
}
