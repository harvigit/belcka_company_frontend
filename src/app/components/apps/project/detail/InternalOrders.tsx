"use client";

import React, { useMemo, useState } from "react";
import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  FormGroup,
  IconButton,
  InputAdornment,
  MenuItem,
  Popover,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import { createColumnHelper, SortingState } from "@tanstack/react-table";
import { flexRender } from "@/utils/flexRender";
import {
  IconEye,
  IconFilter,
  IconSearch,
  IconX,
} from "@tabler/icons-react";
import { useSession } from "next-auth/react";
import { User } from "next-auth";
import dayjs from "dayjs";
import Image from "next/image";
import api from "@/utils/axios";
import { tableFilterOptions } from "@/utils/uniqueFilterOptions";
import { useServerTable } from "@/hooks/useServerTable";
import TablePaginationFooter from "@/app/components/common/TablePaginationFooter";
import DateRangePickerBox from "@/app/components/common/DateRangePickerBox";
import SkeletonLoader from "@/app/components/SkeletonLoader";
import CustomCheckbox from "@/app/components/forms/theme-elements/CustomCheckbox";
import { usePersistentColumnVisibility } from "@/hooks/usePersistentColumnVisibility";
import ColumnVisibilityPopover from "@/app/components/common/ColumnVisibilityPopover";
import InternalOrderDetailDrawer from "./InternalOrderDetailDrawer";
import AttachmentLightbox from "@/app/components/common/AttachmentLightbox";

// Thumbnails shown in the File column; the rest are behind a "+N" tile.
const MAX_FILE_THUMBS = 3;

const isPdfUrl = (url: string) =>
  url.split("?")[0].toLowerCase().endsWith(".pdf");

// Every file of an order (collect receipts: `files`; older responses only `file`).
const filesOf = (row: { file?: string | null; files?: string[] }) =>
  row.files?.length ? row.files : row.file ? [row.file] : [];

type OrderItem = {
  product_name?: string | null;
  product_image?: string | null;
  uuid?: string | null;
  qty?: string | null;
  remaining_qty?: string | null;
  amount?: string | null;
  adjusted_stock?: string | null;
  stock_in_hand?: string | null;
};

type InternalOrderRow = {
  id: number;
  source: "store" | "collect" | "po";
  order_id?: string | null;
  user_name?: string | null;
  user_image?: string | null;
  ordered_by_name?: string | null;
  ordered_by_image?: string | null;
  address_name?: string | null;
  project_name?: string | null;
  company_name?: string | null;
  date?: string | null;
  status_text?: string | null;
  status_color?: string | null;
  type?: string | null;
  type_key?: "store" | "collect" | "po";
  total?: number | string | null;
  total_formatted?: string | null;
  currency?: string | null;
  file?: string | null;
  files?: string[];
  items?: OrderItem[];
};

const COLUMN_LABELS: Record<string, string> = {
  order_id: "order ID",
  user_name: "By",
  address_name: "Address",
  date: "Date",
  status_text: "Status",
  type: "Type",
  total: "Total",
  file: "File",
};

const defaultFilters = {
  type: "all" as "all" | "store" | "collect" | "po",
};

const columnHelper = createColumnHelper<InternalOrderRow>();

