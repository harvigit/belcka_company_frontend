"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Box,
  Button,
  CircularProgress,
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
import Alert from "@/app/components/apps/surveys/shared/SurveyAlert";
import { createColumnHelper } from "@tanstack/react-table";
import {
  IconClock,
  IconDotsVertical,
  IconEdit,
  IconFileImport,
  IconPlus,
  IconTrash,
  IconUpload,
} from "@tabler/icons-react";
import toast from "react-hot-toast";
import Image from "next/image";
import { useSession } from "next-auth/react";
import { User } from "next-auth";
import api from "@/utils/axios";
import { SearchSelect } from "@/app/components/apps/surveys/shared/SearchSelect";
import SearchField from "@/app/components/apps/surveys/shared/SearchField";
import { useServerTable } from "@/hooks/useServerTable";
import { usePersistentColumnVisibility } from "@/hooks/usePersistentColumnVisibility";
import TablePaginationFooter from "@/app/components/common/TablePaginationFooter";
import InventoryTable from "@/app/components/apps/inventory-new/shared/InventoryTable";
import ColumnVisibilityButton from "@/app/components/apps/inventory-new/shared/ColumnVisibilityButton";
import FilterButton from "@/app/components/apps/inventory-new/shared/FilterButton";
import ConfirmDialog from "@/app/components/apps/inventory-new/shared/ConfirmDialog";
import ImportDialog from "./ImportDialog";
import { CodeDrawer, SheetDrawer, VersionsDialog } from "./Dialogs";
import MultiCodeDialog from "./MultiCodeDialog";
import { HowItWorksButton, HowItWorksNotes } from "@/app/components/apps/surveys/shared/HowItWorks";
import { NhfCode, NhfSheet, apiMessage, money, shortDate, uomLabel } from "./types";
import Chip from "@/app/components/apps/surveys/shared/SurveyChip";
import { useSettingsAccess } from "../access";

const columnHelper = createColumnHelper<NhfCode>();


const SHEET_KEY = "belcka.nhfRates.sheet";
const readSheet = () => {
  try {
    return Number(localStorage.getItem(SHEET_KEY)) || null;
  } catch {
    return null;
  }
};
const text = (v?: string | null) => <Typography className="f-14">{v || "-"}</Typography>;

