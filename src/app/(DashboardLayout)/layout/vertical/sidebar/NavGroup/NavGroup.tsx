import { ButtonBase, ListSubheader } from "@mui/material";
import { IconChevronDown, IconChevronRight, IconDots } from "@tabler/icons-react";
import React from "react";
import { useTranslation } from "react-i18next";

type NavGroup = {
  navlabel?: boolean;
  subheader?: string;
};

interface ItemType {
  item: NavGroup;
  hideMenu: string | boolean;
  // Department headings fold their pages away; without onToggle the heading is a plain label.
  open?: boolean;
  onToggle?: () => void;
  controlsId?: string;
}

const NavGroup = ({ item, hideMenu, open = true, onToggle, controlsId }: ItemType) => {
  const { t } = useTranslation();
  const label = t(`${item?.subheader}`);

  return (
    <ListSubheader
      disableSticky
      sx={(theme) => ({
        ...theme.typography.overline,
        fontWeight: 700,
        lineHeight: "26px",
        padding: hideMenu ? "3px 12px" : "3px 0",
        mt: 1,
        color: theme.palette.text.primary,
        backgroundColor: "transparent",
        ml: hideMenu ? 0 : "-2px",
      })}
    >
      {hideMenu ? (
        <IconDots size="14" />
      ) : onToggle ? (
        <ButtonBase
          onClick={onToggle}
          aria-expanded={open}
          aria-controls={controlsId}
          sx={(theme) => ({
            width: "100%",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 1,
            px: "8px",
            py: "2px",
            borderRadius: "6px",
            font: "inherit",
            letterSpacing: "inherit",
            textAlign: "left",
            color: "inherit",
            "&:hover": { color: theme.palette.primary.main },
            "&:focus-visible": {
              outline: `2px solid ${theme.palette.primary.main}`,
              outlineOffset: "-2px",
            },
          })}
        >
          <span>{label}</span>
          {open ? <IconChevronDown size={14} /> : <IconChevronRight size={14} />}
        </ButtonBase>
      ) : (
        <span style={{ paddingLeft: 8 }}>{label}</span>
      )}
    </ListSubheader>
  );
};

export default NavGroup;
