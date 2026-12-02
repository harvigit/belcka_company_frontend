"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Box, Button, CardContent, CircularProgress, Grid, IconButton, Stack, Tab, Tabs, Tooltip, Typography } from "@mui/material";
import { IconArrowLeft, IconCheck, IconCurrencyPound, IconEdit } from "@tabler/icons-react";
import toast from "react-hot-toast";
import api from "@/utils/axios";
import BlankCard from "@/app/components/shared/BlankCard";
import { StatTile } from "@/app/components/apps/vehicles/shared/common";
import { apiMessage } from "../settings/nhf-rates/types";
import SurveyForm from "../list/SurveyForm";

import { InspectionData, STATUS_META, SurveyDetail, SurveyOptions } from "../list/types";
import { HistoryTab, InspectionTab, OverviewTab, PropertyDetailTab } from "./tabs";
import QsPricing from "./qs-pricing";
import { DocViewer, DocumentsTab } from "./documents";
import { ClientApprovalDialog } from "./client-approval";
import VariationDialog from "./variations/VariationDialog";
import NewVariation from "./variations/NewVariation";
import { VoAction } from "./variations/types";
import Alert from "@/app/components/apps/surveys/shared/SurveyAlert";
import Chip from "@/app/components/apps/surveys/shared/SurveyChip";
import StatusStepper from "./StatusStepper";
import { TotalsCards } from "./scope";
import { HowItWorksButton, HowItWorksNotes } from "../shared/HowItWorks";
import { usePageTitle } from "../shared/usePageTitle";

// "How it works" for each tab of the survey page; the surveyor (view only) gets their own short version.
const HELP: Record<string, { office: React.ReactNode[]; surveyor?: React.ReactNode[] }> = {
  overview: {
    office: [
      <>The cards at the top: <b>Total Initial Scope</b> is the approved survey (Priced SOW), <b>Total VOs</b> is the value of the approved variations, and <b>Variations</b> counts them by status (click it to open them).</>,
      <><b>Scope of Works</b> lists the Initial Scope and every variation with its status, value and client approval, and the <b>Current total</b> = Initial Scope + approved VOs.</>,
      <><b>Add Variation</b> (after the survey is approved) adds extra work or <b>omits</b> work from the Initial Scope. It starts as a draft; <b>Send</b> puts it in the surveyor&apos;s app.</>,
      <>While the surveyor has checked nothing yet, you can <b>recall</b> the variation or <b>change the surveyor</b>.</>,
      <>When the surveyor submits it, open the variation to <b>price</b> its lines (or send it back with a note) and <b>approve</b> it. Approving issues its own document.</>,
      <>The client&apos;s approval is recorded for the survey and for each variation, with the date and an optional proof file.</>,
    ],
    surveyor: [
      <>The cards show your progress: elements inspected, work needed, not accessible and photos.</>,
      <>This page is <b>view only</b>. You do the survey and any variation in the <b>Belcka app</b>.</>,
    ],
  },
  pd: {
    office: [
      <>The <b>property detail</b> is a PDF about the property, e.g. the void specification. <b>Upload</b>, <b>Replace</b> or <b>Remove</b> it here, or when creating / editing the survey.</>,
      <>When AI is set up, it reads the details from the PDF; they are shown here read only. <b>Read again</b> tries once more. Without AI the PDF is still saved.</>,
      <>Turn on <b>Share property detail with the surveyor</b> to show the details in the surveyor&apos;s app. Off: the surveyor sees a short note instead.</>,
    ],
    surveyor: [<>The property detail PDF the office shared for this survey, with its details.</>],
  },
  ins: {
    office: [
      <>What the surveyor recorded in the app, area by area: <b>Work needed</b> (work, quantity, unit, note), <b>No work</b> or <b>Not accessible</b> (with the reason), and the photos.</>,
      <>Each area is a card: click it to open or close. Its header shows the counts (work needed, not accessible, not inspected) so you can see where to look. <b>Expand all</b> / <b>Collapse all</b> opens or closes every area.</>,
      <>Inside an area, groups with work, not accessible or not inspected elements are open; groups with only “no works” stay closed. Click a group to open it.</>,
      <>Pick a result at the top (e.g. <b>Work needed</b>) to see only those elements; the matching areas open by themselves.</>,
      <>Elements and areas <b>added on site</b> are marked. Nothing can be changed here; the surveyor changes it in the app while the survey is in progress or in rework.</>,
    ],
    surveyor: [<>What you recorded in the app, area by area, with your photos. To change it, use the app while the survey is in progress or sent back for rework.</>],
  },
  qs: {
    office: [
      <><b>Start QS review</b> when the surveyor has submitted. Every <b>Work needed</b> element becomes a line to check.</>,
      <>Open a line to set the <b>NHF code</b>, <b>quantity</b>, <b>unit</b> and <b>base rate</b>. The rate comes from NHF rates by the code. Amount = qty × rate × (1 + the project&apos;s uplift).</>,
      <><b>Approve</b> the line, or <b>Exclude</b> it with a reason (e.g. Not required, Tenant recharge). <b>Approve selected</b> approves many priced lines at once.</>,
      <><b>Request rework</b> sends the survey back to the surveyor with your note. Your prices stay; changed lines come back to check again.</>,
      <><b>Approve survey</b> is possible when every line is approved or excluded. It can issue the Photo Survey Report and the Priced SOW at the same time. VAT (20%) can be added.</>,
      <><b>Reopen review</b> lets you change an approved survey. It removes the client&apos;s approval; approving again issues the next document version.</>,
    ],
  },
  docs: {
    office: [
      <><b>Photo Survey Report</b> and <b>Priced SOW</b> are for the <b>Initial Scope</b> (the survey). They are issued when the survey is approved.</>,
      <>Each <b>variation</b> gets its own document when it is approved. It never changes the Initial Scope documents.</>,
      <><b>View</b> opens an issued version; it is locked. <b>Preview</b> appears only when there is something not issued yet (for example changes after Reopen review).</>,
      <>A change after issue creates the next version, for example v2. The old version stays as <b>superseded</b>. Each version can be printed / saved as PDF or downloaded as CSV.</>,
    ],
  },
  history: {
    office: [
      <>Every step of the survey, its documents, the client approval and the variations, with who did it and when. Newest first, grouped by day.</>,
      <>Filter by <b>Survey</b> or one variation (<b>VO-001</b> …), by <b>Web</b> or <b>App</b>, or search the text or a person&apos;s name.</>,
      <>20 entries are shown at a time; use <b>Show more</b> or <b>Show all</b> at the bottom.</>,
    ],
  },
};

