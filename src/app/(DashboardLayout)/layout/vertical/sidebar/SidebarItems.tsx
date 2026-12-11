import MenuItems from "./MenuItems";
import { usePathname } from "next/navigation";
import { Box, Collapse, List, useMediaQuery } from "@mui/material";
import NavItem from "./NavItem";
import NavCollapse from "./NavCollapse";
import NavGroup from "./NavGroup/NavGroup";
import { useCallback, useContext, useEffect, useMemo, useState } from "react";
import { CustomizerContext } from "@/app/context/customizerContext";
import React from "react";
import { useSession } from "next-auth/react";
import { User } from "next-auth";
import { usePermissions } from "@/hooks/usePermissions";
import { filterSidebarMenuItems } from "@/lib/permissions";
import { isNavItemActive, subDepartmentLink } from "./navActive";

// Departments the user folded away, kept between visits on this browser.
const FOLDED_DEPARTMENTS_KEY = "sidebar_folded_departments";

type Department = { heading: any | null; items: any[] };

// Splits the flat menu into departments: each heading with the pages under it.
const groupByDepartment = (items: any[]): Department[] =>
  items.reduce<Department[]>((departments, item) => {
    if (item.subheader) {
      departments.push({ heading: item, items: [] });
    } else if (departments.length) {
      departments[departments.length - 1].items.push(item);
    } else {
      departments.push({ heading: null, items: [item] });
    }
    return departments;
  }, []);

const containsActivePage = (items: any[], path: string): boolean =>
  items.some(
    (item) =>
      isNavItemActive(item, path) ||
      (item.children && containsActivePage(item.children, path)),
  );

const SidebarItems = () => {
  const pathname = usePathname() ?? "/";
  const pathDirect = pathname;
  const pathWithoutLastPart = pathname.slice(0, pathname.lastIndexOf("/"));

  const { isSidebarHover, isCollapse, isMobileSidebar, setIsMobileSidebar } =
    useContext(CustomizerContext);
  const { permissions } = usePermissions();

  const session = useSession();
  const user = session.data?.user as User & { company_id?: string | null } & {
    company_name?: string | null;
  } & {
    company_image?: number | null;
  } & { id: number } & { user_role_id: number };

  const isAdmin = user?.user_role_id === 1;
  const filteredMenuItems = filterSidebarMenuItems(
    MenuItems,
    permissions,
    isAdmin,
  );

  const lgUp = useMediaQuery((theme) => theme.breakpoints.up("lg"));
  const hideMenu = lgUp ? isCollapse == "mini-sidebar" && !isSidebarHover : "";

  // The settings item ("Admin Panel") is always shown last, pinned below every section.
  const isSettingsItem = (item: any) =>
    item.slug === "settings" || item.title === "Settings";

  const mainMenuItems = filteredMenuItems.filter(
    (item: any) => !isSettingsItem(item),
  );

  const bottomMenuItems = filteredMenuItems.filter(isSettingsItem);

  const departments = useMemo(
    () => groupByDepartment(mainMenuItems),
    // filterSidebarMenuItems returns new arrays each render; the visible pages are what matter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mainMenuItems.map((item: any) => item.id ?? item.subheader).join("|")],
  );

  const [folded, setFolded] = useState<string[]>([]);

  const activeDepartment = (path: string): string | undefined =>
    departments.find((d) => d.heading && containsActivePage(d.items, path))
      ?.heading?.subheader;

  // Read after mount: localStorage is not available while the page renders on the server.
  // The department of the page being opened is never restored folded.
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(FOLDED_DEPARTMENTS_KEY) || "[]");
      const current = activeDepartment(pathname);
      if (Array.isArray(saved)) {
        setFolded(saved.filter((name) => typeof name === "string" && name !== current));
      }
    } catch {
      localStorage.removeItem(FOLDED_DEPARTMENTS_KEY);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const saveFolded = useCallback((next: string[]) => {
    setFolded(next);
    try {
      localStorage.setItem(FOLDED_DEPARTMENTS_KEY, JSON.stringify(next));
    } catch {
      // Storage full or blocked: folding still works for this visit.
    }
  }, []);

  const toggleDepartment = (name: string) =>
    saveFolded(folded.includes(name) ? folded.filter((n) => n !== name) : [...folded, name]);

  // Opening a page unfolds its department, so the highlighted page is always in view.
  useEffect(() => {
    const name = activeDepartment(pathname);
    if (name && folded.includes(name)) {
      saveFolded(folded.filter((n) => n !== name));
    }
    // Only when the page (or the visible menu) changes, not each time a department is folded.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, departments]);

  const renderItem = (item: any) =>
    item.subDepartment ? (
      // One link per sub-department; its pages are the tabs at the top of the page.
      <NavItem
        item={subDepartmentLink(item)}
        key={item.id}
        pathDirect={pathDirect}
        hideMenu={hideMenu}
        onClick={() => setIsMobileSidebar(!isMobileSidebar)}
      />
    ) : item.children ? (
      <NavCollapse
        menu={item}
        pathDirect={pathDirect}
        hideMenu={hideMenu}
        pathWithoutLastPart={pathWithoutLastPart}
        level={1}
        key={item.id}
        onClick={() => setIsMobileSidebar(!isMobileSidebar)}
      />
    ) : (
      <NavItem
        item={item}
        key={item.id}
        pathDirect={pathDirect}
        hideMenu={hideMenu}
        onClick={() => setIsMobileSidebar(!isMobileSidebar)}
      />
    );

  return (
    <Box
      sx={{
        px: 3,
        display: "flex",
        flexDirection: "column",
        height: "calc(100dvh - 77px)",
      }}
    >
      {/* TOP MENU — scrolls on its own, so the logo and the pinned Admin Panel stay in place. */}
      <Box
        component="nav"
        aria-label="Departments"
        sx={{
          flexGrow: 1,
          minHeight: 0,
          overflowY: "auto",
          overflowX: "hidden",
          mx: -1,
          px: 1,
          scrollbarWidth: "thin",
        }}
      >
        <List sx={{ pt: 0 }} className="sidebarNav">
          {departments.map((department, index) => {
            if (!department.heading) {
              return department.items.map(renderItem);
            }

            const name: string = department.heading.subheader;
            // In the icon-only (mini) sidebar every page stays visible.
            const open = Boolean(hideMenu) || !folded.includes(name);
            const listId = `sidebar-department-${index}`;

            return (
              <React.Fragment key={name}>
                <NavGroup
                  item={department.heading}
                  hideMenu={hideMenu}
                  open={open}
                  onToggle={() => toggleDepartment(name)}
                  controlsId={listId}
                />
                <Collapse in={open} timeout="auto" id={listId}>
                  {department.items.map(renderItem)}
                </Collapse>
              </React.Fragment>
            );
          })}
        </List>
      </Box>

      <Box>
        <List className="sidebarNav">
          {bottomMenuItems.map((item: any) => (
            <NavItem
              item={item}
              key={item.id}
              pathDirect={pathDirect}
              hideMenu={hideMenu}
              onClick={() => setIsMobileSidebar(!isMobileSidebar)}
            />
          ))}
        </List>
      </Box>
    </Box>
  );
};

export default SidebarItems;
