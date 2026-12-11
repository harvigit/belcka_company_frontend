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
  // Its switch on Permission Access (permission-sets.layout.ts): users on a set see the section when it is on.
  webGroup: string;
  // Users not on a set: module settings (Bookkeeper, Leaves, Commercial, H&S, Procurement) stay with company admins.
  adminOnly: boolean;
};

export const ADMIN_SECTIONS: AdminSectionMeta[] = [
  { id: "admin_general", path: "admin-general", title: "Admin General 1", icon: IconSettings, webGroup: "admin_general_1", adminOnly: false },
  { id: "bookkeeper_general", path: "bookkeeper-general", title: "Bookkeeper General 1", icon: IconTicket, webGroup: "bookkeeper_general_1", adminOnly: true },
  { id: "leaves_general", path: "leaves-general", title: "Leaves General 1", icon: IconDoorExit, webGroup: "leaves_general_1", adminOnly: true },
  { id: "commercial_general", path: "commercial-general", title: "Commercial General 1", icon: IconChartPie, webGroup: "commercial_general_1", adminOnly: true },
  { id: "hs_general", path: "hs-general", title: "H&S General 1", icon: IconReportMedical, webGroup: "hs_general_1", adminOnly: true },
  { id: "procurement", path: "procurement", title: "Procurement 1", icon: IconShoppingCart, webGroup: "procurement_1", adminOnly: true },
];

export const adminSectionHref = (section: AdminSectionMeta) => `/admin-settings/${section.path}`;

/**
 * Who sees a section, for canAccessMenuItem (sidebar and the section page use the same rule):
 * users on a set by its switch; others as the Admin Panel was (admins, and the Settings
 * permission for Admin General 1; admin_settings is no permission's slug).
 */
export const adminSectionAccess = (section: AdminSectionMeta) => ({
  title: section.title,
  slug: section.adminOnly ? "admin_settings" : "settings",
  webGroup: section.webGroup,
});
