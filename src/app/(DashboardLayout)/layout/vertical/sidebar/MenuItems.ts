import uniqueId from "lodash/uniqueId";

import {
  IconActivity,
  IconArrowsShuffle,
  IconBox,
  IconBriefcase,
  IconCar,
  IconCash,
  IconCategory,
  IconCertificate,
  IconChartPie,
  IconClipboardCheck,
  IconDatabase,
  IconDoorExit,
  IconFileCheck,
  IconFileInvoice,
  IconFileText,
  IconForms,
  IconHome,
  IconHome2,
  IconKeyframes,
  IconMapPin,
  IconNotes,
  IconReceipt,
  IconReport,
  IconReportAnalytics,
  IconReportMedical,
  IconServer,
  IconSettings,
  IconShieldLock,
  IconShoppingBag,
  IconShoppingCart,
  IconTicket,
  IconTools,
  IconUserPin,
  IconUserPlus,
  IconUsers,
  IconUsersGroup,
} from "@tabler/icons-react";
import { NavGroup } from "@/app/(DashboardLayout)/types/layout/sidebar";

// The sidebar follows the Permission Access layout (belcka_Backend permission-sets.layout.ts):
// department heading → sub-department ("Commercial 1", "Bookkeeper 1", ...). A sub-department opens
// its first page; its pages show as tabs at the top (DepartmentTabs in the header).
// Tab order follows the client's sidebar sheet. Pages are shown by permission (`slug`, or `title`
// as the permission name) — see lib/permissions.ts. A sub-department is shown when any of its pages is.

const subDepartment = (title: string, icon: NavGroup["icon"], tabs: NavGroup[]): NavGroup => ({
  id: uniqueId(),
  title,
  icon,
  subDepartment: true,
  // Static fallback (header search); the sidebar links to the first page the user can open.
  href: tabs.find((tab) => !tab.href?.includes("?"))?.href,
  children: tabs.map((tab) => ({ id: uniqueId(), ...tab })),
});

