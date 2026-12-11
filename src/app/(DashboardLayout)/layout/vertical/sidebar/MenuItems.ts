import uniqueId from "lodash/uniqueId";

import {
  IconBox,
  IconBriefcase,
  IconCar,
  IconCash,
  IconCategory,
  IconCertificate,
  IconChartPie,
  IconClipboardCheck,
  IconDatabase,
  IconFileCheck,
  IconFileInvoice,
  IconFileText,
  IconHome,
  IconHome2,
  IconKeyframes,
  IconMapPin,
  IconReceipt,
  IconReport,
  IconReportAnalytics,
  IconReportMedical,
  IconServer,
  IconShieldLock,
  IconShoppingBag,
  IconShoppingCart,
  IconTicket,
  IconTools,
  IconUserPin,
  IconUsers,
  IconUsersGroup,
  IconUserPlus,
} from "@tabler/icons-react";
import { NavGroup } from "@/app/(DashboardLayout)/types/layout/sidebar";
import { ADMIN_SECTIONS, adminSectionAccess, adminSectionHref } from "@/app/components/apps/admin-settings/sections-meta";

// The sidebar follows the Permission Access page (web permissions), in the same order:
// department heading → sub-department ("Commercial 1", "Bookkeeper 1", ...) → its pages.
// A sub-department opens its first page; its pages show as tabs on top of the page card (layout/shared/DepartmentTabs).
// Only pages are tabs: permissions that switch actions inside a page (PayPilot's Create / Send /
// Approve Invoices, Customers, Record Payments, Answer Payment Queries) are not.
// Pages are shown by permission (`slug`, or `title` as the permission name) — see lib/permissions.ts.

// webGroup: its switch on Permission Access (permission-sets.layout.ts). Off (or its department
// off) hides it with all its pages for users on a permission set.
const subDepartment = (title: string, webGroup: string, icon: NavGroup["icon"], tabs: NavGroup[]): NavGroup => ({
  id: uniqueId(),
  title,
  icon,
  subDepartment: true,
  webGroup,
  // Static fallback (header search); the sidebar links to the first page the user can open.
  href: tabs.find((tab) => !tab.href?.includes("?"))?.href,
  children: tabs.map((tab) => ({ id: uniqueId(), ...tab })),
});