const InternalOrders = ({ projectId }: { projectId: number }) => {
  const session = useSession();
  const user = session.data?.user as User & {
    company_id?: number | null;
    id?: string | number | null;
  };
  const [data, setData] = useState<InternalOrderRow[]>([]);
  const [recordsTotal, setRecordsTotal] = useState<number | null>(null);
  const [recordsCurrency, setRecordsCurrency] = useState("£");
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [filters, setFilters] = useState(defaultFilters);
  const [tempFilters, setTempFilters] = useState(defaultFilters);
  const [filterOpen, setFilterOpen] = useState(false);
  const [typeOptions, setTypeOptions] = useState<
    { id: string | number; name: string }[]
  >([]);
  const [sorting, setSorting] = useState<SortingState>([
    { id: "date", desc: true },
  ]);
  const [startDate, setStartDate] = useState<Date | null>(() => null);
  const [endDate, setEndDate] = useState<Date | null>(() => null);
  const [columnMenuAnchor, setColumnMenuAnchor] = useState<HTMLElement | null>(
    null,
  );
  const [columnSearch, setColumnSearch] = useState("");
  // images of one order shown in the lightbox, opened at `index`
  const [filePreview, setFilePreview] = useState<{
    urls: string[];
    index: number;
  } | null>(null);
  const [selectedOrder, setSelectedOrder] = useState<InternalOrderRow | null>(
    null,
  );

  const { columnVisibility, onColumnVisibilityChange } =
    usePersistentColumnVisibility({
      storageKey: `cv_${user?.company_id}_${user?.id ?? "user"}_project_internal_orders`,
      enabled: !!user?.id,
    });

  const columns = useMemo(
    () => [
      columnHelper.accessor("order_id", {
        id: "orderId",
        enableSorting: true,
        header: () => <Typography variant="subtitle2">Order ID</Typography>,
        cell: ({ getValue }) => (
          <Typography className="f-14" color="textPrimary" noWrap>
            {getValue() || "-"}
          </Typography>
        ),
      }),
      columnHelper.accessor("user_name", {
        id: "userName",
        enableSorting: true,
        header: () => <Typography variant="subtitle2">By</Typography>,
        cell: ({ getValue }) => (
          <Typography className="f-14" color="textPrimary" noWrap>
            {getValue() || "-"}
          </Typography>
        ),
      }),
      columnHelper.accessor("address_name", {
        id: "addressName",
        enableSorting: true,
        header: () => <Typography variant="subtitle2">Address</Typography>,
        cell: ({ getValue }) => (
          <Tooltip title={getValue() ?? ""}>
            <Typography
              className="f-14"
              color="textPrimary"
              sx={{
                maxWidth: 220,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {getValue() || "-"}
            </Typography>
          </Tooltip>
        ),
      }),
      columnHelper.accessor("date", {
        id: "date",
        enableSorting: true,
        header: () => <Typography variant="subtitle2">Date</Typography>,
        cell: ({ getValue }) => (
          <Typography className="f-14" color="textPrimary" noWrap>
            {getValue() || "-"}
          </Typography>
        ),
      }),
      columnHelper.accessor("status_text", {
        id: "statusText",
        enableSorting: true,
        header: () => <Typography variant="subtitle2">Status</Typography>,
        cell: ({ getValue, row }) => (
          <Typography
            className="f-14"
            fontWeight={600}
            noWrap
            sx={{ color: row.original.status_color || "text.primary" }}
          >
            {getValue() || "-"}
          </Typography>
        ),
      }),
      columnHelper.accessor("type", {
        id: "type",
        enableSorting: true,
        header: () => <Typography variant="subtitle2">Type</Typography>,
        cell: ({ getValue, row }) => (
          <Typography
            className="f-14"
            fontWeight={
              row.original.type_key === "collect" ||
              row.original.type_key === "po"
                ? 700
                : 500
            }
            sx={{
              color:
                row.original.type_key === "collect"
                  ? "error.main"
                  : row.original.type_key === "po"
                    ? "primary.main"
                    : "text.primary",
            }}
            noWrap
          >
            {getValue() || "-"}
          </Typography>
        ),
      }),
      columnHelper.accessor("total", {
        id: "total",
        enableSorting: true,
        header: () => <Typography variant="subtitle2">Total</Typography>,
        cell: ({ row }) => (
          <Typography className="f-14" fontWeight={500} color="textPrimary">
            {row.original.total_formatted ||
              `${row.original.currency || "£"}${Number(row.original.total || 0).toFixed(2)}`}
          </Typography>
        ),
      }),
      columnHelper.display({
        id: "file",
        enableSorting: false,
        header: () => <Typography variant="subtitle2">File</Typography>,
        cell: ({ row }) => {
          const files = filesOf(row.original);
          if (files.length === 0) {
            return (
              <Typography className="f-14" color="text.secondary">
                -
              </Typography>
            );
          }
          const images = files.filter((url) => !isPdfUrl(url));
          const visible =
            files.length > MAX_FILE_THUMBS
              ? files.slice(0, MAX_FILE_THUMBS)
              : files;
          const hidden = files.slice(visible.length);
          const firstHiddenImage = hidden.find((url) => !isPdfUrl(url));
          const tileSx = {
            width: 32,
            height: 32,
            p: 0,
            borderRadius: 1,
            overflow: "hidden",
            border: "1px solid",
            borderColor: "divider",
            bgcolor: "#f5f5f5",
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
            "&:hover": { borderColor: "primary.main" },
          };
          return (
            <Box
              display="flex"
              alignItems="center"
              gap={0.5}
              onClick={(e) => e.stopPropagation()}
            >
              {visible.map((url, index) => {
                const pdf = isPdfUrl(url);
                return (
                  <Tooltip
                    key={`${url}-${index}`}
                    title={`View file ${index + 1} of ${files.length}`}
                  >
                    <Box
                      component="button"
                      type="button"
                      onClick={() => {
                        if (pdf) {
                          window.open(url, "_blank", "noopener,noreferrer");
                          return;
                        }
                        setFilePreview({
                          urls: images,
                          index: images.indexOf(url),
                        });
                      }}
                      sx={tileSx}
                    >
                      {pdf ? (
                        <Typography
                          fontSize={9}
                          fontWeight={700}
                          color="text.secondary"
                        >
                          PDF
                        </Typography>
                      ) : (
                        <Box
                          component="img"
                          src={url}
                          alt={`File ${index + 1}`}
                          loading="lazy"
                          sx={{
                            width: "100%",
                            height: "100%",
                            objectFit: "cover",
                          }}
                        />
                      )}
                    </Box>
                  </Tooltip>
                );
              })}
              {hidden.length > 0 && (
                <Tooltip
                  title={`${hidden.length} more file${hidden.length === 1 ? "" : "s"}`}
                >
                  <Box
                    component="button"
                    type="button"
                    onClick={() => {
                      // the hidden images in the lightbox; only PDFs left: the order lists them all
                      if (firstHiddenImage) {
                        setFilePreview({
                          urls: images,
                          index: images.indexOf(firstHiddenImage),
                        });
                      } else {
                        setSelectedOrder(row.original);
                      }
                    }}
                    sx={{ ...tileSx, bgcolor: "primary.light" }}
                  >
                    <Typography
                      fontSize={12}
                      fontWeight={700}
                      color="primary.main"
                    >
                      +{hidden.length}
                    </Typography>
                  </Box>
                </Tooltip>
              )}
            </Box>
          );
        },
      }),
    ],
    [],
  );

  const formattedStart = startDate ? dayjs(startDate).format("DD/MM/YYYY") : "";
  const formattedEnd = endDate ? dayjs(endDate).format("DD/MM/YYYY") : "";

  const fetchOrders = async () => {
    if (!user?.company_id || !projectId) return;
    setLoading(true);
    try {
      const params = new URLSearchParams({
        company_id: String(user.company_id),
        project_id: String(projectId),
        page: String(pagination.pageIndex + 1),
        limit: String(pagination.pageSize),
      });
      if (searchTerm) params.set("search", searchTerm);
      if (filters.type && filters.type !== "all")
        params.set("type", filters.type);
      if (formattedStart && formattedEnd) {
        params.set("start_date", formattedStart);
        params.set("end_date", formattedEnd);
      }
      if (sorting.length > 0) {
        params.set("sort_by", sorting[0].id);
        params.set("sort_order", sorting[0].desc ? "desc" : "asc");
      }

      const res = await api.get(`project/internal-orders?${params.toString()}`);
      const responseData = res.data?.info || [];
      const rows = Array.isArray(responseData) ? responseData : [];
      setData(rows);
      setRecordsTotal(Number(res.data?.total ?? 0));
      setRecordsCurrency(res.data?.currency || rows[0]?.currency || "£");
      const apiFilterOptions = res.data?.filter_options || {};
      setTypeOptions((prev) =>
        tableFilterOptions(
          apiFilterOptions.types,
          rows,
          "type_key",
          "type",
          prev,
        ),
      );

      const pagMeta =
        res.data?.data?.totalPages !== undefined ||
        res.data?.data?.totalItems !== undefined
          ? res.data.data
          : {};

      if (pagMeta.totalItems !== undefined) {
        setTotalRows(pagMeta.totalItems);
      } else {
        setTotalRows(Array.isArray(responseData) ? responseData.length : 0);
      }

      if (pagMeta.totalPages !== undefined) {
        setPageCount(pagMeta.totalPages);
      }
    } catch (err) {
      console.error("Failed to fetch project internal orders", err);
      setData([]);
      setRecordsTotal(0);
      setTotalRows(0);
      setPageCount(0);
    }
    setLoading(false);
  };

  const {
    table,
    pagination,
    setPagination,
    totalRows,
    setTotalRows,
    setPageCount,
  } = useServerTable({
    data,
    columns,
    fetchData: fetchOrders,
    debounceDependencies: [
      searchTerm,
      filters.type,
      formattedStart,
      formattedEnd,
      user?.company_id,
      projectId,
    ],
    state: { sorting, columnVisibility },
    onSortingChange: setSorting,
    onColumnVisibilityChange,
    manualSorting: true,
    getRowId: (row) => `${row.source}-${row.id}`,
  });

  const visibleColCount =
    table.getVisibleLeafColumns().length || columns.length;
  const skeletonColumns = table.getVisibleLeafColumns().map((column) => ({
    name: column.id ?? "Column",
  }));

  const columnToggles = table.getAllLeafColumns().map((column) => ({
    id: column.id,
    label: COLUMN_LABELS[column.id] || column.id,
    visible: column.getIsVisible(),
    toggleVisibility: column.toggleVisibility,
  }));

  const filteredColumnToggles = columnToggles.filter((column) =>
    column.label.toLowerCase().includes(columnSearch.trim().toLowerCase()),
  );

  const allColumnsSelected =
    filteredColumnToggles.length > 0 &&
    filteredColumnToggles.every((column) => column.visible);

  const someColumnsSelected = filteredColumnToggles.some(
    (column) => column.visible,
  );

  const activeFilterCount = Object.entries(filters).filter(
    ([, value]) => Boolean(value) && value !== "all",
  ).length;

  const handleClearAppliedFilters = (event: React.MouseEvent) => {
    event.stopPropagation();
    setTempFilters(defaultFilters);
    setFilters(defaultFilters);
    setPagination((prev) => ({ ...prev, pageIndex: 0 }));
  };

  return (
    <Box
      sx={{
        height: "100%",
        display: "flex",
        flexDirection: "column",
        position: "relative",
      }}
    >
      <Box
        sx={{
          flex: 1,
          minHeight: 0,
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
        }}
      >
        <Stack
          mr={2}
          ml={2}
          mb={1}
          mt={1}
          justifyContent="space-between"
          direction={{ xs: "column", sm: "row" }}
          spacing={{ xs: 1, sm: 2 }}
          alignItems={{ sm: "center" }}
        >
          <Box display="flex" alignItems="center" gap={1} flexWrap="wrap">
            <DateRangePickerBox
              from={startDate}
              to={endDate}
              allowClear
              placeholder="Select date range"
              onChange={(range) => {
                if (!range.from && !range.to) {
                  setStartDate(null);
                  setEndDate(null);
                  return;
                }
                if (range.from && range.to) {
                  setStartDate(range.from);
                  setEndDate(range.to);
                  return;
                }
                if (range.from) {
                  setStartDate(range.from);
                  setEndDate(range.from);
                }
              }}
            />
            <TextField
              size="small"
              placeholder="Search..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              InputProps={{
                endAdornment: (
                  <InputAdornment position="end">
                    <IconSearch size={16} />
                  </InputAdornment>
                ),
              }}
              sx={{ width: { xs: "100%", sm: 250 } }}
            />
            <Button
              variant="contained"
              onClick={() => {
                setTempFilters(filters);
                setFilterOpen(true);
              }}
              sx={{ mt: { xs: 1, sm: 0 }, minWidth: "40px", px: 1 }}
            >
              <IconFilter width={18} />
            </Button>
            {activeFilterCount > 0 && (
              <Button
                color="error"
                variant="outlined"
                onClick={handleClearAppliedFilters}
                aria-label="Clear filters"
                sx={{ mt: { xs: 1, sm: 0 }, minWidth: "40px", px: 1 }}
              >
                <IconX width={18} />
              </Button>
            )}
          </Box>
          <Box display="flex" justifyContent="flex-end" alignItems="center">
            <Box
              sx={{
                flexShrink: 0,
                display: "flex",
                alignItems: "baseline",
                gap: 0.75,
                py: 0.75,
                px: 1.25,
                border: "1px solid",
                borderColor: "divider",
                borderRadius: 1,
                bgcolor: "background.paper",
              }}
            >
              <Typography variant="caption" color="text.secondary" noWrap>
                Total
              </Typography>
              <Typography variant="subtitle2" fontWeight={700} noWrap>
                {recordsCurrency}
                {recordsTotal}
              </Typography>
            </Box>
            <Tooltip title="Column visibility">
              <IconButton
                onClick={(e) => setColumnMenuAnchor(e.currentTarget)}
                color="primary"
                size="small"
              >
                <IconEye size={20} />
              </IconButton>
            </Tooltip>
          </Box>
        </Stack>
        <ColumnVisibilityPopover
          open={Boolean(columnMenuAnchor)}
          anchorEl={columnMenuAnchor}
          onClose={() => {
            setColumnMenuAnchor(null);
            setColumnSearch("");
          }}
          table={table}
        />

        <TableContainer
          sx={{
            flex: 1,
            minHeight: 0,
            overflowX: "auto",
            overflowY: "auto",
          }}
        >
          <Table stickyHeader aria-label="project internal orders">
            <TableHead>
              {table.getHeaderGroups().map((headerGroup) => (
                <TableRow key={headerGroup.id}>
                  {headerGroup.headers.map((header) => {
                    const isActive = header.column.getIsSorted();
                    const isAsc = header.column.getIsSorted() === "asc";
                    const isSortable = header.column.getCanSort();

                    return (
                      <TableCell key={header.id}>
                        <Box
                          onClick={header.column.getToggleSortingHandler()}
                          p={0}
                          sx={{
                            cursor: isSortable ? "pointer" : "default",
                            border: "2px solid transparent",
                            borderRadius: "6px",
                            display: "flex",
                            justifyContent: "flex-start",
                            alignItems: "center",
                            "&:hover": { color: "#888" },
                            "&:hover .hoverIcon": { opacity: 1 },
                          }}
                        >
                          {flexRender(
                            header.column.columnDef.header,
                            header.getContext(),
                          )}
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
                <SkeletonLoader columns={skeletonColumns} rowCount={8} />
              ) : table.getRowModel().rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={Math.max(visibleColCount, 1)}>
                    <Box
                      sx={{
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "center",
                        justifyContent: "center",
                        height: "calc(50vh - 100px)",
                        gap: 1,
                      }}
                    >
                      <Image
                        src="/images/no-data.png"
                        alt="No internal orders"
                        width={200}
                        height={200}
                        style={{ maxWidth: "100%", maxHeight: "100%" }}
                      />
                      <Typography color="text.secondary" className="f-14">
                        No internal orders found for this project
                      </Typography>
                    </Box>
                  </TableCell>
                </TableRow>
              ) : (
                table.getRowModel().rows.map((row) => (
                  <TableRow
                    key={row.id}
                    hover
                    onClick={() => setSelectedOrder(row.original)}
                    sx={{ cursor: "pointer" }}
                  >
                    {row.getVisibleCells().map((cell) => (
                      <TableCell key={cell.id}>
                        {flexRender(
                          cell.column.columnDef.cell,
                          cell.getContext(),
                        )}
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Box>

      <InternalOrderDetailDrawer
        open={Boolean(selectedOrder)}
        order={selectedOrder}
        onClose={() => setSelectedOrder(null)}
      />

      <Dialog
        open={filterOpen}
        onClose={() => setFilterOpen(false)}
        fullWidth
        maxWidth="sm"
      >
        <DialogTitle sx={{ m: 0, position: "relative" }}>
          Filters
          <IconButton
            aria-label="close"
            onClick={() => setFilterOpen(false)}
            sx={{ position: "absolute", right: 12, top: 8 }}
          >
            <IconX size={24} />
          </IconButton>
        </DialogTitle>
        <DialogContent>
          <Stack spacing={2} mt={1}>
            <TextField
              select
              label="Type"
              value={tempFilters.type}
              onChange={(e) =>
                setTempFilters({
                  ...tempFilters,
                  type: e.target.value as "all" | "store" | "collect" | "po",
                })
              }
              fullWidth
            >
              <MenuItem value="all">All</MenuItem>
              {typeOptions.map((option) => (
                <MenuItem key={String(option.id)} value={String(option.id)}>
                  {option.name}
                </MenuItem>
              ))}
            </TextField>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button
            color="inherit"
            onClick={() => {
              setTempFilters(defaultFilters);
              setFilters(defaultFilters);
              setFilterOpen(false);
              setPagination((prev) => ({ ...prev, pageIndex: 0 }));
            }}
          >
            Clear
          </Button>
          <Button
            variant="contained"
            onClick={() => {
              setFilters(tempFilters);
              setFilterOpen(false);
              setPagination((prev) => ({ ...prev, pageIndex: 0 }));
            }}
          >
            Apply
          </Button>
        </DialogActions>
      </Dialog>

      <TablePaginationFooter table={table} totalRows={totalRows} />

      <AttachmentLightbox
        open={!!filePreview}
        index={Math.max(0, filePreview?.index ?? 0)}
        slides={(filePreview?.urls || []).map((url, i) => ({
          src: url,
          alt: `File ${i + 1}`,
          downloadFilename: url.split("?")[0].split("/").pop() || "file.jpg",
        }))}
        onClose={() => setFilePreview(null)}
      />
    </Box>
  );
};

export default InternalOrders;
