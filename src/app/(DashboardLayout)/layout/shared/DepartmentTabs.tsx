"use client";

import React, { useContext, useMemo } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Tab, Tabs } from "@mui/material";
import { useSession } from "next-auth/react";
import { User } from "next-auth";
import { useTranslation } from "react-i18next";
import MenuItems from "../vertical/sidebar/MenuItems";
import { isNavItemActive } from "../vertical/sidebar/navActive";
import { usePermissions } from "@/hooks/usePermissions";
import { filterSidebarMenuItems } from "@/lib/permissions";
import { NavGroup } from "@/app/(DashboardLayout)/types/layout/sidebar";
import BlankCard from "@/app/components/shared/BlankCard";
import { CustomizerContext } from "@/app/context/customizerContext";

// The pages of the open sub-department (sidebar "Commercial 1", "Bookkeeper 1", ...) as tabs at the top
// of the page card, like the tabs of Admin General 1 / Permission Access. Hidden when it has one page.

// Tabs (64px), the line under them and the space before the page's own toolbar (16px). Pages that fill
// the screen take this off their height with var(--department-tabs-height, 0px), only set while the tabs are shown.
const TABS_GAP = 16;
export const DEPARTMENT_TABS_HEIGHT = 64 + 1 + TABS_GAP;

export type DepartmentTabsState = { title: string; tabs: NavGroup[]; activeId: string | false } | null;

export function useDepartmentTabs(): DepartmentTabsState {
  const pathname = usePathname() ?? "/";
  const { permissions } = usePermissions();
  const session = useSession();
  const isAdmin = (session.data?.user as User & { user_role_id?: number })?.user_role_id === 1;

  return useMemo(() => {
    const visible = filterSidebarMenuItems(MenuItems, permissions, isAdmin);
    const subDepartment = visible.find(
      (item) => item.subDepartment && item.children?.some((tab) => isNavItemActive(tab, pathname)),
    );
    const tabs = subDepartment?.children ?? [];
    if (tabs.length < 2) return null;
    // Panel tabs (Group Report) open on the Bookkeeper page, so Bookkeeper stays selected.
    const active = tabs.find((tab) => isNavItemActive(tab, pathname));
    return { title: subDepartment?.title ?? "", tabs, activeId: active?.id ?? false };
  }, [pathname, permissions, isAdmin]);
}

/**
 * Styles for the box holding the tabs and the page. Most pages start with their card: it joins the
 * tabs into one card (tabs on top, a line under them). Other pages keep the tabs as a card of their own.
 */
export function useDepartmentPageSx(state: DepartmentTabsState) {
  const { isCardShadow } = useContext(CustomizerContext);
  if (!state) return {};
  const pageCard = "& > .department-tabs + div > .MuiCard-root:first-of-type";
  return {
    "--department-tabs-height": `${DEPARTMENT_TABS_HEIGHT}px`,
    [`&:has(${pageCard.slice(2)})`]: {
      "& > .department-tabs": {
        mb: 0,
        // Space between the line under the tabs and the page's search / filters.
        pb: `${TABS_GAP}px`,
        borderBottomLeftRadius: 0,
        borderBottomRightRadius: 0,
        // No shadow under the tabs, so the two parts read as one card.
        clipPath: "inset(-40px -40px 0 -40px)",
      },
      "& > .department-tabs .MuiTabs-root": { borderBottom: 1, borderColor: "divider" },
      [pageCard]: {
        borderTopLeftRadius: 0,
        borderTopRightRadius: 0,
        ...(!isCardShadow && { borderTop: 0 }),
      },
    },
  };
}

const DepartmentTabs = ({ state }: { state: DepartmentTabsState }) => {
  const { t } = useTranslation();
  if (!state) return null;

  return (
    <BlankCard className="department-tabs" sx={{ mb: 2, zIndex: 1 }}>
      <Tabs
        value={state.activeId}
        variant="scrollable"
        scrollButtons="auto"
        allowScrollButtonsMobile
        aria-label={`${t(state.title)} pages`}
        sx={{
          px: 2,
          minHeight: 64,
          "& .MuiTab-root": { textTransform: "none", fontWeight: 500, minHeight: 64 },
          "& .Mui-selected": { fontWeight: 700 },
        }}
      >
        {state.tabs.map((tab) => {
          const Icon = tab.icon;
          return (
            <Tab
              key={tab.id}
              value={tab.id}
              component={Link}
              href={tab.href ?? ""}
              icon={Icon ? <Icon size={20} /> : undefined}
              iconPosition="top"
              label={t(tab.title ?? "")}
              disableRipple
            />
          );
        })}
      </Tabs>
    </BlankCard>
  );
};

export default DepartmentTabs;
