"use client";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  readListingTableState,
  removeListingTableState,
  writeListingTableState,
} from "@/utils/listingTableStateStorage";
import {
  Typography,
  Box,
  TextField,
  InputAdornment,
  TableContainer,
  Table,
  TableHead,
  TableRow,
  TableCell,
  TableBody,
  IconButton,
  Popover,
  FormGroup,
  FormControlLabel,
  Checkbox,
  Stack,
  Divider,
  Grid,
  Button,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  MenuItem,
  Autocomplete,
  Menu,
  ListItemIcon,
  Tooltip,
} from "@mui/material";
import {
  IconSearch,
  IconEye,
  IconFilter,
  IconX,
  IconTrash,
  IconNote,
  IconPointFilled,
  IconDotsVertical,
  IconNotes,
  IconPlus,
  IconFileExport,
  IconFileImport,
} from "@tabler/icons-react";
import CustomCheckbox from "@/app/components/forms/theme-elements/CustomCheckbox";
import dayjs from "dayjs";
import customParseFormat from "dayjs/plugin/customParseFormat";

dayjs.extend(customParseFormat);
import { useSession } from "next-auth/react";
import { User } from "next-auth";
import api from "@/utils/axios";
import { tableFilterOptions } from "@/utils/uniqueFilterOptions";
import PermissionGuard from "@/app/auth/PermissionGuard";
import TablePaginationFooter from "@/app/components/common/TablePaginationFooter";
import { flexRender } from "@/utils/flexRender";
import { useServerTable } from "@/hooks/useServerTable";
import Image from "next/image";
import SkeletonLoader from "@/app/components/SkeletonLoader";
import toast from "react-hot-toast";
import ArchiveAddress from "../../addresses/list/archive-address-list";
import CaseAddDrawer from "./case-add-drawer";
import CaseDetail from "@/app/components/apps/cases/detail";
import { usePersistentColumnVisibility } from "@/hooks/usePersistentColumnVisibility";
import ExcelImportModal from "@/app/components/common/ExcelImportModal";
import InternalOrderDetailDrawer, {
  type InternalOrderDetail,
} from "@/app/components/apps/project/detail/InternalOrderDetailDrawer";
import IOSSwitch from "@/app/components/common/IOSSwitch";

type CaseFilters = {
  status: string;
  type: string;
  project_id: string;
  parent_address_id: string;
};

type CasesTableCookieState = {
  search?: string;
  filters?: Partial<CaseFilters>;
  pagination?: {
    pageIndex?: number;
    pageSize?: number;
  };
};

const DEFAULT_CASE_FILTERS: CaseFilters = {
  status: "",
  type: "",
  project_id: "",
  parent_address_id: "",
};

const getCasesTableStateKey = (
  userId?: number | string,
  companyId?: number | string | null,
) => (userId && companyId ? `cases_table_state_${userId}_${companyId}` : "");

const normalizeCaseFilterValue = (value?: string | number | null) => {
  if (value === undefined || value === null || value === "All") return "";
  return String(value);
};

const normalizeCaseFilters = (
  filters?: Partial<CaseFilters> | Record<string, string | number>,
  lockedProjectId?: string,
): CaseFilters => ({
  status: normalizeCaseFilterValue(filters?.status),
  type: normalizeCaseFilterValue(filters?.type),
  project_id: lockedProjectId || normalizeCaseFilterValue(filters?.project_id),
  parent_address_id: normalizeCaseFilterValue(filters?.parent_address_id),
});

const readCasesTableStateCookie = (key: string): CasesTableCookieState => {
  if (!key) return {};

  const saved = readListingTableState(key);
  if (!saved) return {};

  try {
    return JSON.parse(saved);
  } catch (error) {
    console.error("Failed to parse cases table state cookie", error);
    removeListingTableState(key);
    return {};
  }
};

const CASE_LIST_SORT_FIELDS: Record<string, string> = {
  name: "name",
  project_name: "project_name",
  progress: "progress",
  status: "status",
  case_id: "case_id",
  reference: "ref",
  address_type: "address_type",
  start_date: "start_date",
  end_date: "end_date",
};

const CASE_LIST_ROW_SORT_KEYS: Record<string, string> = {
  name: "name",
  project_name: "project_name",
  progress: "progress",
  status: "status_int",
  case_id: "case_id",
  reference: "ref",
  address_type: "address_type",
  start_date: "start_date",
  end_date: "end_date",
};

const isEmptySortValue = (value: any) =>
  value === null ||
  value === undefined ||
  String(value).trim() === "" ||
  String(value).trim() === "-";

const STATUS_SORT_RANK: Record<number, number> = {
  13: 1,
  3: 2,
  4: 3,
};

const parseSortDate = (value: any) => {
  if (value == null || value === "") return null;
  const parsed = dayjs(value);
  return parsed.isValid() ? parsed.valueOf() : null;
};

const sortCaseListRows = (rows: any[], sorting: any[]) => {
  if (!sorting?.length) return rows;
  const columnId = sorting[0].id;
  const key = CASE_LIST_ROW_SORT_KEYS[columnId];
  if (!key) return rows;
  const modifier = sorting[0].desc ? -1 : 1;

  return [...rows].sort((a, b) => {
    const av = a?.[key];
    const bv = b?.[key];

    if (key === "status_int") {
      return (
        ((STATUS_SORT_RANK[Number(av)] ?? 99) -
          (STATUS_SORT_RANK[Number(bv)] ?? 99)) *
        modifier
      );
    }

    const aEmpty = isEmptySortValue(av);
    const bEmpty = isEmptySortValue(bv);
    if (aEmpty && bEmpty) return 0;
    if (aEmpty) return 1;
    if (bEmpty) return -1;

    if (key === "progress") {
      return (
        ((parseFloat(String(av)) || 0) - (parseFloat(String(bv)) || 0)) *
        modifier
      );
    }

    if (key === "start_date" || key === "end_date") {
      const at = parseSortDate(av);
      const bt = parseSortDate(bv);
      if (at == null && bt == null) return 0;
      if (at == null) return 1;
      if (bt == null) return -1;
      return (at - bt) * modifier;
    }

    return (
      String(av).localeCompare(String(bv), undefined, {
        numeric: true,
        sensitivity: "base",
      }) * modifier
    );
  });
};

type InternalOrderItem = InternalOrderDetail & {
  id: number;
  source?: "store" | "collect" | "po";
  type_key?: "store" | "collect" | "po";
  total?: number | string | null;
};

