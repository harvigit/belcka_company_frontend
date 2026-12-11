import {
  IconChartPie,
  IconDoorExit,
  IconReportMedical,
  IconSettings,
  IconShoppingCart,
  IconTicket,
} from "@tabler/icons-react";
import type { ElementType } from "react";

// System Administration sub-departments (same names and order as on Permission Access).
// Each is a sidebar link to /admin-settings/<path>; its settings show as tabs on that page.
export type AdminSectionMeta = {
  id: string;
  path: string;
  title: string;
  icon: ElementType;
  // Module settings (Bookkeeper, Leaves, Commercial, H&S, Procurement) stay with company admins.
  adminOnly: boolean;
};

export const ADMIN_SECTIONS: AdminSectionMeta[] = [
  { id: "admin_general", path: "admin-general", title: "Admin General 1", icon: IconSettings, adminOnly: false },
  { id: "bookkeeper_general", path: "bookkeeper-general", title: "Bookkeeper General 1", icon: IconTicket, adminOnly: true },
  { id: "leaves_general", path: "leaves-general", title: "Leaves General 1", icon: IconDoorExit, adminOnly: true },
  { id: "commercial_general", path: "commercial-general", title: "Commercial General 1", icon: IconChartPie, adminOnly: true },
  { id: "hs_general", path: "hs-general", title: "H&S General 1", icon: IconReportMedical, adminOnly: true },
  { id: "procurement", path: "procurement", title: "Procurement 1", icon: IconShoppingCart, adminOnly: true },
];

export const adminSectionHref = (section: AdminSectionMeta) => `/admin-settings/${section.path}`;
