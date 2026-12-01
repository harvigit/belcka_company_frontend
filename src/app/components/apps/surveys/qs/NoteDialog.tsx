"use client";

import React, { useEffect, useState } from "react";
import { Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Typography } from "@mui/material";
import Alert from "@/app/components/apps/surveys/shared/SurveyAlert";
import CustomTextField from "@/app/components/forms/theme-elements/CustomTextField";
import FormField from "@/app/components/apps/inventory-new/shared/FormField";

// A note is required: Request rework (sent to the surveyor) and Reopen review (the reason).
export const NoteDialog: React.FC<{ open: boolean; title: string; text: string; label: string; button: string; color?: "primary" | "error"; onClose: () => void; onSave: (notes: string) => Promise<boolean> }> = ({
  open,
  title,
  text,
  label,
  button,
  color = "primary",
  onClose,
  onSave,
}) => {
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => {
    if (open) {
      setNotes("");
      setErr("");
    }
  }, [open]);
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>{title}</DialogTitle>
      <DialogContent>
        <Typography color="textSecondary" className="f-14" mb={1.5}>
          {text}
        </Typography>
        <FormField label={label}>
          <CustomTextField fullWidth multiline minRows={3} autoFocus value={notes} onChange={(e: any) => setNotes(e.target.value.slice(0, 2000))} error={!!err} helperText={err} />
        </FormField>
      </DialogContent>
      <DialogActions>
        <Button color="inherit" onClick={onClose}>
          Cancel
        </Button>
        <Button
          variant="contained"
          color={color}
          disabled={busy}
          onClick={async () => {
            if (!notes.trim()) return setErr("Write a note");
            setBusy(true);
            const ok = await onSave(notes.trim());
            setBusy(false);
            if (ok) onClose();
          }}
        >
          {button}
        </Button>
      </DialogActions>
    </Dialog>
  );
};
