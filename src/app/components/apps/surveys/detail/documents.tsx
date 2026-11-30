"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Grid, LinearProgress, Paper, Stack, Tooltip, Typography } from "@mui/material";
import { IconBook, IconCamera, IconCheck, IconCurrencyPound, IconDownload, IconEye, IconFileText, IconListDetails, IconLock } from "@tabler/icons-react";
import toast from "react-hot-toast";
import api from "@/utils/axios";
import Alert from "@/app/components/apps/surveys/shared/SurveyAlert";
import Chip from "@/app/components/apps/surveys/shared/SurveyChip";
import { apiMessage } from "../settings/nhf-rates/types";
import { SurveyDetail } from "../list/types";
import { DocKind, ReportSnap, SowSnap, VoSnap, docPage, sowCsv } from "./doc-html";
import { money } from "./scope";

// Survey page › Documents, the same as the demo: the Photo Survey Report and the Priced SOW of the Initial Scope
// (versions, view, preview changes, issue) and one row per variation. Issued versions are locked.

type Version = { version: number; issued_at: string; issued_by: string | null; summary: string | null; current: boolean; client_approved_on: string | null };
type DocInfo = { kind: DocKind; name: string; versions: Version[]; changed: boolean; can_issue: boolean; next_version: number };
type VoDoc = {
  id: number;
  label: string;
  title: string;
  status: string;
  client_approved_on: string | null;
  last: { version: number; issued_at: string; issued_by: string | null; summary: string | null } | null;
};
type DocsData = { status: string; completed: boolean; documents: DocInfo[]; variations: VoDoc[] };

const KIND_SUB: Record<DocKind, string> = { report: "Areas, works and photos · no prices", sow: "Codes, quantities, rates and totals", vo: "One variation" };
const VO_STATUS: Record<string, { label: string; color: "default" | "warning" | "secondary" | "success" }> = {
  draft: { label: "Draft", color: "default" },
  surveyor: { label: "With surveyor", color: "warning" },
  review: { label: "To price", color: "secondary" },
  approved: { label: "Approved", color: "success" },
};
const when = (d: string) => new Date(d).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
const day = (d: string) => new Date(`${d.slice(0, 10)}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

// ---------- one document (issued version or preview) ----------
type Viewed = { kind: DocKind; name: string; version: number; issued_at: string | null; superseded: boolean; since?: number | null; snapshot: ReportSnap | SowSnap | VoSnap };

/** doc.variationId: a variation document (VO-00n); version 0 = preview of the current data. */
export const DocViewer: React.FC<{ surveyId: number; reference: string; doc: { kind: DocKind; version: number; variationId?: number } | null; onClose: () => void }> = ({
  surveyId,
  reference,
  doc,
  onClose,
}) => {
  const [d, setD] = useState<Viewed | null>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    setD(null);
    if (!doc) return;
    api
      .get(doc.variationId ? `surveys/${surveyId}/variations/${doc.variationId}/document?version=${doc.version}` : `surveys/${surveyId}/documents/${doc.kind}?version=${doc.version}`)
      .then((res) => setD(res.data.data))
      .catch((e) => {
        toast.error(apiMessage(e, "Could not load the document."));
        onClose();
      });
  }, [doc, surveyId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!doc) return null;
  const meta = d ? { version: d.version, issued_at: d.issued_at, superseded: d.superseded } : null;
  const csv = () => {
    if (!d) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([sowCsv(d.snapshot as SowSnap)], { type: "text/csv;charset=utf-8" }));
    a.download = `${reference}_SOW${d.version ? `_v${d.version}` : "_draft"}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    toast.success("CSV downloaded (opens in Excel)");
  };
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="lg">
      <DialogTitle>
        <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
          <span>
            {d?.name ?? (doc.kind === "sow" ? "Priced SOW" : doc.kind === "vo" ? "Variation document" : "Photo Survey Report")} · {reference}
            {doc.version ? ` · v${doc.version}` : " · preview"}
          </span>
          {d && (d.version ? <Chip size="small" color={d.superseded ? "default" : "success"} label={d.superseded ? "Superseded" : "Issued · locked"} /> : <Chip size="small" color="warning" variant="outlined" label="Not issued" />)}
        </Stack>
        {d && !d.version && (
          <Typography variant="body2" color="textSecondary">
            {d.since ? `The changes since v${d.since}, not issued yet.` : "The document with the current data, not issued yet."}
          </Typography>
        )}
      </DialogTitle>
      <DialogContent dividers sx={{ p: 0, height: "75vh", bgcolor: "#e9edf3" }}>
        {d && meta ? (
          <iframe ref={frame} title="Document" srcDoc={docPage(d.kind, d.snapshot, meta)} style={{ border: 0, width: "100%", height: "100%", display: "block" }} />
        ) : (
          <Box sx={{ display: "grid", placeItems: "center", height: "100%" }}>
            <CircularProgress size={28} />
          </Box>
        )}
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 1.5 }}>
        <Button color="inherit" onClick={onClose}>
          Close
        </Button>
        {doc.kind === "sow" && (
          <Button variant="outlined" startIcon={<IconDownload size={16} />} disabled={!d} onClick={csv}>
            Download Excel (CSV)
          </Button>
        )}
        <Button variant="contained" startIcon={<IconFileText size={16} />} disabled={!d} onClick={() => frame.current?.contentWindow?.print()}>
          Print / Save as PDF
        </Button>
      </DialogActions>
    </Dialog>
  );
};

