"use client";

import React from "react";
import { IconButton, InputAdornment, TextField, Tooltip } from "@mui/material";
import type { SxProps, Theme } from "@mui/material";
import { IconSearch, IconX } from "@tabler/icons-react";

// Search box used in Survey settings: a search icon while empty, and a ✕ to clear it once something is typed (Esc clears too).
const SearchField: React.FC<{
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  title?: string;
  sx?: SxProps<Theme>;
}> = ({ value, onChange, placeholder, title, sx }) => (
  <TextField
    size="small"
    placeholder={placeholder}
    title={title}
    value={value}
    onChange={(e) => onChange(e.target.value)}
    onKeyDown={(e) => {
      if (e.key === "Escape" && value) {
        e.stopPropagation();
        onChange("");
      }
    }}
    sx={sx}
    slotProps={{
      input: {
        endAdornment: (
          <InputAdornment position="end">
            {value ? (
              <Tooltip title="Clear search">
                <IconButton size="small" edge="end" aria-label="Clear search" onClick={() => onChange("")} sx={{ mr: -0.5 }}>
                  <IconX size={16} />
                </IconButton>
              </Tooltip>
            ) : (
              <IconSearch size={16} />
            )}
          </InputAdornment>
        ),
      },
    }}
  />
);

export default SearchField;