const MenuItems: NavGroup[] = [
  // ---------------------------------------------------------------- Commercial Management
  { navlabel: true, subheader: "Commercial Management" },
  subDepartment("Commercial 1", "commercial_1", IconChartPie, [
    { title: "Commercial", slug: "project", icon: IconChartPie, href: "/apps/project/list" },
    { title: "Addresses", slug: "addresses", icon: IconHome2, href: "/apps/addresses/list" },
    { title: "Cases", slug: "cases", icon: IconBriefcase, href: "/apps/cases/list" },
    { title: "Check ins", slug: "check-ins", icon: IconUserPin, href: "/apps/checkins/list" },
    {
      title: "Surveys",
      slug: "surveys",
      icon: IconClipboardCheck,
      href: "/apps/surveys/list",
      matchRoutes: ["/apps/surveys", "/surveys"],
    },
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
  subDepartment("Bookkeeper 1", "bookkeeper_1", IconTicket, [
    { title: "Bookkeeper", slug: "bookkeeper", icon: IconTicket, href: "/apps/time-clock/list" },
    {
      title: "Users",
      slug: "users",
      icon: IconUsers,
      href: "/apps/users/list",
      // User details and archive (/apps/users/...) stay under Users.
      matchRoutes: ["/apps/users"],
    },
    { title: "Map", slug: "map", icon: IconMapPin, href: "/apps/map" },
    { title: "Payments", slug: "payments", icon: IconCash, href: "/apps/payments/index" },
    { title: "Pricework", slug: "priceworks", icon: IconTools, href: "/apps/priceworks/list" },
    { title: "Expense", slug: "expenses", icon: IconReceipt, href: "/apps/expenses/list" },
    {
      title: "Group Report",
      // Opens the Group Report panel on the Bookkeeper page; access rule lives in canAccessMenuItem.
      slug: "group-report",
      icon: IconReportAnalytics,
      href: "/apps/time-clock/list?panel=group-report",
    },
  ]),

  // ---------------------------------------------------------------- People & HR
  { navlabel: true, subheader: "People & HR" },
  subDepartment("HR 1", "hr_1", IconUsersGroup, [
    // Shown to admins and to users given the Contract Approvals / Contracts permission.
    {
      title: "Contract Approvals",
      slug: "contract_approvals",
      icon: IconFileCheck,
      href: "/apps/contract-approvals",
    },
    { title: "Contracts", slug: "contracts", icon: IconFileText, href: "/apps/contracts" },
    { title: "Documents", slug: "documents", icon: IconCertificate, href: "/apps/certificates" },
    {
      title: "Teams",
      slug: "teams",
      icon: IconUserPlus,
      href: "/apps/teams/list",
      // Team details, archive, create and edit (/apps/teams/...) stay under Teams.
      matchRoutes: ["/apps/teams"],
    },
  ]),

  // ---------------------------------------------------------------- H&S & Compliance
  { navlabel: true, subheader: "H&S & Compliance" },
  subDepartment("Health & Safety", "health_safety_1", IconReportMedical, [
    {
      title: "Health & Safety",
      slug: "health_safety",
      icon: IconReportMedical,
      href: "/apps/health-safety/index",
    },
  ]),

  // ---------------------------------------------------------------- Procurement
  { navlabel: true, subheader: "Procurement" },
  subDepartment("Home 1", "home_1", IconHome, [
    // The buyer dashboard (was "Dashboard (Buyer)" > Home) is not a permission of its own: it opens
    // with Purchasing. Kept first so the page stays reachable.
    { title: "Home", slug: "purchasing", icon: IconHome, href: "/dashboard/buyer" },
    { title: "Tools", slug: "tools", icon: IconTools, href: "/apps/tools/list" },
    { title: "Collect", slug: "collect", icon: IconShoppingBag, href: "/apps/collect/list" },
    { title: "Products", slug: "products", icon: IconDatabase, href: "/apps/products/list" },
    {
      title: "Purchasing",
      slug: "purchasing",
      icon: IconShoppingCart,
      href: "/apps/purchase-orders/list",
      // Receiving an order is opened from the purchase orders list.
      matchRoutes: ["/apps/receive-orders"],
    },
    { title: "Stock", slug: "stock", icon: IconServer, href: "/apps/stocks/list" },
    { title: "Stores", slug: "stores", icon: IconCategory, href: "/apps/stores/list" },
    { title: "Suppliers", slug: "suppliers", icon: IconBox, href: "/apps/suppliers/list" },
    { title: "Categories", slug: "categories", icon: IconKeyframes, href: "/apps/categories/list" },
  ]),
  subDepartment("Vehicles 2", "vehicles_2", IconCar, [
    {
      title: "Vehicles",
      slug: "vehicles",
      icon: IconCar,
      href: "/apps/vehicles/list",
      matchRoutes: ["/apps/vehicles"],
    },
  ]),

  // ---------------------------------------------------------------- System Administration
  // Permission Access, then the sections that were inside the Admin Panel (same names and order as on
  // Permission Access). Each opens /admin-settings/<section> with its settings as tabs.
  { navlabel: true, subheader: "System Administration" },
  {
    id: uniqueId(),
    title: "Permission Access",
    // Company admins only: no permission has this slug, so the sidebar shows it to admins alone.
    slug: "permission_access",
    icon: IconShieldLock,
    href: "/apps/permission-access",
  },
  // Each follows its own switch on Permission Access (no permission of its own); see adminSectionAccess.
  ...ADMIN_SECTIONS.map((section) => ({
    id: uniqueId(),
    ...adminSectionAccess(section),
    icon: section.icon,
    href: adminSectionHref(section),
  })),

  // ---------------------------------------------------------------- Top Bar
  // As on Permission Access ("Top Bar": Time Tracking). Forms, Requests, Conflicts and
  // Knowledge Base are not web permissions there (switched off for the web), so they are not listed.
  { navlabel: true, subheader: "Top Bar" },
  { id: uniqueId(), title: "Time Tracking", slug: "time_tracking", icon: IconReport, href: "/apps/time-tracking/list" },
];

export default MenuItems;