// ---------- the tab ----------
const DocBox: React.FC<{ info: DocInfo; completed: boolean; onView: (version: number) => void; onIssue: () => void }> = ({ info, completed, onView, onIssue }) => {
  const last = info.versions[0];
  return (
    <Paper variant="outlined" sx={{ p: 1.5, borderRadius: 2, height: "100%" }}>
      <Stack direction="row" spacing={1.25} alignItems="center">
        <Box sx={{ color: "primary.main", display: "flex" }}>{info.kind === "sow" ? <IconCurrencyPound size={18} /> : <IconCamera size={18} />}</Box>
        <Box flex={1} minWidth={0}>
          <Typography fontWeight={700} className="f-14">
            {info.name}
          </Typography>
          <Typography variant="caption" color="textSecondary">
            {KIND_SUB[info.kind]}
          </Typography>
        </Box>
        {last ? <Chip size="small" color="success" label={`v${last.version} issued`} /> : <Chip size="small" variant="outlined" label="Not issued" />}
      </Stack>
      {!!info.versions.length && (
        <Box sx={{ mt: 1.25, borderTop: 1, borderColor: "divider" }}>
          {info.versions.map((v) => (
            <Stack key={v.version} direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap sx={{ py: 0.75, borderBottom: 1, borderColor: "divider" }}>
              <Typography variant="body2" sx={{ flex: 1, minWidth: 180 }}>
                <b>v{v.version}</b> · {when(v.issued_at)}
                {v.issued_by ? ` · ${v.issued_by}` : ""}
                {v.summary ? ` · ${v.summary}` : ""}
              </Typography>
              {v.client_approved_on && <Chip size="small" color="success" variant="outlined" label={`Client approved · ${day(v.client_approved_on)}`} />}
              <Chip size="small" color={v.current ? "success" : "default"} label={v.current ? "Current" : "Superseded"} />
              <Button size="small" variant="outlined" color="inherit" startIcon={<IconEye size={14} />} onClick={() => onView(v.version)}>
                View
              </Button>
            </Stack>
          ))}
        </Box>
      )}
      <Stack direction="row" spacing={1} mt={1.25}>
        {info.changed && (
          <Tooltip title={last ? `Shows the changes since v${last.version}, not issued yet` : "Shows the document with the current data, not issued yet"}>
            <Button size="small" variant="outlined" color="inherit" startIcon={<IconEye size={14} />} onClick={() => onView(0)}>
              {last ? "Preview changes" : "Preview"}
            </Button>
          </Tooltip>
        )}
        <Tooltip title={info.can_issue ? "" : completed ? `No change since v${last?.version}` : "Approve the survey first"}>
          <span>
            <Button size="small" variant="contained" startIcon={<IconCheck size={14} />} disabled={!info.can_issue} onClick={onIssue}>
              Issue v{info.next_version}
            </Button>
          </span>
        </Tooltip>
      </Stack>
      {!completed ? (
        <Typography variant="caption" color="textSecondary" display="block" mt={0.75}>
          Can be issued after the survey is approved.
        </Typography>
      ) : last && !info.changed ? (
        <Typography variant="caption" color="textSecondary" display="block" mt={0.75}>
          No change since v{last.version}.
        </Typography>
      ) : null}
    </Paper>
  );
};

