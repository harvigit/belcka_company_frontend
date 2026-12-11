import uniqueId from "lodash/uniqueId";

import {
  IconBasket,
  IconCategory,
  IconClock,
  IconDatabase,
  IconFiles,
  IconInfoCircle,
  IconKeyframes,
  IconReportMedical,
  IconForms,
  IconServer,
  IconShieldCheck,
  IconShoppingBag,
  IconSql,
  IconTools,
  IconUser,
  IconUserPlus,
  IconUsers,
  IconArrowsShuffle,
  IconReport,
  IconDoorExit,
  IconHome2,
  IconMapPin,
  IconUserPin,
  IconReceipt,
  IconChartPie,
  IconCertificate,
  IconClipboardCheck,
  IconNotes,
  IconShieldLock,
} from "@tabler/icons-react";
import { NavGroup } from "@/app/(DashboardLayout)/types/layout/sidebar";
import { IconTicket } from "@tabler/icons-react";
import { IconSettings, IconFileText, IconFileCheck } from "@tabler/icons-react";
import { IconBox, IconCar, IconTruck } from "@tabler/icons-react";
import { IconFileInvoice } from "@tabler/icons-react";
import { IconPoint } from "@tabler/icons-react";

const MenuItems: NavGroup[] = [
  {
    navlabel: true,
    subheader: "Management",
  },
  // {
  //   id: uniqueId(),
  //   title: "Dashboard",
  //   slug: "Dashboard",
  //   icon: IconChartPie,
  //   href: "/",
  // },
  {
    id: uniqueId(),
    title: "Users",
    slug: "users",
    icon: IconUsers,
    href: "/apps/users/list",
  },
  {
    id: uniqueId(),
    title: "Permission Access",
    // Company admins only: no permission has this slug, so the sidebar shows it to admins alone.
    slug: "permission_access",
    icon: IconShieldLock,
    href: "/apps/permission-access",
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
    title: "Bookkeeper",
    slug: "bookkeeper",
    icon: IconTicket,
    href: "/apps/time-clock/list",
  },
  {
    id: uniqueId(),
    title: "Leaves",
    slug: "leaves",
    icon: IconDoorExit,
    href: "/apps/leaves/list",
  },
  {
    id: uniqueId(),
    title: "Time Tracking",
    slug: "time_tracking",
    icon: IconReport,
    href: "/apps/time-tracking/list",
  },
  // {
  //   id: uniqueId(),
  //   title: "Projects",
  //   slug: "projects",
  //   icon: IconFiles,
  //   href: "/apps/projects/list",
  // },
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
    title: "Map",
    slug: "map",
    icon: IconMapPin,
    href: "/apps/map",
  },
  // {
  //   id: uniqueId(),
  //   title: "Addresses",
  //   slug: "addresses",
  //   icon: IconHome2,
  //   href: "/apps/addresses/list",
  // },
  // {
  //   id: uniqueId(),
  //   title: "Cases",
  //   slug: "cases",
  //   icon: IconFiles,
  //   href: "/apps/cases/list",
  // },
  {
    id: uniqueId(),
    title: "Expense",
    slug: "expenses",
    icon: IconReceipt,
    href: "/apps/expenses/list",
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
    title: "Knowledge Base",
    slug: "tasks",
    icon: IconFiles,
    href: "/apps/tasks/list",
  },
  // {
  //   id: uniqueId(),
  //   title: "Check ins",
  //   slug: "check-ins",
  //   icon: IconUserPin,
  //   href: "/apps/checkins/list",
  // },
  {
    id: uniqueId(),
    title: "Health & Safety",
    slug: "health_safety",
    icon: IconReportMedical,
    href: "/apps/health-safety/index",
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
    title: "Forms",
    slug: "forms",
    icon: IconForms,
    href: "/apps/forms",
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
  // {
  //   id: uniqueId(),
  //   title: "Clients",
  //   slug: "clients",
  //   icon: IconUsers,
  //   href: "/apps/clients/list",
  // },

  {
    navlabel: true,
    subheader: "Inventory",
  },
  // {
  //   id: uniqueId(),
  //   title: "Privacy Policy",
  //   icon: IconShieldCheck,
  //   href: "/privacy-policy",
  // },
  // {
  //   id: uniqueId(),
  //   title: "App Info",
  //   icon: IconInfoCircle,
  //   href: "/app-info",
  // },
  {
    id: uniqueId(),
    title: "Dashboard (Buyer)",
    slug: "purchasing",
    icon: IconKeyframes,
    href: "/dashboard/buyer",
    children: [
      {
        id: uniqueId(),
        title: "Home",
        slug: "purchasing",
        icon: IconPoint,
        href: "/dashboard/buyer",
      },
      {
        id: uniqueId(),
        title: "Purchasing",
        slug: "purchasing",
        icon: IconPoint,
        href: "/apps/purchase-orders/list",
      },
    ],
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

  // {
  //   id: uniqueId(),
  //   title: "Purchase Order",
  //   slug: "purchase_order",
  //   icon: IconShoppingBag,
  //   href: "/apps/purchase-orders/list",
  // },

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
  {
    id: uniqueId(),
    title: "PayPilot",
    // QS and Finance both get PayPilot (paypilot_view); the other PayPilot permissions control what they can do in it.
    slug: "paypilot_view",
    icon: IconFileInvoice,
    href: "/apps/paypilot",
    matchRoutes: ["/apps/paypilot"],
  },
    
  // {
  //   navlabel: true,
  //   subheader: "Inventory New",
  // },
  // {
  //   id: uniqueId(),
  //   title: "Internal Items",
  //   slug: "internal-products",
  //   icon: IconDatabase,
  //   href: "/apps/inventory-new/internal-items/list",
  // },
  // {
  //   id: uniqueId(),
  //   title: "Supplier Items",
  //   slug: "supplier-products",
  //   icon: IconBox,
  //   href: "/apps/inventory-new/supplier-items/list",
  // },
  // {
  //   id: uniqueId(),
  //   title: "Suppliers",
  //   slug: "new-suppliers",
  //   icon: IconTruck,
  //   href: "/apps/inventory-new/suppliers/list",
  // },
  // {
  //   id: uniqueId(),
  //   title: "Categories",
  //   slug: "new-categories",
  //   icon: IconKeyframes,
  //   href: "/apps/inventory-new/categories/list",
  // },
  // {
  //   id: uniqueId(),
  //   title: "Store Items",
  //   slug: "store-items",
  //   icon: IconBuildingWarehouse,
  //   href: "/apps/inventory-new/store-items/list",
  // },
  // {
  //   id: uniqueId(),
  //   title: "Purchase Orders",
  //   slug: "purchasing",
  //   icon: IconShoppingBag,
  //   href: "/apps/inventory-new/purchase-orders/list",
  // },
  // {
  //   id: uniqueId(),
  //   title: "Internal Orders",
  //   slug: "purchasing",
  //   icon: IconBasket,
  //   href: "/apps/inventory-new/internal-orders/list",
  // },
  // {
  //   id: uniqueId(),
  //   title: "Stock & Reorder",
  //   slug: "stock",
  //   icon: IconServer,
  //   href: "/apps/inventory-new/stock/list",
  // },
    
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
