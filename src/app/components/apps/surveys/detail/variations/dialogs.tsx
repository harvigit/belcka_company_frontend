"use client";

import React, { useEffect, useState } from "react";
import { Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Stack, ToggleButton, ToggleButtonGroup, Typography } from "@mui/material";
import { IconArrowsExchange, IconBan, IconCheck, IconSend, IconUser } from "@tabler/icons-react";
import toast from "react-hot-toast";
import api from "@/utils/axios";
import CustomTextField from "@/app/components/forms/theme-elements/CustomTextField";
import FormField from "@/app/components/apps/inventory-new/shared/FormField";
import Alert from "@/app/components/apps/surveys/shared/SurveyAlert";
import { SearchSelect } from "@/app/components/apps/surveys/shared/SearchSelect";
import { unitLabel } from "@/app/components/apps/surveys/shared/units";
import { apiMessage } from "../../settings/nhf-rates/types";
import { money } from "../scope";
import { ElRow, ElementRows, checkRows, markEmpty, newRow, rowOf } from "./ElementRows";
import { VoDetail, VoSetup, plural } from "./types";
import { NO_OTHER_SURVEYOR_TEXT, NO_SURVEYORS_TEXT } from "../../list/types";

// Popups opened from the variation popup; each returns to it when it is closed or done.

type Surveyor = { id: number; name: string };
type Common = { d: VoDetail; onClose: () => void; onDone: () => void };
const base = (d: VoDetail) => `surveys/${d.survey.id}/variations/${d.variation.id}`;

/** Runs a call, shows its message, then onDone. */
async function call(fn: () => Promise<any>, fallback: string, setBusy: (b: boolean) => void, onDone: () => void) {
  setBusy(true);
  try {
    const res = await fn();
    toast.success(res.data.message);
    onDone();
    setBusy(false);
    return true;
  } catch (e) {
    toast.error(apiMessage(e, fallback));
    setBusy(false);
    return false;
  }
}

const Foot: React.FC<{ busy: boolean; onClose: () => void; label: string; icon: React.ReactNode; color?: "primary" | "success" | "error"; onClick: () => void; extra?: React.ReactNode }> = ({
  busy,
  onClose,
  label,
  icon,
  color = "primary",
  onClick,
  extra,
}) => (
  <DialogActions sx={{ px: 3, py: 1.5 }}>
    <Button color="inherit" onClick={onClose} disabled={busy}>
      Cancel
    </Button>
    {extra}
    <Button variant="contained" color={color} disabled={busy} startIcon={busy ? <CircularProgress size={14} color="inherit" /> : icon} onClick={onClick}>
      {label}
    </Button>
  </DialogActions>
);

const Checks: React.FC<{ lines: React.ReactNode[] }> = ({ lines }) => (
  <Stack spacing={0.75} mt={1.5}>
    {lines.map((l, i) => (
      <Stack key={i} direction="row" spacing={1} alignItems="flex-start">
        <Box sx={{ color: "success.main", mt: "2px" }}>
          <IconCheck size={15} />
        </Box>
        <Typography className="f-14">{l}</Typography>
      </Stack>
    ))}
  </Stack>
);

// ---------- elements to check (draft) ----------
export const ElementsDialog: React.FC<Common & { setup: VoSetup }> = ({ d, setup, onClose, onDone }) => {
  const adds = d.items.filter((i) => i.kind === "add");
  const [rows, setRows] = useState<ElRow[]>(() => {
    const list = adds.map((i) => rowOf(setup.areas, i));
    return [...list, newRow(setup.areas, list[list.length - 1])];
  });
  const [busy, setBusy] = useState(false);
  const save = () => {
    const list = checkRows(setup.areas, rows, false, setRows);
    if (!list) return;
    call(() => api.put(`${base(d)}/elements`, { rows: list }), "Could not save the elements.", setBusy, onDone);
  };
  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="xl">
      <DialogTitle>Elements to check · {d.variation.label}</DialogTitle>
      <DialogContent dividers>
        <Typography variant="body2" color="textSecondary" mb={1.5}>
          {adds.length ? `${plural(adds.length, "element")} already in ${d.variation.label}: change or remove them here, and add new rows below.` : "List what the surveyor should check."} The surveyor enters
          the result, quantity and photos in the app, so no quantity or price here.
        </Typography>
        <ElementRows areas={setup.areas} rows={rows} setRows={setRows} editing />
      </DialogContent>
      <Foot busy={busy} onClose={onClose} label="Save elements" icon={<IconCheck size={16} />} onClick={save} />
    </Dialog>
  );
};

