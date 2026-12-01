"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Box,
  Button,
  Divider,
  Grid,
  IconButton,
  ListItemIcon,
  Menu,
  MenuItem,
  Stack,
  Tooltip,
  Typography,
} from "@mui/material";
import { createColumnHelper } from "@tanstack/react-table";
import {
  IconCheck,
  IconCircleCheck,
  IconClipboardList,
  IconClockHour4,
  IconCurrencyPound,
  IconDotsVertical,
  IconEdit,
  IconEye,
  IconFileDiff,
  IconPencil,
  IconPlus,
  IconProgress,
  IconSend,
  IconSettings,
  IconTrash,
  IconUserCheck,
  IconUsers,
} from "@tabler/icons-react";
import toast from "react-hot-toast";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import api from "@/utils/axios";
import { User } from "next-auth";
import { useServerTable } from "@/hooks/useServerTable";
import { usePersistentColumnVisibility } from "@/hooks/usePersistentColumnVisibility";
import TablePaginationFooter from "@/app/components/common/TablePaginationFooter";
import InventoryTable from "@/app/components/apps/inventory-new/shared/InventoryTable";
import ColumnVisibilityButton from "@/app/components/apps/inventory-new/shared/ColumnVisibilityButton";
import FilterButton from "@/app/components/apps/inventory-new/shared/FilterButton";
import ConfirmDialog from "@/app/components/apps/inventory-new/shared/ConfirmDialog";
import { CARD_TONE, StatCard } from "@/app/components/apps/vehicles/detail/common";
import { DriverName } from "@/app/components/apps/vehicles/shared";
import SurveySettings from "../settings";
import { HowItWorksButton, HowItWorksNotes } from "../shared/HowItWorks";
import { apiMessage } from "../settings/nhf-rates/types";
import SurveyForm from "./SurveyForm";
import { AssignDialog } from "./dialogs";
import { ClientApprovalDialog } from "../detail/client-approval";
import { STATUS_META, SurveyOptions, SurveyRow, longDate } from "./types";
import Chip from "@/app/components/apps/surveys/shared/SurveyChip";
import SearchField from "@/app/components/apps/surveys/shared/SearchField";
import { WARN_TEXT } from "@/app/components/apps/surveys/shared/colors";

const columnHelper = createColumnHelper<SurveyRow>();
type Tile = "all" | "draft" | "assigned" | "in_progress" | "review" | "completed" | "awaiting" | "vo";
const TILES: { key: Tile; label: string; icon: React.ReactNode; color: keyof typeof CARD_TONE; hint: string }[] = [
  { key: "all", label: "All surveys", icon: <IconClipboardList size={22} />, color: "primary", hint: "Every survey" },
  { key: "draft", label: "Draft", icon: <IconPencil size={22} />, color: "secondary", hint: "Created, no surveyor yet" },
  { key: "assigned", label: "Assigned", icon: <IconUserCheck size={22} />, color: "info", hint: "Surveyor assigned, not started" },
  { key: "in_progress", label: "In progress", icon: <IconProgress size={22} />, color: "warning", hint: "Surveyor is on site" },
  { key: "review", label: "Submitted / QS", icon: <IconSend size={22} />, color: "error", hint: "Sent to the QS, or the QS is pricing" },
  { key: "completed", label: "Completed", icon: <IconCircleCheck size={22} />, color: "success", hint: "Approved and finished" },
  { key: "awaiting", label: "Awaiting client", icon: <IconClockHour4 size={22} />, color: "warning", hint: "Completed; the client's approval is not recorded yet" },
  { key: "vo", label: "VOs to price", icon: <IconFileDiff size={22} />, color: "secondary", hint: "A variation is waiting for the QS" },
];
const NEXT_ICON: Record<NonNullable<SurveyRow["next_step"]>["kind"], React.ReactNode> = {
  start_review: <IconCurrencyPound size={18} />,
  continue_review: <IconCurrencyPound size={18} />,
  price_vo: <IconCurrencyPound size={18} />,
  client_approval: <IconCheck size={18} />,
};
const text = (v?: string | null) => <Typography className="f-14">{v || "-"}</Typography>;

