"use client";

import React, { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Autocomplete,
  Box,
  Button,
  Checkbox,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Grid,
  InputAdornment,
  LinearProgress,
  Link,
  Paper,
  Stack,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from "@mui/material";
import { IconArrowLeft, IconArrowsExchange, IconBan, IconCheck, IconChevronRight, IconCurrencyPound, IconEdit, IconEye, IconSearch } from "@tabler/icons-react";
import toast from "react-hot-toast";
import api from "@/utils/axios";
import CustomTextField from "@/app/components/forms/theme-elements/CustomTextField";
import FormField from "@/app/components/apps/inventory-new/shared/FormField";
import { StatTile } from "@/app/components/apps/vehicles/shared/common";
import { PhotoThumbs } from "@/app/components/apps/vehicles/shared";
import Alert from "@/app/components/apps/surveys/shared/SurveyAlert";
import Chip from "@/app/components/apps/surveys/shared/SurveyChip";
import { WARN_TEXT } from "@/app/components/apps/surveys/shared/colors";
import { Highlight, matchGroup, queryWords } from "@/app/components/apps/surveys/shared/Highlight";
import { SearchSelect } from "@/app/components/apps/surveys/shared/SearchSelect";
import { unitLabel, uomOptions, useUnits } from "@/app/components/apps/surveys/shared/units";
import { apiMessage } from "../settings/nhf-rates/types";
import { NhfHit } from "../settings/templates/types";
import { InspectionData } from "../list/types";
import { QsDetail, QsLine, gbp } from "../qs/types";
import { NoteDialog } from "../qs/NoteDialog";
import { useInstantToggle } from "@/app/components/apps/surveys/shared/useInstantToggle";

// Survey page › QS pricing, the same as the demo: status bar with the actions, totals, what is left,
// then one table (a row per work). Edit opens the line: the surveyor's evidence on the left, the price on the right.

type Filter = "all" | "pending" | "norate" | "approved" | "excluded";
const FILTERS: [Filter, string][] = [
  ["all", "All"],
  ["pending", "To review"],
  ["norate", "No rate"],
  ["approved", "Approved"],
  ["excluded", "Excluded"],
];
const match: Record<Filter, (l: QsLine) => boolean> = {
  all: () => true,
  pending: (l) => l.status === "pending",
  norate: (l) => l.status !== "excluded" && l.rate === null,
  approved: (l) => l.status === "approved",
  excluded: (l) => l.status === "excluded",
};
const round2 = (n: number) => Math.round(n * 100) / 100;
const qtyText = (q: number | null, u: string | null) => (q === null ? "–" : `${q.toLocaleString("en-GB")} ${unitLabel(u)}`);
const noRate = (l: QsLine) => l.status === "pending" && l.amount === null;
const pickable = (l: QsLine) => l.status === "pending" && l.amount !== null;
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

// status of a line: dot + text (To review / No rate / Approved / Excluded)
const LINE_STATE = {
  pending: { label: "To review", color: "warning.main" },
  norate: { label: "No rate", color: WARN_TEXT },
  approved: { label: "Approved", color: "success.main" },
  excluded: { label: "Excluded", color: "text.disabled" },
} as const;
const lineState = (l: QsLine) => LINE_STATE[noRate(l) ? "norate" : l.status];
const LineStatus: React.FC<{ l: QsLine }> = ({ l }) => {
  const m = lineState(l);
  return (
    <Stack direction="row" spacing={0.75} alignItems="center" sx={{ whiteSpace: "nowrap" }}>
      <Box sx={{ width: 8, height: 8, borderRadius: "50%", backgroundColor: m.color, flexShrink: 0 }} />
      <Typography className="f-14" fontWeight={500}>
        {m.label}
      </Typography>
    </Stack>
  );
};
const statusChip = (l: QsLine) =>
  l.status === "approved" ? (
    <Chip size="small" color="success" label="Approved" />
  ) : l.status === "excluded" ? (
    <Chip size="small" label="Excluded" />
  ) : (
    <Chip size="small" color="warning" variant="outlined" label={noRate(l) ? "No rate" : "To review"} />
  );

// ---------- one line: evidence + pricing ----------
const LineDialog: React.FC<{
  d: QsDetail;
  itemId: number | null;
  ro: boolean;
  busy: boolean;
  onStep: (itemId: number) => void;
  onClose: () => void;
  onSave: (itemId: number, body: Record<string, unknown>, quiet?: boolean) => Promise<boolean>;
}> = ({ d, itemId, ro, busy, onStep, onClose, onSave }) => {
  const { codes } = useUnits();
  const L = d.lines;
  const i = L.findIndex((x) => x.item_id === itemId);
  const l = i >= 0 ? L[i] : null;
  const [qty, setQty] = useState("");
  const [qtyErr, setQtyErr] = useState("");
  const [rate, setRate] = useState("");
  const [changeCode, setChangeCode] = useState(false);
  const [codeText, setCodeText] = useState("");
  const [hits, setHits] = useState<NhfHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [excluding, setExcluding] = useState(false);
  const deciding = useRef(false);

  // fields follow the saved line (after each save, or when moving to another line)
  useEffect(() => {
    if (!l) return;
    setQty(l.qty === null ? "" : String(l.qty));
    setQtyErr("");
    setRate(l.rate === null ? "" : String(l.rate));
  }, [l?.item_id, l?.qty, l?.rate]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    setChangeCode(false);
    setCodeText("");
    setExcluding(false);
  }, [itemId]);

  useEffect(() => {
    if (codeText.trim().length < 2) return setHits([]);
    const t = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await api.get(`nhf-rates/search?${new URLSearchParams({ q: codeText.trim(), limit: "20" })}`);
        setHits(res.data.data);
      } catch {
        setHits([]);
      }
      setSearching(false);
    }, 300);
    return () => clearTimeout(t);
  }, [codeText]);

  if (!l) return null;
  const save = (body: Record<string, unknown>) => onSave(l.item_id, body, true);
  const nextPending = () => L.slice(i + 1).concat(L.slice(0, i)).find((x) => x.status === "pending");

  // Quantity / rate typed but not saved yet (the field still has the focus): they go in the same request as
  // Approve / Exclude / Undo, so one click is enough. null = a typed value is not valid.
  const edits = (): Record<string, unknown> | null => {
    const body: Record<string, unknown> = {};
    const q = qty.trim();
    if (q !== (l.qty === null ? "" : String(l.qty))) {
      if (q === "") {
        if (l.qty_changed) body.qty = null;
      } else {
        const n = Number(q);
        if (!(n > 0)) {
          setQtyErr("The quantity must be more than 0");
          return null;
        }
        if (n !== l.qty) body.qty = n === l.surveyor.qty ? null : n;
      }
    }
    const r = rate.trim();
    if (r !== (l.rate === null ? "" : String(l.rate))) {
      if (r === "") {
        if (l.rate_source === "manual") body.rate = null;
      } else if (!Number.isNaN(Number(r)) && Number(r) !== l.rate) body.rate = Number(r);
    }
    return body;
  };
  const decide = async (status: string, extra: Record<string, unknown> = {}) => {
    const e = edits();
    if (!e) return false;
    deciding.current = true;
    try {
      return await save({ ...e, ...extra, status });
    } finally {
      deciding.current = false;
    }
  };
  // a decision button keeps the focus in the field, so its blur does not save first and disable the button
  const keepFocus = (e: React.MouseEvent) => e.preventDefault();
  const typedRate = rate.trim() === "" ? l.rate : Number(rate);
  const typedQty = qty.trim() === "" ? l.qty : Number(qty);
  const priced = typedRate !== null && !Number.isNaN(typedRate) && typedQty !== null && typedQty > 0;

  const saveQty = () => {
    if (deciding.current) return;
    const v = qty.trim();
    if (v === "") return l.qty_changed ? save({ qty: null }) : setQty(l.qty === null ? "" : String(l.qty));
    const n = Number(v);
    // the typed value stays, with the error under the field, so the user sees what to fix
    if (!(n > 0)) return setQtyErr("The quantity must be more than 0");
    if (n === l.qty) return;
    save({ qty: n === l.surveyor.qty ? null : n });
  };
  const saveRate = () => {
    if (deciding.current) return;
    const v = rate.trim();
    if (v === "") return l.rate_source === "manual" ? save({ rate: null }) : setRate(l.rate === null ? "" : String(l.rate));
    const n = Number(v);
    if (Number.isNaN(n)) return setRate(l.rate === null ? "" : String(l.rate));
    if (n === l.rate) return;
    save({ rate: n });
  };
  const net = l.rate !== null && l.qty !== null ? round2(l.qty * l.rate) : null;
  const words = queryWords(codeText);

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="lg">
      <DialogTitle>
        <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
          <span>
            {l.room} · {l.work_name}
          </span>
          {statusChip(l)}
        </Stack>
      </DialogTitle>
      <DialogContent dividers>
        <Grid container spacing={2}>
          {/* evidence from the surveyor */}
          <Grid size={{ xs: 12, md: 6 }}>
            <Paper variant="outlined" sx={{ p: 2, borderRadius: 2, height: "100%" }}>
              <Typography variant="caption" color="textSecondary" sx={{ textTransform: "uppercase", letterSpacing: 0.6, fontWeight: 600 }}>
                Evidence from the surveyor
              </Typography>
              <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap mt={0.5}>
                <Typography variant="h6" fontWeight={700}>
                  {l.work_name}
                </Typography>
                {l.ai_suggested && <Chip size="small" color="secondary" variant="outlined" label="AI · confirmed" />}
                {l.added_on_site && <Chip size="small" variant="outlined" label="Added on site" />}
              </Stack>
              <Typography variant="body2" color="textSecondary">
                {[l.room, ...l.path, l.element].join(" › ")}
              </Typography>
              <Box component="dl" sx={{ display: "grid", gridTemplateColumns: "120px 1fr", rowGap: 1, columnGap: 2, mt: 2, mb: 0, "& dt": { color: "text.secondary" }, "& dd": { m: 0 } }}>
                <Typography component="dt" className="f-14">
                  Quantity
                </Typography>
                <Typography component="dd" className="f-14">
                  {qtyText(l.surveyor.qty, l.surveyor.unit)}
                </Typography>
                <Typography component="dt" className="f-14">
                  Note
                </Typography>
                <Typography component="dd" className="f-14">
                  {l.surveyor.note ? `“${l.surveyor.note}”` : "–"}
                </Typography>
                {!!l.surveyor.also_rooms.length && (
                  <>
                    <Typography component="dt" className="f-14">
                      Also in
                    </Typography>
                    <Typography component="dd" className="f-14">
                      {l.surveyor.also_rooms.join(", ")}
                    </Typography>
                  </>
                )}
                <Typography component="dt" className="f-14">
                  Template code
                </Typography>
                <Typography component="dd" className="f-14">
                  {l.survey_code ? <b>{l.survey_code}</b> : <span style={{ opacity: 0.6 }}>None (typed or AI work)</span>}
                </Typography>
              </Box>
              <Typography variant="caption" color="textSecondary" display="block" mt={2} mb={0.75} sx={{ textTransform: "uppercase", letterSpacing: 0.6, fontWeight: 600 }}>
                Photos
              </Typography>
              {l.photos.length ? (
                <PhotoThumbs photos={l.photos.map((p) => p.url ?? "Photo")} size={72} />
              ) : (
                <Typography className="f-14" color="textSecondary">
                  No photo
                </Typography>
              )}
            </Paper>
          </Grid>

          {/* pricing */}
          <Grid size={{ xs: 12, md: 6 }}>
            <Paper variant="outlined" sx={{ p: 2, borderRadius: 2, height: "100%" }}>
              <Typography variant="caption" color="textSecondary" sx={{ textTransform: "uppercase", letterSpacing: 0.6, fontWeight: 600 }}>
                Pricing
              </Typography>
              <Stack spacing={2} mt={1}>
                <FormField label="NHF code">
                  {l.code && !changeCode ? (
                    <Paper variant="outlined" sx={{ p: 1.25, borderRadius: 2, display: "flex", alignItems: "center", gap: 1.25 }}>
                      <Chip size="small" variant="outlined" label={l.code} sx={{ fontWeight: 700 }} />
                      <Box flex={1} minWidth={0}>
                        {l.nhf ? (
                          <>
                            <Typography className="f-14" fontWeight={600} noWrap>
                              {l.nhf.short_name ?? l.nhf.long_description ?? ""}
                            </Typography>
                            <Typography variant="caption" color="textSecondary">
                              {l.nhf.sheet} · {unitLabel(l.nhf.uom)}
                            </Typography>
                          </>
                        ) : (
                          <Chip size="small" color="warning" variant="outlined" label="Not in NHF rates" />
                        )}
                      </Box>
                      {!ro && (
                        <Button size="small" variant="outlined" startIcon={<IconEdit size={14} />} onClick={() => setChangeCode(true)}>
                          Change
                        </Button>
                      )}
                    </Paper>
                  ) : ro ? (
                    <Typography className="f-14" color="textSecondary">
                      No code
                    </Typography>
                  ) : (
                    <Stack spacing={0.75}>
                      <Autocomplete
                        size="small"
                        options={hits}
                        value={null}
                        onChange={(_, v) => {
                          if (!v) return;
                          setChangeCode(false);
                          setCodeText("");
                          save({ code: v.code });
                        }}
                        inputValue={codeText}
                        onInputChange={(_, v, reason) => reason !== "reset" && setCodeText(v)}
                        filterOptions={(x) => x}
                        loading={searching}
                        getOptionLabel={(o) => `${o.code} · ${o.short_name ?? ""}`}
                        isOptionEqualToValue={(a, b) => a.code === b.code && a.sheet_id === b.sheet_id}
                        getOptionKey={(o) => `${o.sheet_id}-${o.code}`}
                        groupBy={words.length > 1 ? matchGroup : undefined}
                        noOptionsText={codeText.trim().length < 2 ? "Type a code, words, or both (e.g. 4328 carpet)" : "No NHF code found. Try fewer or other words, or use a manual rate below."}
                        renderOption={(props, o) => {
                          const { key: _k, ...rest } = props as any;
                          return (
                            <Box component="li" key={`${o.sheet_id}-${o.code}`} {...rest}>
                              <Box flex={1} minWidth={0}>
                                <Typography className="f-14" fontWeight={600}>
                                  <Highlight text={o.code} words={words} /> · <Highlight text={o.short_name} words={words} />
                                </Typography>
                                <Typography variant="caption" color="textSecondary">
                                  {o.sheet_name} · {unitLabel(o.uom)}
                                </Typography>
                              </Box>
                              <Typography className="f-14" fontWeight={700} ml={1}>
                                {gbp(o.rate)}
                              </Typography>
                            </Box>
                          );
                        }}
                        renderInput={(params) => (
                          <CustomTextField
                            {...params}
                            autoFocus={changeCode}
                            placeholder="Search NHF rates: a code or words, e.g. worktop"
                            slotProps={{ ...(params as any).slotProps, input: { ...params.InputProps, endAdornment: <InputAdornment position="end"><IconSearch size={16} /></InputAdornment> } }}
                          />
                        )}
                      />
                      <Stack direction="row" spacing={2}>
                        {!l.code && (
                          <Typography variant="caption" color="textSecondary">
                            No code on this work. Pick one from NHF rates, or enter a manual rate below.
                          </Typography>
                        )}
                        {changeCode && (
                          <Link component="button" type="button" className="f-14" onClick={() => setChangeCode(false)}>
                            Keep {l.code}
                          </Link>
                        )}
                      </Stack>
                    </Stack>
                  )}
                  {!ro && l.code_changed && (
                    <Link component="button" type="button" variant="caption" sx={{ mt: 0.5 }} onClick={() => save({ code: "" })}>
                      Use the code from the survey{l.survey_code ? ` (${l.survey_code})` : ""}
                    </Link>
                  )}
                </FormField>

                <Grid container spacing={1.5}>
                  <Grid size={6}>
                    <FormField label="Quantity (QS)">
                      <CustomTextField
                        fullWidth
                        disabled={ro || busy}
                        value={qty}
                        error={!!qtyErr}
                        helperText={qtyErr || undefined}
                        inputProps={{ inputMode: "decimal" }}
                        onChange={(e: any) => {
                          if (!/^\d{0,8}(\.\d{0,3})?$/.test(e.target.value)) return;
                          setQty(e.target.value);
                          setQtyErr("");
                        }}
                        onBlur={saveQty}
                        onKeyDown={(e: any) => e.key === "Enter" && e.target.blur()}
                      />
                      {l.qty_changed && (
                        <Typography variant="caption" color="textSecondary">
                          Surveyor: {qtyText(l.surveyor.qty, l.surveyor.unit)}
                        </Typography>
                      )}
                    </FormField>
                  </Grid>
                  <Grid size={6}>
                    <FormField label="Unit">
                      <SearchSelect
                        options={uomOptions(codes, l.unit)}
                        value={l.unit ?? ""}
                        clearable={false}
                        disabled={ro || busy}
                        onChange={(v) => v && v !== l.unit && save({ uom: v === l.surveyor.unit ? "" : v })}
                      />
                      {l.uom_mismatch && (
                        <Typography variant="caption" color={WARN_TEXT} display="block">
                          The NHF rate is per {unitLabel(l.nhf?.uom)}.
                        </Typography>
                      )}
                    </FormField>
                  </Grid>
                </Grid>

                <FormField label="Base rate (£)">
                  <CustomTextField
                    fullWidth
                    disabled={ro || busy}
                    value={rate}
                    placeholder="Enter the rate"
                    inputProps={{ inputMode: "decimal" }}
                    onChange={(e: any) => /^\d{0,8}(\.\d{0,4})?$/.test(e.target.value) && setRate(e.target.value)}
                    onBlur={saveRate}
                    onKeyDown={(e: any) => e.key === "Enter" && e.target.blur()}
                    slotProps={{ input: { startAdornment: <InputAdornment position="start">£</InputAdornment> } }}
                  />
                  <Typography variant="caption" color="textSecondary" display="block">
                    {l.rate_source === "nhf" ? (
                      <>From {l.nhf?.sheet}{ro ? "" : " · type another rate to change it"}</>
                    ) : l.rate_source === "template" ? (
                      <>Rate from the template{ro ? "" : " · type another rate to change it"}</>
                    ) : l.rate_source === "manual" ? (
                      <>
                        Manual rate (star rate)
                        {!ro && l.nhf?.rate != null && (
                          <>
                            {" · "}
                            <Link component="button" type="button" variant="caption" onClick={() => save({ rate: null })}>
                              use the NHF rate ({gbp(l.nhf.rate)})
                            </Link>
                          </>
                        )}
                      </>
                    ) : (
                      "No NHF rate for this work"
                    )}
                  </Typography>
                </FormField>

                {/* calculation */}
                <Paper variant="outlined" sx={{ p: 1.5, borderRadius: 2 }}>
                  <Stack direction="row" justifyContent="space-between">
                    <Typography className="f-14" color="textSecondary">
                      Qty × rate
                    </Typography>
                    <Typography className="f-14" fontWeight={600}>
                      {net === null ? "–" : gbp(net)}
                    </Typography>
                  </Stack>
                  <Stack direction="row" justifyContent="space-between" mt={0.5}>
                    <Typography className="f-14" color="textSecondary">
                      Uplift {d.uplift_percent}% <small>project</small>
                    </Typography>
                    <Typography className="f-14" fontWeight={600}>
                      {l.amount === null || net === null ? "–" : gbp(round2(l.amount - net))}
                    </Typography>
                  </Stack>
                  <Stack direction="row" justifyContent="space-between" mt={1} pt={1} sx={{ borderTop: 1, borderColor: "divider" }}>
                    <Typography fontWeight={700}>Line amount</Typography>
                    <Typography fontWeight={700}>{l.amount === null ? "–" : gbp(l.amount)}</Typography>
                  </Stack>
                </Paper>

                <Stack direction="row" spacing={1} alignItems="center">
                  <Typography className="f-14" color="textSecondary">
                    Status:
                  </Typography>
                  {statusChip(l)}
                  {l.reason && (
                    <Typography className="f-14" color="textSecondary">
                      · {l.reason}
                    </Typography>
                  )}
                </Stack>

                {!ro && (
                  <Box onMouseDown={keepFocus}>
                    {excluding ? (
                    <Paper variant="outlined" sx={{ p: 1.5, borderRadius: 2 }}>
                      <Typography className="f-14" fontWeight={600} mb={1}>
                        Why exclude this line?
                      </Typography>
                      <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                        {d.exclude_reasons.map((r) => (
                          <Chip
                            key={r}
                            label={r}
                            clickable
                            variant="outlined"
                            disabled={busy}
                            onClick={async () => {
                              if (await decide("excluded", { reason: r })) setExcluding(false);
                            }}
                          />
                        ))}
                      </Stack>
                      <Button size="small" color="inherit" sx={{ mt: 1 }} onClick={() => setExcluding(false)}>
                        Cancel
                      </Button>
                    </Paper>
                  ) : l.status === "pending" ? (
                    <Stack direction="row" spacing={1}>
                      <Button variant="outlined" color="error" startIcon={<IconBan size={16} />} disabled={busy} onClick={() => setExcluding(true)}>
                        Exclude
                      </Button>
                      <Button
                        variant="contained"
                        startIcon={<IconCheck size={16} />}
                        disabled={!priced || busy}
                        title={priced ? "" : "Needs a rate and a quantity"}
                        onClick={async () => {
                          const next = nextPending();
                          if (await decide("approved")) next && onStep(next.item_id);
                        }}
                      >
                        Approve &amp; next
                      </Button>
                    </Stack>
                  ) : (
                    <Stack spacing={1}>
                      <Alert
                        severity={l.status === "approved" ? "success" : "info"}
                        action={
                          <Button size="small" color="inherit" disabled={busy} onClick={() => decide("pending")}>
                            Undo
                          </Button>
                        }
                      >
                        {l.status === "approved" ? `Approved · ${gbp(l.amount)}` : "Excluded"}
                      </Alert>
                      {nextPending() && (
                        <Button variant="contained" endIcon={<IconChevronRight size={16} />} sx={{ alignSelf: "flex-start" }} onClick={() => onStep(nextPending()!.item_id)}>
                          Next line to review
                        </Button>
                      )}
                    </Stack>
                    )}
                  </Box>
                )}
              </Stack>
            </Paper>
          </Grid>
        </Grid>
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 1.5 }}>
        <Typography className="f-14" color="textSecondary" sx={{ mr: "auto" }}>
          Line {i + 1} of {L.length}
        </Typography>
        <Button variant="outlined" color="inherit" startIcon={<IconArrowLeft size={16} />} disabled={i === 0} onClick={() => onStep(L[i - 1].item_id)}>
          Previous
        </Button>
        <Button variant="outlined" color="inherit" endIcon={<IconChevronRight size={16} />} disabled={i === L.length - 1} onClick={() => onStep(L[i + 1].item_id)}>
          Next
        </Button>
        <Button variant="contained" onClick={onClose}>
          Done
        </Button>
      </DialogActions>
    </Dialog>
  );
};