// ---------- priced lines (QS review) ----------
export const PricedLinesDialog: React.FC<Common & { setup: VoSetup }> = ({ d, setup, onClose, onDone }) => {
  const [rows, setRows] = useState<ElRow[]>(() => [newRow(setup.areas)]);
  const [busy, setBusy] = useState(false);
  const save = () => {
    const list = checkRows(setup.areas, rows, true, setRows);
    if (!list) return;
    if (!list.length) return setRows(markEmpty(rows, "Fill in at least one line"));
    call(() => api.post(`${base(d)}/priced-lines`, { rows: list }), "Could not add the lines.", setBusy, onDone);
  };
  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="xl">
      <DialogTitle>Add priced lines to {d.variation.label}</DialogTitle>
      <DialogContent dividers>
        <Typography variant="body2" color="textSecondary" mb={1.5}>
          Lines the QS adds without a site check. In Work, search an NHF code or words to fill the code and rate, or type your own work and rate (star rate).
        </Typography>
        <ElementRows areas={setup.areas} rows={rows} setRows={setRows} priced uplift={d.uplift} />
      </DialogContent>
      <Foot busy={busy} onClose={onClose} label="Add lines" icon={<IconCheck size={16} />} onClick={save} />
    </Dialog>
  );
};

// ---------- omit from the Initial Scope ----------
export const OmitDialog: React.FC<Common & { setup: VoSetup }> = ({ d, setup, onClose, onDone }) => {
  const [line, setLine] = useState<number | null>(null);
  const [mode, setMode] = useState<"full" | "reduce">("full");
  const [qty, setQty] = useState("");
  const [reason, setReason] = useState("");
  const [err, setErr] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const L = setup.omit_lines;
  const sel = L.find((l) => l.item_id === line) ?? null;
  const q = mode === "full" ? sel?.left ?? null : qty === "" ? null : Number(qty);
  const amount = sel && q && sel.rate !== null ? Math.round(q * sel.rate * (1 + d.uplift / 100) * 100) / 100 : null;
  const save = () => {
    const e: Record<string, string> = {};
    if (!sel) e.line = "Choose the Initial Scope item";
    else if (mode === "reduce" && (!(q! > 0) || q! > sel.left)) e.qty = `Enter a quantity between 0 and ${sel.left}`;
    if (!reason.trim()) e.reason = "Write the reason";
    setErr(e);
    if (Object.keys(e).length) return;
    call(() => api.post(`${base(d)}/omit`, { item_id: line, qty: mode === "full" ? null : q, reason: reason.trim() }), "Could not omit the item.", setBusy, onDone);
  };
  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="md">
      <DialogTitle>Omit from the Initial Scope · {d.variation.label}</DialogTitle>
      <DialogContent dividers>
        <Typography variant="body2" color="textSecondary" mb={2}>
          Removes or reduces an item of the Initial Scope inside this variation. The Initial Scope itself stays as issued; this variation gets a negative line.
        </Typography>
        <Stack spacing={2}>
          <FormField label="Initial Scope item *">
            <SearchSelect
              options={L.filter((l) => l.left > 0).map((l) => ({
                value: l.item_id,
                label: `${l.room} · ${l.element} · ${l.work_name}`,
                hint: `${l.left} ${unitLabel(l.unit)} left · ${money(l.amount)}${l.code ? ` · ${l.code}` : ""}`,
              }))}
              value={line ?? ""}
              placeholder="Choose an item…"
              onChange={(v) => {
                setLine(v);
                setErr({});
              }}
              error={!!err.line}
              helperText={err.line ?? (L.some((l) => l.left <= 0) ? `${plural(L.filter((l) => l.left <= 0).length, "item")} already omitted fully` : undefined)}
            />
          </FormField>
          <FormField label="How much">
            <ToggleButtonGroup exclusive size="small" value={mode} onChange={(_, v) => v && setMode(v)}>
              <ToggleButton value="full">Omit fully</ToggleButton>
              <ToggleButton value="reduce">Reduce the quantity</ToggleButton>
            </ToggleButtonGroup>
          </FormField>
          {mode === "reduce" && (
            <FormField label="Quantity to take off *">
              <CustomTextField
                fullWidth
                value={qty}
                placeholder={sel ? `Up to ${sel.left}` : ""}
                inputProps={{ inputMode: "decimal" }}
                onChange={(e: any) => /^\d{0,8}(\.\d{0,3})?$/.test(e.target.value) && setQty(e.target.value)}
                error={!!err.qty}
                helperText={err.qty}
              />
            </FormField>
          )}
          <FormField label="Reason *">
            <CustomTextField fullWidth value={reason} placeholder="e.g. Client keeps the existing carpet" onChange={(e: any) => setReason(e.target.value.slice(0, 255))} error={!!err.reason} helperText={err.reason} />
          </FormField>
          {amount !== null && sel && (
            <Alert severity="info">
              {d.variation.label} gets <b>{money(-amount)}</b> ({q} {unitLabel(sel.unit)} × {money(sel.rate)} + {d.uplift}% uplift).
            </Alert>
          )}
        </Stack>
      </DialogContent>
      <Foot busy={busy} onClose={onClose} label={`Add to ${d.variation.label}`} icon={<IconBan size={16} />} onClick={save} />
    </Dialog>
  );
};

