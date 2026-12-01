"use client";

import React, { useEffect, useRef, useState } from "react";
import { Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Grid, Link, Paper, Stack, Typography } from "@mui/material";
import { IconArrowLeft, IconChevronRight, IconSend } from "@tabler/icons-react";
import toast from "react-hot-toast";
import api from "@/utils/axios";
import CustomTextField from "@/app/components/forms/theme-elements/CustomTextField";
import FormField from "@/app/components/apps/inventory-new/shared/FormField";
import Alert from "@/app/components/apps/surveys/shared/SurveyAlert";
import { SearchSelect } from "@/app/components/apps/surveys/shared/SearchSelect";
import { apiMessage } from "../../settings/nhf-rates/types";
import { ElRow, ElementRows, checkRows, filledCount, newRow } from "./ElementRows";
import { FileChips, pickFiles } from "./files";
import { VoSetup, plural } from "./types";
import { NO_SURVEYORS_TEXT } from "../../list/types";

type Surveyor = { id: number; name: string };

// New variation, the same as the demo: 1 Details (title, why, surveyor, target date, documents) → 2 Elements to check.
// Save as draft, or Create & send it to the surveyor's app.
const NewVariation: React.FC<{
  open: boolean;
  survey: { id: number; reference: string; title: string; surveyor_id: number | null };
  surveyors: Surveyor[];
  onClose: () => void;
  onCreated: (id: number) => void;
}> = ({ open, survey, surveyors, onClose, onCreated }) => {
  const [setup, setSetup] = useState<VoSetup | null>(null);
  const [step, setStep] = useState(1);
  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");
  const [surveyorId, setSurveyorId] = useState<number | null>(null);
  const [target, setTarget] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [rows, setRows] = useState<ElRow[]>([]);
  const [err, setErr] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<"" | "draft" | "send">("");
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setStep(1);
    setTitle("");
    setDesc("");
    setSurveyorId(survey.surveyor_id && surveyors.some((u) => u.id === survey.surveyor_id) ? survey.surveyor_id : null);
    setTarget("");
    setFiles([]);
    setErr({});
    setSetup(null);
    api
      .get(`surveys/${survey.id}/variations/setup`)
      .then((res) => {
        setSetup(res.data.data);
        setRows([newRow(res.data.data.areas)]);
      })
      .catch((e) => {
        toast.error(apiMessage(e, "Could not open the variation."));
        onClose();
      });
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!open) return null;
  const who = surveyors.find((u) => u.id === surveyorId)?.name ?? "the surveyor";
  const n = filledCount(rows);
  const next = () => {
    const e: Record<string, string> = {};
    if (!title.trim()) e.title = "Enter a title";
    if (!desc.trim()) e.desc = "Describe why this variation is needed";
    if (!surveyorId) e.surveyor = "Choose the surveyor who checks it";
    setErr(e);
    if (!Object.keys(e).length) setStep(2);
  };
  const save = async (send: boolean) => {
    if (!setup) return;
    const list = checkRows(setup.areas, rows, false, setRows);
    if (!list) return;
    if (send && !list.length) return setErr({ items: "Add at least one element for the surveyor to check, or save it as a draft" });
    setErr({});
    setBusy(send ? "send" : "draft");
    try {
      const res = await api.post(`surveys/${survey.id}/variations`, { title: title.trim(), description: desc.trim(), surveyor_id: surveyorId, target_date: target || undefined, rows: list, send });
      const id = res.data.data.id;
      if (files.length) {
        const fd = new FormData();
        files.forEach((f) => fd.append("files", f));
        await api.post(`surveys/${survey.id}/variations/${id}/files`, fd, { headers: { "Content-Type": "multipart/form-data" } }).catch((e) => toast.error(apiMessage(e, "The documents were not added. Add them again from the variation.")));
      }
      toast.success(res.data.message);
      onCreated(id);
    } catch (e) {
      toast.error(apiMessage(e, "Could not create the variation."));
    }
    setBusy("");
  };

  const stepper = (
    <Stack direction="row" spacing={1} alignItems="center" mb={2}>
      {["Details", "Elements to check"].map((l, i) => {
        const on = step === i + 1;
        const done = step > i + 1;
        return (
          <React.Fragment key={l}>
            {i > 0 && <Box sx={{ flex: "0 0 32px", height: 2, bgcolor: done || on ? "primary.main" : "divider" }} />}
            <Stack direction="row" spacing={0.75} alignItems="center">
              <Box sx={{ width: 22, height: 22, borderRadius: "50%", display: "grid", placeItems: "center", fontSize: 12, fontWeight: 700, bgcolor: on || done ? "primary.main" : "grey.200", color: on || done ? "#fff" : "text.secondary" }}>
                {done ? "✓" : i + 1}
              </Box>
              <Typography className="f-14" fontWeight={on ? 700 : 500} color={on ? "textPrimary" : "textSecondary"}>
                {l}
              </Typography>
            </Stack>
          </React.Fragment>
        );
      })}
    </Stack>
  );

  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth={step === 1 ? "md" : "xl"}>
      <DialogTitle>New variation{setup ? ` · ${setup.next_label}` : ""}</DialogTitle>
      <DialogContent dividers>
        {!setup ? (
          <Box sx={{ display: "grid", placeItems: "center", py: 6 }}>
            <CircularProgress size={26} />
          </Box>
        ) : step === 1 ? (
          <>
            {stepper}
            <Typography variant="body2" color="textSecondary" mb={2}>
              {survey.reference} · {survey.title}
            </Typography>
            <Grid container spacing={2}>
              <Grid size={12}>
                <FormField label="Title *">
                  <CustomTextField fullWidth autoFocus value={title} placeholder="e.g. Bathroom fan and door repairs" onChange={(e: any) => setTitle(e.target.value.slice(0, 191))} error={!!err.title} helperText={err.title} />
                </FormField>
              </Grid>
              <Grid size={12}>
                <FormField label="Description *">
                  <CustomTextField
                    fullWidth
                    multiline
                    minRows={3}
                    value={desc}
                    placeholder="Why this variation is needed, e.g. site report 25 Nov: bathroom fan not working"
                    onChange={(e: any) => setDesc(e.target.value.slice(0, 5000))}
                    error={!!err.desc}
                    helperText={err.desc}
                  />
                </FormField>
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <FormField label="Surveyor *">
                  <SearchSelect
                    noOptionsText={surveyors.length ? undefined : NO_SURVEYORS_TEXT}
                    options={surveyors.map((u) => ({ value: u.id, label: `${u.name}${u.id === survey.surveyor_id ? " (survey’s surveyor)" : ""}` }))}
                    value={surveyorId ?? ""}
                    placeholder="Choose…"
                    onChange={(v) => setSurveyorId(v)}
                    error={!!err.surveyor}
                    helperText={err.surveyor ?? (survey.surveyor_id ? "The variation goes to this surveyor’s app. Choose someone else if needed." : "Choose who checks the variation.")}
                  />
                </FormField>
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <FormField label="Target date (optional)">
                  <CustomTextField type="date" fullWidth value={target} onChange={(e: any) => setTarget(e.target.value)} />
                </FormField>
              </Grid>
              <Grid size={12}>
                <FormField label="Supporting documents and photos (optional)">
                  <FileChips names={files.map((f) => f.name)} onRemove={(i) => setFiles(files.filter((_, k) => k !== i))} onAdd={() => fileRef.current?.click()} />
                  <Typography variant="caption" color="textSecondary">
                    For example the site report or photos from the property manager.
                  </Typography>
                  <input ref={fileRef} type="file" multiple hidden accept={".pdf,.xlsx,.xls,.csv,image/*"} onChange={(e) => pickFiles(e, (list) => setFiles([...files, ...list]))} />
                </FormField>
              </Grid>
            </Grid>
          </>
        ) : (
          <>
            {stepper}
            <Paper variant="outlined" sx={{ p: 1.5, borderRadius: 2, mb: 1.5, display: "flex", gap: 1.5, alignItems: "baseline", flexWrap: "wrap" }}>
              <Typography fontWeight={700}>{title}</Typography>
              <Typography variant="body2" color="textSecondary" sx={{ flex: 1, minWidth: 200 }} noWrap>
                {desc}
              </Typography>
              <Link component="button" type="button" className="f-14" onClick={() => setStep(1)}>
                Edit details
              </Link>
            </Paper>
            <Typography variant="body2" color="textSecondary" mb={1.5}>
              List what {who} should check on site. The surveyor enters the result, quantity and photos in the app; the QS prices it after.
            </Typography>
            <ElementRows areas={setup.areas} rows={rows} setRows={setRows} />
            {err.items && (
              <Alert severity="error" sx={{ mt: 1.5 }}>
                {err.items}
              </Alert>
            )}
          </>
        )}
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 1.5 }}>
        {step === 1 ? (
          <>
            <Button color="inherit" onClick={onClose}>
              Cancel
            </Button>
            <Button variant="contained" endIcon={<IconChevronRight size={16} />} disabled={!setup} onClick={next}>
              Next: elements to check
            </Button>
          </>
        ) : (
          <>
            <Button color="inherit" startIcon={<IconArrowLeft size={16} />} onClick={() => setStep(1)} disabled={!!busy}>
              Back
            </Button>
            <Box flex={1} />
            <Button variant="outlined" disabled={!!busy} onClick={() => save(false)} startIcon={busy === "draft" ? <CircularProgress size={14} /> : undefined}>
              Save as draft
            </Button>
            <Button variant="contained" disabled={!!busy} onClick={() => save(true)} startIcon={busy === "send" ? <CircularProgress size={14} color="inherit" /> : <IconSend size={16} />}>
              Create &amp; send to {who}
              {n ? ` · ${plural(n, "element")}` : ""}
            </Button>
          </>
        )}
      </DialogActions>
    </Dialog>
  );
};

export default NewVariation;