const formatOrderMoney = (value: number | string, currency = "£") =>
  `${currency}${Number(value || 0).toLocaleString("en-GB", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

interface CaseSummary {
  id: number;
  name: string;
  cases: number;
  status: number;
  latest_start: string | null;
  finish_date: string | null;
  parent_address_id?: number | null;
  parent_addresses_name?: string | null;
}

interface ClickToEditProgressProps {
  value: string | number | null | undefined;
  rowId: number;
  statusInt: number;
  editedBy?: string | null;
  editedAt?: string | null;
  onSave: (rowId: number, progress: number) => Promise<void>;
}

const ADDRESS_PROGRESS_STATUS = {
  TODO: { status_int: 13, status_text: "To Do" },
  IN_PROGRESS: { status_int: 3, status_text: "In Progress" },
  COMPLETED: { status_int: 4, status_text: "Completed" },
} as const;

const parseProgress = (value: string | number | null | undefined) => {
  if (value === null || value === undefined) return 0;
  if (typeof value === "number") return value;
  return Number(String(value).replace("%", ""));
};

const progressToStatus = (progress: number) => {
  if (progress <= 0) return ADDRESS_PROGRESS_STATUS.TODO;
  if (progress >= 100) return ADDRESS_PROGRESS_STATUS.COMPLETED;
  return ADDRESS_PROGRESS_STATUS.IN_PROGRESS;
};

const ClickToEditProgress: React.FC<ClickToEditProgressProps> = ({
  value,
  rowId,
  statusInt,
  editedBy,
  editedAt,
  onSave,
}) => {
  const numericValue = value ? parseProgress(value) : 0;

  const [localValue, setLocalValue] = React.useState(numericValue);
  const [isEditing, setIsEditing] = React.useState(false);
  const [isHovering, setIsHovering] = React.useState(false);
  const [loadingProgress, setLoadingProgress] = React.useState(false);

  React.useEffect(() => {
    setLocalValue(numericValue);
  }, [numericValue]);

  let color = "textPrimary";
  if (statusInt === 13) color = "#999999";
  else if (statusInt === 4) color = "#32A852";
  else if (statusInt === 3) color = "#FF7F00";

  const saveProgress = async () => {
    const clampedValue = Math.min(100, Math.max(0, localValue));

    if (clampedValue === numericValue) {
      setIsEditing(false);
      setIsHovering(false);
      return;
    }

    try {
      setLoadingProgress(true);
      await onSave(rowId, clampedValue);
      setIsEditing(false);
      setIsHovering(false);
    } catch (error: any) {
      setLocalValue(numericValue);
      toast.error(error?.message || "Failed to update progress");
    } finally {
      setLoadingProgress(false);
    }
  };

  const preventRowNav = (e: React.SyntheticEvent) => {
    e.stopPropagation();
  };

  return (
    <Box
      data-prevent-row-nav="true"
      sx={{ display: "flex", alignItems: "center", position: "relative" }}
      onClick={preventRowNav}
      onMouseDown={preventRowNav}
      onPointerDown={preventRowNav}
      onMouseEnter={() => setIsHovering(true)}
      onMouseLeave={() => {
        if (!isEditing) setIsHovering(false);
      }}
    >
      {editedBy && editedAt && (
        <Tooltip
          title={`Modified by ${editedBy} on ${editedAt.slice(0, 16)}`}
          arrow
          placement="top"
        >
          <Box
            onMouseEnter={() => {
              if (!isEditing) setIsHovering(false);
            }}
            onMouseLeave={() => {
              if (!isEditing) setIsHovering(false);
            }}
            sx={{
              position: "absolute",
              left: "-15px",
              top: "50%",
              transform: "translateY(-50%)",
              display: "flex",
              alignItems: "center",
              cursor: "pointer",
            }}
          >
            <IconPointFilled size={16} style={{ color: "#ff9800" }} />
          </Box>
        </Tooltip>
      )}

      {isHovering || isEditing ? (
        <TextField
          type="text"
          size="small"
          inputProps={{
            maxLength: 3,
            min: 0,
            max: 100,
            inputMode: "numeric",
            pattern: "[0-9]*",
          }}
          value={localValue}
          autoFocus={isEditing}
          disabled={loadingProgress}
          onChange={(e) => setLocalValue(Number(e.target.value) || 0)}
          onClick={preventRowNav}
          onMouseDown={preventRowNav}
          onFocus={() => setIsEditing(true)}
          onBlur={saveProgress}
          onKeyDown={(e) => e.key === "Enter" && saveProgress()}
          sx={{
            width: 56,
            "& .MuiOutlinedInput-notchedOutline": {
              borderColor: isEditing ? "#1976d2" : "transparent",
            },
            "&:hover .MuiOutlinedInput-notchedOutline": {
              borderColor: "#1976d2",
            },
            "& .MuiInputBase-input": {
              textAlign: "center",
              p: "6px",
            },
          }}
        />
      ) : (
        <Typography
          fontWeight={700}
          color={color}
          sx={{ px: 1.5, cursor: "pointer" }}
          onMouseEnter={() => setIsHovering(true)}
          onMouseLeave={() => !isEditing && setIsHovering(false)}
          onMouseDown={preventRowNav}
          onClick={(e) => {
            e.stopPropagation();
            setIsEditing(true);
          }}
        >
          {value}
        </Typography>
      )}
    </Box>
  );
};

const INTERNAL_ORDER_TABLE_COLUMNS = [
  { id: "date", accessorKey: "date" },
];

const CasesList = ({
  projectId,
  isUserProfile = false,
  embedded = false,
}: {
  projectId?: number;
  isUserProfile?: boolean;
  embedded?: boolean;
} = {}) => {
  const [data, setData] = useState<CaseSummary[]>([]);
  const [internalOrdersOpen, setInternalOrdersOpen] = useState(false);
  const [internalOrdersLoading, setInternalOrdersLoading] = useState(false);
  const [internalOrderSearch, setInternalOrderSearch] = useState("");
  const [internalOrderSum, setInternalOrderSum] = useState(0);
  const [internalOrderCurrency, setInternalOrderCurrency] = useState("£");
  const [internalOrdersLoaded, setInternalOrdersLoaded] = useState(false);
  const [internalOrders, setInternalOrders] = useState<InternalOrderItem[]>([]);
  const [selectedInternalOrder, setSelectedInternalOrder] =
    useState<InternalOrderItem | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [filters, setFilters] = useState<CaseFilters>({
    ...DEFAULT_CASE_FILTERS,
    project_id: projectId ? String(projectId) : "",
  });
  const [tempFilters, setTempFilters] = useState(filters);
  const [projectList, setProjectList] = useState<any[]>([]);
  const [parentAddressList, setParentAddressList] = useState<any[]>([]);
  const [parentFilterList, setParentFilterList] = useState<any[]>([]);
  const restoredTableStateKeyRef = useRef("");
  const skipNextDependencyPageResetRef = useRef(false);
  const [isTableStateReady, setIsTableStateReady] = useState(
    Boolean(projectId),
  );

  const getClearedFilters = () => ({
    ...DEFAULT_CASE_FILTERS,
    project_id: projectId ? String(projectId) : "",
  });

  // Shows the clear (X) button when search or any filter (status, project, type) is applied.
  const hasActiveFilters = Boolean(
    search.trim() ||
    (filters.status && filters.status !== "All") ||
    // filters.parent_address_id ||
    (!projectId && filters.project_id) ||
    filters.type,
  );

  useEffect(() => {
    if (!projectId) return;
    setFilters((prev) => ({ ...prev, project_id: String(projectId) }));
    setTempFilters((prev) => ({ ...prev, project_id: String(projectId) }));
  }, [projectId]);

  const [selectedRowIds, setSelectedRowIds] = useState<Set<number>>(new Set());
  const handleSelectAllRows = (checked: boolean) => {
    if (checked) {
      const allIds = data.map((item: any) => item.id);
      setSelectedRowIds(new Set(allIds));
    } else {
      setSelectedRowIds(new Set());
    }
  };

  const [hoveredRow, setHoveredRow] = useState<number | null>(null);
  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
  const [anchorEl2, setAnchorEl2] = useState<null | HTMLElement>(null);
  const openMenu = Boolean(anchorEl);
  const openMenu2 = Boolean(anchorEl2);
  const [openDialog, setOpenDialog] = useState(false);
  const [archiveList, setArchiveList] = useState(false);
  const [sorting, setSorting] = useState<any[]>([]);
  const [openModel, setOpenModel] = useState(false);

  const [addCaseDrawerOpen, setAddCaseDrawerOpen] = useState(false);
  const [detailCaseId, setDetailCaseId] = useState<number | null>(null);

  const handleClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    setAnchorEl(event.currentTarget);
  };
  const handleClose = () => {
    setAnchorEl2(null);
    setAnchorEl(null);
  };

  const handleClickMenu = (event: React.MouseEvent<HTMLButtonElement>) => {
    setAnchorEl2(event.currentTarget);
  };
  const tableContainerRef = React.useRef<HTMLDivElement>(null);
  const [isScrollable, setIsScrollable] = React.useState(false);

  const session = useSession();
  const user = session.data?.user as User & {
    company_id?: number | null;
    id?: number | string;
  };
  const casesTableStateKey = useMemo(
    () => (projectId ? "" : getCasesTableStateKey(user?.id, user?.company_id)),
    [projectId, user?.id, user?.company_id],
  );
  const { columnVisibility, onColumnVisibilityChange } =
    usePersistentColumnVisibility({
      storageKey: `cv_${user?.company_id}_${user?.id}_cases`,
      enabled: !!user?.id,
    });

  React.useEffect(() => {
    const checkScroll = () => {
      if (tableContainerRef.current) {
        setIsScrollable(
          tableContainerRef.current.scrollWidth >
            tableContainerRef.current.clientWidth,
        );
      }
    };
    checkScroll();
    window.addEventListener("resize", checkScroll);

    const observer = new MutationObserver(checkScroll);
    if (tableContainerRef.current) {
      observer.observe(tableContainerRef.current, {
        childList: true,
        subtree: true,
        characterData: true,
      });
    }

    return () => {
      window.removeEventListener("resize", checkScroll);
      observer.disconnect();
    };
  }, []);

  const fetchProjectsAndAddresses = async () => {
    if (!user?.company_id) return;
    try {
      const [projRes, addrRes] = await Promise.all([
        api.get(`project/get?company_id=${user.company_id}`),
        api.get(
          `address/get-parent?company_id=${user.company_id}`,
        ),
      ]);
      if (projRes.data?.info) setProjectList(projRes.data.info);

      const addrData =
        addrRes.data?.info?.data ||
        addrRes.data?.info ||
        addrRes.data?.data ||
        [];
      setParentAddressList(addrData);
      if (!projectId) {
        setParentFilterList(addrData);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const formatDate = (date: string | undefined) => {
    return dayjs(date ?? "").isValid() ? dayjs(date).format("DD/MM/YYYY") : "-";
  };

  const [internalOrdersTotal, setInternalOrdersTotal] = useState(0);

  const fetchInternalOrders = async () => {
    if (!internalOrdersOpen || !user?.company_id) return;

    const targetProjectId = projectId || Number(filters.project_id) || 0;
    setInternalOrdersLoading(true);
    try {
      const params = new URLSearchParams({
        company_id: String(user.company_id),
        page: String(internalPagination.pageIndex + 1),
        limit: String(internalPagination.pageSize),
      });
      if (targetProjectId) params.set("project_id", String(targetProjectId));
      const query = internalOrderSearch.trim();
      if (query) params.set("search", query);

      const res = await api.get(
        `project/internal-orders?${params.toString()}`,
      );
      const rows = (
        Array.isArray(res.data?.info) ? res.data.info : []
      ) as InternalOrderItem[];
      const pagMeta = res.data?.data || {};
      setInternalOrders(rows);
      setInternalOrderCurrency(res.data?.currency || rows[0]?.currency || "£");
      setInternalOrderSum(Number(res.data?.total ?? 0));
      setInternalOrdersTotal(Number(pagMeta.totalItems ?? rows.length));
      setInternalPageCount(
        Number(pagMeta.totalPages ?? (rows.length ? 1 : 0)),
      );
      setInternalOrdersLoaded(true);
    } catch (error) {
      console.error(error);
      setInternalOrders([]);
      setInternalOrderSum(0);
      setInternalOrdersTotal(0);
      setInternalPageCount(0);
      setInternalOrdersLoaded(false);
      toast.error("Failed to load internal orders");
    } finally {
      setInternalOrdersLoading(false);
    }
  };

  const fetchInternalOrdersSummary = async () => {
    if (!user?.company_id) return;
    const targetProjectId = projectId || Number(filters.project_id) || 0;
    try {
      const params = new URLSearchParams({
        company_id: String(user.company_id),
        page: "1",
        limit: "1",
      });
      if (targetProjectId) params.set("project_id", String(targetProjectId));
      const res = await api.get(`project/internal-orders?${params.toString()}`);
      const rows = Array.isArray(res.data?.info) ? res.data.info : [];
      setInternalOrderCurrency(res.data?.currency || rows[0]?.currency || "£");
      setInternalOrderSum(Number(res.data?.total ?? 0));
      setInternalOrdersLoaded(true);
    } catch (error) {
      console.error(error);
    }
  };

  useEffect(() => {
    if (internalOrdersOpen) return;
    fetchInternalOrdersSummary();
  }, [projectId, filters.project_id, user?.company_id]);

  const {
    table: internalOrdersTable,
    pagination: internalPagination,
    setPageCount: setInternalPageCount,
  } = useServerTable({
    data: internalOrders,
    columns: INTERNAL_ORDER_TABLE_COLUMNS,
    fetchData: fetchInternalOrders,
    debounceDependencies: [
      internalOrderSearch,
      internalOrdersOpen,
      projectId,
      filters.project_id,
      user?.company_id,
    ],
    manualSorting: true,
    forceServerSorting: true,
    getRowId: (row) => `${row.type_key || row.source}-${row.id}`,
  });

  useEffect(() => {
    fetchProjectsAndAddresses();
  }, [user?.company_id, projectId]);

  const fetchCases = async () => {
    if (!user?.company_id) return;
    if (!projectId && !isTableStateReady) return;
    setLoading(true);
    try {
      let url = `address/get?&company_id=${user.company_id}&page=${pagination.pageIndex + 1}&limit=${pagination.pageSize}`;
      if (filters.status && filters.status !== "All")
        url += `&status_text=${filters.status}`;
      if (filters.project_id) url += `&project_id=${filters.project_id}`;
      // if (filters.parent_address_id)
      //   url += `&parent_address_id=${filters.parent_address_id}`;
      if (filters.type) url += `&type=${filters.type}`;
      if (search) url += `&search=${encodeURIComponent(search)}`;

      if (sorting && sorting.length > 0) {
        const sortBy = CASE_LIST_SORT_FIELDS[sorting[0].id];
        if (sortBy) {
          url += `&sort_by=${sortBy}&sort_order=${sorting[0].desc ? "desc" : "asc"}`;
        }
      }

      const res = await api.get(url);

      if (res.data) {
        const responseData =
          res.data.info?.data || res.data.info || res.data.data || [];
        setData(sortCaseListRows(responseData, sorting));
        if (projectId) {
          const apiFilterOptions = res.data.filter_options || {};
          setParentFilterList((prev) =>
            tableFilterOptions(
              apiFilterOptions.parent_addresses,
              responseData,
              "parent_address_id",
              "parent_addresses_name",
              prev,
            ),
          );
        }
        const pagMeta =
          res.data.data?.totalPages !== undefined ||
          res.data.data?.totalItems !== undefined
            ? res.data.data
            : res.data.info && res.data.info.totalPages !== undefined
              ? res.data.info
              : res.data.data || {};

        if (pagMeta.totalItems !== undefined) {
          setTotalRows(pagMeta.totalItems);
        } else if (pagMeta.total !== undefined) {
          setTotalRows(pagMeta.total);
        } else {
          setTotalRows(responseData.length);
        }

        if (pagMeta.totalPages !== undefined) {
          setPageCount(pagMeta.totalPages);
        } else if (pagMeta.last_page !== undefined) {
          setPageCount(pagMeta.last_page);
        }
      }
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  const fallbackCopy = (text: string) => {
    try {
      const textArea = document.createElement("textarea");
      textArea.value = text;
      textArea.style.position = "fixed";
      textArea.style.opacity = "0";
      document.body.appendChild(textArea);

      textArea.focus();
      textArea.select();
      textArea.setSelectionRange(0, textArea.value.length);

      const successful = (document as any).execCommand("copy");
      document.body.removeChild(textArea);

      if (successful) toast.success("Copied!");
      else toast.error("Copy failed!");
    } catch (err) {
      console.error("Fallback copy failed:", err);
      toast.error("Failed to copy!");
    }
  };

  const openCaseDetail = useCallback((id?: number) => {
    if (!id) return;
    setDetailCaseId(id);
  }, []);

  const handleProgressSave = useCallback(
    async (rowId: number, clampedValue: number) => {
      const res = await api.put("address/change-address-progress", {
        id: rowId,
        progress: clampedValue,
      });

      if (!res.data?.IsSuccess) {
        throw new Error(res.data?.message || "Failed to update progress");
      }

      const info = res.data.info || {};
      const derived = progressToStatus(clampedValue);

      setData((prev: any[]) =>
        prev.map((item) =>
          item.id === rowId
            ? {
                ...item,
                progress: info.progress ?? `${clampedValue}%`,
                status_int: info.status ?? derived.status_int,
                status_text: info.status_text ?? derived.status_text,
              }
            : item,
        ),
      );

      toast.success(res.data.message);
    },
    [],
  );

  const [visibilitySavingIds, setVisibilitySavingIds] = useState<Set<number>>(
    () => new Set(),
  );

  // Off shows "-" instead of this case in the check-in, expense and pricework lists.
  const handleListVisibilityToggle = useCallback(
    async (rowId: number, showInLists: boolean) => {
      const setRowValue = (value: boolean) =>
        setData((prev: any[]) =>
          prev.map((item) =>
            item.id === rowId ? { ...item, show_in_lists: value } : item,
          ),
        );
      const setSaving = (saving: boolean) =>
        setVisibilitySavingIds((prev) => {
          const next = new Set(prev);
          if (saving) next.add(rowId);
          else next.delete(rowId);
          return next;
        });

      setRowValue(showInLists);
      setSaving(true);
      try {
        const res = await api.put("address/list-visibility", {
          id: rowId,
          show_in_lists: showInLists,
        });
        if (!res.data?.IsSuccess) {
          throw new Error(res.data?.message);
        }
        toast.success(res.data.message);
      } catch (error: any) {
        setRowValue(!showInLists);
        toast.error(
          error?.response?.data?.message ||
            error?.message ||
            "Failed to update case visibility",
        );
      } finally {
        setSaving(false);
      }
    },
    [],
  );

  const exportCases = async () => {
    try {
      const selectedIds = Array.from(selectedRowIds);
      const payload: Record<string, any> = {
        company_id: user.company_id,
        ids: selectedIds.join(","),
      };
      if (projectId) payload.project_id = projectId;

      const res = await api.post("address/export-cases", payload, {
        responseType: "blob",
      });

      const blob = new Blob([res.data], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "cases_export.xlsx";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
      setSelectedRowIds(new Set());
    } catch (err) {
      console.error("Failed to export cases", err);
      toast.error("Failed to export cases");
    }
  };

  const columns = useMemo(
    () => [
      {
        id: "select",
        enableSorting: false,
        header: () => (
          <Stack direction="row" alignItems="center">
            <CustomCheckbox
              className="header-checkbox"
              checked={data.length > 0 && selectedRowIds.size === data.length}
              indeterminate={
                selectedRowIds.size > 0 && selectedRowIds.size < data.length
              }
              onClick={(e: any) => e.stopPropagation()}
              onChange={(e) => {
                e.stopPropagation();
                e.preventDefault();
                handleSelectAllRows(e.target.checked);
              }}
            />
          </Stack>
        ),
        cell: ({ row }: any) => {
          const item = row.original;
          const isChecked = selectedRowIds.has(item.id);
          const isHovered = hoveredRow === item.id;
          const showCheckbox = isChecked || isHovered;

          return (
            <Stack
              direction="row"
              alignItems="center"
              onMouseEnter={() => setHoveredRow(item.id)}
              onMouseLeave={() => setHoveredRow(null)}
              sx={{ pl: 1 }}
            >
              <CustomCheckbox
                checked={isChecked}
                onClick={(e: any) => e.stopPropagation()}
                onChange={(e: any) => {
                  e.stopPropagation();
                  e.preventDefault();

                  const newSelected = new Set(selectedRowIds);

                  if (isChecked) {
                    newSelected.delete(item.id);
                  } else {
                    newSelected.add(item.id);
                  }

                  setSelectedRowIds(newSelected);
                }}
                sx={{
                  opacity: showCheckbox ? 1 : 0,
                  pointerEvents: showCheckbox ? "auto" : "none",
                  transition: "opacity .2s ease",
                }}
              />
            </Stack>
          );
        },
      },

      {
        header: "Cases",
        id: "name",
        accessorKey: "name",
        cell: ({ row }: any) => {
          const item = row.original;

          return (
            <Tooltip title={item.name ? item.name : "-"}>
              <Typography
                variant="body2"
                sx={{
                  display: "-webkit-box",
                  WebkitBoxOrient: "vertical",
                  WebkitLineClamp: 1,
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  wordBreak: "break-word",
                  minWidth: "150px",
                  width: "100%",
                  maxWidth: "500px",
                  borderRadius: 1,
                  border: "1px solid transparent",
                  transition: "all 0.2s ease",
                }}
              >
                {item.name}
              </Typography>
            </Tooltip>
          );
        },
      },

      {
        header: "Projects",
        id: "project_name",
        accessorKey: "project_name",
        cell: ({ row }: any) => {
          const item = row.original;

          return (
            <Tooltip title={item.project_name ?? ""}>
              <Typography
                variant="body2"
                sx={{
                  display: "-webkit-box",
                  WebkitBoxOrient: "vertical",
                  WebkitLineClamp: 1,
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  wordBreak: "break-word",
                  px: 1.5,
                  borderRadius: 1,
                  cursor: "pointer",
                  border: "1px solid transparent",
                  transition: "all 0.2s ease",
                }}
              >
                {item.project_name ? item.project_name : "-"}
              </Typography>
            </Tooltip>
          );
        },
      },

      {
        header: "Progress",
        id: "progress",
        accessorKey: "progress",
        cell: ({ row, getValue }: any) => {
          const item = row.original;
          return (
            <ClickToEditProgress
              value={getValue()}
              rowId={item.id}
              statusInt={item.status_int}
              editedBy={item.editedBy ?? undefined}
              editedAt={item.edited_at ?? undefined}
              onSave={handleProgressSave}
            />
          );
        },
      },

      {
        header: "Status",
        id: "status",
        accessorKey: "status",
        cell: ({ row }: any) => {
          const status = row.original.status_text;
          const status_int = row.original.status_int;
          let color = "text.primary";

          if (status_int === 13) color = "#999999";
          else if (status_int === 4) color = "#32A852";
          else if (status_int === 3) color = "#FF7F00";

          return (
            <Typography
              className="f-14"
              color={color}
              fontWeight={500}
              sx={{ px: 1.5 }}
              width={100}
            >
              {status}
            </Typography>
          );
        },
      },

      {
        header: "Case Id",
        id: "case_id",
        accessorKey: "case_id",
        cell: ({ row }: any) => {
          const case_id = row.original.case_id ? row.original.case_id : "";

          return (
            <Tooltip title={case_id}>
              <Typography
                variant="body2"
                sx={{
                  display: "-webkit-box",
                  WebkitBoxOrient: "vertical",
                  WebkitLineClamp: 1,
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  wordBreak: "break-word",
                  px: 1.5,
                  borderRadius: 1,
                  minWidth: "120px",
                  width: "100%",
                  maxWidth: "120px",
                  cursor: "pointer",
                  border: "1px solid transparent",
                  transition: "all 0.2s ease",
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  if (!case_id) {
                    toast.error("No case id to copy!");
                    return;
                  }

                  if (navigator?.clipboard?.writeText) {
                    navigator.clipboard
                      .writeText(case_id)
                      .then(() => toast.success("Copied!"))
                      .catch((err) => {
                        console.error("Clipboard API failed:", err);
                        fallbackCopy(case_id);
                      });
                  } else {
                    fallbackCopy(case_id);
                  }
                }}
              >
                {case_id}
              </Typography>
            </Tooltip>
          );
        },
      },

      {
        header: "Reference",
        id: "reference",
        accessorKey: "reference",
        cell: ({ row }: any) => {
          const item = row.original;

          return (
            <Tooltip title={item.ref ?? ""}>
              <Typography
                variant="body2"
                sx={{
                  display: "-webkit-box",
                  WebkitBoxOrient: "vertical",
                  WebkitLineClamp: 1,
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  wordBreak: "break-word",
                  px: 1.5,
                  borderRadius: 1,
                  cursor: "pointer",
                  border: "1px solid transparent",
                  transition: "all 0.2s ease",
                }}
              >
                {item.ref ?? "-"}
              </Typography>
            </Tooltip>
          );
        },
      },

      {
        header: "Check-ins",
        id: "check_ins",
        accessorKey: "check_ins",
        cell: ({ getValue }: any) => (
          <Typography
            className="f-14"
            color="textPrimary"
            sx={{ px: 1.5, textTransform: "capitalize" }}
          >
            {getValue()}
          </Typography>
        ),
      },

      {
        header: "Type",
        id: "address_type",
        accessorKey: "address_type",
        cell: ({ getValue }: any) => (
          <Typography
            className="f-14"
            color="textPrimary"
            sx={{ px: 1.5, textTransform: "capitalize" }}
          >
            {getValue()}
          </Typography>
        ),
      },

      {
        header: "Activity",
        id: "start_date",
        accessorKey: "start_date",
        cell: ({ getValue }: any) => (
          <Typography className="f-14" color="textPrimary" sx={{ px: 1.5 }}>
            {formatDate(getValue())}
          </Typography>
        ),
      },

      {
        header: "Finish Date",
        id: "end_date",
        accessorKey: "end_date",
        cell: ({ getValue }: any) => (
          <Typography className="f-14" color="textPrimary" sx={{ px: 1.5 }}>
            {formatDate(getValue())}
          </Typography>
        ),
      },
      // {
      //   id: "actions",
      //   enableSorting: false,
      //   header: "Actions",
      //   cell: ({ row }: any) => {
      //     const item = row.original;
      //     return (
      //       <Box display="flex" gap={1} onClick={(e) => e.stopPropagation()}>
      //         <IconButton
      //           color="primary"
      //           onClick={(e) => {
      //             e.stopPropagation();
      //             openCaseDetail(item.id);
      //           }}
      //         >
      //           <IconEye size={18} />
      //         </IconButton>
      //       </Box>
      //     );
      //   },
      // },
      {
        id: "actions",
        enableSorting: false,
        header: "Actions",
        cell: ({ row }: any) => {
          const item = row.original;
          return (
            <Box onClick={(e) => e.stopPropagation()}>
              <Tooltip
                title={
                  item.show_in_lists === false
                    ? "Case shows as - in check-ins, expenses and priceworks"
                    : "Case shown in check-ins, expenses and priceworks"
                }
              >
                <IOSSwitch
                  size="small"
                  checked={item.show_in_lists !== false}
                  disabled={visibilitySavingIds.has(item.id)}
                  onChange={(e) =>
                    handleListVisibilityToggle(item.id, e.target.checked)
                  }
                />
              </Tooltip>
            </Box>
          );
        },
      },
    ],
    [
      data,
      selectedRowIds,
      hoveredRow,
      handleProgressSave,
      openCaseDetail,
      visibilitySavingIds,
      handleListVisibilityToggle,
    ],
  );
  const simpleColumns = columns.map((column: any) => ({
    name: column.id ?? "Unnamed Column",
    width: "auto",
  }));
  const {
    table,
    pagination,
    setPagination,
    pageCount,
    setPageCount,
    totalRows,
    setTotalRows,
  } = useServerTable({
    data: data,
    columns,
    fetchData: fetchCases,
    debounceDependencies: [
      user?.company_id,
      search,
      JSON.stringify(filters),
      isTableStateReady,
    ],
    state: {
      columnVisibility: projectId
        ? { ...columnVisibility, project_name: false }
        : columnVisibility,
      sorting,
    },
    onColumnVisibilityChange,
    onSortingChange: setSorting,
    manualSorting: true,
    shouldResetPageOnDebounce: () => {
      return !skipNextDependencyPageResetRef.current;
    },
  });

  useEffect(() => {
    if (projectId) {
      setIsTableStateReady(true);
      restoredTableStateKeyRef.current = "";
      return;
    }
    if (!casesTableStateKey) {
      setIsTableStateReady(false);
      restoredTableStateKeyRef.current = "";
      return;
    }
    if (restoredTableStateKeyRef.current === casesTableStateKey) return;

    const savedState = readCasesTableStateCookie(casesTableStateKey);
    const savedPagination = savedState.pagination;
    const hasSavedState =
      savedState.search !== undefined ||
      savedState.filters !== undefined ||
      savedState.pagination !== undefined;

    skipNextDependencyPageResetRef.current = hasSavedState;
    restoredTableStateKeyRef.current = casesTableStateKey;

    setSearch(savedState.search ?? "");
    const restoredFilters = normalizeCaseFilters(savedState.filters);
    setFilters(restoredFilters);
    setTempFilters(restoredFilters);

    if (
      typeof savedPagination?.pageIndex === "number" &&
      savedPagination.pageIndex >= 0 &&
      typeof savedPagination?.pageSize === "number" &&
      savedPagination.pageSize > 0
    ) {
      setPagination({
        pageIndex: savedPagination.pageIndex,
        pageSize: savedPagination.pageSize,
      });
    }

    setIsTableStateReady(true);
  }, [projectId, casesTableStateKey, setPagination]);

  useEffect(() => {
    if (projectId || !casesTableStateKey || !isTableStateReady) return;
    if (restoredTableStateKeyRef.current !== casesTableStateKey) return;

    writeListingTableState(
      casesTableStateKey,
      JSON.stringify({
        search,
        filters,
        pagination: {
          pageIndex: pagination.pageIndex,
          pageSize: pagination.pageSize,
        },
      }),
    );
  }, [
    projectId,
    casesTableStateKey,
    isTableStateReady,
    search,
    filters,
    pagination.pageIndex,
    pagination.pageSize,
  ]);

  const handleClearAppliedFilters = (
    event?: React.MouseEvent,
    keepSearch = false,
  ) => {
    event?.stopPropagation();
    skipNextDependencyPageResetRef.current = false;
    const nextFilters = getClearedFilters();
    if (!keepSearch) setSearch("");
    setTempFilters(nextFilters);
    setFilters(nextFilters);
    setPagination((prev) =>
      prev.pageIndex === 0 ? prev : { ...prev, pageIndex: 0 },
    );
  };

  // When embedded in the project list drawer, that page already checks the
  // same "Project" permission, so skip a second guard (and its user/profile call).
  const withPermissionGuard = (children: React.ReactNode) =>
    embedded ? (
      <>{children}</>
    ) : (
      <PermissionGuard permission="Commercial">{children}</PermissionGuard>
    );

  return withPermissionGuard(
    <>
      <Box
        sx={{
          height: projectId || embedded ? "100%" : "calc(100vh - 100px - var(--department-tabs-height, 0px))",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
        }}
      >
        <Stack
          mr={2}
          ml={2}
          mb={2}
          mt={1}
          justifyContent="space-between"
          direction={{ xs: "column", sm: "row" }}
          spacing={{ xs: 1, sm: 2, md: 4 }}
        >
          <Grid
            container
            size={{ xs: 12, sm: 12 }}
            gap={1}
            alignItems="center"
            justifyContent={{ xs: "flex-start", sm: "flex-start" }}
            flexWrap="wrap"
            className="project_wrapper"
          >
            <Box display="flex" alignItems="center">
              <TextField
                size="small"
                placeholder="Search..."
                value={search}
                onChange={(e) => {
                  skipNextDependencyPageResetRef.current = false;
                  setSearch(e.target.value);
                  setPagination((prev) =>
                    prev.pageIndex === 0 ? prev : { ...prev, pageIndex: 0 },
                  );
                }}
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <IconSearch size="20" />
                    </InputAdornment>
                  ),
                }}
                sx={{ width: { xs: "100%", sm: 300 } }}
              />
              <Button
                variant="contained"
                onClick={() => {
                  setTempFilters(filters);
                  setOpen(true);
                }}
                sx={{ mt: { xs: 1, sm: 0 }, ml: 1, minWidth: "40px", px: 1 }}
              >
                <IconFilter width={18} />
              </Button>
              {hasActiveFilters && (
                <Button
                  color="error"
                  variant="outlined"
                  onClick={handleClearAppliedFilters}
                  aria-label="Clear filters"
                  sx={{
                    mt: { xs: 1, sm: 0 },
                    ml: 1,
                    minHeight: 34,
                    height: 34,
                    minWidth: 64,
                    px: 1.5,
                  }}
                >
                  <IconX size={18} />
                </Button>
              )}
              <Button
                variant="contained"
                onClick={exportCases}
                sx={{ mt: { xs: 1, sm: 0 }, ml: 1 }}
              >
                <IconFileExport width={18} /> Export
              </Button>
              <Button
                variant="contained"
                startIcon={<IconFileImport width={18} />}
                onClick={() => setOpenModel(true)}
                sx={{ mt: { xs: 1, sm: 0 }, ml: 1 }}
              >
                Import
              </Button>
            </Box>
          </Grid>

          <Stack
            display="flex"
            justifyContent="flex-end"
            direction="row"
            gap={1}
            flexWrap="wrap"
            mt={{ xs: 2, sm: 0 }}
          >
            <Box display={"flex"}>
              <Button
                sx={{
                  flexShrink: 0,
                  display: "flex",
                  alignItems: "center",
                  gap: 0.75,
                  py: 0.75,
                  px: 1.25,
                  border: "1px solid",
                  borderColor: "divider",
                  borderRadius: 1,
                  bgcolor: "background.paper",
                }}
                onClick={() => {
                  setInternalOrderSearch("");
                  setSelectedInternalOrder(null);
                  setInternalOrdersOpen(true);
                }}
              >
                <Typography variant="caption" color="inherit" noWrap>
                  Internal Orders:
                </Typography>
                {internalOrdersLoaded ? (
                  <Typography variant="subtitle2" fontWeight={700} noWrap>
                    {formatOrderMoney(internalOrderSum, internalOrderCurrency)}
                  </Typography>
                ) : null}
              </Button>
              <IconButton
                onClick={handleClickMenu}
                sx={{ ml: 1 }}
                color="primary"
              >
                <IconEye />
              </IconButton>
              <Popover
                id="basic-menu"
                anchorEl={anchorEl2}
                open={openMenu2}
                onClose={handleClose}
                anchorOrigin={{
                  vertical: "bottom",
                  horizontal: "right",
                }}
                transformOrigin={{
                  vertical: "top",
                  horizontal: "right",
                }}
              >
                <FormGroup sx={{ p: 2 }}>
                  {table.getAllLeafColumns().map((column) => {
                    if (
                      column.id === "select" ||
                      column.id === "actions" ||
                      (projectId && column.id === "project_name")
                    )
                      return null;
                    return (
                      <FormControlLabel
                        key={column.id}
                        control={
                          <CustomCheckbox
                            checked={column.getIsVisible()}
                            onChange={column.getToggleVisibilityHandler()}
                          />
                        }
                        label={
                          typeof column.columnDef.header === "string"
                            ? column.columnDef.header
                            : column.id
                        }
                      />
                    );
                  })}
                </FormGroup>
              </Popover>
            </Box>
            <Box>
              {selectedRowIds.size > 0 && (
                <Button
                  variant="outlined"
                  color="error"
                  startIcon={<IconTrash width={18} />}
                  onClick={() => setOpenDialog(true)}
                >
                  Archive
                </Button>
              )}
              <IconButton onClick={handleClick} size="small">
                <IconDotsVertical width={18} />
              </IconButton>

              <Menu
                id="basic-menu-cases"
                anchorEl={anchorEl}
                open={openMenu}
                onClose={handleClose}
              >
                <MenuItem
                  onClick={() => {
                    handleClose();
                    setAddCaseDrawerOpen(true);
                  }}
                >
                  <ListItemIcon>
                    <IconPlus width={18} />
                  </ListItemIcon>
                  Add Case
                </MenuItem>
                <MenuItem
                  onClick={() => {
                    handleClose();
                    setArchiveList(true);
                  }}
                >
                  <ListItemIcon>
                    <IconNotes width={18} />
                  </ListItemIcon>
                  Archive Case list
                </MenuItem>
              </Menu>
              <Dialog
                open={internalOrdersOpen}
                onClose={() => setInternalOrdersOpen(false)}
                fullWidth
                maxWidth="md"
              >
                <DialogTitle sx={{ pr: 7, position: "relative" }}>
                  Internal orders
                  <Typography variant="body2" color="text.secondary" mt={0.5}>
                    {internalOrdersTotal}{" "}
                    {internalOrdersTotal === 1 ? "order" : "orders"} ·{" "}
                    {formatOrderMoney(internalOrderSum, internalOrderCurrency)}
                  </Typography>
                  <IconButton
                    aria-label="Close"
                    onClick={() => setInternalOrdersOpen(false)}
                    sx={{ position: "absolute", right: 12, top: 12 }}
                  >
                    <IconX size={18} />
                  </IconButton>
                </DialogTitle>
                <DialogContent dividers>
                  <TextField
                    size="small"
                    fullWidth
                    placeholder="Search order, user, address, or date"
                    value={internalOrderSearch}
                    onChange={(event) =>
                      setInternalOrderSearch(event.target.value)
                    }
                    sx={{ mb: 2 }}
                    InputProps={{
                      startAdornment: (
                        <InputAdornment position="start">
                          <IconSearch size={18} />
                        </InputAdornment>
                      ),
                    }}
                  />
                  {internalOrdersLoading ? (
                    <Typography color="text.secondary" textAlign="center" py={4}>
                      Loading internal orders...
                    </Typography>
                  ) : internalOrders.length ? (
                    <Stack spacing={1}>
                      {internalOrders.map((order) => (
                        <Box
                          key={`${order.type_key || order.source}-${order.id}`}
                          onClick={() => setSelectedInternalOrder(order)}
                          sx={{
                            display: "flex",
                            justifyContent: "space-between",
                            gap: 2,
                            p: 1.5,
                            border: "1px solid",
                            borderColor: "divider",
                            borderRadius: 1,
                            cursor: "pointer",
                          }}
                        >
                          <Box minWidth={0}>
                            <Typography fontWeight={700} fontSize={14}>
                              {order.order_id || "Order"}
                            </Typography>
                            <Typography
                              variant="body2"
                              fontWeight={
                                order.type_key === "collect" ? 700 : 500
                              }
                              sx={{
                                color:
                                  order.type_key === "collect"
                                    ? "error.main"
                                    : "text.primary",
                              }}
                            >
                              {order.type || "Store"}
                            </Typography>
                            <Typography
                              variant="body2"
                              color="text.secondary"
                              noWrap
                            >
                              {[order.user_name, order.address_name]
                                .filter(Boolean)
                                .join(" · ") || "No address"}
                            </Typography>
                            <Typography
                              variant="caption"
                              color="text.secondary"
                            >
                              {order.date || "-"}
                            </Typography>
                          </Box>
                          <Box textAlign="right" sx={{ flexShrink: 0 }}>
                            <Typography
                              fontWeight={700}
                              sx={{ color: order.status_color || "text.primary" }}
                            >
                              {order.status_text || "-"}
                            </Typography>
                            <Typography fontWeight={700}>
                              {order.total_formatted ||
                                formatOrderMoney(
                                  order.total || 0,
                                  order.currency || internalOrderCurrency,
                                )}
                            </Typography>
                          </Box>
                        </Box>
                      ))}
                    </Stack>
                  ) : (
                    <Typography
                      color="text.secondary"
                      textAlign="center"
                      py={4}
                    >
                      {internalOrderSearch.trim()
                        ? "No orders match your search."
                        : "No internal orders."}
                    </Typography>
                  )}
                </DialogContent>
                <DialogActions
                  sx={{ px: 2, py: 1.5, display: "block" }}
                >
                  <TablePaginationFooter
                    table={internalOrdersTable}
                    totalRows={internalOrdersTotal}
                  />
                  <Box display="flex" justifyContent="flex-end" mt={1}>
                    <Button
                      variant="contained"
                      color="error"
                      onClick={() => setInternalOrdersOpen(false)}
                    >
                      Close
                    </Button>
                  </Box>
                </DialogActions>
              </Dialog>
              <InternalOrderDetailDrawer
                open={Boolean(selectedInternalOrder)}
                order={selectedInternalOrder}
                onClose={() => setSelectedInternalOrder(null)}
              />
            </Box>
            <ExcelImportModal
              open={openModel}
              onClose={() => setOpenModel(false)}
              importUrl="address/import-cases"
              sampleHref="/files/cases_import.xlsx"
              extraFormData={
                projectId ? { project_id: String(projectId) } : undefined
              }
              saveLabel="Save"
              savingLabel="Importing..."
              onSuccess={fetchCases}
            />
            {/* Filter Dialog */}
            <Dialog
              open={open}
              onClose={() => setOpen(false)}
              fullWidth
              maxWidth="sm"
            >
              <DialogTitle
                sx={{ m: 0, position: "relative", overflow: "visible" }}
              >
                Filters
                <IconButton
                  aria-label="close"
                  onClick={() => setOpen(false)}
                  size="large"
                  sx={{
                    position: "absolute",
                    right: 12,
                    top: 8,
                    color: (theme) => theme.palette.grey[900],
                    backgroundColor: "transparent",
                    zIndex: 10,
                    width: 50,
                    height: 50,
                  }}
                >
                  <IconX size={40} style={{ width: 40, height: 40 }} />
                </IconButton>
              </DialogTitle>
              <DialogContent>
                <Stack spacing={2} mt={1}>
                  <TextField
                    select
                    label="Status"
                    value={tempFilters.status || "All"}
                    onChange={(e) =>
                      setTempFilters({
                        ...tempFilters,
                        status: normalizeCaseFilterValue(e.target.value),
                      })
                    }
                    fullWidth
                  >
                    <MenuItem value="All">All</MenuItem>
                    <MenuItem value="Completed">Completed</MenuItem>
                    <MenuItem value="To Do">To Do</MenuItem>
                    <MenuItem value="In Progress">In Progress</MenuItem>
                  </TextField>

                  {!projectId && (
                    <Autocomplete
                      options={projectList}
                      getOptionLabel={(option) => option.name || ""}
                      isOptionEqualToValue={(option, selected) =>
                        String(option.id) === String(selected.id)
                      }
                      value={
                        projectList.find(
                          (p) =>
                            String(p.id) === String(tempFilters.project_id),
                        ) || null
                      }
                      onChange={(e, value) => {
                        setTempFilters({
                          ...tempFilters,
                          project_id: value
                            ? normalizeCaseFilterValue(value.id)
                            : "",
                        });
                      }}
                      renderInput={(params) => (
                        <TextField {...params} label="Project" fullWidth />
                      )}
                    />
                  )}

                  {/* <Autocomplete
                    options={projectId ? parentFilterList : parentAddressList}
                    getOptionLabel={(option) => option.name || ""}
                    isOptionEqualToValue={(option, selected) =>
                      String(option.id) === String(selected.id)
                    }
                    value={
                      (projectId ? parentFilterList : parentAddressList).find(
                        (p) =>
                          String(p.id) ===
                          String(tempFilters.parent_address_id),
                      ) || null
                    }
                    onChange={(e, value) => {
                      setTempFilters({
                        ...tempFilters,
                        parent_address_id: value
                          ? normalizeCaseFilterValue(value.id)
                          : "",
                      });
                    }}
                    renderInput={(params) => (
                      <TextField {...params} label="Parent Address" fullWidth />
                    )}
                  /> */}

                  <TextField
                    select
                    label="Type"
                    value={tempFilters.type}
                    onChange={(e) =>
                      setTempFilters({ ...tempFilters, type: e.target.value })
                    }
                    fullWidth
                  >
                    <MenuItem value="address">Address</MenuItem>
                    <MenuItem value="location">Location</MenuItem>
                  </TextField>
                </Stack>
              </DialogContent>

              <DialogActions>
                <Button
                  onClick={() => {
                    handleClearAppliedFilters(undefined, true);
                    setOpen(false);
                  }}
                  color="inherit"
                >
                  Clear
                </Button>

                <Button
                  variant="contained"
                  onClick={() => {
                    skipNextDependencyPageResetRef.current = false;
                    setFilters(
                      normalizeCaseFilters(
                        tempFilters,
                        projectId ? String(projectId) : undefined,
                      ),
                    );
                    setPagination((prev) =>
                      prev.pageIndex === 0 ? prev : { ...prev, pageIndex: 0 },
                    );
                    setOpen(false);
                  }}
                >
                  Apply
                </Button>
              </DialogActions>
            </Dialog>
          </Stack>
        </Stack>

        <ArchiveAddress
          open={archiveList}
          onClose={() => setArchiveList(false)}
          onWorkUpdated={fetchCases}
          companyId={Number(user.company_id)}
        />

        {/* Dialogs and Drawers */}
        <Dialog open={openDialog} onClose={() => setOpenDialog(false)}>
          <DialogTitle>Confirm Archive</DialogTitle>
          <DialogContent>
            <Typography color="textSecondary">
              Are you sure you want to archive {selectedRowIds.size} case?
            </Typography>
          </DialogContent>
          <DialogActions>
            <Button
              onClick={() => setOpenDialog(false)}
              variant="outlined"
              color="primary"
            >
              Cancel
            </Button>
            <Button
              onClick={async () => {
                try {
                  const payload = {
                    address_ids: Array.from(selectedRowIds).join(","),
                  };
                  const res = await api.post(
                    "address/archive-addresses",
                    payload,
                  );

                  if (res.data.IsSuccess) {
                    toast.success("Cases archived successfully.");
                  }
                  fetchCases();
                  setSelectedRowIds(new Set());
                } catch (error) {
                  console.error(error);
                  toast.error("Error archiving addresses.");
                }
                setOpenDialog(false);
              }}
              variant="outlined"
              color="error"
            >
              Archive
            </Button>
          </DialogActions>
        </Dialog>
        <Divider />
        <TableContainer
          sx={{ flex: 1, minHeight: 0, overflowX: "auto", overflowY: "auto" }}
        >
          <Table stickyHeader aria-label="sticky table">
            <TableHead>
              {table.getHeaderGroups().map((headerGroup) => (
                <TableRow key={headerGroup.id}>
                  {headerGroup.headers.map((header) => {
                    const isActive = header.column.getIsSorted();
                    const isAsc = header.column.getIsSorted() === "asc";
                    const isSortable = header.column.getCanSort();

                    return (
                      <TableCell
                        key={header.id}
                        align="center"
                        sx={{
                          paddingTop: "10px",
                          paddingBottom: "10px",
                          width: header.column.id === "select" ? 30 : "auto",

                          ...(header.column.id === "actions" && {
                            position: "sticky",
                            right: 0,
                            backgroundColor: "background.paper",
                            zIndex: 3,
                            boxShadow: isScrollable
                              ? "-2px 0 4px -2px rgba(0,0,0,0.1)"
                              : "none",
                          }),
                        }}
                      >
                        <Box
                          onClick={
                            isSortable
                              ? header.column.getToggleSortingHandler()
                              : undefined
                          }
                          sx={{
                            cursor: isSortable ? "pointer" : "default",
                            display: "flex",
                            alignItems: "center",
                            "&:hover": {
                              color: isSortable ? "#888" : "inherit",
                            },
                            "&:hover .hoverIcon": { opacity: 1 },
                          }}
                        >
                          <Typography variant="subtitle2">
                            {flexRender(
                              header.column.columnDef.header,
                              header.getContext(),
                            )}
                          </Typography>
                          {isSortable && (
                            <Box
                              component="span"
                              className="hoverIcon"
                              ml={0.5}
                              sx={{
                                transition: "opacity 0.2s",
                                opacity: isActive ? 1 : 0,
                                fontSize: "0.9rem",
                                color: isActive ? "#000" : "#888",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between",
                              }}
                            >
                              {isActive ? (isAsc ? "↑" : "↓") : "↑"}
                            </Box>
                          )}
                        </Box>
                      </TableCell>
                    );
                  })}
                </TableRow>
              ))}
            </TableHead>
            <TableBody>
              {loading ? (
                <SkeletonLoader
                  columns={simpleColumns}
                  rowCount={simpleColumns.length}
                />
              ) : table.getRowModel().rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={columns.length}>
                    <Box
                      sx={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        height: "calc(50vh - 100px)",
                      }}
                    >
                      <Image
                        src="/images/no-data.png"
                        alt="No data"
                        style={{
                          maxWidth: "100%",
                          maxHeight: "100%",
                        }}
                        width={200}
                        height={200}
                      />
                    </Box>
                  </TableCell>
                </TableRow>
              ) : (
                table.getRowModel().rows.map((row) => (
                  <TableRow
                    key={row.id}
                    hover
                    sx={{ cursor: "pointer" }}
                    onClick={(e) => {
                      const target = e.target as HTMLElement;
                      if (target.closest("[data-prevent-row-nav]")) return;
                      openCaseDetail(row.original.id);
                    }}
                  >
                    {row.getVisibleCells().map((cell) => {
                      const preventRowNav = [
                        "select",
                        "progress",
                        "actions",
                        "case_id",
                      ].includes(cell.column.id);
                      return (
                        <TableCell
                          key={cell.id}
                          data-prevent-row-nav={
                            preventRowNav ? "true" : undefined
                          }
                          onClick={
                            preventRowNav
                              ? (e) => e.stopPropagation()
                              : undefined
                          }
                          onMouseDown={
                            preventRowNav
                              ? (e) => e.stopPropagation()
                              : undefined
                          }
                          sx={{
                            padding: "10px",
                            ...(cell.column.id === "actions" && {
                              position: "sticky",
                              right: 0,
                              backgroundColor: "background.paper",
                              zIndex: 1,
                              boxShadow: isScrollable
                                ? "-2px 0 4px -2px rgba(0,0,0,0.1)"
                                : "none",
                            }),
                          }}
                        >
                          {flexRender(
                            cell.column.columnDef.cell,
                            cell.getContext(),
                          )}
                        </TableCell>
                      );
                    })}
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
          <Divider />
        </TableContainer>
        <Divider />

        <TablePaginationFooter
          selectedCount={
            typeof selectedRowIds !== "undefined"
              ? selectedRowIds.size
              : undefined
          }
          table={table}
          totalRows={totalRows}
        />
      </Box>
      <CaseDetail
        open={Boolean(detailCaseId)}
        caseId={detailCaseId}
        projectId={projectId}
        onClose={() => setDetailCaseId(null)}
        onUpdated={fetchCases}
      />
      {/* Add Case Drawer */}
      <CaseAddDrawer
        open={addCaseDrawerOpen}
        onClose={() => setAddCaseDrawerOpen(false)}
        projects={projectList}
        parentAddresses={parentAddressList}
        companyId={user?.company_id}
        projectId={projectId}
        cases={data}
        onSave={fetchCases}
      />
    </>,
  );
};

export default CasesList;