// ---------- send to the surveyor ----------
export const SendDialog: React.FC<Common> = ({ d, onClose, onDone }) => {
  const [busy, setBusy] = useState(false);
  const who = d.variation.surveyor?.name ?? "the surveyor";
  const n = d.items.filter((i) => i.kind === "add").length;
  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="sm">
      <DialogTitle>
        Send {d.variation.label} to {who}?
      </DialogTitle>
      <DialogContent dividers>
        <Typography className="f-14">
          {who} gets{" "}
          <b>
            {d.variation.label} · {d.variation.title}
          </b>{" "}
          in the app with {plural(n, "element")} to check{d.variation.target_date ? `, target ${new Date(`${d.variation.target_date}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}` : ""}.
        </Typography>
        <Checks
          lines={[
            "The surveyor records the result of each element (work needed, no works or not accessible), the quantity, photos and a note.",
            "The surveyor can add other elements found on site.",
            "When the surveyor submits it, it comes back here for pricing.",
          ]}
        />
      </DialogContent>
      <Foot busy={busy} onClose={onClose} label={`Send to ${who}`} icon={<IconSend size={16} />} onClick={() => call(() => api.post(`${base(d)}/send`), "Could not send the variation.", setBusy, onDone)} />
    </Dialog>
  );
};

// ---------- change the surveyor (nothing checked yet) ----------
export const SurveyorDialog: React.FC<Common & { surveyors: Surveyor[] }> = ({ d, surveyors, onClose, onDone }) => {
  const [to, setTo] = useState<number | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const who = d.variation.surveyor?.name ?? "the surveyor";
  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="sm">
      <DialogTitle>Change the surveyor of {d.variation.label}</DialogTitle>
      <DialogContent dividers>
        <Typography variant="body2" color="textSecondary" mb={2}>
          {d.variation.label} leaves {who}’s app and goes to the new surveyor’s app. Nothing is checked yet, so nothing is lost.
        </Typography>
        <FormField label="New surveyor *">
          <SearchSelect
            noOptionsText={surveyors.some((u) => u.id !== d.variation.surveyor?.id) ? undefined : NO_OTHER_SURVEYOR_TEXT}
            options={surveyors.filter((u) => u.id !== d.variation.surveyor?.id).map((u) => ({ value: u.id, label: `${u.name}${u.id === d.survey.surveyor_id ? " (survey’s surveyor)" : ""}` }))}
            value={to ?? ""}
            placeholder="Choose…"
            onChange={(v) => {
              setTo(v);
              setErr("");
            }}
            error={!!err}
            helperText={err}
          />
        </FormField>
      </DialogContent>
      <Foot
        busy={busy}
        onClose={onClose}
        label="Change surveyor"
        icon={<IconUser size={16} />}
        onClick={() => (to ? call(() => api.post(`${base(d)}/surveyor`, { surveyor_id: to }), "Could not change the surveyor.", setBusy, onDone) : setErr("Choose the new surveyor"))}
      />
    </Dialog>
  );
};

// ---------- send back to the surveyor (QS review) ----------
export const ReworkDialog: React.FC<Common & { surveyors: Surveyor[] }> = ({ d, surveyors, onClose, onDone }) => {
  const cur = d.variation.surveyor?.id ?? null;
  const [to, setTo] = useState<number | null>(cur);
  const [note, setNote] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => setTo(cur), [cur]);
  const was = d.variation.surveyor?.name ?? "the surveyor";
  const toName = surveyors.find((u) => u.id === to)?.name ?? was;
  const moved = to !== cur;
  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="sm">
      <DialogTitle>Send {d.variation.label} back to the surveyor</DialogTitle>
      <DialogContent dividers>
        <Typography variant="body2" color="textSecondary" mb={2}>
          It goes back to the surveyor’s app with your note. Results already recorded are kept, so the surveyor only fixes what you ask.
        </Typography>
        <Stack spacing={2}>
          <FormField label="Surveyor">
            <SearchSelect
              noOptionsText={surveyors.length ? undefined : NO_SURVEYORS_TEXT}
              options={surveyors.map((u) => ({ value: u.id, label: `${u.name}${u.id === cur ? " (checked it)" : u.id === d.survey.surveyor_id ? " (survey’s surveyor)" : ""}` }))}
              value={to ?? ""}
              clearable={false}
              onChange={(v) => setTo(v)}
              helperText={moved ? `${d.variation.label} leaves ${was}’s app. ${toName} sees the results already recorded and can change them.` : `${was} checked it. Choose someone else only if they can’t do it.`}
            />
          </FormField>
          <FormField label="What should the surveyor check? *">
            <CustomTextField
              fullWidth
              multiline
              minRows={3}
              value={note}
              placeholder="e.g. Re-measure the worktop; photo of the fan wiring"
              onChange={(e: any) => {
                setNote(e.target.value.slice(0, 2000));
                setErr("");
              }}
              error={!!err}
              helperText={err}
            />
          </FormField>
        </Stack>
      </DialogContent>
      <Foot
        busy={busy}
        onClose={onClose}
        label={`Send back to ${toName}`}
        icon={<IconArrowsExchange size={16} />}
        onClick={() =>
          note.trim() ? call(() => api.post(`${base(d)}/rework`, { note: note.trim(), surveyor_id: moved ? to : null }), "Could not send it back.", setBusy, onDone) : setErr("Write what the surveyor should check")
        }
      />
    </Dialog>
  );
};

// ---------- approve (QS review → approved) ----------
export const ApproveDialog: React.FC<Common> = ({ d, onClose, onDone }) => {
  const [busy, setBusy] = useState(false);
  const s = d.summary;
  const works = d.items.filter((i) => i.kind === "add" && i.result === "work").length;
  const omits = d.items.filter((i) => i.kind === "omit").length;
  const none = d.items.filter((i) => i.result === "none" || i.result === "na").length;
  const photos = d.items.reduce((a, i) => a + i.photos.length, 0);
  const row = (l: string, v: React.ReactNode, strong = false) => (
    <Stack direction="row" justifyContent="space-between" sx={{ py: 0.75, borderBottom: 1, borderColor: "divider" }}>
      <Typography className="f-14" fontWeight={strong ? 700 : 400}>
        {l}
      </Typography>
      <Typography className="f-14" fontWeight={700}>
        {v}
      </Typography>
    </Stack>
  );
  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="sm">
      <DialogTitle>Approve {d.variation.label}?</DialogTitle>
      <DialogContent dividers>
        {row("Original Initial Scope", money(s.initial))}
        {row("Previously approved variations", money(s.approved_others))}
        {row(`This variation (${d.variation.label})`, money(s.this))}
        {row("Revised total after approval", money(s.revised), true)}
        <Checks
          lines={[
            `${plural(works + omits, "priced line")} (${plural(works, "work")}, ${omits} omitted)${none ? ` · ${none} checked with no works` : ""}`,
            `${d.variation.files.length ? `Documents: ${d.variation.files.map((f) => f.name).join(", ")}` : "No documents attached"}${photos ? ` · ${plural(photos, "photo")} from the surveyor` : ""}`,
            `${d.variation.label} is locked and added to the current total. Its document v1 is issued. Then record the client’s approval with Mark client approved.`,
          ]}
        />
      </DialogContent>
      <Foot busy={busy} onClose={onClose} label={`Approve ${d.variation.label}`} icon={<IconCheck size={16} />} color="success" onClick={() => call(() => api.post(`${base(d)}/approve`), "Could not approve the variation.", setBusy, onDone)} />
    </Dialog>
  );
};