// No sheet yet: a plain empty state (the only upload button is "Upload NHF sheet" at the top right).
const EmptyState: React.FC = () => (
  <Box sx={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center", py: 6, px: 2, gap: 1 }}>
    <Image src="/images/no-data.png" alt="" width={160} height={160} />
    <Typography variant="h6">No NHF sheet uploaded yet</Typography>
    <Typography className="f-14" color="textSecondary" maxWidth={520}>
      Upload the NHF Excel with <b>Upload NHF sheet</b> at the top right. Its codes and base rates will show here, and
      templates read the rates from this list.
    </Typography>
  </Box>
);

// Survey › Settings › NHF rates: one list of codes per uploaded NHF sheet, with versions.
// Same layout as the other lists: search + filter, columns (eye) and ⋮ menu, table, pagination footer.
const NhfRates: React.FC = () => {
  const { canEdit } = useSettingsAccess();
  const session = useSession();
  const user = session.data?.user as User & { company_id?: number | null };
  const { columnVisibility, onColumnVisibilityChange } = usePersistentColumnVisibility({
    storageKey: `cv_${user?.company_id}_${user?.id}_survey_nhf_rates`,
    enabled: !!user?.id,
    defaultVisibility: { long_description: false, element_2: false, element_3: false },
    alwaysVisibleColumns: ["code", "actions"],
  });

  const [sheets, setSheets] = useState<NhfSheet[] | null>(null);
  const [sheetId, setSheetId] = useState<number | null>(null);
  const [data, setData] = useState<NhfCode[]>([]);
  const [elements, setElements] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [filters, setFilters] = useState<{ element_1: string }>({ element_1: "" });
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
  const [showNotes, setShowNotes] = useState(false);
  // dialogs / drawers
  const [importFor, setImportFor] = useState<NhfSheet | null | undefined>(undefined);
  const [codeDrawer, setCodeDrawer] = useState<{ code: NhfCode | null } | null>(null);
  const [multiOpen, setMultiOpen] = useState(false);
  const [sheetDrawer, setSheetDrawer] = useState(false);
  const [versionsOpen, setVersionsOpen] = useState(false);
  const [toDelete, setToDelete] = useState<{ kind: "sheet" } | { kind: "code"; code: NhfCode } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const sheet = useMemo(() => sheets?.find((s) => s.id === sheetId) ?? null, [sheets, sheetId]);

  const loadSheets = useCallback(async (select?: number | null) => {
    try {
      const res = await api.get("nhf-rates/sheets");
      const list: NhfSheet[] = res.data.data;
      setSheets(list);
      setSheetId((cur) => [select, cur, readSheet()].find((id) => id && list.some((s) => s.id === id)) ?? list[0]?.id ?? null);
    } catch (e) {
      toast.error(apiMessage(e, "Could not load the NHF sheets."));
      setSheets([]);
    }
  }, []);
  useEffect(() => {
    loadSheets();
  }, [loadSheets]);
  useEffect(() => {
    try {
      if (sheetId) localStorage.setItem(SHEET_KEY, String(sheetId));
    } catch {
      /* not remembered */
    }
  }, [sheetId]);

  const lastQuery = useRef("");
  // The shared table hook moves back to page 1 when the search / filters change, but calls this fetch before the new page
  // is set, so it would still ask for the old page (empty list). A changed query always asks for page 1.
  const fetchCodes = async () => {
    if (!sheetId) {
      setData([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const query = JSON.stringify([sheetId, searchTerm.trim(), filters]);
      const page = query === lastQuery.current ? pagination.pageIndex + 1 : 1;
      lastQuery.current = query;
      const params = new URLSearchParams({ page: String(page), limit: String(pagination.pageSize) });
      if (searchTerm.trim()) params.set("search", searchTerm.trim());
      if (filters.element_1) params.set("element_1", filters.element_1);
      const res = await api.get(`nhf-rates/sheets/${sheetId}/codes?${params.toString()}`);
      setData(res.data.data);
      setElements(res.data.elements);
      // pagination like the other list APIs: { totalItems, itemCount, itemsPerPage, totalPages, currentPage }
      const total = res.data.pagination?.totalItems ?? res.data.data.length;
      setTotalRows(total);
      setPageCount(res.data.pagination?.totalPages ?? Math.ceil(total / pagination.pageSize));
    } catch (e) {
      toast.error(apiMessage(e, "Could not load the NHF codes."));
    }
    setLoading(false);
  };

  const columns = [
    columnHelper.accessor("code", {
      header: "Code",
      meta: { label: "Code" },
      cell: ({ row }) => (
        <Box>
          <Typography className="f-14" fontWeight={600}>{row.original.code}</Typography>
          {row.original.source !== "import" && (
            <Chip size="small" color="secondary" variant="outlined" label={row.original.source_note || "By hand"} sx={{ mt: 0.5 }} />
          )}
        </Box>
      ),
    }),
    columnHelper.accessor("short_name", { header: "Short name", meta: { label: "Short name" }, cell: ({ getValue }) => text(getValue()) }),
    columnHelper.accessor("long_description", {
      header: "Long description",
      meta: { label: "Long description" },
      cell: ({ getValue }) =>
        getValue() ? (
          <Tooltip title={getValue()} placement="top-start">
            <Typography className="f-14" color="textSecondary" sx={{ display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", maxWidth: 420 }}>
              {getValue()}
            </Typography>
          </Tooltip>
        ) : (
          text(null)
        ),
    }),
    columnHelper.accessor("element_1", { header: "Element 1", meta: { label: "Element 1" }, cell: ({ getValue }) => text(getValue()) }),
    columnHelper.accessor("element_2", { header: "Element 2", meta: { label: "Element 2" }, cell: ({ getValue }) => text(getValue()) }),
    columnHelper.accessor("element_3", { header: "Element 3", meta: { label: "Element 3" }, cell: ({ getValue }) => text(getValue()) }),
    columnHelper.accessor("uom", { header: "UOM", meta: { label: "UOM" }, cell: ({ getValue }) => text(uomLabel(getValue())) }),
    columnHelper.accessor("rate", {
      header: "Rate",
      meta: { label: "Rate" },
      cell: ({ getValue }) => <Typography className="f-14" fontWeight={600}>{money(getValue())}</Typography>,
    }),
    columnHelper.display({
      id: "actions",
      header: canEdit ? "Actions" : "",
      cell: ({ row }) => (
        <Stack direction="row" spacing={0.5} sx={{ display: canEdit ? undefined : "none" }}>
          <Tooltip title="Edit">
            <IconButton color="primary" onClick={() => setCodeDrawer({ code: row.original })}>
              <IconEdit size={18} />
            </IconButton>
          </Tooltip>
          <Tooltip title="Delete">
            <IconButton color="error" onClick={() => setToDelete({ kind: "code", code: row.original })}>
              <IconTrash size={18} />
            </IconButton>
          </Tooltip>
        </Stack>
      ),
    }),
  ];

  const { table, pagination, setPageCount, totalRows, setTotalRows } = useServerTable({
    data,
    columns,
    fetchData: fetchCodes,
    debounceDependencies: [searchTerm, filters, sheetId],
    state: { columnVisibility },
    onColumnVisibilityChange,
    enableSorting: false,
  });

  const refresh = async (select?: number) => {
    await loadSheets(select);
    await fetchCodes();
  };

  const doDelete = async () => {
    if (!toDelete) return;
    setDeleting(true);
    try {
      if (toDelete.kind === "sheet" && sheet) {
        const res = await api.delete(`nhf-rates/sheets/${sheet.id}`);
        toast.success(res.data.message);
        setSheetId(null);
        await loadSheets(null);
      } else if (toDelete.kind === "code") {
        const res = await api.delete(`nhf-rates/codes/${toDelete.code.id}`);
        toast.success(res.data.message);
        await refresh();
      }
      setToDelete(null);
    } catch (e) {
      toast.error(apiMessage(e, "Could not delete."));
    }
    setDeleting(false);
  };

  const menuItem = (icon: React.ReactNode, label: string, onClick: () => void, color?: string) => (
    <MenuItem
      onClick={() => {
        setMenuAnchor(null);
        onClick();
      }}
      sx={color ? { color } : undefined}
    >
      <ListItemIcon sx={color ? { color } : undefined}>{icon}</ListItemIcon>
      {label}
    </MenuItem>
  );

  if (sheets === null) {
    return (
      <Box textAlign="center" py={6}>
        <CircularProgress size={28} />
      </Box>
    );
  }

  return (
    <Box sx={{ height: "100%", display: "flex", flexDirection: "column" }}>
      {/* Sheet bar: which sheet and its actions on one line, its facts in one grey line below */}
      <Box mx={2} mb={1.5}>
        <Stack direction={{ xs: "column", sm: "row" }} alignItems={{ sm: "center" }} gap={1.5}>
          {sheets.length > 0 && sheet && (
            <Stack direction="row" alignItems="center" gap={1} sx={{ minWidth: 0 }}>
              <SearchSelect
                clearable={false}
                fullWidth={false}
                sx={{ width: 260 }}
                options={sheets.map((s) => ({ value: s.id, label: s.name }))}
                value={sheet.id}
                onChange={(v) => {
                  if (!v) return;
                  setSheetId(Number(v));
                  setSearchTerm("");
                  setFilters({ element_1: "" });
                }}
              />
              <Tooltip title={sheet.current_version?.note || `Version ${sheet.current_version?.version ?? 0} of this sheet`}>
                <Chip size="small" variant="outlined" color="primary" label={`v${sheet.current_version?.version ?? 0}`} />
              </Tooltip>
            </Stack>
          )}
          <Stack direction="row" gap={1} ml={{ sm: "auto" }} alignItems="center" flexShrink={0}>
            <HowItWorksButton open={showNotes} onClick={() => setShowNotes((x) => !x)} />
            {sheets.length > 0 && sheet && (
              <>
                <Tooltip title="Sheet options: versions, rename, delete">
                  <IconButton aria-label="Sheet options" onClick={(e) => setMenuAnchor(e.currentTarget)}>
                    <IconDotsVertical width={18} />
                  </IconButton>
                </Tooltip>
                <Menu anchorEl={menuAnchor} open={!!menuAnchor} onClose={() => setMenuAnchor(null)} anchorOrigin={{ vertical: "bottom", horizontal: "right" }} transformOrigin={{ vertical: "top", horizontal: "right" }}>
                  {canEdit && menuItem(<IconFileImport width={18} />, "Import again (new version)", () => setImportFor(sheet))}
                  {menuItem(<IconClock width={18} />, `Versions${sheet.versions_count > 1 ? ` (${sheet.versions_count})` : ""}`, () => setVersionsOpen(true))}
                  {canEdit && menuItem(<IconEdit width={18} />, "Edit name and date", () => setSheetDrawer(true))}
                  {canEdit && <Divider />}
                  {canEdit && menuItem(<IconTrash width={18} />, "Delete this sheet", () => setToDelete({ kind: "sheet" }), "#e53935")}
                </Menu>
              </>
            )}
            {canEdit && (
              <Button variant="contained" startIcon={<IconUpload width={18} />} onClick={() => setImportFor(null)} sx={{ whiteSpace: "nowrap", flexShrink: 0 }}>
                Upload NHF sheet
              </Button>
            )}
          </Stack>
        </Stack>
        {sheets.length > 0 && sheet && (
          <Typography className="f-14" color="textSecondary" mt={1}>
            {[
              `${sheet.codes_count.toLocaleString("en-GB")} codes`,
              `Effective ${shortDate(sheet.effective_date)}`,
              `Used by ${sheet.used_by_template_lines.toLocaleString("en-GB")} template ${sheet.used_by_template_lines === 1 ? "line" : "lines"}`,
              sheet.current_version?.file_name ? `${sheet.current_version.file_name} (imported ${shortDate(sheet.current_version.created_at)})` : "No file imported",
            ].join("  ·  ")}
          </Typography>
        )}
      </Box>

      <HowItWorksNotes
        open={showNotes}
        onClose={() => setShowNotes(false)}
        sx={{ mx: 2, mb: 2 }}
        points={[
          <><b>One list per uploaded NHF sheet.</b> The name is the sheet tab name in the Excel (e.g. “NHF 7.2”); you can rename it.</>,
          <><b>The code is the link.</b> Templates keep only the code; the description, UOM and rate are read from here, so a change here shows in every template at once.</>,
          <><b>Base rate only.</b> The sheet’s UPLIFT and PRICE columns are not imported. Uplift is set on each project (Project › Settings).</>,
          <><b>Versions, nothing is lost.</b> Uploading the same sheet again makes a new version (v1 → v2). Old versions stay under ⋮ › Versions and can be restored.</>,
          <><b>New sheet name = new entry.</b> Uploading a sheet with a new tab name (e.g. “NHF 8.0”) adds it to the dropdown. Other sheets stay as they are.</>,
          <><b>Two sheets, same code?</b> The sheet with the later effective date is used. Every code in the file is added, including the company DCK… codes; a code without a rate (e.g. DCK105) is skipped – add it with <b>Add element</b>.</>,
          <><b>Add by hand.</b> <b>Add element</b> adds one or many codes to the selected sheet only. Any code can be edited or deleted.</>,
          <><b>Show or hide columns.</b> Use the eye button to choose the columns you see. Code is always shown, and your choice is remembered.</>,
          <><b>Template import is separate.</b> A template brings only areas, groups and elements with their codes. The rate shows because the code is found here.</>,
        ]}
      />

      {!sheets.length ? (
        <EmptyState />
      ) : (
        <>
          <Divider />
          {/* Toolbar: same as the other lists */}
          <Stack mx={2} my={2} justifyContent="space-between" direction={{ xs: "column", sm: "row" }} spacing={{ xs: 1, sm: 2 }}>
            <Grid display="flex" gap={1} alignItems="center">
              <SearchField
                placeholder="Code, words or both, e.g. 4600, door closer"
                title="Words can be in any order; a small typo is fine."
                value={searchTerm}
                onChange={setSearchTerm}
                sx={{ minWidth: { sm: 340 } }}
              />
              {elements.length > 1 && (
                <FilterButton
                  value={filters}
                  onApply={(v) => setFilters({ element_1: v.element_1 ?? "" })}
                  fields={[{ key: "element_1", label: "Element 1", searchable: true, options: elements.map((x) => ({ value: x, label: x })) }]}
                />
              )}
            </Grid>
            <Stack direction="row" alignItems="center" justifyContent="end">
              {canEdit && (
                <Button variant="contained" startIcon={<IconPlus width={18} />} onClick={() => setMultiOpen(true)} sx={{ mr: 1, whiteSpace: "nowrap" }}>
                  Add element
                </Button>
              )}
              <ColumnVisibilityButton table={table} />
            </Stack>
          </Stack>
          <Divider />
          <InventoryTable table={table} loading={loading} rowCount={data.length} />
          <Divider />
          <TablePaginationFooter table={table} totalRows={totalRows} />
        </>
      )}

      <ImportDialog
        open={importFor !== undefined}
        target={importFor ?? null}
        onClose={() => setImportFor(undefined)}
        onImported={async (id) => {
          setImportFor(undefined);
          setSearchTerm("");
          setFilters({ element_1: "" });
          await refresh(id);
        }}
      />
      <MultiCodeDialog
        open={multiOpen}
        sheet={sheet}
        onClose={() => setMultiOpen(false)}
        onSaved={async (m) => {
          toast.success(m);
          setMultiOpen(false);
          await refresh();
        }}
        onMoreOptions={() => {
          setMultiOpen(false);
          setCodeDrawer({ code: null });
        }}
      />
      <CodeDrawer
        open={!!codeDrawer}
        sheet={sheet}
        code={codeDrawer?.code ?? null}
        onClose={() => setCodeDrawer(null)}
        onSaved={async () => {
          setCodeDrawer(null);
          await refresh();
        }}
      />
      <SheetDrawer
        open={sheetDrawer}
        sheet={sheet}
        onClose={() => setSheetDrawer(false)}
        onSaved={async () => {
          setSheetDrawer(false);
          await loadSheets();
        }}
      />
      <VersionsDialog open={versionsOpen} sheet={sheet} onClose={() => setVersionsOpen(false)} onRestored={() => refresh()} />
      <ConfirmDialog
        open={!!toDelete}
        title={toDelete?.kind === "sheet" ? "Delete NHF sheet" : "Delete element"}
        confirmLabel="Delete"
        confirmColor="error"
        busy={deleting}
        onClose={() => setToDelete(null)}
        onConfirm={doDelete}
        message={
          toDelete?.kind === "sheet" ? (
            <>
              Delete <b>{sheet?.name}</b> ({sheet?.codes_count.toLocaleString("en-GB")} codes)? Its versions are deleted too.
            </>
          ) : toDelete?.kind === "code" ? (
            <>
              Delete element <b>{toDelete.code.code}</b> from {sheet?.name}?
            </>
          ) : (
            ""
          )
        }
      >
        {toDelete?.kind === "sheet" && !!sheet?.used_by_template_lines && (
          <Alert severity="warning" sx={{ mt: 2 }}>
            {sheet.used_by_template_lines} template {sheet.used_by_template_lines === 1 ? "line reads its" : "lines read their"} rate from this sheet. They will show <b>no rate</b> unless another sheet has the same codes.
          </Alert>
        )}
      </ConfirmDialog>
    </Box>
  );
};

export default NhfRates;