export const DocumentsTab: React.FC<{ s: SurveyDetail; onChanged: () => void }> = ({ s, onChanged }) => {
  const [d, setD] = useState<DocsData | null>(null);
  const [failed, setFailed] = useState(false);
  const [view, setView] = useState<{ kind: DocKind; version: number; variationId?: number } | null>(null);
  const [issue, setIssue] = useState<DocInfo | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await api.get(`surveys/${s.id}/documents`);
      setD(res.data.data);
    } catch (e) {
      setFailed(true);
      toast.error(apiMessage(e, "Could not load the documents."));
    }
  }, [s.id]);
  useEffect(() => {
    load();
  }, [load]);

  if (failed && !d) return <Typography color="textSecondary">Could not load the documents.</Typography>;
  if (!d) return <LinearProgress />;

  const doIssue = async () => {
    if (!issue) return;
    setBusy(true);
    try {
      const res = await api.post(`surveys/${s.id}/documents/${issue.kind}/issue`);
      toast.success(res.data.message);
      setIssue(null);
      await load();
      onChanged();
    } catch (e) {
      toast.error(apiMessage(e, "Could not issue the document."));
    }
    setBusy(false);
  };
  const issuedVos = d.variations.filter((v) => v.last).length;

  return (
    <Paper variant="outlined" sx={{ borderRadius: 2 }}>
      <Stack direction={{ xs: "column", sm: "row" }} spacing={1} alignItems={{ sm: "center" }} sx={{ px: 2, pt: 2 }}>
        <Typography variant="h6" fontWeight={700}>
          Documents
        </Typography>
        <Typography variant="body2" color="textSecondary" sx={{ ml: { sm: "auto" } }}>
          Issued versions are locked. A change after issue creates the next version.
        </Typography>
      </Stack>

      <Box sx={{ px: 2, pt: 1.5 }}>
        <Alert severity="info" icon={<IconBook size={20} />}>
          <b>How documents work</b>
          <Box component="ul" sx={{ m: 0, mt: 0.5, pl: 2.25, "& li": { my: 0.25 } }}>
            <li>
              <b>Photo Survey Report</b> and <b>Priced SOW</b> are for the <b>Initial Scope</b> (the survey). They are issued when the survey is approved.
            </li>
            <li>
              Each <b>variation</b> gets its own document when it is approved. It never changes the Initial Scope documents.
            </li>
            <li>
              <b>View</b> opens an issued version – it is locked. <b>Preview</b> appears only when there is something not issued yet (for example changes after Reopen review); it shows that data before it is issued.
            </li>
            <li>A change after issue (Reopen review) creates the next version, for example v2. The old version stays as superseded.</li>
          </Box>
        </Alert>
      </Box>

      <Grid container spacing={1.5} sx={{ p: 2 }}>
        {d.documents.map((info) => (
          <Grid key={info.kind} size={{ xs: 12, md: 6 }}>
            <DocBox info={info} completed={d.completed} onView={(version) => setView({ kind: info.kind, version })} onIssue={() => setIssue(info)} />
          </Grid>
        ))}
      </Grid>

      {/* variations: one document each, issued when the variation is approved */}
      <Box sx={{ px: 2, pb: 2 }}>
        <Paper variant="outlined" sx={{ p: 1.5, borderRadius: 2 }}>
          <Stack direction="row" spacing={1.25} alignItems="center">
            <Box sx={{ color: "primary.main", display: "flex" }}>
              <IconListDetails size={18} />
            </Box>
            <Box flex={1}>
              <Typography fontWeight={700} className="f-14">
                Variations
              </Typography>
              <Typography variant="caption" color="textSecondary">
                One document per variation · issued and locked when it is approved
              </Typography>
            </Box>
            {!!issuedVos && <Chip size="small" color="success" label={`${issuedVos} issued`} />}
          </Stack>
          {d.variations.length ? (
            <Box sx={{ mt: 1.25, borderTop: 1, borderColor: "divider" }}>
              {d.variations.map((v) => {
                const st = VO_STATUS[v.status] ?? { label: v.status, color: "default" as const };
                return (
                  <Stack key={v.id} direction="row" spacing={1} alignItems="center" sx={{ py: 1, borderBottom: 1, borderColor: "divider", "&:last-child": { borderBottom: 0 } }}>
                    <Box flex={1} minWidth={0}>
                      <Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap" useFlexGap>
                        <Typography className="f-14">
                          <b>{v.label}</b> · {v.title}
                        </Typography>
                        <Chip size="small" color={st.color} label={st.label} />
                        {v.client_approved_on ? (
                          <Chip size="small" color="success" variant="outlined" label={`Client approved · ${day(v.client_approved_on)}`} />
                        ) : v.status === "approved" ? (
                          <Chip size="small" color="warning" variant="outlined" label="Awaiting client" />
                        ) : null}
                      </Stack>
                      <Typography variant="caption" color="textSecondary">
                        {v.last
                          ? `v${v.last.version} issued · ${when(v.last.issued_at)}${v.last.issued_by ? ` · ${v.last.issued_by}` : ""}${v.last.summary ? ` · ${v.last.summary}` : ""}`
                          : v.status === "draft"
                            ? "Draft – not sent yet"
                            : "Issued when this variation is approved"}
                      </Typography>
                    </Box>
                    <Button size="small" variant="outlined" color="inherit" startIcon={<IconEye size={14} />} onClick={() => setView({ kind: "vo", version: v.last?.version ?? 0, variationId: v.id })}>
                      {v.last ? `View v${v.last.version}` : "Preview"}
                    </Button>
                  </Stack>
                );
              })}
            </Box>
          ) : (
            <Typography variant="body2" color="textSecondary" mt={1.25}>
              No variations yet. When a variation is approved, its document appears here.
            </Typography>
          )}
        </Paper>
      </Box>

      <DocViewer surveyId={s.id} reference={s.reference} doc={view} onClose={() => setView(null)} />

      <Dialog open={!!issue} onClose={() => setIssue(null)} fullWidth maxWidth="xs">
        {issue && (
          <>
            <DialogTitle>
              Issue {issue.name} v{issue.next_version}
            </DialogTitle>
            <DialogContent>
              <Typography className="f-14">
                Issue <b>
                  {issue.name} v{issue.next_version}
                </b>{" "}
                for <b>{s.reference}</b>?
              </Typography>
              {issue.kind === "sow" && s.scope && (
                <Box sx={{ display: "grid", gridTemplateColumns: "1fr auto", rowGap: 0.75, mt: 1.5 }}>
                  <Typography className="f-14" color="textSecondary">
                    Priced lines
                  </Typography>
                  <Typography className="f-14">{s.scope.initial.items}</Typography>
                  <Typography className="f-14" color="textSecondary">
                    Total ex VAT
                  </Typography>
                  <Typography className="f-14" fontWeight={700}>
                    {money(s.scope.initial.total)}
                  </Typography>
                </Box>
              )}
              <Alert severity="info" icon={<IconLock size={18} />} sx={{ mt: 1.5 }}>
                The issued version is locked and cannot be changed. {issue.next_version > 1 ? `v${issue.next_version - 1} stays in the list as superseded.` : "A later change creates v2."}
              </Alert>
            </DialogContent>
            <DialogActions>
              <Button color="inherit" onClick={() => setIssue(null)}>
                Cancel
              </Button>
              <Button variant="contained" disabled={busy} startIcon={busy ? <CircularProgress size={14} color="inherit" /> : <IconCheck size={16} />} onClick={doIssue}>
                Issue v{issue.next_version}
              </Button>
            </DialogActions>
          </>
        )}
      </Dialog>
    </Paper>
  );
};
