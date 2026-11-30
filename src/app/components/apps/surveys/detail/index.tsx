"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Box, Button, CardContent, CircularProgress, Grid, IconButton, Stack, Tab, Tabs, Tooltip, Typography } from "@mui/material";
import { IconArrowLeft, IconCheck, IconCurrencyPound, IconEdit } from "@tabler/icons-react";
import toast from "react-hot-toast";
import api from "@/utils/axios";
import BlankCard from "@/app/components/shared/BlankCard";
import { StatTile } from "@/app/components/apps/vehicles/detail/common";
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
    if (voId > 0) setVo({ id: voId });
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
        await api.post(`survey-qs/${surveyId}/start`);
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

        <Tabs value={tab} onChange={(_, v) => setTab(v)} variant="scrollable" scrollButtons="auto" sx={{ mt: 2, borderBottom: 1, borderColor: "divider" }}>
          {tabs.map((t) => (
            <Tab key={t.value} value={t.value} label={t.label} />
          ))}
        </Tabs>

        <Box pt={3}>
          {tab === "overview" && <OverviewTab s={s} ins={ins} onTab={setTab} openVariations={openVariations} onDoc={(kind, version) => setDoc({ kind, version })} onMarkClient={() => setMarkClient(true)} onChanged={load} onOpenVo={(id, action) => setVo({ id, action })} onNewVo={() => setNewVo(true)} />}
          {tab === "pd" && <PropertyDetailTab s={s} aiEnabled={!!options?.ai_enabled} onChanged={load} />}
          {tab === "ins" && <InspectionTab s={s} ins={ins} />}
          {tab === "qs" && manage && <QsPricing surveyId={s.id} ins={ins} onChanged={load} awaitingClient={!!s.client_approval && !s.client_approval.approved} onMarkClient={() => setMarkClient(true)} />}
          {tab === "docs" && manage && <DocumentsTab s={s} onChanged={load} />}
          {tab === "history" && <HistoryTab s={s} />}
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
