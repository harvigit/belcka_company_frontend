"use client";

import React from "react";
import { Box, Button, Chip, Link } from "@mui/material";
import { IconFileSpreadsheet, IconFileText, IconPhoto, IconUpload } from "@tabler/icons-react";
import toast from "react-hot-toast";

// Supporting documents of a variation: PDF, Excel or photos (max 20 MB each).

const MAX = 20 * 1024 * 1024;
const OK = /\.(pdf|xlsx|xls|csv|jpe?g|png|webp|heic|gif)$/i;

export const fileIcon = (name?: string | null) =>
  /\.pdf$/i.test(name ?? "") ? <IconFileText size={15} /> : /\.(xlsx?|csv)$/i.test(name ?? "") ? <IconFileSpreadsheet size={15} /> : <IconPhoto size={15} />;

/** Checks the picked files (type and size) and hands over the good ones. */
export function pickFiles(e: React.ChangeEvent<HTMLInputElement>, onOk: (files: File[]) => void) {
  const list = Array.from(e.target.files ?? []);
  e.target.value = "";
  const good = list.filter((f) => {
    if (!OK.test(f.name)) {
      toast.error(`${f.name}: upload a PDF, Excel or a photo.`);
      return false;
    }
    if (f.size > MAX) {
      toast.error(`${f.name} is too large (max 20 MB).`);
      return false;
    }
    return true;
  });
  if (good.length) onOk(good);
}

/** File chips (open on click when there is a link) with ×, and an Upload button. */
export const FileChips: React.FC<{ names: (string | null)[]; urls?: (string | null)[]; onRemove?: (i: number) => void; onAdd?: () => void; busy?: boolean }> = ({ names, urls, onRemove, onAdd, busy }) => (
  <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap", alignItems: "center" }}>
    {names.map((n, i) => (
      <Chip
        key={`${n}-${i}`}
        icon={fileIcon(n)}
        variant="outlined"
        label={
          urls?.[i] ? (
            <Link href={urls[i]!} target="_blank" rel="noopener" underline="hover" color="inherit">
              {n ?? "File"}
            </Link>
          ) : (
            n ?? "File"
          )
        }
        onDelete={onRemove ? () => onRemove(i) : undefined}
        sx={{ maxWidth: 280 }}
      />
    ))}
    {onAdd && (
      <Button size="small" variant="outlined" color="inherit" startIcon={<IconUpload size={14} />} onClick={onAdd} disabled={busy} sx={{ borderStyle: "dashed" }}>
        Upload PDF, Excel or photos
      </Button>
    )}
  </Box>
);