// ---------- the tab ----------
const QsPricing: React.FC<{ surveyId: number; ins: InspectionData | null; onChanged: () => void; awaitingClient: boolean; onMarkClient: () => void }> = ({
  surveyId,
  ins,
  onChanged,
  awaitingClient,
  onMarkClient,
}) => {
  const [d, setD] = useState<QsDetail | null>(null);
  const [failed, setFailed] = useState(false);
  const [filter, setFilter] = useState<Filter>("all");
  const [pick, setPick] = useState<Set<number>>(new Set());
  const [open, setOpen] = useState<number | null>(null);
  const [ask, setAsk] = useState<"rework" | "reopen" | "approve" | null>(null);
  const [busy, setBusy] = useState(false);
  // lines being saved: only that line's buttons wait, the other lines stay usable
  const [saving, setSaving] = useState<Set<number>>(new Set());
  const loadSeq = useRef(0);
  // VAT switch: moves at once; the totals follow when the QS data reloads
  const [vatNow, setVat] = useInstantToggle(!!d?.totals.vat_on, (vat) => run(() => api.put(`survey-qs/${surveyId}/vat`, { vat }), "Could not change VAT.", { quiet: true, survey: true }));
  const [issueDocs, setIssueDocs] = useState(true);

  const load = useCallback(async () => {
    // several lines can be saved at once: only the newest load is shown, so an older answer never undoes a newer one
    const seq = ++loadSeq.current;
    try {
      const res = await api.get(`survey-qs/${surveyId}`);
      if (seq === loadSeq.current) setD(res.data.data);
    } catch (e) {
      setFailed(true);
      toast.error(apiMessage(e, "Could not load the QS pricing."));
    }
  }, [surveyId]);
  useEffect(() => {
    load();
  }, [load]);

  // quiet = a field saved in the line popup (no toast, the popup shows the new value)
  const run = async (fn: () => Promise<any>, fallback: string, opts: { quiet?: boolean; survey?: boolean } = {}) => {
    setBusy(true);
    try {
      const res = await fn();
      if (!opts.quiet) toast.success(res.data.message);
      await load();
      if (opts.survey) onChanged();
      setBusy(false);
      return true;
    } catch (e) {
      toast.error(apiMessage(e, fallback));
      await load();
      setBusy(false);
      return false;
    }
  };
  // one line (Approve, Undo, a field in the popup): only this line waits, not the whole table
  const saveLine = async (itemId: number, body: Record<string, unknown>, quiet = false) => {
    setSaving((x) => new Set(x).add(itemId));
    try {
      const res = await api.put(`survey-qs/${surveyId}/lines/${itemId}`, body);
      if (!quiet) toast.success(res.data.message);
      await load();
      return true;
    } catch (e) {
      toast.error(apiMessage(e, "Could not save the line."));
      await load();
      return false;
    } finally {
      setSaving((x) => {
        const n = new Set(x);
        n.delete(itemId);
        return n;
      });
    }
  };

  const shown = useMemo(() => (d ? d.lines.filter(match[filter]) : []), [d, filter]);
  // picked lines that can still be approved together
  const picked = useMemo(() => (d ? d.lines.filter((l) => pick.has(l.item_id) && pickable(l)) : []), [d, pick]);

  if (failed && !d) return <Typography color="textSecondary">Could not load the QS pricing.</Typography>;
  if (!d) return <LinearProgress />;

  const s = d.survey;
  const t = d.totals;
  const L = d.lines;
  const ro = s.status !== "qs_review";
  const who = s.surveyor?.name ?? "the surveyor";
  const started = ["submitted", "qs_review", "completed"].includes(s.status) || t.approved + t.excluded > 0;
  const left = L.filter((l) => l.status === "pending");
  const firstLeft = () => left[0] && setOpen(left[0].item_id);
  const start = () => run(() => api.post(`survey-qs/${surveyId}/start`), "Could not start the review.", { survey: true });

  if (!started)
    return (
      <Paper variant="outlined" sx={{ p: 5, borderRadius: 2, borderStyle: "dashed", textAlign: "center" }}>
        <IconCurrencyPound size={28} style={{ opacity: 0.5 }} />
        <Typography fontWeight={600} mt={1}>
          Not priced yet.
        </Typography>
        <Typography color="textSecondary" className="f-14">
          The QS (or Admin) prices the works after the surveyor submits the survey.
        </Typography>
      </Paper>
    );

  const bar =
    s.status === "submitted"
      ? { chip: <Chip size="small" color="secondary" label={s.status_label} />, text: `Submitted by ${who}. Start the review to price it.` }
      : s.status === "qs_review"
        ? { chip: <Chip size="small" color="secondary" label={s.status_label} />, text: `In review · ${t.approved + t.excluded} of ${t.lines} lines checked${left.length ? "" : " · ready to approve"}` }
        : s.status === "completed"
          ? { chip: <Chip size="small" color="success" label={s.status_label} />, text: "Approved · prices locked. Reopen review to change them." }
          : { chip: <Chip size="small" color="warning" label="Rework" />, text: `Sent back to ${who} for rework. It comes back here when it is submitted again.` };
  const pickAll = L.filter(pickable);
  const pickedTotal = round2(picked.reduce((a, l) => a + (l.amount ?? 0), 0));
  const rooms = [...new Set(shown.map((l) => l.room))];
  const na = ins?.not_accessible ?? [];

  return (
    <Stack spacing={2}>
      {/* status bar + actions */}
      <Paper variant="outlined" sx={{ p: 1.5, px: 2, borderRadius: 2 }}>
        <Stack direction={{ xs: "column", md: "row" }} spacing={1.5} alignItems={{ md: "center" }} justifyContent="space-between">
          <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
            <Typography fontWeight={700}>QS review</Typography>
            {bar.chip}
            <Typography variant="body2" color="textSecondary">
              {bar.text}
            </Typography>
          </Stack>
          <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
            {d.can_reopen && (
              <Button variant="outlined" startIcon={<IconArrowsExchange size={16} />} disabled={busy} onClick={() => setAsk("reopen")}>
                Reopen review
              </Button>
            )}
            {s.status === "completed" && awaitingClient && (
              <Button variant="contained" color="success" startIcon={<IconCheck size={16} />} onClick={onMarkClient}>
                Mark client approved
              </Button>
            )}
            {d.can_start && (
              <Button variant="contained" startIcon={<IconCurrencyPound size={16} />} disabled={busy} onClick={start}>
                Start QS review
              </Button>
            )}
            {d.can_rework && (
              <Button variant="outlined" startIcon={<IconArrowsExchange size={16} />} disabled={busy} onClick={() => setAsk("rework")}>
                Request rework
              </Button>
            )}
            {d.can_edit && !d.can_complete && !!left.length && (
              <Typography variant="body2" color="textSecondary">
                {plural(left.length, "line")} left ·{" "}
                <Link component="button" type="button" variant="body2" onClick={firstLeft}>
                  show
                </Link>
              </Typography>
            )}
            {d.can_edit && (
              <Button variant="contained" color="success" startIcon={<IconCheck size={16} />} disabled={!d.can_complete || busy} onClick={() => {
                  setIssueDocs(true);
                  setAsk("approve");
                }}>
                Approve survey
              </Button>
            )}
          </Stack>
        </Stack>
      </Paper>

      {/* totals */}
      <Grid container spacing={2}>
        <Grid size={{ xs: 6, md: 2 }}>
          <StatTile label="Lines" value={`${t.approved + t.excluded} / ${t.lines}`} sub="reviewed" />
        </Grid>
        <Grid size={{ xs: 6, md: 2 }}>
          <StatTile label="To review" value={<Box component="span" sx={{ color: t.pending ? WARN_TEXT : undefined }}>{t.pending}</Box>} sub={`${t.no_rate} without rate`} />
        </Grid>
        <Grid size={{ xs: 6, md: 2 }}>
          <StatTile label="Net (qty × rate)" value={gbp(t.net)} sub="approved lines" />
        </Grid>
        <Grid size={{ xs: 6, md: 2 }}>
          <StatTile label={`Uplift ${d.uplift_percent}%`} value={gbp(t.uplift)} sub="set on the project" />
        </Grid>
        <Grid size={{ xs: 6, md: 2 }}>
          <StatTile
            label="Total ex VAT"
            value={gbp(t.total)}
            sub={
              <Stack direction="row" alignItems="center" component="span">
                <Switch
                  size="small"
                  checked={vatNow}
                  disabled={ro}
                  onChange={(e) => setVat(e.target.checked)}
                />
                <span>VAT 20%</span>
              </Stack>
            }
          />
        </Grid>
        <Grid size={{ xs: 6, md: 2 }}>
          <Paper variant="outlined" sx={{ p: 1.5, borderRadius: "12px", height: "100%", borderColor: "primary.main", backgroundColor: "primary.light" }}>
            <Typography variant="caption" color="textSecondary" sx={{ textTransform: "uppercase", letterSpacing: 0.6, fontWeight: 600 }}>
              Grand total
            </Typography>
            <Typography variant="h6" fontWeight={700}>
              {gbp(t.grand_total)}
            </Typography>
            <Typography variant="caption" color="textSecondary">
              {t.vat_on ? `inc VAT ${gbp(t.vat)}` : "VAT not added"}
            </Typography>
          </Paper>
        </Grid>
      </Grid>

      {/* what is left (in review) or a read-only note */}
      {!ro && L.length > 0 &&
        (left.length ? (
          <Alert severity="warning">
            <b>
              {t.approved + t.excluded} of {t.lines} lines checked.
            </b>{" "}
            {plural(left.length, "line")} still to review:{" "}
            {left.slice(0, 3).map((l, k) => (
              <Fragment key={l.item_id}>
                {k > 0 && ", "}
                <Link component="button" type="button" sx={{ verticalAlign: "baseline", fontWeight: 600 }} onClick={() => setOpen(l.item_id)}>
                  {l.work_name}
                  {l.rate === null ? " (no rate)" : ""}
                </Link>
              </Fragment>
            ))}
            {left.length > 3 ? ` +${left.length - 3} more` : ""}.{" "}
            {left.some((l) => l.rate === null) ? "A line with no rate needs a rate before it can be approved, or exclude it." : "Approve or exclude each one."}
          </Alert>
        ) : (
          <Alert severity="success">
            <b>All {t.lines} lines are checked</b> ({t.approved} approved{t.excluded ? `, ${t.excluded} excluded` : ""} · {gbp(t.total)} ex VAT). Use <b>Approve survey</b> at the top to complete it.
          </Alert>
        ))}
      {ro && (
        <Alert severity={s.status === "completed" ? "success" : "info"}>
          {s.status === "completed"
            ? "Review completed. The prices are locked."
            : s.status === "submitted"
              ? "Start the review to price this survey."
              : "Sent back to the surveyor for rework. It returns here when it is submitted again."}
        </Alert>
      )}
      {t.changed_after_review > 0 && (
        <Alert severity="warning">
          {t.changed_after_review} {t.changed_after_review === 1 ? "line was" : "lines were"} changed by the surveyor after the rework and {t.changed_after_review === 1 ? "is" : "are"} back to review. Where the surveyor changed the quantity or unit, their new figure is used (check the rate). Other lines keep their decision.
        </Alert>
      )}

      <Typography variant="body2" color="textSecondary">
        {ro ? (
          <>
            Use <b>View</b> on a line to see its photos, notes and price.
          </>
        ) : (
          <>
            Use <b>Edit</b> on a line to see its photos and notes, change the code, quantity or rate, or exclude it.
          </>
        )}
      </Typography>

      {/* table */}
      <Paper variant="outlined" sx={{ borderRadius: 2, overflow: "hidden" }}>
        <Stack direction={{ xs: "column", md: "row" }} spacing={1} alignItems={{ md: "center" }} justifyContent="space-between" sx={{ p: 1.5, borderBottom: 1, borderColor: "divider" }}>
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
            {FILTERS.map(([k, label]) => {
              const n = k === "all" ? t.lines : k === "pending" ? t.pending : k === "norate" ? t.no_rate : k === "approved" ? t.approved : t.excluded;
              return <Chip key={k} label={`${label} · ${n}`} clickable color={filter === k ? "primary" : "default"} variant={filter === k ? "filled" : "outlined"} onClick={() => setFilter(k)} />;
            })}
          </Stack>
          {!ro && !!left.length && (
            <Stack direction="row" spacing={1} alignItems="center">
              <Stack direction="row" alignItems="center">
                <Checkbox
                  size="small"
                  checked={!!pickAll.length && picked.length === pickAll.length}
                  indeterminate={!!picked.length && picked.length < pickAll.length}
                  disabled={!pickAll.length}
                  onChange={(e) => setPick(e.target.checked ? new Set(pickAll.map((l) => l.item_id)) : new Set())}
                />
                <Typography variant="body2">
                  {picked.length ? (
                    <>
                      <b>{picked.length} selected</b> · {gbp(pickedTotal)}
                    </>
                  ) : (
                    `Select all to review (${pickAll.length})`
                  )}
                </Typography>
              </Stack>
              {!!picked.length && (
                <Button size="small" color="inherit" onClick={() => setPick(new Set())}>
                  Clear
                </Button>
              )}
              <Button
                size="small"
                variant="contained"
                startIcon={<IconCheck size={14} />}
                disabled={!picked.length || busy}
                onClick={async () => {
                  if (await run(() => api.post(`survey-qs/${surveyId}/approve-priced`, { item_ids: picked.map((l) => l.item_id) }), "Could not approve the lines.")) setPick(new Set());
                }}
              >
                Approve selected{picked.length ? ` (${picked.length})` : ""}
              </Button>
            </Stack>
          )}
        </Stack>
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                {!ro && <TableCell padding="checkbox" />}
                <TableCell>
                  <Typography variant="subtitle2">Work</Typography>
                </TableCell>
                <TableCell align="right">
                  <Typography variant="subtitle2">Qty</Typography>
                </TableCell>
                <TableCell>
                  <Typography variant="subtitle2">Code</Typography>
                </TableCell>
                <TableCell align="right">
                  <Typography variant="subtitle2">Rate</Typography>
                </TableCell>
                <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                  <Typography variant="subtitle2" component="span">
                    Amount
                  </Typography>{" "}
                  <Typography variant="caption" color="textSecondary">
                    +{d.uplift_percent}%
                  </Typography>
                </TableCell>
                <TableCell>
                  <Typography variant="subtitle2">Status</Typography>
                </TableCell>
                <TableCell />
              </TableRow>
            </TableHead>
            <TableBody>
              {rooms.map((room) => (
                <Fragment key={room}>
                  <TableRow>
                    <TableCell colSpan={ro ? 7 : 8} sx={{ backgroundColor: "grey.100", py: 0.75 }}>
                      <Typography className="f-14" fontWeight={700}>
                        {room}
                      </Typography>
                    </TableCell>
                  </TableRow>
                  {shown
                    .filter((l) => l.room === room)
                    .map((l) => {
                      const nr = noRate(l);
                      return (
                        <TableRow key={l.item_id} hover sx={{ opacity: l.status === "excluded" ? 0.6 : 1 }}>
                          {!ro && (
                            <TableCell padding="checkbox">
                              {l.status === "pending" && (
                                <Checkbox
                                  size="small"
                                  checked={pick.has(l.item_id)}
                                  disabled={nr}
                                  title={nr ? "Add a rate first" : ""}
                                  onChange={(e) =>
                                    setPick((p) => {
                                      const n = new Set(p);
                                      if (e.target.checked) n.add(l.item_id);
                                      else n.delete(l.item_id);
                                      return n;
                                    })
                                  }
                                />
                              )}
                            </TableCell>
                          )}
                          <TableCell sx={{ minWidth: 220, cursor: "pointer" }} onClick={() => setOpen(l.item_id)}>
                            <Stack direction="row" spacing={0.5} alignItems="center" flexWrap="wrap" useFlexGap>
                              <Typography className="f-14" fontWeight={600}>
                                {l.work_name}
                              </Typography>
                              {l.changed_after_review && <Chip size="small" color="warning" label="Changed by surveyor" sx={{ height: 20 }} />}
                            </Stack>
                            <Typography variant="caption" color="textSecondary">
                              {[l.path.length ? l.path.join(" › ") : "In the area", l.photos.length ? plural(l.photos.length, "photo") : "", l.surveyor.note ? "note" : ""].filter(Boolean).join(" · ")}
                            </Typography>
                          </TableCell>
                          <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                            <Typography className="f-14" fontWeight={l.qty_changed || l.unit_changed ? 700 : 400}>
                              {qtyText(l.qty, l.unit)}
                            </Typography>
                          </TableCell>
                          <TableCell>
                            {l.code ? (
                              <Typography className="f-14" fontWeight={600} color={l.nhf ? "textPrimary" : WARN_TEXT} title={l.nhf ? l.nhf.short_name ?? "" : "Not in NHF rates"}>
                                {l.code}
                              </Typography>
                            ) : (
                              <Typography className="f-14" color="textSecondary">
                                –
                              </Typography>
                            )}
                          </TableCell>
                          <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                            <Typography className="f-14">{l.rate === null ? "–" : gbp(l.rate)}</Typography>
                          </TableCell>
                          <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                            <Typography className="f-14" fontWeight={700}>
                              {l.status === "excluded" || l.amount === null ? "–" : gbp(l.amount)}
                            </Typography>
                          </TableCell>
                          <TableCell>
                            <LineStatus l={l} />
                            {l.reason && (
                              <Typography variant="caption" color="textSecondary">
                                {l.reason}
                              </Typography>
                            )}
                          </TableCell>
                          <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                            <Stack direction="row" spacing={0.75} justifyContent="flex-end">
                              {!(nr && !ro) && (
                                <Button
                                  size="small"
                                  variant="outlined"
                                  color="inherit"
                                  startIcon={ro ? <IconEye size={14} /> : <IconEdit size={14} />}
                                  title={ro ? "See the photos, notes and price" : "Change the code, quantity or rate, see photos, or exclude"}
                                  onClick={() => setOpen(l.item_id)}
                                >
                                  {ro ? "View" : "Edit"}
                                </Button>
                              )}
                              {!ro &&
                                (l.status !== "pending" ? (
                                  <Button size="small" color="inherit" disabled={busy || saving.has(l.item_id)} onClick={() => saveLine(l.item_id, { status: "pending" })}>
                                    {saving.has(l.item_id) ? <CircularProgress size={14} color="inherit" /> : "Undo"}
                                  </Button>
                                ) : nr ? (
                                  <Button size="small" variant="outlined" color="warning" onClick={() => setOpen(l.item_id)}>
                                    Add rate
                                  </Button>
                                ) : (
                                  <Button
                                    size="small"
                                    variant="contained"
                                    color="success"
                                    startIcon={saving.has(l.item_id) ? <CircularProgress size={14} color="inherit" /> : <IconCheck size={14} />}
                                    disabled={busy || saving.has(l.item_id)}
                                    onClick={() => saveLine(l.item_id, { status: "approved" })}
                                  >
                                    Approve
                                  </Button>
                                ))}
                            </Stack>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                </Fragment>
              ))}
              {!shown.length && (
                <TableRow>
                  <TableCell colSpan={ro ? 7 : 8} sx={{ textAlign: "center", py: 4 }}>
                    <Typography color="textSecondary">{L.length ? "No line matches this filter." : "The surveyor added no works."}</Typography>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>
        {!!na.length && (
          <Box sx={{ p: 1.5, borderTop: 1, borderColor: "divider" }}>
            <Typography className="f-14" fontWeight={700} mb={0.5}>
              Not accessible ({na.length})
            </Typography>
            {na.map((n) => (
              <Typography key={n.item_id} className="f-14">
                {n.room} › {n.element}
                {n.reason ? (
                  <Typography component="span" color="textSecondary" className="f-14">
                    {" "}
                    · {n.reason}
                  </Typography>
                ) : null}
              </Typography>
            ))}
          </Box>
        )}
      </Paper>
      <Typography variant="caption" color="textSecondary">
        Rates come from NHF rates (newest effective date wins) or the template; amounts include the {d.uplift_percent}% project uplift and are rounded to 2 decimals per line.
      </Typography>

      <LineDialog d={d} itemId={open} ro={ro} busy={busy || (open !== null && saving.has(open))} onStep={setOpen} onClose={() => setOpen(null)} onSave={saveLine} />

      <NoteDialog
        open={ask === "rework"}
        title={`Request rework on ${s.reference}`}
        text={`${who} gets a notification and sees your note in the app. Lines you already checked keep their decision unless the surveyor changes them.`}
        label="What should the surveyor check or change? *"
        button="Send back"
        color="error"
        onClose={() => setAsk(null)}
        onSave={(notes) => run(() => api.post(`survey-qs/${surveyId}/rework`, { notes }), "Could not send the survey back.", { survey: true })}
      />
      <NoteDialog
        open={ask === "reopen"}
        title={`Reopen the review of ${s.reference}`}
        text="The prices become editable again and the client approval (if recorded) is removed. Approve the survey again when you are done."
        label="Why is it reopened? *"
        button="Reopen review"
        onClose={() => setAsk(null)}
        onSave={(notes) => run(() => api.post(`survey-qs/${surveyId}/reopen`, { notes }), "Could not reopen the review.", { survey: true })}
      />
      <Dialog open={ask === "approve"} onClose={() => setAsk(null)} fullWidth maxWidth="xs">
        <DialogTitle>Approve {s.reference}?</DialogTitle>
        <DialogContent>
          <Typography className="f-14" mb={1.5}>
            Approve the priced survey <b>{s.reference}</b>? Approving completes it and issues the documents. The client’s approval is recorded later with Mark client approved.
          </Typography>
          <Box sx={{ display: "grid", gridTemplateColumns: "1fr auto", rowGap: 0.75 }}>
            <Typography className="f-14" color="textSecondary">
              Approved lines
            </Typography>
            <Typography className="f-14">{t.approved}</Typography>
            <Typography className="f-14" color="textSecondary">
              Excluded
            </Typography>
            <Typography className="f-14">{t.excluded}</Typography>
            <Typography className="f-14" color="textSecondary">
              Total ex VAT
            </Typography>
            <Typography className="f-14" fontWeight={700}>
              {gbp(t.total)}
            </Typography>
            {t.vat_on && (
              <>
                <Typography className="f-14" color="textSecondary">
                  Total inc VAT
                </Typography>
                <Typography className="f-14" fontWeight={700}>
                  {gbp(t.grand_total)}
                </Typography>
              </>
            )}
          </Box>
          <Typography variant="caption" color="textSecondary" display="block" mt={1.5}>
            The status becomes Completed (approved) and the prices are locked. Reopen review can unlock it later.
          </Typography>
          <Paper variant="outlined" sx={{ mt: 1.5, p: 1, pr: 1.5, borderRadius: 2, display: "flex", alignItems: "flex-start", gap: 0.5, cursor: "pointer" }} onClick={() => setIssueDocs((x) => !x)}>
            <Checkbox size="small" checked={issueDocs} sx={{ p: 0.5 }} />
            <Box>
              <Typography className="f-14" fontWeight={600}>
                Issue the Photo Survey Report and Priced SOW now
              </Typography>
              <Typography variant="caption" color="textSecondary">
                They are saved under Documents as the next version (PDF and Excel). Leave it off to issue later from Documents.
              </Typography>
            </Box>
          </Paper>
        </DialogContent>
        <DialogActions>
          <Button color="inherit" onClick={() => setAsk(null)}>
            Cancel
          </Button>
          <Button
            variant="contained"
            color="success"
            disabled={busy}
            startIcon={busy ? <CircularProgress size={14} color="inherit" /> : <IconCheck size={16} />}
            onClick={async () => {
              if (await run(() => api.post(`survey-qs/${surveyId}/complete`, { issue_documents: issueDocs }), "Could not approve the survey.", { survey: true })) setAsk(null);
            }}
          >
            Approve
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
};

export default QsPricing;