const TABS = [
  { value: "overview", label: "Overview" },
  { value: "pd", label: "Property detail" },
  { value: "ins", label: "Inspection" },
  { value: "qs", label: "QS pricing", office: true },
  { value: "docs", label: "Documents", office: true },
  { value: "history", label: "History" },
];

// Survey page, the same as the demo: header with the next action, status steps, totals, then the tabs.
// The office (admin or Surveys "Web") manages; a surveyor who opens the web sees their survey without prices, view only.
const SurveyPage: React.FC<{ surveyId: number }> = ({ surveyId }) => {
  const router = useRouter();
  const [s, setS] = useState<SurveyDetail | null>(null);
  usePageTitle(s ? `${s.reference} · Survey` : "Survey");
  const [ins, setIns] = useState<InspectionData | null>(null);
  const [options, setOptions] = useState<SurveyOptions | null>(null);
  const [missing, setMissing] = useState(false);
  const [tab, setTab] = useState("overview");
  const [editOpen, setEditOpen] = useState(false);
  const [openVariations, setOpenVariations] = useState(false);
  const [doc, setDoc] = useState<{ kind: "report" | "sow"; version: number } | null>(null);
  const [markClient, setMarkClient] = useState(false);
  const [vo, setVo] = useState<{ id: number; action?: VoAction } | null>(null);
  const [newVo, setNewVo] = useState(false);
  const [help, setHelp] = useState(false);

  const load = useCallback(async () => {
    try {
      const [d, i] = await Promise.all([api.get(`surveys/${surveyId}`), api.get(`surveys/${surveyId}/inspection`)]);
      setS(d.data.data);
      setIns(i.data.data);
    } catch (e: any) {
      if (e?.response?.status === 404 || e?.response?.status === 400) setMissing(true);
      else toast.error(apiMessage(e, "Could not load the survey."));
    }
  }, [surveyId]);

  // ?tab=qs (from the list's next step) opens that tab
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const want = q.get("tab");
    if (want && TABS.some((x) => x.value === want)) setTab(want);
    // ?vo=ID (the list's "Price VO-00n") opens that variation
    const voId = Number(q.get("vo"));
    if (voId > 0) {
      setVo({ id: voId });
      // opened once: take it out of the address, so a refresh after closing or deleting it does not open it again
      q.delete("vo");
      const rest = q.toString();
      window.history.replaceState(window.history.state, "", `${window.location.pathname}${rest ? `?${rest}` : ""}`);
    }
  }, []);

  const loadOptions = useCallback(async () => {
    try {
      const res = await api.get("surveys/options");
      setOptions(res.data.data);
    } catch {
      // the edit form shows its own error
    }
  }, []);

  useEffect(() => {
    if (!surveyId) return setMissing(true);
    load();
    loadOptions();
  }, [surveyId, load, loadOptions]);

  // Start review moves the survey to QS review; both open the QS pricing tab
  const qsReview = async (start: boolean) => {
    if (start) {
      try {
        const res = await api.post(`survey-qs/${surveyId}/start`);
        toast.success(res.data.message);
      } catch (e) {
        toast.error(apiMessage(e, "Could not start the review."));
        return;
      }
      await load();
    }
    setTab("qs");
  };

  if (missing)
    return (
      <BlankCard>
        <CardContent sx={{ textAlign: "center", py: 6 }}>
          <Typography variant="h6" mb={1}>
            Survey not found
          </Typography>
          <Typography color="textSecondary" mb={2}>
            It may have been deleted, or it belongs to another company.
          </Typography>
          <Button variant="contained" onClick={() => router.push("/apps/surveys/list")}>
            Back to surveys
          </Button>
        </CardContent>
      </BlankCard>
    );

  if (!s)
    return (
      <BlankCard>
        <CardContent sx={{ textAlign: "center", py: 8 }}>
          <CircularProgress size={28} />
        </CardContent>
      </BlankCard>
    );

  const manage = s.access.manage;
  const tabs = TABS.filter((x) => manage || !x.office);
  // a tab this user cannot see (e.g. ?tab=qs for a surveyor) falls back to Overview
  const shown = tabs.some((x) => x.value === tab) ? tab : "overview";

  return (
    <BlankCard>
      <CardContent sx={{ pt: 1.5 }}>
        {/* header */}
        <Stack direction={{ xs: "column", md: "row" }} justifyContent="space-between" alignItems={{ md: "center" }} spacing={2}>
          <Stack direction="row" alignItems="center" spacing={1.5} minWidth={0}>
            <Tooltip title="Back to surveys">
              <IconButton onClick={() => router.push("/apps/surveys/list")}>
                <IconArrowLeft />
              </IconButton>
            </Tooltip>
            <Box minWidth={0}>
              <Typography variant="h5" fontWeight={700} lineHeight={1.2}>
                {s.reference} · {s.title}
              </Typography>
              <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap mt={0.5}>
                <Typography variant="body2" color="textSecondary">
                  {s.address?.name ?? "–"} · {s.project?.name ?? ""}
                </Typography>
                <Chip size="small" color={STATUS_META[s.status].color} label={s.status_label} />
                {s.client_approval && (
                  <Chip size="small" variant="outlined" color={s.client_approval.approved ? "success" : "warning"} label={s.client_approval.approved ? "Client approved" : "Awaiting client"} />
                )}
                {s.open_variation && <Chip size="small" variant="outlined" color="secondary" label={s.open_variation.label} />}
              </Stack>
            </Box>
          </Stack>
          {manage && (
            <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
              {s.status === "submitted" && (
                <Button variant="contained" startIcon={<IconCurrencyPound size={16} />} onClick={() => qsReview(true)}>
                  Start QS review
                </Button>
              )}
              {s.status === "qs_review" && (
                <Button variant="contained" startIcon={<IconCurrencyPound size={16} />} onClick={() => qsReview(false)}>
                  Continue QS review
                </Button>
              )}
              {s.client_approval && !s.client_approval.approved && (
                <Button variant="contained" color="success" startIcon={<IconCheck size={16} />} onClick={() => setMarkClient(true)}>
                  Mark client approved
                </Button>
              )}
              {s.editable && (
                <Button variant="contained" startIcon={<IconEdit size={16} />} onClick={() => setEditOpen(true)}>
                  Edit survey
                </Button>
              )}
            </Stack>
          )}
        </Stack>

        {/* status steps, rework note and numbers: the same 16px gap between each block */}
        <Stack spacing={2} mt={2}>
          <StatusStepper survey={s} />

          {s.rework_notes && s.status === "in_progress" && (
            <Alert severity="warning">
              <b>Rework requested by the QS:</b> {s.rework_notes}
            </Alert>
          )}

          {/* totals (office) or inspection numbers (surveyor, no prices) */}
          {manage && s.scope ? (
            <TotalsCards
              scope={s.scope}
              reopened={!!s.scope.initial.sow && s.status !== "completed"}
              onVariations={() => {
                setTab("overview");
                setOpenVariations(true);
                setTimeout(() => document.getElementById("scope-of-works")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
              }}
            />
          ) : (
            <Grid container spacing={2}>
              <Grid size={{ xs: 6, md: 3 }}>
                <StatTile label="Elements inspected" value={ins ? `${ins.progress.inspected} / ${ins.progress.total}` : "–"} sub={ins ? `${ins.rooms.length} ${ins.rooms.length === 1 ? "area" : "areas"}` : undefined} />
              </Grid>
              <Grid size={{ xs: 6, md: 3 }}>
                <StatTile label="Work needed" value={ins?.summary.work ?? "–"} sub="elements" />
              </Grid>
              <Grid size={{ xs: 6, md: 3 }}>
                <StatTile label="Not accessible" value={ins?.summary.na ?? "–"} sub="elements" />
              </Grid>
              <Grid size={{ xs: 6, md: 3 }}>
                <StatTile label="Photos" value={ins?.photos ?? "–"} sub="on works and elements" />
              </Grid>
            </Grid>
          )}
        </Stack>

        <Stack direction="row" alignItems="center" gap={1} sx={{ mt: 2, borderBottom: 1, borderColor: "divider" }}>
          <Tabs value={shown} onChange={(_, v) => setTab(v)} variant="scrollable" scrollButtons="auto" sx={{ flex: 1, minWidth: 0 }}>
            {tabs.map((t) => (
              <Tab key={t.value} value={t.value} label={t.label} />
            ))}
          </Tabs>
          <HowItWorksButton open={help} onClick={() => setHelp((x) => !x)} />
        </Stack>

        <Box pt={3}>
          <HowItWorksNotes
            open={help}
            onClose={() => setHelp(false)}
            sx={{ mb: 3 }}
            points={(!manage && HELP[shown]?.surveyor) || HELP[shown]?.office || []}
          />
          {shown === "overview" && <OverviewTab s={s} ins={ins} onTab={setTab} openVariations={openVariations} onDoc={(kind, version) => setDoc({ kind, version })} onMarkClient={() => setMarkClient(true)} onChanged={load} onOpenVo={(id, action) => setVo({ id, action })} onNewVo={() => setNewVo(true)} />}
          {shown === "pd" && <PropertyDetailTab s={s} aiEnabled={!!options?.ai_enabled} onChanged={load} />}
          {shown === "ins" && <InspectionTab s={s} ins={ins} />}
          {shown === "qs" && manage && <QsPricing key={`qs-${s.status}`} surveyId={s.id} ins={ins} onChanged={load} awaitingClient={!!s.client_approval && !s.client_approval.approved} onMarkClient={() => setMarkClient(true)} />}
          {shown === "docs" && manage && <DocumentsTab s={s} onChanged={load} />}
          {shown === "history" && <HistoryTab s={s} />}
        </Box>
      </CardContent>

      {manage && <DocViewer surveyId={s.id} reference={s.reference} doc={doc} onClose={() => setDoc(null)} />}
      {manage && vo && <VariationDialog key={`${vo.id}-${vo.action ?? ""}`} surveyId={s.id} voId={vo.id} action={vo.action} surveyors={options?.surveyors ?? []} onClose={() => setVo(null)} onChanged={load} />}
      {manage && (
        <NewVariation
          open={newVo}
          survey={{ id: s.id, reference: s.reference, title: s.title, surveyor_id: s.surveyor?.id ?? null }}
          surveyors={options?.surveyors ?? []}
          onClose={() => setNewVo(false)}
          onCreated={() => {
            setNewVo(false);
            setTab("overview");
            setOpenVariations(true);
            load();
          }}
        />
      )}
      {manage && (
        <ClientApprovalDialog
          surveyId={markClient ? s.id : null}
          info={{ reference: s.reference, sowVersion: s.scope?.initial.sow?.version ?? null, total: s.scope?.initial.total ?? null }}
          onClose={() => setMarkClient(false)}
          onSaved={() => {
            setMarkClient(false);
            load();
          }}
        />
      )}

      <SurveyForm
        open={editOpen}
        surveyId={s.id}
        options={options}
        onClose={() => setEditOpen(false)}
        onSaved={() => {
          setEditOpen(false);
          load();
          loadOptions();
        }}
      />
    </BlankCard>
  );
};

export default SurveyPage;
