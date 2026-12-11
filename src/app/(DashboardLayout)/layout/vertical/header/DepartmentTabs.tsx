import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Tab, Tabs } from "@mui/material";
import { useSession } from "next-auth/react";
import { User } from "next-auth";
import { useTranslation } from "react-i18next";
import MenuItems from "../sidebar/MenuItems";
import { isNavItemActive } from "../sidebar/navActive";
import { usePermissions } from "@/hooks/usePermissions";
import { filterSidebarMenuItems } from "@/lib/permissions";
import { NavGroup } from "@/app/(DashboardLayout)/types/layout/sidebar";

// The pages of the open sub-department (sidebar "Commercial 1", "Bookkeeper 1", ...) as tabs, in the
// style of the Permission Access tabs. Shown in the header so no page moves down or gets a second
// scrollbar (most pages fill the screen height). Hidden when the sub-department has one page.
const DepartmentTabs = () => {
  const pathname = usePathname() ?? "/";
  const { t } = useTranslation();
  const { permissions } = usePermissions();
  const session = useSession();
  const user = session.data?.user as User & { user_role_id?: number };
  const isAdmin = user?.user_role_id === 1;

  const visible = filterSidebarMenuItems(MenuItems, permissions, isAdmin);
  const subDepartment = visible.find(
    (item) => item.subDepartment && item.children?.some((tab) => isNavItemActive(tab, pathname)),
  );
  const tabs: NavGroup[] = subDepartment?.children ?? [];
  if (tabs.length < 2) return null;

  // Panel tabs (Activity, Group Report) open on the Bookkeeper page, so Bookkeeper stays selected.
  const active = tabs.find((tab) => isNavItemActive(tab, pathname));

  return (
    <Tabs
      value={active?.id ?? false}
      variant="scrollable"
      scrollButtons="auto"
      allowScrollButtonsMobile
      aria-label={`${t(subDepartment?.title ?? "")} pages`}
      sx={{
        minHeight: 64,
        minWidth: 0,
        "& .MuiTab-root": {
          textTransform: "none",
          fontWeight: 500,
          minHeight: 64,
          minWidth: 0,
          px: 1.5,
          py: 1,
          whiteSpace: "nowrap",
        },
        "& .Mui-selected": { fontWeight: 700 },
      }}
    >
      {tabs.map((tab) => {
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
  );
};

export default DepartmentTabs;
