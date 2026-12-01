"use client";

import React from "react";
import { Autocomplete, Box, TextField, Typography } from "@mui/material";
import type { SxProps, Theme } from "@mui/material";

// Every dropdown in Survey settings: type to filter the list (same look as the searchable filters).
// A clearable one shows ✕ once something is picked; a required one (e.g. UOM) cannot be emptied.

export type SearchOption<V extends string | number> = { value: V; label: string; hint?: string };

type Common = {
  label?: string;
  placeholder?: string;
  size?: "small" | "medium";
  fullWidth?: boolean;
  disabled?: boolean;
  error?: boolean;
  helperText?: React.ReactNode;
  sx?: SxProps<Theme>;
  /** Text shown when typing finds nothing. */
  noOptionsText?: string;
};

const row = (props: React.HTMLAttributes<HTMLLIElement> & { key?: React.Key }, o: { label: string; hint?: string }) => {
  const { key, ...rest } = props;
  return (
    <Box component="li" key={key} {...rest}>
      <Box sx={{ minWidth: 0 }}>
        <Typography component="div" className="f-14" noWrap>{o.label}</Typography>
        {o.hint && <Typography component="div" variant="caption" color="textSecondary" noWrap>{o.hint}</Typography>}
      </Box>
    </Box>
  );
};

export function SearchSelect<V extends string | number>({
  label,
  options,
  value,
  onChange,
  clearable = true,
  placeholder,
  size = "small",
  fullWidth = true,
  disabled,
  error,
  helperText,
  sx,
  noOptionsText = "Nothing found",
}: Common & {
  options: SearchOption<V>[];
  /** null / undefined / "" = nothing picked */
  value: V | null | undefined | "";
  onChange: (v: V | null) => void;
  clearable?: boolean;
}) {
  const picked = options.find((o) => String(o.value) === String(value)) ?? null;
  return (
    <Autocomplete<SearchOption<V>, false, boolean, false>
      options={options}
      value={picked}
      onChange={(_, o) => onChange(o ? o.value : null)}
      getOptionLabel={(o) => o.label}
      getOptionKey={(o) => String(o.value)}
      isOptionEqualToValue={(o, v) => String(o.value) === String(v.value)}
      disableClearable={!clearable}
      autoHighlight
      openOnFocus
      disabled={disabled}
      size={size}
      fullWidth={fullWidth}
      noOptionsText={noOptionsText}
      sx={sx}
      renderOption={(props, o) => row(props as React.HTMLAttributes<HTMLLIElement> & { key?: React.Key }, o)}
      renderInput={(params) => (
        <TextField {...params} label={label} placeholder={placeholder} error={error} helperText={helperText} InputLabelProps={label ? { ...params.InputLabelProps, shrink: true } : params.InputLabelProps} />
      )}
    />
  );
}

export function SearchMultiSelect<V extends string | number>({
  options,
  value,
  onChange,
  placeholder,
  size = "small",
  fullWidth = true,
  disabled,
  sx,
  noOptionsText = "Nothing found",
}: Common & { options: SearchOption<V>[]; value: V[]; onChange: (v: V[]) => void }) {
  const picked = value.map((v) => options.find((o) => String(o.value) === String(v))).filter(Boolean) as SearchOption<V>[];
  return (
    <Autocomplete<SearchOption<V>, true, false, false>
      multiple
      options={options}
      value={picked}
      onChange={(_, list) => onChange(list.map((o) => o.value))}
      getOptionLabel={(o) => o.label}
      getOptionKey={(o) => String(o.value)}
      isOptionEqualToValue={(o, v) => String(o.value) === String(v.value)}
      disableCloseOnSelect
      autoHighlight
      openOnFocus
      disabled={disabled}
      size={size}
      fullWidth={fullWidth}
      noOptionsText={noOptionsText}
      sx={sx}
      renderOption={(props, o) => row(props as React.HTMLAttributes<HTMLLIElement> & { key?: React.Key }, o)}
      renderInput={(params) => <TextField {...params} placeholder={picked.length ? undefined : placeholder} />}
    />
  );
}
