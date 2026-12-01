"use client";

import React from "react";
import { Box, ButtonBase } from "@mui/material";

// Round filter button with a count (Inspection results, History). Its own hover, so the theme's filled hover on
// outlined buttons does not turn it dark and hide the count.
const FilterPill: React.FC<{ label: React.ReactNode; count: number; on: boolean; disabled?: boolean; icon?: React.ReactNode; onClick: () => void }> = ({ label, count, on, disabled, icon, onClick }) => (
  <ButtonBase
    onClick={onClick}
    disabled={disabled}
    aria-pressed={on}
    sx={{
      display: "inline-flex",
      alignItems: "center",
      gap: 0.75,
      px: 1.25,
      py: 0.5,
      borderRadius: 99,
      border: "1px solid",
      borderColor: on ? "primary.main" : "divider",
      bgcolor: on ? "primary.light" : "#fff",
      color: on ? "primary.main" : "text.primary",
      fontSize: 14,
      fontWeight: 600,
      lineHeight: 1.6,
      transition: "border-color .15s, background-color .15s",
      "&:hover": { borderColor: "primary.main", bgcolor: on ? "primary.light" : "#f5f8ff" },
      "&.Mui-focusVisible": { outline: "2px solid", outlineColor: "primary.main", outlineOffset: 2 },
      "&.Mui-disabled": { opacity: 0.5 },
    }}
  >
    {icon}
    {label}
    <Box component="span" sx={{ px: 0.9, borderRadius: 99, bgcolor: on ? "#fff" : "grey.100", color: on ? "primary.main" : "text.secondary", fontSize: 12, fontWeight: 600 }}>
      {count}
    </Box>
  </ButtonBase>
);

export default FilterPill;