// Surveys: cards, then the list with search, filters and columns. The office manages surveys here (each row's ⋮ menu
// starts with the next step); a surveyor who opens the web sees only their own surveys, view only.
const SurveyList: React.FC = () => {
  const session = useSession();
  const router = useRouter();
  const openSurvey = (id: number) => router.push(`/apps/surveys/view/${id}`);
  const user = session.data?.user as User & { company_id?: number | null };
  const { columnVisibility, onColumnVisibilityChange } = usePersistentColumnVisibility({
    storageKey: `cv_${user?.company_id}_${user?.id}_surveys_list`,
    enabled: !!user?.id,
    defaultVisibility: {},
    alwaysVisibleColumns: ["reference", "actions"],
  });

  const [data, setData] = useState<SurveyRow[]>([]);
  const [counts, setCounts] = useState<Record<Tile, number>>({ all: 0, draft: 0, assigned: 0, in_progress: 0, review: 0, completed: 0, awaiting: 0, vo: 0 });
  const [manage, setManage] = useState<boolean | null>(null);
  const [settingsEdit, setSettingsEdit] = useState(false);
  const [menu, setMenu] = useState<{ anchor: HTMLElement; row: SurveyRow } | null>(null);
  const [loading, setLoading] = useState(true);
  const [tile, setTile] = useState<Tile>("all");
  const [searchTerm, setSearchTerm] = useState("");
  const [filters, setFilters] = useState<{ project_id: string; surveyor_id: string }>({ project_id: "", surveyor_id: "" });
  const [options, setOptions] = useState<SurveyOptions | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [help, setHelp] = useState(false);
  const [formFor, setFormFor] = useState<{ id: number | null } | null>(null);
  const [assignFor, setAssignFor] = useState<SurveyRow | null>(null);
  const [clientFor, setClientFor] = useState<number | null>(null);
  const [toDelete, setToDelete] = useState<SurveyRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadOptions = useCallback(async () => {
    try {
      const res = await api.get("surveys/options");
      setOptions(res.data.data);
    } catch (e) {
      toast.error(apiMessage(e, "Could not load the survey options."));
    }
  }, []);
  useEffect(() => {
    loadOptions();
  }, [loadOptions]);

  const fetchSurveys = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        tile,
        page: String(pagination.pageIndex + 1),
        limit: String(pagination.pageSize),
        ...(searchTerm.trim() ? { search: searchTerm.trim() } : {}),
        ...(filters.project_id ? { project_id: filters.project_id } : {}),
        ...(filters.surveyor_id ? { surveyor_id: filters.surveyor_id } : {}),
      });
      const res = await api.get(`surveys?${params}`);
      setData(res.data.data);
      setCounts(res.data.counts);
      setManage(!!res.data.access?.manage);
      setSettingsEdit(!!res.data.access?.settings);
      // pagination like the other list APIs: { totalItems, itemCount, itemsPerPage, totalPages, currentPage }
      const total = res.data.pagination?.totalItems ?? res.data.data.length;
      setTotalRows(total);
      setPageCount(res.data.pagination?.totalPages ?? Math.ceil(total / pagination.pageSize));
    } catch (e) {
      toast.error(apiMessage(e, "Could not load the surveys."));
    }
    setLoading(false);
  };

  const columns = [
    columnHelper.accessor("reference", {
      header: "Reference",
      cell: ({ row }) => (
        <Typography className="f-14" fontWeight={700} noWrap>
          {row.original.reference}
        </Typography>
      ),
    }),
    columnHelper.accessor("title", {
      header: "Survey",
      cell: ({ row }) => (
        <Box sx={{ cursor: "pointer", minWidth: 220 }} onClick={() => openSurvey(row.original.id)}>
          <Typography className="f-14" fontWeight={600} color="primary">
            {row.original.title}
          </Typography>
          <Typography variant="caption" color="textSecondary">
            {row.original.address?.name ?? "–"} · {row.original.project?.name ?? ""}
          </Typography>
        </Box>
      ),
    }),
    columnHelper.display({
      id: "surveyor",
      header: "Surveyor",
      cell: ({ row }) =>
        row.original.surveyor ? (
          <DriverName name={row.original.surveyor.name} image={row.original.surveyor.image} />
        ) : row.original.editable && manage ? (
          <Button size="small" variant="outlined" startIcon={<IconUsers size={14} />} onClick={() => setAssignFor(row.original)}>
            Assign
          </Button>
        ) : (
          text("-")
        ),
    }),
    columnHelper.accessor("survey_date", {
      header: "Survey date",
      cell: ({ getValue }) => (
        <Typography className="f-14" noWrap>
          {longDate(getValue())}
        </Typography>
      ),
    }),
    columnHelper.accessor("template_name", { header: "Template", cell: ({ getValue }) => text(getValue()) }),
    columnHelper.accessor("status", {
      header: "Status",
      cell: ({ row }) => {
        const m = STATUS_META[row.original.status];
        return (
          <Box sx={{ minWidth: 150 }}>
            <Tooltip title={m.hint}>
              <Chip size="small" color={m.color} label={m.label} />
            </Tooltip>
            {row.original.sub.map((x, i) => (
              <Stack key={i} direction="row" alignItems="center" gap={0.75} mt={0.5} sx={{ color: x.kind === "ok" ? "success.main" : WARN_TEXT }}>
                {x.kind === "ok" ? <IconCheck size={13} /> : <Box sx={{ width: 6, height: 6, borderRadius: "50%", bgcolor: "#f59e0b", mx: "3px" }} />}
                <Typography variant="caption" fontWeight={600} noWrap>
                  {x.text}
                </Typography>
              </Stack>
            ))}
          </Box>
        );
      },
    }),
    columnHelper.display({
      id: "actions",
      header: "Actions",
      cell: ({ row }) => {
        const ed = row.original.editable;
        const next = row.original.next_step;
        return (
          <Stack direction="row" spacing={0.5}>
            <Tooltip title="View">
              <IconButton color="primary" onClick={() => openSurvey(row.original.id)}>
                <IconEye size={18} />
              </IconButton>
            </Tooltip>
            {manage && (
              <>
            <Tooltip title={ed ? "Edit" : "Started surveys cannot be edited"}>
              <span>
                <IconButton color="primary" disabled={!ed} onClick={() => setFormFor({ id: row.original.id })}>
                  <IconEdit size={18} />
                </IconButton>
              </span>
            </Tooltip>
            <Tooltip title={ed ? "Delete" : "Started surveys cannot be deleted"}>
              <span>
                <IconButton color="error" disabled={!ed} onClick={() => setToDelete(row.original)}>
                  <IconTrash size={18} />
                </IconButton>
              </span>
            </Tooltip>
            <Tooltip title={next ? `Next: ${next.label}` : "More actions"}>
              <IconButton aria-label="More actions" aria-haspopup="menu" onClick={(e) => setMenu({ anchor: e.currentTarget, row: row.original })} sx={{ position: "relative" }}>
                <IconDotsVertical size={18} />
                {next && <Box sx={{ position: "absolute", top: 4, right: 4, width: 8, height: 8, borderRadius: "50%", bgcolor: "#f59e0b", boxShadow: "0 0 0 2px #fff" }} />}
              </IconButton>
            </Tooltip>
              </>
            )}
          </Stack>
        );
      },
    }),
  ];

  const { table, pagination, setPageCount, totalRows, setTotalRows } = useServerTable({
    data,
    columns,
    fetchData: fetchSurveys,
    debounceDependencies: [searchTerm, filters, tile],
    state: { columnVisibility },
    onColumnVisibilityChange,
    enableSorting: false,
  });

  const refresh = () => {
    fetchSurveys();
    loadOptions();
  };

  const doDelete = async () => {
    if (!toDelete) return;
    setDeleting(true);
    try {
      const res = await api.delete(`surveys/${toDelete.id}`);
      toast.success(res.data.message);
      setToDelete(null);
      refresh();
    } catch (e) {
      toast.error(apiMessage(e, "Could not delete the survey."));
    }
    setDeleting(false);
  };

  const hasFilters = !!(searchTerm.trim() || filters.project_id || filters.surveyor_id || tile !== "all");

  // The ⋮ menu's first item. Review steps open the survey's QS pricing tab, Mark client approved opens its popup here, a variation opens the survey page.
  const runNext = async (row: SurveyRow) => {
    const next = row.next_step;
    if (!next) return;
    if (next.kind === "start_review") {
      try {
        await api.post(`survey-qs/${row.id}/start`);
      } catch (e) {
        toast.error(apiMessage(e, "Could not start the review."));
        return;
      }
      router.push(`/apps/surveys/view/${row.id}?tab=qs`);
    } else if (next.kind === "continue_review") router.push(`/apps/surveys/view/${row.id}?tab=qs`);
    else if (next.kind === "client_approval") setClientFor(row.id);
    else if (next.kind === "price_vo" && next.variation_id) router.push(`/apps/surveys/view/${row.id}?vo=${next.variation_id}`);
    else openSurvey(row.id);
  };

  return (
    <Box sx={{ display: "flex", flexDirection: "column" }}>
      <Stack direction="row" alignItems="center" sx={{ px: 2, pt: 2 }}>
        <Box>
          <Typography variant="h5">Surveys</Typography>
          <Typography variant="body2" color="textSecondary">
            {manage === false
              ? "The surveys you work on. View only: the office makes the changes."
              : "Create a survey for a project address, choose its template and property detail, and assign a surveyor."}
          </Typography>
        </Box>
      </Stack>

      <Box sx={{ px: 2, pt: 2, pb: 1, display: "grid", gap: 2, gridTemplateColumns: { xs: "repeat(2, 1fr)", sm: "repeat(4, 1fr)", xl: "repeat(8, 1fr)" } }}>
        {TILES.map((t) => (
          <Box key={t.key}>
            <StatCard
              icon={t.icon}
              tone={CARD_TONE[t.color]}
              value={counts[t.key] ?? 0}
              label={t.label}
              hint={t.hint}
              active={tile === t.key}
              title={tile === t.key && t.key !== "all" ? "Show all surveys" : `Show: ${t.label}`}
              onClick={() => setTile(tile === t.key ? "all" : t.key)}
            />
          </Box>
        ))}
      </Box>

      <Stack mx={2} my={1.5} justifyContent="space-between" direction={{ xs: "column", sm: "row" }} spacing={{ xs: 1, sm: 2 }}>
        <Grid display="flex" gap={1} alignItems="center" flexWrap="wrap">
          <SearchField placeholder="Search reference, title, address or surveyor" value={searchTerm} onChange={setSearchTerm} sx={{ minWidth: { sm: 340 } }} />
          <FilterButton
            value={filters}
            onApply={(v) => setFilters({ project_id: v.project_id ?? "", surveyor_id: v.surveyor_id ?? "" })}
            fields={[
              { key: "project_id", label: "Project", searchable: true, options: (options?.projects ?? []).map((p) => ({ value: String(p.id), label: p.name })) },
              { key: "surveyor_id", label: "Surveyor", avatar: true, options: (options?.surveyors ?? []).map((u) => ({ value: String(u.id), label: u.name, image: u.image })) },
            ]}
          />
        </Grid>
        <Stack direction="row" alignItems="center" justifyContent="end" gap={1}>
          <HowItWorksButton open={help} onClick={() => setHelp((x) => !x)} />
          {manage && (
            <Button variant="contained" startIcon={<IconPlus width={18} />} onClick={() => setFormFor({ id: null })}>
              Create survey
            </Button>
          )}
          <ColumnVisibilityButton table={table} />
          {manage && (
            <Tooltip title="Settings: templates, NHF rates and units">
              <IconButton aria-label="Settings" onClick={() => setSettingsOpen(true)}>
                <IconSettings size={20} />
              </IconButton>
            </Tooltip>
          )}
        </Stack>
      </Stack>
      <HowItWorksNotes
        open={help}
        onClose={() => setHelp(false)}
        sx={{ mx: 2, mb: 1.5 }}
        points={
          manage === false
            ? [
                <>Here are the surveys you are the surveyor of. You do the survey in the <b>Belcka app</b>; this page is view only.</>,
                <>Open a survey to see its property detail, what you recorded in the inspection, and its history. Prices are not shown here.</>,
                <>If the QS sends a survey back for <b>rework</b>, it shows as In progress with the QS note. Change it in the app and submit again.</>,
              ]
            : [
                <><b>Create survey</b>: pick the project and address, name it, choose the <b>template</b> (the checklist), then the surveyor and the date. A property detail PDF is optional.</>,
                <>No surveyor = <b>Draft</b>. With a surveyor it is <b>Assigned</b> and appears in that surveyor&apos;s app. You can edit, assign or delete it until the surveyor starts.</>,
                <>The surveyor inspects every element in the app (<b>Work needed</b>, <b>No work</b> or <b>Not accessible</b>, with photos) and submits it. It then shows under <b>Submitted / QS</b>.</>,
                <>The QS prices it on the survey page (<b>QS pricing</b> tab), can send it back for <b>rework</b>, and <b>approves</b> it. Approving issues the Photo Survey Report and the Priced SOW.</>,
                <>An approved survey waits under <b>Awaiting client</b> until you record the client&apos;s approval (⋮ › <b>Mark client approved</b>).</>,
                <>Extra or removed work after approval is a <b>variation</b> (VO-001, VO-002 …), made on the survey page. The surveyor checks it in the app, then it shows under <b>VOs to price</b>.</>,
                <>The tiles filter the list. In ⋮ the <b>next step</b> of each survey is ready to click (e.g. Start review, Price VO-001).</>,
                <>⚙ <b>Settings</b> holds the templates, NHF rates and units. Only a company admin can change them.</>,
              ]
        }
      />
      <Divider />
      {!loading && !data.length ? (
        <Box sx={{ py: 6, px: 2, textAlign: "center" }}>
          <Box component="img" src="/images/no-data.png" alt="" sx={{ width: 120, opacity: 0.8, mb: 1 }} />
          <Typography color="textSecondary">
            {hasFilters
              ? "No survey matches these filters."
              : manage === false
                ? "No surveys for you yet. They show here once the office assigns one to you."
                : "No surveys yet. Use Create survey above to add the first one."}
          </Typography>
        </Box>
      ) : (
        <InventoryTable table={table} loading={loading} rowCount={data.length} onRowClick={(row: SurveyRow) => openSurvey(row.id)} />
      )}
      <Divider />
      <TablePaginationFooter table={table} totalRows={totalRows} />

      <Menu anchorEl={menu?.anchor} open={!!menu} onClose={() => setMenu(null)} anchorOrigin={{ vertical: "bottom", horizontal: "right" }} transformOrigin={{ vertical: "top", horizontal: "right" }}>
        {menu?.row.next_step && [
          <Typography key="h" variant="caption" color="textSecondary" fontWeight={700} sx={{ px: 2, pt: 0.5, display: "block", textTransform: "uppercase", letterSpacing: ".04em" }}>
            Next step
          </Typography>,
          <MenuItem
            key="n"
            onClick={() => {
              const r = menu.row;
              setMenu(null);
              runNext(r);
            }}
            sx={{ color: "primary.main", fontWeight: 600 }}
          >
            <ListItemIcon sx={{ color: "primary.main" }}>{NEXT_ICON[menu.row.next_step.kind]}</ListItemIcon>
            {menu.row.next_step.label}
          </MenuItem>,
          <Divider key="d" />,
        ]}
        <MenuItem
          onClick={() => {
            const r = menu!.row;
            setMenu(null);
            openSurvey(r.id);
          }}
        >
          <ListItemIcon><IconEye size={18} /></ListItemIcon>
          View survey
        </MenuItem>
        <MenuItem
          disabled={!menu?.row.editable}
          onClick={() => {
            const r = menu!.row;
            setMenu(null);
            setFormFor({ id: r.id });
          }}
        >
          <ListItemIcon><IconEdit size={18} /></ListItemIcon>
          Edit
        </MenuItem>
        <Divider />
        <MenuItem
          disabled={!menu?.row.editable}
          sx={{ color: "error.main" }}
          onClick={() => {
            const r = menu!.row;
            setMenu(null);
            setToDelete(r);
          }}
        >
          <ListItemIcon sx={{ color: "error.main" }}><IconTrash size={18} /></ListItemIcon>
          Delete
        </MenuItem>
      </Menu>

      <SurveyForm
        open={!!formFor}
        surveyId={formFor?.id ?? null}
        options={options}
        onClose={() => setFormFor(null)}
        onSaved={() => {
          setFormFor(null);
          refresh();
        }}
      />
      <ClientApprovalDialog
        surveyId={clientFor}
        onClose={() => setClientFor(null)}
        onSaved={() => {
          setClientFor(null);
          refresh();
        }}
      />
      <AssignDialog
        survey={assignFor}
        surveyors={options?.surveyors ?? []}
        onClose={() => setAssignFor(null)}
        onAssigned={() => {
          setAssignFor(null);
          refresh();
        }}
      />
      <ConfirmDialog
        open={!!toDelete}
        title="Delete survey"
        confirmLabel="Delete"
        confirmColor="error"
        busy={deleting}
        onClose={() => setToDelete(null)}
        onConfirm={doDelete}
        message={
          toDelete ? (
            <>
              Delete <b>{toDelete.reference}</b> · {toDelete.title}?
            </>
          ) : (
            ""
          )
        }
      />
      <SurveySettings
        open={settingsOpen}
        canEdit={settingsEdit}
        onClose={() => {
          setSettingsOpen(false);
          loadOptions();
        }}
      />
    </Box>
  );
};

export default SurveyList;
