"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Grid,
  IconButton,
  InputAdornment,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Tooltip,
  Typography,
} from "@mui/material";
import {
  IconArrowBackUp,
  IconArrowsExchange,
  IconBan,
  IconCheck,
  IconClock,
  IconCurrencyPound,
  IconEdit,
  IconFileText,
  IconLock,
  IconPlus,
  IconSend,
  IconTrash,
  IconUser,
} from "@tabler/icons-react";
import toast from "react-hot-toast";
import api from "@/utils/axios";
import CustomTextField from "@/app/components/forms/theme-elements/CustomTextField";
import FormField from "@/app/components/apps/inventory-new/shared/FormField";
import ConfirmDialog from "@/app/components/apps/inventory-new/shared/ConfirmDialog";
import { PhotoThumbs } from "@/app/components/apps/vehicles/shared";
import Alert from "@/app/components/apps/surveys/shared/SurveyAlert";
import Chip from "@/app/components/apps/surveys/shared/SurveyChip";
import { SearchSelect } from "@/app/components/apps/surveys/shared/SearchSelect";
import { unitLabel } from "@/app/components/apps/surveys/shared/units";
import { WARN_TEXT } from "@/app/components/apps/surveys/shared/colors";
import { apiMessage } from "../../settings/nhf-rates/types";
import { NO_SURVEYORS_TEXT, dateTime, longDate } from "../../list/types";
import { money } from "../scope";
import { DocViewer } from "../documents";
import { ApprovalLine, ClientApprovalDialog } from "../client-approval";
import { ApproveDialog, ElementsDialog, OmitDialog, PricedLinesDialog, ReworkDialog, SendDialog, SurveyorDialog } from "./dialogs";
import { FileChips, pickFiles } from "./files";
import { VO_STATUS, VoAction, VoDetail, VoItem, VoSetup, plural } from "./types";

// The variation popup, the same as the demo: Prepare → Surveyor checks → QS prices → QS approves. Every action of a
// variation lives here (the Scope of Works ⋮ menu opens this popup, optionally straight on one action).

type Surveyor = { id: number; name: string };
const STEPS = ["Prepare", "Surveyor checks", "QS prices", "QS approves"];
const STEP_AT = { draft: 0, surveyor: 1, review: 2, approved: 4 } as const;
const RESULT: Record<VoItem["result"], { label: string; color: "default" | "primary" | "success" | "warning" }> = {
  pending: { label: "To check", color: "default" },
  work: { label: "Work needed", color: "primary" },
  none: { label: "No works", color: "success" },
  na: { label: "Not accessible", color: "default" },
};

/**
 * Quantity or rate typed by the QS; saved when the field loses focus (rate empty = back to the NHF rate).
 * need = still to fill (amber border), error = shown under the field after "Approve variation" (red).
 */
const PriceInput: React.FC<{
  id?: string;
  value: number | null;
  placeholder?: string;
  prefix?: string;
  suffix?: string;
  disabled: boolean;
  need?: boolean;
  error?: string | null;
  onSave: (v: number | null) => Promise<boolean | void>;
}> = ({ id, value, placeholder, prefix, suffix, disabled, need, error, onSave }) => {
  const [v, setV] = useState(value === null ? "" : String(value));
  useEffect(() => setV(value === null ? "" : String(value)), [value]);
  const commit = () => {
    const n = v.trim() === "" ? null : Number(v);
    if (n !== null && Number.isNaN(n)) return setV(value === null ? "" : String(value));
    if (n === value) return;
    // a refused value (e.g. 0) goes back to the saved one
    Promise.resolve(onSave(n)).then((ok) => {
      if (ok === false) setV(value === null ? "" : String(value));
    });
  };
  return (
    <CustomTextField
      id={id}
      size="small"
      value={v}
      placeholder={placeholder}
      disabled={disabled}
      error={!!error}
      helperText={error || undefined}
      inputProps={{ inputMode: "decimal" }}
      onChange={(e: any) => /^\d{0,8}(\.\d{0,4})?$/.test(e.target.value) && setV(e.target.value)}
      onBlur={commit}
      onKeyDown={(e: any) => e.key === "Enter" && e.target.blur()}
      sx={{
        width: 124,
        // clearly a field to type in: white, a visible border, the number on the right, the placeholder readable
        "& .MuiOutlinedInput-root": { bgcolor: "#fff" },
        "& .MuiOutlinedInput-root:not(.Mui-error):not(.Mui-focused) .MuiOutlinedInput-notchedOutline": { borderColor: need ? "warning.main" : "grey.400", borderWidth: need ? 1.5 : 1 },
        "& .MuiOutlinedInput-root:not(.Mui-error):not(.Mui-focused):hover .MuiOutlinedInput-notchedOutline": { borderColor: "primary.main" },
        "& input": { textAlign: "right !important", fontWeight: 600 },
        "& input::placeholder": { color: "text.secondary", opacity: 1, fontWeight: 400 },
        "& .MuiFormHelperText-root": { mx: 0, textAlign: "right", whiteSpace: "nowrap", fontWeight: 600 },
      }}
      slotProps={{
        input: {
          startAdornment: prefix ? <InputAdornment position="start">{prefix}</InputAdornment> : undefined,
          endAdornment: suffix ? <InputAdornment position="end">{suffix}</InputAdornment> : undefined,
        },
      }}
    />
  );
};

