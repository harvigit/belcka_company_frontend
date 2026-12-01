"use client";

import React, { useEffect, useRef, useState } from "react";
import { Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Grid, IconButton, Link, Stack, Tooltip, Typography } from "@mui/material";
import { IconCheck, IconFileText, IconUpload, IconX } from "@tabler/icons-react";
import toast from "react-hot-toast";
import api from "@/utils/axios";
import CustomTextField from "@/app/components/forms/theme-elements/CustomTextField";
import FormField from "@/app/components/apps/inventory-new/shared/FormField";
import ConfirmDialog from "@/app/components/apps/inventory-new/shared/ConfirmDialog";
import Chip from "@/app/components/apps/surveys/shared/SurveyChip";
import { apiMessage } from "../settings/nhf-rates/types";
import { SurveyDetail } from "../list/types";
import { money } from "./scope";
import { ApprovalRecord } from "./variations/types";

// The client does not log in: the office records the client's approval (Mark client approved), with the date, who
// approved, a note and optional proof (the email, a signed order or a photo). Undo removes it.

const PROOF_ACCEPT = ".pdf,.eml,.msg,image/*";
const PROOF_MAX = 20 * 1024 * 1024;
const localToday = () => new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD in the user's time zone
const day = (d?: string | null) => (d ? new Date(`${d.slice(0, 10)}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "");

type Info = { reference: string; sowVersion?: number | null; total?: number | null };

/** "Record client approval" popup. When opened from the list, it loads the survey for the SOW version and value. */
/** variation: record the approval of an approved variation (VO-00n) instead of the Priced SOW. */
export const ClientApprovalDialog: React.FC<{
  surveyId: number | null;
  info?: Info;
  variation?: { id: number; label: string; title: string; total: number | null };
  onClose: () => void;
  onSaved: () => void;
}> = ({ surveyId, info, variation, onClose, onSaved }) => {
  const [loaded, setLoaded] = useState<Info | null>(null);
  const [date, setDate] = useState(localToday());
  const [by, setBy] = useState("");
  const [note, setNote] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [err, setErr] = useState<{ date?: string; file?: string }>({});
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!surveyId) return;
    setDate(localToday());
    setBy("");
    setNote("");
    setFile(null);
    setErr({});
    setLoaded(info ?? null);
    if (!info && !variation)
      api
        .get(`surveys/${surveyId}`)
        .then((res) => {
          const s: SurveyDetail = res.data.data;
          setLoaded({ reference: s.reference, sowVersion: s.scope?.initial.sow?.version ?? null, total: s.scope?.initial.total ?? null });
        })
        .catch(() => setLoaded({ reference: "" }));
  }, [surveyId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!surveyId) return null;
  const x = loaded;
  const pick = (f?: File | null) => {
    if (!f) return;
    if (f.size > PROOF_MAX) return setErr((e) => ({ ...e, file: "The file is too large (max 20 MB)." }));
    setErr((e) => ({ ...e, file: undefined }));
    setFile(f);
  };
  const save = async () => {
    if (!date) return setErr({ date: "Choose the date" });
    if (date > localToday()) return setErr({ date: "The date cannot be in the future" });
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append("approved_on", date);
      if (by.trim()) fd.append("approved_by_name", by.trim());
      if (note.trim()) fd.append("note", note.trim());
      if (file) fd.append("file", file);
      const url = variation ? `surveys/${surveyId}/variations/${variation.id}/client-approval` : `surveys/${surveyId}/client-approval`;
      const res = await api.post(url, fd, { headers: { "Content-Type": "multipart/form-data" } });
      toast.success(res.data.message);
      onSaved();
    } catch (e) {
      toast.error(apiMessage(e, "Could not record the client approval."));
    }
    setBusy(false);
  };

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>Record client approval{variation ? ` · ${variation.label}` : x?.reference ? ` · ${x.reference}` : ""}</DialogTitle>
      <DialogContent>
        <Typography color="textSecondary" className="f-14" mb={2}>
          {variation ? (
            <>
              Record that the client approved{" "}
              <b>
                {variation.label} · {variation.title}
              </b>
              {variation.total !== null ? ` (${money(variation.total)})` : ""}. Use it when the client confirmed by email, phone or a signed order.
            </>
          ) : (
            <>
          Record that the client approved the Priced SOW{x?.sowVersion ? ` v${x.sowVersion}` : ""}
          {x?.reference ? (
            <>
              {" "}
              of <b>{x.reference}</b>
            </>
          ) : null}
          {x?.total !== undefined && x?.total !== null ? ` (${money(x.total)})` : ""}. Use it when the client confirmed by email, phone or a signed order.
            </>
          )}
        </Typography>
        <Grid container spacing={2}>
          <Grid size={{ xs: 12, sm: 6 }}>
            <FormField label="Approved on *">
              <CustomTextField
                type="date"
                fullWidth
                value={date}
                inputProps={{ max: localToday() }}
                onChange={(e: any) => {
                  setDate(e.target.value);
                  setErr((v) => ({ ...v, date: undefined }));
                }}
                error={!!err.date}
                helperText={err.date}
              />
            </FormField>
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <FormField label="Approved by (optional)">
              <CustomTextField fullWidth value={by} placeholder="e.g. L. Morgan, Camden Council" onChange={(e: any) => setBy(e.target.value.slice(0, 191))} />
            </FormField>
          </Grid>
          <Grid size={12}>
            <FormField label="Note (optional)">
              <CustomTextField fullWidth value={note} placeholder="e.g. Approved by email on 26 Nov" onChange={(e: any) => setNote(e.target.value.slice(0, 2000))} />
            </FormField>
          </Grid>
          <Grid size={12}>
            <FormField label="Proof (optional)">
              {file ? (
                <Stack direction="row" spacing={1} alignItems="center" sx={{ border: 1, borderColor: "divider", borderRadius: 2, px: 1.5, py: 0.75 }}>
                  <IconFileText size={16} />
                  <Typography className="f-14" noWrap flex={1}>
                    {file.name}
                  </Typography>
                  <Tooltip title="Remove">
                    <IconButton size="small" onClick={() => setFile(null)}>
                      <IconX size={16} />
                    </IconButton>
                  </Tooltip>
                </Stack>
              ) : (
                <Button variant="outlined" color="inherit" startIcon={<IconUpload size={16} />} onClick={() => fileRef.current?.click()} sx={{ borderStyle: "dashed" }}>
                  Upload the email, PDF or a photo
                </Button>
              )}
              {err.file && (
                <Typography variant="caption" color="error" display="block">
                  {err.file}
                </Typography>
              )}
              <input
                ref={fileRef}
                type="file"
                accept={PROOF_ACCEPT}
                hidden
                onChange={(e) => {
                  pick(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </FormField>
          </Grid>
        </Grid>
      </DialogContent>
      <DialogActions>
        <Button color="inherit" onClick={onClose}>
          Cancel
        </Button>
        <Button variant="contained" color="success" disabled={busy} startIcon={busy ? <CircularProgress size={14} color="inherit" /> : <IconCheck size={16} />} onClick={save}>
          Save client approval
        </Button>
      </DialogActions>
    </Dialog>
  );
};

/** One line about a recorded client approval: approved (who, note, proof, Undo) or awaiting (Mark client approved). */
export const ApprovalLine: React.FC<{
  approval: ApprovalRecord;
  manage: boolean;
  /** e.g. "SRV-2026-0012" or "VO-001", for the Undo question */
  what: string;
  undoUrl: string;
  showSow?: boolean;
  onMark: () => void;
  onChanged: () => void;
}> = ({ approval: ca, manage, what, undoUrl, showSow = true, onMark, onChanged }) => {
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!ca.approved)
    return (
      <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
        <Chip size="small" color="warning" variant="outlined" label="Awaiting client" />
        {manage && (
          <Button size="small" variant="contained" color="success" startIcon={<IconCheck size={14} />} onClick={onMark}>
            Mark client approved
          </Button>
        )}
      </Stack>
    );
  const undo = async () => {
    setBusy(true);
    try {
      const res = await api.delete(undoUrl);
      toast.success(res.data.message);
      setAsk(false);
      onChanged();
    } catch (e) {
      toast.error(apiMessage(e, "Could not remove the client approval."));
    }
    setBusy(false);
  };
  return (
    <Box>
      <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
        <Chip size="small" color="success" label={`Client approved · ${day(ca.approved_on)}`} />
        <Typography variant="caption" color="textSecondary">
          {[
            ca.approved_by_name && `by ${ca.approved_by_name}`,
            ca.note && `“${ca.note}”`,
            showSow && ca.document_version && `Priced SOW v${ca.document_version}`,
            ca.recorded_by && `recorded by ${ca.recorded_by}`,
          ]
            .filter(Boolean)
            .join(" · ")}
        </Typography>
        {ca.file_url && (
          <Link href={ca.file_url} target="_blank" rel="noopener" variant="caption" sx={{ display: "inline-flex", alignItems: "center", gap: 0.5 }}>
            <IconFileText size={13} />
            {ca.file_name ?? "Proof"}
          </Link>
        )}
        {manage && (
          <Link component="button" type="button" variant="caption" color="error" onClick={() => setAsk(true)}>
            Undo
          </Link>
        )}
      </Stack>
      <ConfirmDialog
        open={ask}
        title="Remove the client approval"
        confirmLabel="Remove"
        confirmColor="error"
        busy={busy}
        onClose={() => setAsk(false)}
        onConfirm={undo}
        message={
          <>
            Remove the client approval of <b>{what}</b> recorded on {day(ca.approved_on)}? It goes back to Awaiting client.
          </>
        }
      />
    </Box>
  );
};

/** The survey's (Initial Scope) client approval line in the Overview. */
export const ClientApprovalLine: React.FC<{ s: SurveyDetail; manage: boolean; onMark: () => void; onChanged: () => void }> = ({ s, manage, onMark, onChanged }) =>
  s.client_approval ? <ApprovalLine approval={s.client_approval} manage={manage} what={s.reference} undoUrl={`surveys/${s.id}/client-approval`} onMark={onMark} onChanged={onChanged} /> : null;
