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
  IconFiles,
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
} from "@tabler/icons-react";
import { NavGroup } from "@/app/(DashboardLayout)/types/layout/sidebar";

// Sidebar is grouped by department, in the client's order (sheet "Sidebar" + Belcka CRM demo).
// Each department is a `navlabel` heading followed by its pages. SidebarItems makes the headings
// collapsible and hides a heading when the user can see none of its pages.
// Pages are shown by permission (`slug`, or `title` as the permission name) — see lib/permissions.ts.
const MenuItems: NavGroup[] = [
  // ---------------------------------------------------------------- Commercial Management
  {
    navlabel: true,
    subheader: "Commercial Management",
  },
  {
    id: uniqueId(),
    title: "Commercial",
    slug: "project",
    icon: IconChartPie,
    href: "/apps/project/list",
  },
  {
    id: uniqueId(),
    title: "Survey",
    slug: "surveys",
    icon: IconClipboardCheck,
    href: "/apps/surveys/list",
    matchRoutes: ["/apps/surveys", "/surveys"],
  },
  {
    id: uniqueId(),
    title: "Addresses",
    slug: "addresses",
    icon: IconHome2,
    href: "/apps/addresses/list",
  },
  {
    id: uniqueId(),
    title: "Cases",
    slug: "cases",
    icon: IconBriefcase,
    href: "/apps/cases/list",
  },
  {
    id: uniqueId(),
    title: "Check ins",
    slug: "check-ins",
    icon: IconUserPin,
    href: "/apps/checkins/list",
  },
  {
    id: uniqueId(),
    title: "PayPilot",
    // QS and Finance both get PayPilot (paypilot_view); the other PayPilot permissions control what they can do in it.
    slug: "paypilot_view",
    icon: IconFileInvoice,
    href: "/apps/paypilot",
    matchRoutes: ["/apps/paypilot"],
  },

  // ---------------------------------------------------------------- Project Delivery
  // No pages yet (sheet: "Empty"). The heading stays hidden until a page is added here.
  {
    navlabel: true,
    subheader: "Project Delivery",
  },

  // ---------------------------------------------------------------- Finance
  {
    navlabel: true,
    subheader: "Finance",
  },
  {
    id: uniqueId(),
    title: "Bookkeeper",
    slug: "bookkeeper",
    icon: IconTicket,
    href: "/apps/time-clock/list",
  },
  {
    id: uniqueId(),
    title: "Activity",
    // Opens the Activity panel on the Bookkeeper page (same access as Bookkeeper).
    slug: "bookkeeper",
    icon: IconActivity,
    href: "/apps/time-clock/list?panel=activity",
  },
  {
    id: uniqueId(),
    title: "Pricework",
    slug: "priceworks",
    icon: IconTools,
    href: "/apps/priceworks/list",
  },
  {
    id: uniqueId(),
    title: "Expense",
    slug: "expenses",
    icon: IconReceipt,
    href: "/apps/expenses/list",
  },
  {
    id: uniqueId(),
    title: "Group Report",
    // Opens the Group Report panel on the Bookkeeper page; access rule lives in canAccessMenuItem.
    slug: "group-report",
    icon: IconReportAnalytics,
    href: "/apps/time-clock/list?panel=group-report",
  },
  {
    id: uniqueId(),
    title: "Users",
    slug: "users",
    icon: IconUsers,
    href: "/apps/users/list",
  },
  {
    id: uniqueId(),
    title: "Payments",
    slug: "payments",
    icon: IconCash,
    href: "/apps/payments/index",
  },
  {
    id: uniqueId(),
    title: "Map",
    slug: "map",
    icon: IconMapPin,
    href: "/apps/map",
  },

  // ---------------------------------------------------------------- People & HR
  {
    navlabel: true,
    subheader: "People & HR",
  },
  {
    id: uniqueId(),
    title: "Leaves",
    // The Leaves permission is App-only (is_web = 0); on the web the Leaves page is opened with
    // Bookkeeper access (its PermissionGuard), so the menu follows that.
    slug: "bookkeeper",
    icon: IconDoorExit,
    href: "/apps/leaves/list",
  },
  {
    id: uniqueId(),
    title: "Documents",
    slug: "documents",
    icon: IconCertificate,
    href: "/apps/certificates",
  },
  {
    id: uniqueId(),
    title: "Contracts",
    // Shown to admins and to users given the Contracts permission.
    slug: "contracts",
    icon: IconFileText,
    href: "/apps/contracts",
  },
  {
    id: uniqueId(),
    title: "Contract Approvals",
    // Shown to admins and to users given the Contract Approvals permission.
    slug: "contract_approvals",
    icon: IconFileCheck,
    href: "/apps/contract-approvals",
  },

  // ---------------------------------------------------------------- H&S & Compliance
  {
    navlabel: true,
    subheader: "H&S & Compliance",
  },
  {
    id: uniqueId(),
    title: "Health & Safety",
    slug: "health_safety",
    icon: IconReportMedical,
    href: "/apps/health-safety/index",
  },

  // ---------------------------------------------------------------- Procurement
  {
    navlabel: true,
    subheader: "Procurement",
  },
  {
    id: uniqueId(),
    title: "Home",
    // Buyer dashboard (was "Dashboard (Buyer)" > Home).
    slug: "purchasing",
    icon: IconHome,
    href: "/dashboard/buyer",
  },
  {
    id: uniqueId(),
    title: "Purchasing",
    slug: "purchasing",
    icon: IconShoppingCart,
    href: "/apps/purchase-orders/list",
  },
  {
    id: uniqueId(),
    title: "Products",
    slug: "products",
    icon: IconDatabase,
    href: "/apps/products/list",
  },
  {
    id: uniqueId(),
    title: "Stock",
    slug: "stock",
    icon: IconServer,
    href: "/apps/stocks/list",
  },
  {
    id: uniqueId(),
    title: "Tools",
    slug: "tools",
    icon: IconTools,
    href: "/apps/tools/list",
  },
  {
    id: uniqueId(),
    title: "Stores",
    slug: "stores",
    icon: IconCategory,
    href: "/apps/stores/list",
  },
  {
    id: uniqueId(),
    title: "Categories",
    slug: "categories",
    icon: IconKeyframes,
    href: "/apps/categories/list",
  },
  {
    id: uniqueId(),
    title: "Suppliers",
    slug: "suppliers",
    icon: IconBox,
    href: "/apps/suppliers/list",
  },
  {
    id: uniqueId(),
    title: "Collect",
    slug: "collect",
    icon: IconShoppingBag,
    href: "/apps/collect/list",
  },
  {
    id: uniqueId(),
    title: "Vehicles",
    slug: "vehicles",
    icon: IconCar,
    href: "/apps/vehicles/list",
    matchRoutes: ["/apps/vehicles"],
  },

  // ---------------------------------------------------------------- System Administration
  {
    navlabel: true,
    subheader: "System Administration",
  },
  {
    id: uniqueId(),
    title: "Permission Access",
    // Company admins only: no permission has this slug, so the sidebar shows it to admins alone.
    slug: "permission_access",
    icon: IconShieldLock,
    href: "/apps/permission-access",
  },

  // ---------------------------------------------------------------- Other
  // Pages the client's sheet has not placed in a department yet. Kept so nobody loses a page
  // they use today; move each into its department once the sheet places it.
  {
    navlabel: true,
    subheader: "Other",
  },
  {
    id: uniqueId(),
    title: "Time Tracking",
    slug: "time_tracking",
    icon: IconReport,
    href: "/apps/time-tracking/list",
  },
  {
    id: uniqueId(),
    title: "Teams",
    slug: "teams",
    icon: IconUserPlus,
    href: "/apps/teams/list",
  },
  {
    id: uniqueId(),
    title: "Knowledge Base",
    slug: "tasks",
    icon: IconFiles,
    href: "/apps/tasks/list",
  },
  {
    id: uniqueId(),
    title: "Forms",
    slug: "forms",
    icon: IconForms,
    href: "/apps/forms",
  },
  {
    id: uniqueId(),
    title: "Requests",
    slug: "requests",
    icon: IconNotes,
    href: "/apps/requests",
  },
  {
    id: uniqueId(),
    title: "Conflicts",
    slug: "conflicts",
    icon: IconArrowsShuffle,
    href: "/apps/conflicts/index",
  },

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
