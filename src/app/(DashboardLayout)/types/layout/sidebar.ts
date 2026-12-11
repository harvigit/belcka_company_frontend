import type { MouseEvent, ElementType } from "react";

export type NavGroup = {
  subtitle?: string;
  disabled?: boolean;
  id?: string;
  navlabel?: boolean;
  subheader?: string;
  title?: string;
  slug?: string;
  icon?: ElementType;
  href?: string;
  children?: NavGroup[];
  chip?: string;
  chipColor?: string;
  variant?: string;
  external?: boolean;
  level?: number;
  bgcolor?: string;
  onClick?: (event: MouseEvent<HTMLElement>) => void;
  matchRoutes?: string[];
  // A sub-department (e.g. "Commercial 1"): one sidebar link; its children are its pages, shown as tabs.
  subDepartment?: boolean;
  // Shown by this department / sub-department switch of the user's permission set (Permission Access).
  webGroup?: string;
};

export interface ItemType {
  item: NavGroup;

  onClick: (event: MouseEvent<HTMLElement>) => void;
  hideMenu?: boolean | "";
  level?: number;
  pathDirect: string;
}

export interface NavGroupProps {
  id?: string;
  navlabel?: boolean;
  subheader?: string;
  title?: string;
  icon?: ElementType;
  href?: string;
  children?: NavGroup[];
  bgcolor?: string;
}

export interface NavCollapseProps {
  menu: NavGroupProps;
  level: number;
  pathWithoutLastPart: string;
  pathDirect: string;
  hideMenu?: boolean | "";

  onClick: (event: MouseEvent<HTMLElement>) => void;
}