const VariationDialog: React.FC<{
  surveyId: number;
  voId: number | null;
  action?: VoAction | null;
  surveyors: Surveyor[];
  onClose: () => void;
  onChanged: () => void;
}> = ({ surveyId, voId, action, surveyors, onClose, onChanged }) => {
  const [d, setD] = useState<VoDetail | null>(null);
  const [setup, setSetup] = useState<VoSetup | null>(null);
  const [sub, setSub] = useState<VoAction | null>(null);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ title: "", description: "", surveyor_id: null as number | null, target_date: "" });
  const [busy, setBusy] = useState(false);
  // set when "Approve variation" is refused: every line still to price then says, under its field, what is missing
  const [check, setCheck] = useState(false);
  const [detErr, setDetErr] = useState<{ title?: string; description?: string }>({});
  const [doc, setDoc] = useState<{ kind: "vo"; version: number; variationId: number } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const started = useRef<number | null>(null);

  const load = useCallback(async () => {
    if (!voId) return;
    try {
      const [res, st] = await Promise.all([api.get(`surveys/${surveyId}/variations/${voId}`), api.get(`surveys/${surveyId}/variations/setup`)]);
      setD(res.data.data);
      setSetup(st.data.data);
    } catch (e) {
      toast.error(apiMessage(e, "Could not load the variation."));
      onClose();
    }
  }, [surveyId, voId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setD(null);
    setSub(null);
    setEditing(false);
    setCheck(false);
    started.current = null;
    load();
  }, [load]);

  const run = async (fn: () => Promise<any>, fallback: string) => {
    setBusy(true);
    try {
      const res = await fn();
      toast.success(res.data.message);
      await load();
      onChanged();
      setBusy(false);
      return true;
    } catch (e) {
      toast.error(apiMessage(e, fallback));
      // the variation may have changed elsewhere (e.g. the surveyor started checking): show it as it is now
      await load();
      onChanged();
      setBusy(false);
      return false;
    }
  };
  // Why "Approve variation" cannot open yet (the same check for the footer button and the ⋮ menu).
  const approveBlock = (x: VoDetail) =>
    !x.items.some((i) => i.is_work) ? "There is nothing to price: send it back to the surveyor or add a priced line" : x.totals.open ? `Confirm the price of ${plural(x.totals.open, "line")} first` : "";
  // What a line to price still needs: the quantity, a rate, or the Confirm click.
  const need = (it: VoItem) => (it.priced ? null : !(Number(it.qty) > 0) ? "qty" : it.amount === null ? "rate" : "confirm");
  // Refused "Approve variation": say why, mark the lines, scroll to the first one and put the cursor in its field.
  const blockApprove = (x: VoDetail) => {
    const miss = approveBlock(x);
    if (!miss) return false;
    const open = x.items.filter((i) => i.kind === "add" && i.result === "work" && !i.priced);
    toast.error(open.length ? `${miss}: see the marked ${open.length === 1 ? "line" : "lines"}` : miss);
    if (open.length) {
      setCheck(true);
      const first = open[0];
      const n = need(first);
      setTimeout(() => {
        document.getElementById(`vo-line-${first.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
        if (n === "qty" || n === "rate") (document.getElementById(`vo-${n}-${first.id}`) as HTMLInputElement | null)?.focus({ preventScroll: true });
      }, 80);
    }
    return true;
  };
  const base = `surveys/${surveyId}/variations/${voId}`;
  // Deleting a draft: the variation is gone, so do not load it again (that showed "Variation not found."); refresh the page and close.
  const removeDraft = async () => {
    setBusy(true);
    try {
      const res = await api.delete(base);
      toast.success(res.data.message);
      onChanged();
      onClose();
    } catch (e) {
      toast.error(apiMessage(e, "Could not delete the draft."));
      setBusy(false);
    }
  };
  const recall = () => run(() => api.post(`${base}/recall`), "Could not recall the variation.");
  const confirmAll = () => run(() => api.post(`${base}/confirm-all`), "Could not confirm the prices.");

  // the ⋮ menu of the Scope of Works can open the popup straight on one action
  useEffect(() => {
    if (!d || !action || started.current === d.variation.id) return;
    started.current = d.variation.id;
    if (action === "recall") recall();
    else if (action === "confirm_all") confirmAll();
    else if (action === "approve" && blockApprove(d)) return;
    else if (action === "pdf") setDoc({ kind: "vo", version: d.documents[0]?.version ?? 0, variationId: d.variation.id });
    else if (action === "omit" && d.omit_block) toast.error(d.omit_block);
    else setSub(action);
  }, [d, action]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!voId) return null;
  const done = () => {
    setSub(null);
    load();
    onChanged();
  };

  if (!d || !setup)
    return (
      <Dialog open onClose={onClose} fullWidth maxWidth="lg">
        <DialogContent sx={{ display: "grid", placeItems: "center", py: 8 }}>
          <CircularProgress size={28} />
        </DialogContent>
      </Dialog>
    );

  const v = d.variation;
  const st = v.status;
  const t = d.totals;
  const prep = st === "draft";
  const price = st === "review";
  const who = v.surveyor?.name ?? "the surveyor";
  const showSum = !(prep || st === "surveyor");
  const at = STEP_AT[st];

  const openEdit = () => {
    setForm({ title: v.title, description: v.description, surveyor_id: v.surveyor?.id ?? null, target_date: v.target_date ?? "" });
    setDetErr({});
    setEditing(true);
  };
  const saveDetails = async () => {
    const e = { title: form.title.trim() ? undefined : "Enter a title", description: form.description.trim() ? undefined : "Enter a description" };
    setDetErr(e);
    if (e.title || e.description) return;
    const ok = await run(
      () =>
        api.put(base, {
          title: form.title.trim(),
          description: form.description.trim(),
          target_date: form.target_date,
          ...(d.can.change_surveyor_in_details && form.surveyor_id ? { surveyor_id: form.surveyor_id } : {}),
        }),
      "Could not save the details.",
    );
    if (ok) setEditing(false);
  };
  const uploadFiles = (files: File[]) => {
    const fd = new FormData();
    files.forEach((f) => fd.append("files", f));
    run(() => api.post(`${base}/files`, fd, { headers: { "Content-Type": "multipart/form-data" } }), "Could not add the file.");
  };
  const removeFile = (id: number) => run(() => api.delete(`${base}/files/${id}`), "Could not remove the file.");
  const priceItem = (it: VoItem, body: Record<string, unknown>) =>
    run(() => api.put(`${base}/items/${it.id}`, body), "Could not save the line.");

  const banner: Record<string, { sev: "info" | "warning" | "success"; icon: React.ReactNode; body: React.ReactNode }> = {
    surveyor: {
      sev: "info",
      icon: <IconClock size={20} />,
      body: (
        <>
          <b>With {who}</b>
          {v.sent_at ? ` since ${dateTime(v.sent_at)}` : ""}. The surveyor checks the elements in the app (result, quantity, photos) and submits it to the QS. {t.checks - t.todo} of {t.checks} checked so far.
          {v.rework_note && (
            <>
              <br />
              <b>Sent back:</b> {v.rework_note}
            </>
          )}
          <br />
          <IconLock size={12} style={{ verticalAlign: "-1px" }} /> The list is locked while the surveyor has it.{" "}
          {d.can.recall ? (
            <>
              Nothing is checked yet, so you can <b>Change surveyor</b>, or <b>Recall to draft</b> to change the list.
            </>
          ) : (
            "Once it is submitted, the QS can add priced lines, omit, or send it back."
          )}
        </>
      ),
    },
    review: {
      sev: "info",
      icon: <IconCurrencyPound size={20} />,
      body: (
        <>
          <b>Submitted by {who}</b>
          {v.submitted_at ? ` ${dateTime(v.submitted_at)}` : ""}. Check the results, set the rates and confirm each line, then approve it. Lines with No works or Not accessible have no price.
        </>
      ),
    },
    approved: {
      sev: "success",
      icon: <IconCheck size={20} />,
      body: (
        <>
          Approved by {v.approved_by ?? "the QS"}
          {v.approved_at ? ` · ${dateTime(v.approved_at)}` : ""}. It is part of the current total.
          {d.client_approval && (
            <Box mt={1}>
              <ApprovalLine
                approval={d.client_approval}
                manage
                what={v.label}
                undoUrl={`${base}/client-approval`}
                showSow={false}
                onMark={() => setSub("client")}
                onChanged={() => {
                  load();
                  onChanged();
                }}
              />
            </Box>
          )}
        </>
      ),
    },
  };

  const resultCell = (it: VoItem) => {
    if (it.kind === "omit")
      return (
        <>
          <Chip size="small" color="error" variant="outlined" label="OMIT" />
          {it.omit_reason && (
            <Typography variant="caption" color="textSecondary" display="block">
              {it.omit_reason}
            </Typography>
          )}
        </>
      );
    if (it.price_only)
      return <Chip size="small" color="secondary" variant="outlined" label="Priced line" />;
    if (it.result === "pending") return <Chip size="small" variant="outlined" label={prep ? "To check" : "Waiting for the surveyor"} />;
    const m = RESULT[it.result];
    const extra = [it.result === "work" && it.qty !== null ? `${it.qty} ${unitLabel(it.unit)}` : "", it.result === "na" ? it.na_reason ?? "" : "", it.photos.length ? plural(it.photos.length, "photo") : ""]
      .filter(Boolean)
      .join(" · ");
    return (
      <>
        <Chip size="small" color={m.color} label={m.label} />
        {(extra || it.note) && (
          <Typography variant="caption" color="textSecondary" display="block">
            {extra}
            {it.note ? `${extra ? " · " : ""}“${it.note}”` : ""}
          </Typography>
        )}
        {!!it.photos.length && (
          <Box mt={0.5}>
            <PhotoThumbs photos={it.photos.map((p) => p.url ?? "Photo")} size={34} />
          </Box>
        )}
      </>
    );
  };

  return (
    <>
      <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="xl">
        <DialogTitle>
          <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
            <span>
              {v.label} · {v.title || "Untitled variation"}
            </span>
            <Chip size="small" color={VO_STATUS[st].color} label={v.status_label} />
            {st === "approved" && d.client_approval && <Chip size="small" variant="outlined" color={d.client_approval.approved ? "success" : "warning"} label={d.client_approval.approved ? "Client approved" : "Awaiting client"} />}
          </Stack>
          <Typography variant="body2" color="textSecondary">
            {d.survey.reference} · {d.survey.title}
            {d.survey.address ? ` · ${d.survey.address}` : ""} · opened by {v.created_by ?? "–"} · {longDate(v.created_at)}
          </Typography>
        </DialogTitle>
        <DialogContent dividers sx={{ bgcolor: "#fafbfc" }}>
          {/* steps */}
          <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap mb={2}>
            {STEPS.map((l, i) => {
              const isDone = i < at;
              const on = i === at;
              return (
                <React.Fragment key={l}>
                  {i > 0 && <Box sx={{ width: 28, height: 2, bgcolor: isDone || on ? "primary.main" : "divider" }} />}
                  <Stack direction="row" spacing={0.75} alignItems="center">
                    <Box sx={{ width: 22, height: 22, borderRadius: "50%", display: "grid", placeItems: "center", fontSize: 12, fontWeight: 700, bgcolor: isDone ? "success.main" : on ? "primary.main" : "grey.200", color: isDone || on ? "#fff" : "text.secondary" }}>
                      {isDone ? <IconCheck size={13} /> : i + 1}
                    </Box>
                    <Typography className="f-14" fontWeight={on ? 700 : 500} color={on || isDone ? "textPrimary" : "textSecondary"}>
                      {l}
                    </Typography>
                  </Stack>
                </React.Fragment>
              );
            })}
          </Stack>

          {st !== "draft" && (
            <Alert severity={banner[st].sev} icon={banner[st].icon} sx={{ mb: 2 }}>
              {banner[st].body}
            </Alert>
          )}

          <Grid container spacing={2} mb={2}>
            {/* details */}
            <Grid size={{ xs: 12, md: showSum ? 7 : 12 }}>
              <Paper variant="outlined" sx={{ p: 2, borderRadius: 2, height: "100%" }}>
                <Stack direction="row" alignItems="center" mb={1}>
                  <Typography fontWeight={700} flex={1}>
                    {editing ? "Edit details" : "Details"}
                  </Typography>
                  {editing ? (
                    <Stack direction="row" spacing={1}>
                      <Button size="small" color="inherit" onClick={() => setEditing(false)} disabled={busy}>
                        Cancel
                      </Button>
                      <Button size="small" variant="contained" startIcon={<IconCheck size={14} />} onClick={saveDetails} disabled={busy}>
                        Done
                      </Button>
                    </Stack>
                  ) : (
                    d.can.edit_details && (
                      <Button size="small" variant="outlined" startIcon={<IconEdit size={14} />} onClick={openEdit}>
                        Edit
                      </Button>
                    )
                  )}
                </Stack>
                {editing ? (
                  <Grid container spacing={1.5}>
                    <Grid size={12}>
                      <FormField label="Title *">
                        <CustomTextField
                          fullWidth
                          value={form.title}
                          error={!!detErr.title}
                          helperText={detErr.title}
                          onChange={(e: any) => {
                            setForm({ ...form, title: e.target.value.slice(0, 191) });
                            setDetErr({ ...detErr, title: undefined });
                          }}
                        />
                      </FormField>
                    </Grid>
                    <Grid size={12}>
                      <FormField label="Description *">
                        <CustomTextField
                          fullWidth
                          multiline
                          minRows={2}
                          value={form.description}
                          error={!!detErr.description}
                          helperText={detErr.description}
                          onChange={(e: any) => {
                            setForm({ ...form, description: e.target.value.slice(0, 5000) });
                            setDetErr({ ...detErr, description: undefined });
                          }}
                        />
                      </FormField>
                    </Grid>
                    <Grid size={{ xs: 12, sm: 6 }}>
                      <FormField label="Surveyor">
                        {d.can.change_surveyor_in_details ? (
                          <SearchSelect
                            noOptionsText={surveyors.length ? undefined : NO_SURVEYORS_TEXT}
                            options={surveyors.map((u) => ({ value: u.id, label: `${u.name}${u.id === d.survey.surveyor_id ? " (survey’s surveyor)" : ""}` }))}
                            value={form.surveyor_id ?? ""}
                            clearable={false}
                            onChange={(x) => setForm({ ...form, surveyor_id: x })}
                          />
                        ) : (
                          <CustomTextField fullWidth value={who} disabled />
                        )}
                      </FormField>
                    </Grid>
                    <Grid size={{ xs: 12, sm: 6 }}>
                      <FormField label="Target date (optional)">
                        <CustomTextField type="date" fullWidth value={form.target_date} onChange={(e: any) => setForm({ ...form, target_date: e.target.value })} />
                      </FormField>
                    </Grid>
                  </Grid>
                ) : (
                  <>
                    <Typography className="f-14" sx={{ whiteSpace: "pre-wrap" }} mb={1.5}>
                      {v.description || <span style={{ opacity: 0.6 }}>No description</span>}
                    </Typography>
                    <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "repeat(3, 1fr)" }, gap: 1.5 }}>
                      {[
                        ["Surveyor", who],
                        ["Target date", v.target_date ? longDate(v.target_date) : "–"],
                        ["Opened by", `${v.created_by ?? "–"} · ${longDate(v.created_at)}`],
                      ].map(([l, x]) => (
                        <Box key={l}>
                          <Typography variant="caption" color="textSecondary">
                            {l}
                          </Typography>
                          <Typography className="f-14">{x}</Typography>
                        </Box>
                      ))}
                    </Box>
                  </>
                )}
                <Box mt={1.5}>
                  <Typography variant="caption" color="textSecondary" display="block" mb={0.5}>
                    Supporting documents and photos
                  </Typography>
                  {v.files.length || d.can.files ? (
                    <FileChips
                      names={v.files.map((f) => f.name)}
                      urls={v.files.map((f) => f.url)}
                      onRemove={d.can.files && editing ? (i) => removeFile(v.files[i].id) : undefined}
                      onAdd={d.can.files ? () => fileRef.current?.click() : undefined}
                      busy={busy}
                    />
                  ) : (
                    <Typography className="f-14" color="textSecondary">
                      None
                    </Typography>
                  )}
                  <input ref={fileRef} type="file" multiple hidden accept=".pdf,.xlsx,.xls,.csv,image/*" onChange={(e) => pickFiles(e, uploadFiles)} />
                </Box>
              </Paper>
            </Grid>
            {/* approval summary */}
            {showSum && (
              <Grid size={{ xs: 12, md: 5 }}>
                <Paper variant="outlined" sx={{ p: 2, borderRadius: 2, height: "100%" }}>
                  <Typography fontWeight={700} mb={1}>
                    Approval summary
                  </Typography>
                  {[
                    ["Original Initial Scope", money(d.summary.initial)],
                    ["Previously approved variations", money(d.summary.approved_others)],
                  ].map(([l, x]) => (
                    <Stack key={l} direction="row" justifyContent="space-between" sx={{ py: 0.75, borderBottom: 1, borderColor: "divider" }}>
                      <Typography className="f-14">{l}</Typography>
                      <Typography className="f-14" fontWeight={700}>
                        {x}
                      </Typography>
                    </Stack>
                  ))}
                  <Stack direction="row" justifyContent="space-between" sx={{ py: 0.75, px: 1, mx: -1, borderBottom: 1, borderColor: "divider", bgcolor: "#f3e8ff", borderRadius: 1 }}>
                    <Box>
                      <Typography className="f-14" fontWeight={600}>
                        This variation ({v.label})
                      </Typography>
                      <Typography variant="caption" color="textSecondary">
                        {money(t.add)} added · {money(t.om)} omitted
                      </Typography>
                    </Box>
                    <Typography className="f-14" fontWeight={700} color={t.total < 0 ? "error" : "textPrimary"}>
                      {money(t.total)}
                    </Typography>
                  </Stack>
                  <Stack direction="row" justifyContent="space-between" sx={{ pt: 1 }}>
                    <Typography fontWeight={700}>{st === "approved" ? "Revised total (approved)" : "Proposed revised total"}</Typography>
                    <Typography fontWeight={700}>{money(d.summary.revised)}</Typography>
                  </Stack>
                  <Typography variant="caption" color="textSecondary" display="block" mt={1}>
                    Amounts include the {d.uplift}% project uplift.
                  </Typography>
                </Paper>
              </Grid>
            )}
          </Grid>

          {/* items */}
          <Paper variant="outlined" sx={{ borderRadius: 2, overflow: "hidden" }}>
            <Stack direction={{ xs: "column", md: "row" }} spacing={1} alignItems={{ md: "center" }} sx={{ p: 1.5, px: 2, borderBottom: 1, borderColor: "divider", bgcolor: "#fff" }}>
              <Box flex={1}>
                <Typography fontWeight={700}>{prep ? "Elements to check" : "Items"}</Typography>
                <Typography variant="caption" color="textSecondary">
                  {plural(d.items.length, "item")}
                  {st === "surveyor" ? ` · ${t.checks - t.todo} / ${t.checks} checked` : ""}
                  {price && t.open ? (
                    <Box component="span" sx={{ color: WARN_TEXT, fontWeight: 700 }}>
                      {" "}
                      · {t.open} to price
                    </Box>
                  ) : null}
                </Typography>
              </Box>
              <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                {prep && (
                  <Button variant="outlined" startIcon={d.items.some((i) => i.kind === "add") ? <IconEdit size={16} /> : <IconPlus size={16} />} onClick={() => setSub("elements")}>
                    {d.items.some((i) => i.kind === "add") ? "Add or edit elements" : "Add elements to check"}
                  </Button>
                )}
                {price && (
                  <Button variant="outlined" startIcon={<IconPlus size={16} />} onClick={() => setSub("priced")}>
                    Add priced line
                  </Button>
                )}
                {(prep || price) && (
                  <Tooltip title={d.omit_block}>
                    <span>
                      <Button variant="outlined" color="error" startIcon={<IconBan size={16} />} disabled={!d.can.omit} onClick={() => setSub("omit")}>
                        Omit from Initial Scope
                      </Button>
                    </span>
                  </Tooltip>
                )}
              </Stack>
            </Stack>
            <Box sx={{ overflowX: "auto", bgcolor: "#fff" }}>
              <Table size="small" sx={{ minWidth: 900, "& td": { verticalAlign: "top" } }}>
                <TableHead>
                  <TableRow>
                    <TableCell sx={{ fontWeight: 600 }}>Element</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>Work</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>{prep ? "Status" : "Surveyor result"}</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>Code</TableCell>
                    {!prep && (
                      <>
                        <TableCell sx={{ fontWeight: 600 }} align="right">
                          Qty
                        </TableCell>
                        <TableCell sx={{ fontWeight: 600 }} align="right">
                          Rate
                        </TableCell>
                        <TableCell sx={{ fontWeight: 600 }} align="right">
                          Amount
                        </TableCell>
                      </>
                    )}
                    <TableCell />
                  </TableRow>
                </TableHead>
                <TableBody>
                  {d.items.map((it) => {
                    const canP = price && it.kind === "add" && it.result === "work";
                    const removable = prep || (price && (it.kind === "omit" || it.price_only));
                    const n = canP ? need(it) : null;
                    const err = check ? n : null;
                    return (
                      <TableRow key={it.id} id={`vo-line-${it.id}`} sx={{ bgcolor: it.kind === "omit" ? "#fff5f5" : err ? "#fffaeb" : undefined, scrollMarginTop: 80 }}>
                        <TableCell sx={{ minWidth: 170 }}>
                          <Typography className="f-14" fontWeight={600}>
                            {it.element}
                          </Typography>
                          <Typography variant="caption" color="textSecondary">
                            {[it.room, it.group].filter(Boolean).join(" › ")}
                            {it.added_by === "app" ? " · added by the surveyor" : it.new_element && it.kind === "add" ? " · new element" : ""}
                          </Typography>
                        </TableCell>
                        <TableCell sx={{ minWidth: 180 }}>
                          <Typography className="f-14">{it.work_name}</Typography>
                          {prep && it.ask && (
                            <Typography variant="caption" color="textSecondary">
                              Check: {it.ask}
                            </Typography>
                          )}
                        </TableCell>
                        <TableCell sx={{ minWidth: 160 }}>{resultCell(it)}</TableCell>
                        <TableCell>
                          {it.code ? (
                            <Tooltip title={it.nhf ? `${it.nhf.short_name ?? ""} · ${it.nhf.sheet}` : "Not in NHF rates"}>
                              <Typography className="f-14" fontWeight={600} color={it.nhf || it.kind === "omit" ? "textPrimary" : WARN_TEXT}>
                                {it.code}
                              </Typography>
                            </Tooltip>
                          ) : (
                            <Typography className="f-14" color="textSecondary">
                              –
                            </Typography>
                          )}
                        </TableCell>
                        {!prep && (
                          <>
                            <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                              {canP ? (
                                <PriceInput
                                  id={`vo-qty-${it.id}`}
                                  value={it.qty}
                                  placeholder="Qty"
                                  suffix={unitLabel(it.unit)}
                                  disabled={busy}
                                  need={n === "qty"}
                                  error={err === "qty" ? "Enter the quantity" : null}
                                  onSave={(x) => priceItem(it, { qty: x })}
                                />
                              ) : it.is_work ? (
                                `${it.kind === "omit" ? "−" : ""}${it.qty ?? "–"} ${unitLabel(it.unit)}`
                              ) : (
                                "–"
                              )}
                            </TableCell>
                            <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                              {canP ? (
                                <>
                                  <PriceInput
                                    id={`vo-rate-${it.id}`}
                                    value={it.rate_source === "manual" ? it.rate : null}
                                    placeholder={it.nhf?.rate != null ? String(it.nhf.rate) : "Type the rate"}
                                    prefix="£"
                                    disabled={busy}
                                    need={n === "rate"}
                                    error={err === "rate" ? "Enter a rate" : null}
                                    onSave={(x) => priceItem(it, { rate: x })}
                                  />
                                  {err !== "rate" && (
                                    <Typography variant="caption" color={n === "rate" ? WARN_TEXT : "textSecondary"} display="block" fontWeight={n === "rate" ? 600 : 400}>
                                      {it.rate_source === "manual" ? "Manual rate" : it.rate_source === "nhf" ? "NHF rate · type to change" : "No rate yet · type it"}
                                    </Typography>
                                  )}
                                </>
                              ) : it.is_work ? (
                                money(it.rate)
                              ) : (
                                "–"
                              )}
                            </TableCell>
                            <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                              <Typography className="f-14" fontWeight={700} color={it.amount !== null && it.amount < 0 ? "error" : "textPrimary"}>
                                {it.is_work ? money(it.amount) : "–"}
                              </Typography>
                              {canP && !it.priced && <Chip size="small" color="warning" variant="outlined" label="To price" sx={{ mt: 0.5 }} />}
                            </TableCell>
                          </>
                        )}
                        <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                          {canP && !it.priced && (
                            <Tooltip title={it.amount === null ? "Add a quantity and a rate first" : ""}>
                              <span>
                                <Button
                                  size="small"
                                  variant="contained"
                                  startIcon={<IconCheck size={14} />}
                                  disabled={it.amount === null || busy}
                                  onClick={() => run(() => api.post(`${base}/items/${it.id}/confirm`), "Could not confirm the price.")}
                                >
                                  Confirm
                                </Button>
                              </span>
                            </Tooltip>
                          )}
                          {err === "confirm" && (
                            <Typography variant="caption" color="error" display="block" fontWeight={600} mt={0.5}>
                              Click Confirm
                            </Typography>
                          )}
                          {removable && (
                            <Tooltip title="Remove">
                              <IconButton size="small" color="error" disabled={busy} onClick={() => run(() => api.delete(`${base}/items/${it.id}`), "Could not remove the item.")}>
                                <IconTrash size={16} />
                              </IconButton>
                            </Tooltip>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                  {!d.items.length && (
                    <TableRow>
                      <TableCell colSpan={prep ? 5 : 8} sx={{ textAlign: "center", py: 4 }}>
                        <Typography color="textSecondary" className="f-14">
                          No elements yet. Use <b>Add elements to check</b>: area, element and the work to look at. The surveyor enters the quantity on site.
                        </Typography>
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </Box>
            <Box sx={{ p: 1.5, px: 2, borderTop: 1, borderColor: "divider", bgcolor: "#fff" }}>
              {prep || st === "surveyor" ? (
                <Typography variant="body2" color="textSecondary">
                  Prices are set after the surveyor’s check.
                </Typography>
              ) : (
                <Typography variant="body2">
                  {v.label} total <b style={{ color: t.total < 0 ? "#b42318" : undefined }}>{money(t.total)}</b>{" "}
                  <Typography component="span" variant="body2" color="textSecondary">
                    ({money(t.add)} added, {money(t.om)} omitted · rate × qty + {d.uplift}% uplift)
                  </Typography>
                </Typography>
              )}
            </Box>
          </Paper>

          {!!d.documents.length && (
            <Paper variant="outlined" sx={{ p: 1.5, px: 2, borderRadius: 2, mt: 2, display: "flex", alignItems: "center", gap: 1.5, flexWrap: "wrap" }}>
              <IconLock size={16} />
              <Typography className="f-14" flex={1}>
                <b>Document v{d.documents[0].version} issued</b> · {dateTime(d.documents[0].issued_at)}
                {d.documents[0].issued_by ? ` · ${d.documents[0].issued_by}` : ""} · locked: later changes to the survey do not alter it.
              </Typography>
              <Button size="small" variant="outlined" startIcon={<IconFileText size={14} />} onClick={() => setDoc({ kind: "vo", version: d.documents[0].version, variationId: v.id })}>
                View v{d.documents[0].version}
              </Button>
            </Paper>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 1.5, flexWrap: "wrap", gap: 1 }}>
          <Typography className="f-14" sx={{ mr: "auto" }}>
            {prep || st === "surveyor" ? "" : (
              <>
                {v.label} total <b>{money(t.total)}</b>
              </>
            )}
          </Typography>
          {d.can.delete && (
            <Button color="error" startIcon={<IconTrash size={16} />} onClick={() => setSub("delete")} disabled={busy}>
              Delete draft
            </Button>
          )}
          <Button variant="outlined" color="inherit" startIcon={<IconFileText size={16} />} onClick={() => setDoc({ kind: "vo", version: d.documents[0]?.version ?? 0, variationId: v.id })}>
            View PDF
          </Button>
          <Button color="inherit" onClick={onClose} disabled={busy}>
            Close
          </Button>
          {d.client_approval && !d.client_approval.approved && (
            <Button variant="contained" color="success" startIcon={<IconCheck size={16} />} onClick={() => setSub("client")}>
              Mark client approved
            </Button>
          )}
          {d.can.change_surveyor && (
            <Button variant="outlined" startIcon={<IconUser size={16} />} onClick={() => setSub("surveyor")} disabled={busy}>
              Change surveyor
            </Button>
          )}
          {d.can.recall && (
            <Button variant="outlined" startIcon={<IconArrowBackUp size={16} />} onClick={recall} disabled={busy}>
              Recall to draft
            </Button>
          )}
          {d.can.send && (
            <Button variant="contained" startIcon={<IconSend size={16} />} onClick={() => setSub("send")} disabled={busy}>
              Send to {who}
            </Button>
          )}
          {price && (
            <>
              {t.open > 0 && (
                <Button variant="outlined" startIcon={<IconCheck size={16} />} onClick={confirmAll} disabled={busy}>
                  Confirm all with a rate
                </Button>
              )}
              <Button variant="outlined" startIcon={<IconArrowsExchange size={16} />} onClick={() => setSub("rework")} disabled={busy}>
                Send back to surveyor
              </Button>
              <Button
                variant="contained"
                color="success"
                startIcon={<IconCheck size={16} />}
                disabled={busy}
                onClick={() => {
                  if (!blockApprove(d)) setSub("approve");
                }}
              >
                Approve variation
              </Button>
            </>
          )}
        </DialogActions>
      </Dialog>

      {/* sub popups: they return here */}
      {sub === "elements" && d.can.edit_elements && <ElementsDialog d={d} setup={setup} onClose={() => setSub(null)} onDone={done} />}
      {sub === "elements" && !d.can.edit_elements && <InfoOnce text={d.can.recall ? `${v.label} is with ${who}. Recall it to draft first to change the list.` : `${v.label} is locked: ${who} has started checking it.`} onDone={() => setSub(null)} />}
      {sub === "priced" && price && <PricedLinesDialog d={d} setup={setup} onClose={() => setSub(null)} onDone={done} />}
      {sub === "omit" && d.can.omit && <OmitDialog d={d} setup={setup} onClose={() => setSub(null)} onDone={done} />}
      {sub === "send" && d.can.send && <SendDialog d={d} onClose={() => setSub(null)} onDone={done} />}
      {sub === "surveyor" && d.can.change_surveyor && <SurveyorDialog d={d} surveyors={surveyors} onClose={() => setSub(null)} onDone={done} />}
      {sub === "rework" && d.can.rework && <ReworkDialog d={d} surveyors={surveyors} onClose={() => setSub(null)} onDone={done} />}
      {sub === "approve" && d.can.approve && <ApproveDialog d={d} onClose={() => setSub(null)} onDone={done} />}
      {sub === "client" && d.client_approval && !d.client_approval.approved && (
        <ClientApprovalDialog surveyId={surveyId} variation={{ id: v.id, label: v.label, title: v.title, total: t.total }} onClose={() => setSub(null)} onSaved={done} />
      )}
      {/* ⋮ › Undo client approval: ask first, as the popup's own Undo does */}
      <ConfirmDialog
        open={sub === "client_undo" && !!d.client_approval?.approved}
        title="Remove the client approval"
        confirmLabel="Remove"
        confirmColor="error"
        busy={busy}
        onClose={() => setSub(null)}
        onConfirm={async () => {
          if (await run(() => api.delete(`${base}/client-approval`), "Could not remove the client approval.")) setSub(null);
        }}
        message={
          <>
            Remove the client approval of <b>{v.label}</b>? It goes back to Awaiting client.
          </>
        }
      />
      <ConfirmDialog
        open={sub === "delete" && d.can.delete}
        title={`Delete draft ${v.label}?`}
        confirmLabel="Delete draft"
        confirmColor="error"
        busy={busy}
        onClose={() => setSub(null)}
        onConfirm={removeDraft}
        message={
          <>
            Delete{" "}
            <b>
              {v.label} · {v.title}
            </b>{" "}
            with its {plural(d.items.length, "item")}? The number is not reused. This cannot be undone.
          </>
        }
      />
      <DocViewer surveyId={surveyId} reference={d.survey.reference} doc={doc} onClose={() => setDoc(null)} />
    </>
  );
};

/** Shows a message once (an action that is not possible now), then clears itself. */
const InfoOnce: React.FC<{ text: string; onDone: () => void }> = ({ text, onDone }) => {
  useEffect(() => {
    toast.error(text);
    onDone();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
};

export default VariationDialog;