const MenuItems: NavGroup[] = [
  // ---------------------------------------------------------------- Commercial Management
  { navlabel: true, subheader: "Commercial Management" },
  subDepartment("Commercial 1", IconChartPie, [
    { title: "Commercial", slug: "project", icon: IconChartPie, href: "/apps/project/list" },
    {
      title: "Survey",
      slug: "surveys",
      icon: IconClipboardCheck,
      href: "/apps/surveys/list",
      matchRoutes: ["/apps/surveys", "/surveys"],
    },
    { title: "Addresses", slug: "addresses", icon: IconHome2, href: "/apps/addresses/list" },
    { title: "Cases", slug: "cases", icon: IconBriefcase, href: "/apps/cases/list" },
    { title: "Check ins", slug: "check-ins", icon: IconUserPin, href: "/apps/checkins/list" },
    {
      title: "PayPilot",
      // QS and Finance both get PayPilot (paypilot_view); the other PayPilot permissions control what they can do in it.
      slug: "paypilot_view",
      icon: IconFileInvoice,
      href: "/apps/paypilot",
      matchRoutes: ["/apps/paypilot"],
    },
  ]),

  // ---------------------------------------------------------------- Project Delivery
  // No pages yet (sheet: "Empty"). The heading stays hidden until a sub-department is added here.
  { navlabel: true, subheader: "Project Delivery" },

  // ---------------------------------------------------------------- Finance
  { navlabel: true, subheader: "Finance" },
  subDepartment("Bookkeeper 1", IconTicket, [
    { title: "Bookkeeper", slug: "bookkeeper", icon: IconTicket, href: "/apps/time-clock/list" },
    {
      title: "Activity",
      // Opens the Activity panel on the Bookkeeper page (same access as Bookkeeper).
      slug: "bookkeeper",
      icon: IconActivity,
      href: "/apps/time-clock/list?panel=activity",
    },
    { title: "Pricework", slug: "priceworks", icon: IconTools, href: "/apps/priceworks/list" },
    { title: "Expense", slug: "expenses", icon: IconReceipt, href: "/apps/expenses/list" },
    {
      title: "Group Report",
      // Opens the Group Report panel on the Bookkeeper page; access rule lives in canAccessMenuItem.
      slug: "group-report",
      icon: IconReportAnalytics,
      href: "/apps/time-clock/list?panel=group-report",
    },
    {
      title: "Users",
      slug: "users",
      icon: IconUsers,
      href: "/apps/users/list",
      // User details and archive (/apps/users/...) stay under Users.
      matchRoutes: ["/apps/users"],
    },
    { title: "Payments", slug: "payments", icon: IconCash, href: "/apps/payments/index" },
    { title: "Map", slug: "map", icon: IconMapPin, href: "/apps/map" },
  ]),

  // ---------------------------------------------------------------- People & HR
  { navlabel: true, subheader: "People & HR" },
  subDepartment("HR 1", IconUsersGroup, [
    {
      title: "Leaves",
      // The Leaves permission is App-only (is_web = 0); on the web the Leaves page is opened with
      // Bookkeeper access (its PermissionGuard), so the tab follows that.
      slug: "bookkeeper",
      icon: IconDoorExit,
      href: "/apps/leaves/list",
    },
    { title: "Documents", slug: "documents", icon: IconCertificate, href: "/apps/certificates" },
    // Shown to admins and to users given the Contracts / Contract Approvals permission.
    { title: "Contracts", slug: "contracts", icon: IconFileText, href: "/apps/contracts" },
    {
      title: "Contract Approvals",
      slug: "contract_approvals",
      icon: IconFileCheck,
      href: "/apps/contract-approvals",
    },
  ]),

  // ---------------------------------------------------------------- H&S & Compliance
  { navlabel: true, subheader: "H&S & Compliance" },
  subDepartment("Health & Safety", IconReportMedical, [
    {
      title: "Health & Safety",
      slug: "health_safety",
      icon: IconReportMedical,
      href: "/apps/health-safety/index",
    },
  ]),

  // ---------------------------------------------------------------- Procurement
  { navlabel: true, subheader: "Procurement" },
  subDepartment("Home 1", IconHome, [
    // Buyer dashboard (was "Dashboard (Buyer)" > Home).
    { title: "Home", slug: "purchasing", icon: IconHome, href: "/dashboard/buyer" },
    {
      title: "Purchasing",
      slug: "purchasing",
      icon: IconShoppingCart,
      href: "/apps/purchase-orders/list",
      // Receiving an order is opened from the purchase orders list.
      matchRoutes: ["/apps/receive-orders"],
    },
    { title: "Products", slug: "products", icon: IconDatabase, href: "/apps/products/list" },
    { title: "Stock", slug: "stock", icon: IconServer, href: "/apps/stocks/list" },
    { title: "Tools", slug: "tools", icon: IconTools, href: "/apps/tools/list" },
    { title: "Stores", slug: "stores", icon: IconCategory, href: "/apps/stores/list" },
    { title: "Categories", slug: "categories", icon: IconKeyframes, href: "/apps/categories/list" },
    { title: "Suppliers", slug: "suppliers", icon: IconBox, href: "/apps/suppliers/list" },
    { title: "Collect", slug: "collect", icon: IconShoppingBag, href: "/apps/collect/list" },
  ]),
  subDepartment("Vehicles 2", IconCar, [
    {
      title: "Vehicles",
      slug: "vehicles",
      icon: IconCar,
      href: "/apps/vehicles/list",
      matchRoutes: ["/apps/vehicles"],
    },
  ]),

  // ---------------------------------------------------------------- System Administration
  // Its sub-departments (Admin General 1, Bookkeeper General 1, ...) are inside the Admin Panel.
  { navlabel: true, subheader: "System Administration" },
  {
    id: uniqueId(),
    title: "Permission Access",
    // Company admins only: no permission has this slug, so the sidebar shows it to admins alone.
    slug: "permission_access",
    icon: IconShieldLock,
    href: "/apps/permission-access",
  },

  // ---------------------------------------------------------------- Other
  // Pages the client's sheet has not placed in a department. Kept so nobody loses a page they
  // use today (most are switched off for the web by the permission sets).
  // Knowledge Base moved into Admin Panel > Commercial General 1 (sheet "System Administration").
  { navlabel: true, subheader: "Other" },
  { id: uniqueId(), title: "Time Tracking", slug: "time_tracking", icon: IconReport, href: "/apps/time-tracking/list" },
  { id: uniqueId(), title: "Teams", slug: "teams", icon: IconUserPlus, href: "/apps/teams/list" },
  { id: uniqueId(), title: "Forms", slug: "forms", icon: IconForms, href: "/apps/forms" },
  { id: uniqueId(), title: "Requests", slug: "requests", icon: IconNotes, href: "/apps/requests" },
  { id: uniqueId(), title: "Conflicts", slug: "conflicts", icon: IconArrowsShuffle, href: "/apps/conflicts/index" },

  // Settings stays last: SidebarItems pins the "settings" slug to the bottom of the sidebar.
  {
    id: uniqueId(),
    title: "Admin Panel",
    slug: "settings",
    icon: IconSettings,
    href: "/admin-settings",
  },
];

export default MenuItems;
