"use client";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Drawer,
  Box,
  IconButton,
  Typography,
  Button,
  Autocomplete,
  TextField,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Chip,
  InputAdornment,
  LinearProgress,
  CircularProgress,
} from "@mui/material";
import { Grid } from "@mui/system";
import {
  IconCloudUpload,
  IconFileTypePdf,
  IconPlus,
  IconReceipt,
  IconSparkles,
  IconTrash,
  IconX,
} from "@tabler/icons-react";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import { useDropzone } from "react-dropzone";
import api from "@/utils/axios";
import Image from "next/image";
import toast from "react-hot-toast";
import CustomTextField from "@/app/components/forms/theme-elements/CustomTextField";

export interface CollectFormData {
  id: number;
  company_id: any;
  project_id: number | null;
  address_id: number | null;
  address_manual?: string | null;
  supplier_id: number | null;
  inc_tax?: number | null;
  excl_tax?: number | null;
  total?: number | null;
  receipt_date?: string | null;
  invoice_number?: string | null;
}

interface CollectAddEditProps {
  open: boolean;
  companyId: number | null;
  onClose: () => void;
  isEdit?: boolean;
  collectId?: number | null;
  onSuccess: (savedId: number, isUpdate: boolean) => void;
}

// Same limit as the backend (MAX_COLLECT_ATTACHMENTS).
const MAX_ATTACHMENTS = 10;

// A receipt file picked in this drawer, not saved yet.
type PendingFile = {
  key: string;
  file: File;
  src: string;
  isPdf: boolean;
  // Set once a scan uploaded the file: the server keeps it, so scanning again and saving
  // send this token instead of the photo (each photo is uploaded once).
  token?: string;
};

// Files that have a token go as file_tokens entries, the others as uploads (null entries).
const appendReceiptFiles = (
  fd: FormData,
  list: PendingFile[],
  useTokens: boolean,
) => {
  const tokens = list.map((p) => {
    if (useTokens && p.token) return p.token;
    fd.append("files", p.file);
    return null;
  });
  fd.append("file_tokens", JSON.stringify(tokens));
};

// A receipt file already saved on the collect (detail `attachments`).
type SavedAttachment = {
  id: number | null;
  url: string;
  thumb_url?: string | null;
  is_pdf: boolean;
  original_name?: string | null;
};

type SavedTotals = {
  inc_tax: any;
  excl_tax: any;
  invoice_number: string | null;
};

const toAmount = (value: any): number | null => {
  if (value === "" || value == null) return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
};

const round2 = (value: number) => Math.round(value * 100) / 100;

const sameInvoice = (a?: string | null, b?: string | null) => {
  const clean = (v?: string | null) =>
    String(v || "").replace(/\s+/g, "").toLowerCase();
  return !!clean(a) && clean(a) === clean(b);
};

const isPdfFile = (file: File) =>
  file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");

const parseDateForInput = (dateStr?: string | null) => {
  if (!dateStr || dateStr === "-") return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
  const parts = String(dateStr).split(/[/-]/);
  if (parts.length === 3 && parts[2].length === 4) {
    return `${parts[2]}-${parts[1].padStart(2, "0")}-${parts[0].padStart(2, "0")}`;
  }
  return dateStr;
};

const emptyCollectItem = () => ({
  description: "",
  qty: "",
  unit_price: "",
  total: "",
});

const lineTotal = (qty: any, unitPrice: any) => {
  if (qty === "" || qty == null || unitPrice === "" || unitPrice == null) {
    return "";
  }
  const qtyNum = Number(qty);
  const priceNum = Number(unitPrice);
  if (
    !Number.isFinite(qtyNum) ||
    !Number.isFinite(priceNum) ||
    qtyNum <= 0 ||
    priceNum <= 0
  ) {
    return "";
  }
  return (qtyNum * priceNum).toFixed(2);
};

const isCompleteZeroAmount = (value: string) => {
  if (value === "" || value.endsWith(".")) return false;
  const num = Number(value);
  return Number.isFinite(num) && num === 0;
};

const isEmptyAmount = (value: any) => {
  if (value === "" || value == null) return true;
  const num = Number(value);
  return Number.isFinite(num) && num === 0;
};

const isBlankCollectItem = (item: any) => {
  const desc = String(item?.description || item?.item_name || "").trim();
  return (
    !desc &&
    isEmptyAmount(item?.qty) &&
    isEmptyAmount(item?.unit_price ?? item?.price)
  );
};

const collectItemsSum = (rows: any[]) =>
  rows.reduce((sum, item) => {
    const qty = Number(item?.qty);
    const price = Number(item?.unit_price ?? item?.price);
    if (
      !Number.isFinite(qty) ||
      !Number.isFinite(price) ||
      qty <= 0 ||
      price <= 0
    ) {
      return sum;
    }
    const total = Number(item?.total ?? item?.line_total);
    const line =
      Number.isFinite(total) && total > 0 ? total : qty * price;
    return sum + line;
  }, 0);

// The scan reads receipt text from the photo: a long receipt needs the full phone resolution
// (shrunk to 1600px its text was a few pixels high and came back as noise). Only very large
// files are re-encoded, to keep uploads small.
const RECEIPT_MAX_EDGE = 4096;
const RECEIPT_JPEG_QUALITY = 0.88;
const RECEIPT_KEEP_UNDER_BYTES = 4 * 1024 * 1024;

async function prepareReceiptFile(file: File): Promise<File> {
  if (!file.type.startsWith("image/") || file.type === "image/gif") return file;
  if (file.size < RECEIPT_KEEP_UNDER_BYTES) return file;

  try {
    const bitmap = await createImageBitmap(file);
    const longest = Math.max(bitmap.width, bitmap.height);
    const scale = longest > RECEIPT_MAX_EDGE ? RECEIPT_MAX_EDGE / longest : 1;
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      bitmap.close();
      return file;
    }
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();

    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve, "image/jpeg", RECEIPT_JPEG_QUALITY);
    });
    if (!blob || blob.size >= file.size) return file;

    const baseName = file.name.replace(/\.[^.]+$/, "") || "receipt";
    return new File([blob], `${baseName}.jpg`, {
      type: "image/jpeg",
      lastModified: Date.now(),
    });
  } catch {
    return file;
  }
}

const mapCollectItem = (row: any) => ({
  ...row,
  qty: row.qty ?? "",
  unit_price: row.unit_price ?? row.price ?? "",
  description: row.description || row.item_name || "",
  total:
    row.total ??
    row.line_total ??
    lineTotal(row.qty, row.unit_price ?? row.price),
});

// The list with the saved option added when the list does not have it.
const withSavedOption = (list: any[], saved: any | null) =>
  saved && !list.some((option) => Number(option.id) === Number(saved.id))
    ? [...list, saved]
    : list;

const TILE_SIZE = 88;

const AttachmentTile: React.FC<{
  src: string;
  isPdf: boolean;
  label: string;
  isNew?: boolean;
  onOpen: () => void;
  onRemove?: () => void;
}> = ({ src, isPdf, label, isNew, onOpen, onRemove }) => (
  <Box
    title={label}
    onClick={onOpen}
    sx={{
      position: "relative",
      width: TILE_SIZE,
      height: TILE_SIZE,
      borderRadius: 2,
      overflow: "hidden",
      border: "1px solid",
      borderColor: isNew ? "primary.main" : "divider",
      cursor: "pointer",
      bgcolor: "grey.100",
      transition: "box-shadow .15s",
      "&:hover": { boxShadow: 3 },
      "&:hover .tile-remove": { opacity: 1 },
    }}
  >
    {isPdf ? (
      <Box
        display="flex"
        flexDirection="column"
        alignItems="center"
        justifyContent="center"
        height="100%"
        px={1}
        gap={0.5}
      >
        <IconFileTypePdf size={30} color="#e53935" />
        <Typography
          variant="caption"
          color="textSecondary"
          noWrap
          sx={{ maxWidth: "100%" }}
        >
          {label}
        </Typography>
      </Box>
    ) : (
      <Image
        src={src}
        alt={label}
        fill
        unoptimized
        style={{ objectFit: "cover" }}
      />
    )}
    {isNew && (
      <Box
        sx={{
          position: "absolute",
          left: 4,
          bottom: 4,
          px: 0.75,
          borderRadius: 1,
          bgcolor: "primary.main",
          color: "#fff",
          fontSize: 10,
          fontWeight: 600,
          lineHeight: "16px",
        }}
      >
        NEW
      </Box>
    )}
    {onRemove && (
      <IconButton
        className="tile-remove"
        size="small"
        sx={{
          position: "absolute",
          top: 4,
          right: 4,
          p: 0.4,
          opacity: { xs: 1, md: 0.85 },
          bgcolor: "rgba(255,255,255,0.95)",
          color: "error.main",
          boxShadow: 1,
          "&:hover": { bgcolor: "#fff" },
        }}
        onClick={(e) => {
          e.stopPropagation();
          onRemove();
        }}
      >
        <IconTrash size={14} />
      </IconButton>
    )}
  </Box>
);

const Section: React.FC<{
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}> = ({ title, subtitle, action, children }) => (
  <Box
    sx={{
      border: "1px solid",
      borderColor: "divider",
      borderRadius: 3,
      bgcolor: "background.paper",
      p: 2.5,
    }}
  >
    <Box
      display="flex"
      alignItems="flex-start"
      justifyContent="space-between"
      gap={1}
      mb={2}
    >
      <Box>
        <Typography variant="subtitle1" fontWeight={600} lineHeight={1.3}>
          {title}
        </Typography>
        {subtitle && (
          <Typography variant="caption" color="textSecondary">
            {subtitle}
          </Typography>
        )}
      </Box>
      {action}
    </Box>
    {children}
  </Box>
);

const FieldLabel: React.FC<{ children: React.ReactNode; required?: boolean }> = ({
  children,
  required,
}) => (
  <Typography variant="body2" fontWeight={500} mb={0.75}>
    {children}
    {required && (
      <Box component="span" color="error.main" ml={0.25}>
        *
      </Box>
    )}
  </Typography>
);

const poundAdornment = {
  startAdornment: <InputAdornment position="start">£</InputAdornment>,
};

const money = (value: any) => {
  const num = Number(value);
  return Number.isFinite(num) ? `£${num.toFixed(2)}` : "";
};

const CollectAddEdit: React.FC<CollectAddEditProps> = ({
  open,
  companyId,
  onClose,
  isEdit,
  collectId,
  onSuccess,
}) => {
  const [formData, setFormData] = useState<CollectFormData>({
    id: 0,
    company_id: companyId,
    project_id: null,
    address_id: null,
    address_manual: null,
    supplier_id: null,
    inc_tax: null,
    excl_tax: null,
    total: null,
    receipt_date: null,
    invoice_number: null,
  });

  const [projectList, setProjects] = useState<any[]>([]);
  const [addressList, setAddresses] = useState<any[]>([]);
  const [supplierList, setSuppliers] = useState<any[]>([]);
  // expense/get-resources lists active projects and open cases only: the collect being
  // edited keeps its own project, case and supplier as options even when they are not listed.
  const [savedOptions, setSavedOptions] = useState<{
    project: any | null;
    address: any | null;
    supplier: any | null;
  }>({ project: null, address: null, supplier: null });
  const projects = useMemo(
    () => withSavedOption(projectList, savedOptions.project),
    [projectList, savedOptions.project],
  );
  const addresses = useMemo(
    () => withSavedOption(addressList, savedOptions.address),
    [addressList, savedOptions.address],
  );
  const suppliers = useMemo(
    () => withSavedOption(supplierList, savedOptions.supplier),
    [supplierList, savedOptions.supplier],
  );
  // Cases of the selected project (none until a project is picked).
  const projectCases = useMemo(
    () =>
      formData.project_id
        ? addresses.filter(
            (address) =>
              Number(address.project_id) === Number(formData.project_id),
          )
        : [],
    [addresses, formData.project_id],
  );

  const [pendingFiles, setPendingFiles] = useState<PendingFile[]>([]);
  const [savedAttachments, setSavedAttachments] = useState<SavedAttachment[]>(
    [],
  );
  const [removedAttachmentIds, setRemovedAttachmentIds] = useState<number[]>(
    [],
  );

  const [isSaving, setIsSaving] = useState(false);
  const [fetching, setFetching] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [scannedData, setScannedData] = useState<any>(null);
  const [items, setItems] = useState<any[]>([]);
  const scanRequestId = useRef(0);
  const pendingFilesRef = useRef<PendingFile[]>([]);
  // Saved totals of the collect being edited; null when adding.
  const savedTotalsRef = useRef<SavedTotals | null>(null);

  const attachmentCount = savedAttachments.length + pendingFiles.length;

  const setPending = (next: PendingFile[]) => {
    pendingFilesRef.current = next;
    setPendingFiles(next);
  };

  const clearPendingFiles = () => {
    pendingFilesRef.current.forEach((p) => URL.revokeObjectURL(p.src));
    setPending([]);
  };

  useEffect(() => {
    if (open) {
      fetchResources();
    }
  }, [open, companyId]);

  useEffect(() => {
    if (open && isEdit && collectId) {
      fetchCollect();
    } else if (open && !isEdit) {
      // Reset form for add
      setSavedOptions({ project: null, address: null, supplier: null });
      setFormData({
        id: 0,
        company_id: companyId,
        project_id: null,
        address_id: null,
        address_manual: null,
        supplier_id: null,
        inc_tax: null,
        excl_tax: null,
        total: null,
        receipt_date: null,
        invoice_number: null,
      });
      scanRequestId.current += 1;
      clearPendingFiles();
      setSavedAttachments([]);
      setRemovedAttachmentIds([]);
      savedTotalsRef.current = null;
      setScanning(false);
      setScannedData(null);
      setItems([]);
    }
  }, [open, isEdit, collectId]);

  useEffect(() => () => clearPendingFiles(), []);

  const fetchResources = async () => {
    try {
      const res = await api.get("expense/get-resources");
      if (res.data?.IsSuccess) {
        setProjects(res.data.projects || []);
        setAddresses(
          (res.data.addresses || []).map((address: any) => ({
            ...address,
            // the case's own name (name is its parent address's short name)
            name: address.full_name || address.name,
          })),
        );
        setSuppliers(res.data.suppliers || []);
      }
    } catch (err) {
      console.error("Failed to fetch resources", err);
    }
  };

  const fetchCollect = async () => {
    if (!collectId) return;
    setFetching(true);
    try {
      const res = await api.get(
        `po-collect/detail?company_id=${companyId}&id=${collectId}`,
      );
      if (res.data && res.data.info) {
        const item = res.data.info;
        setSavedOptions({
          project: item.project_id
            ? { id: item.project_id, name: item.project_name || "" }
            : null,
          address: item.address_id
            ? {
                id: item.address_id,
                name: item.address_name || "",
                project_id: item.project_id,
              }
            : null,
          supplier: item.supplier_id
            ? { id: item.supplier_id, name: item.supplier_name || "" }
            : null,
        });
        setFormData({
          id: item.id,
          company_id: companyId,
          project_id: item.project_id || null,
          address_id: item.address_id || null,
          address_manual: item.address_manual || null,
          supplier_id: item.supplier_id || null,
          inc_tax: item.inc_tax !== undefined ? item.inc_tax : null,
          excl_tax: item.excl_tax !== undefined ? item.excl_tax : null,
          total: item.total !== undefined ? item.total : null,
          receipt_date: parseDateForInput(item.receipt_date) || null,
          invoice_number: item.invoice_number || null,
        });
        if (item.poItems && item.poItems.length > 0) {
          setItems(
            item.poItems
              .map(mapCollectItem)
              .filter((row: any) => !isBlankCollectItem(row)),
          );
        } else {
          setItems([]);
        }
        scanRequestId.current += 1;
        clearPendingFiles();
        setSavedAttachments(
          Array.isArray(item.attachments)
            ? item.attachments
            : item.image
              ? [
                  {
                    id: null,
                    url: item.image,
                    thumb_url: item.thumb_image,
                    is_pdf: item.image.toLowerCase().endsWith(".pdf"),
                  },
                ]
              : [],
        );
        setRemovedAttachmentIds([]);
        savedTotalsRef.current = {
          inc_tax: item.inc_tax,
          excl_tax: item.excl_tax,
          invoice_number: item.invoice_number || null,
        };
        setScanning(false);
        setScannedData(null);
      }
    } catch (err) {
      console.error("Failed to fetch collect detail", err);
      toast.error("Failed to load collect details");
    } finally {
      setFetching(false);
    }
  };

  // Scan result of the new files: its items replace the earlier scan's items,
  // its totals add to the saved collect's (or are the totals when adding).
  const applyScan = (data: any) => {
    setScannedData(data);
    const scanItems = (data.items || [])
      .map(mapCollectItem)
      .filter((row: any) => !isBlankCollectItem(row))
      .map((row: any) => ({ ...row, fromScan: true }));
    setItems((prev) => [...prev.filter((it) => !it.fromScan), ...scanItems]);

    const saved = savedTotalsRef.current;
    const onSameReceipt = sameInvoice(saved?.invoice_number, data.invoice_number);
    const combine = (savedValue: any, scannedValue: any) => {
      const scanned = toAmount(scannedValue);
      if (scanned == null) return null;
      const savedAmount = toAmount(savedValue);
      if (savedAmount == null) return scanned;
      return onSameReceipt
        ? Math.max(savedAmount, scanned)
        : round2(savedAmount + scanned);
    };
    const scannedDate = parseDateForInput(data.date);

    setFormData((prev) => ({
      ...prev,
      inc_tax: combine(saved?.inc_tax, data.inc_tax) ?? prev.inc_tax,
      excl_tax: combine(saved?.excl_tax, data.excl_tax) ?? prev.excl_tax,
      invoice_number: saved
        ? prev.invoice_number || data.invoice_number || prev.invoice_number
        : (data.invoice_number ?? prev.invoice_number),
      receipt_date: saved
        ? prev.receipt_date || scannedDate || prev.receipt_date
        : scannedDate || prev.receipt_date,
    }));

    const { supplier, supplier_id } = data;
    if (supplier_id) {
      setFormData((prev) => ({ ...prev, supplier_id }));
    } else if (supplier) {
      const lowerSupplier = supplier.toLowerCase();
      const match = suppliers.find((s) => {
        const sName = s.name.toLowerCase();
        return sName.includes(lowerSupplier) || lowerSupplier.includes(sName);
      });
      if (match) {
        setFormData((prev) =>
          prev.supplier_id ? prev : { ...prev, supplier_id: match.id },
        );
      }
    }
  };

  // Reads all new files together, so pages of one receipt are counted once.
  // Gives pending files their tokens from a scan response (file_tokens, in list order).
  const rememberTokens = (list: PendingFile[], tokens: unknown) => {
    if (!Array.isArray(tokens) || tokens.length !== list.length) return;
    const byKey = new Map(
      list.map((p, index) => [p.key, tokens[index]] as const),
    );
    setPending(
      pendingFilesRef.current.map((p) => {
        const token = byKey.get(p.key);
        return typeof token === "string" && token ? { ...p, token } : p;
      }),
    );
  };

  const forgetTokens = () =>
    setPending(
      pendingFilesRef.current.map(({ token: _token, ...p }) => p),
    );

  // Posts the form with the receipt files. When the server no longer has a scanned file
  // (UPLOAD_TOKEN_EXPIRED), sends again with every file uploaded.
  const postWithReceipts = async (
    url: string,
    list: PendingFile[],
    base: FormData,
  ) => {
    const build = (useTokens: boolean) => {
      const fd = new FormData();
      base.forEach((value, key) => fd.append(key, value));
      appendReceiptFiles(fd, list, useTokens);
      return fd;
    };
    if (!list.some((p) => p.token)) return api.post(url, build(false));

    try {
      return await api.post(url, build(true), { skipToast: true } as any);
    } catch (error: any) {
      if (error?.response?.data?.error_code === "UPLOAD_TOKEN_EXPIRED") {
        forgetTokens();
        return api.post(url, build(false));
      }
      if (error?.response?.status !== 401) {
        toast.error(
          error?.response?.data?.message ||
            "Something went wrong. Please try again.",
        );
      }
      throw error;
    }
  };

  const scanFiles = async (list: PendingFile[]) => {
    const files = list.map((p) => p.file);
    const requestId = ++scanRequestId.current;
    if (files.length === 0) {
      setScanning(false);
      setScannedData(null);
      setItems((prev) => prev.filter((it) => !it.fromScan));
      return;
    }

    setScanning(true);
    const toastId = toast.loading(
      files.length > 1
        ? `Scanning ${files.length} documents...`
        : "Scanning document...",
    );
    try {
      const fd = new FormData();
      if (companyId) {
        fd.append("company_id", String(companyId));
      }
      const res = await postWithReceipts("po-collect/ocr-scan", list, fd);
      // kept even when a newer scan started: the files were uploaded either way
      rememberTokens(list, res.data?.file_tokens);

      if (requestId !== scanRequestId.current) {
        toast.dismiss(toastId);
        return;
      }

      if (res.data) {
        toast.success(
          files.length > 1
            ? "Documents scanned successfully"
            : "Document scanned successfully",
          { id: toastId },
        );
        applyScan(res.data);
      } else {
        toast.dismiss(toastId);
      }
    } catch (e) {
      toast.dismiss(toastId);
      if (requestId !== scanRequestId.current) return;
      console.error("OCR Scan failed", e);
    } finally {
      if (requestId === scanRequestId.current) setScanning(false);
    }
  };

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    accept: { "image/*": [], "application/pdf": [".pdf"] },
    multiple: true,
    disabled: isSaving,
    onDrop: async (files) => {
      if (!files || files.length === 0) return;
      const freeSlots =
        MAX_ATTACHMENTS -
        savedAttachments.length -
        pendingFilesRef.current.length;
      if (freeSlots <= 0) {
        toast.error(`You can add up to ${MAX_ATTACHMENTS} files`);
        return;
      }
      if (files.length > freeSlots) {
        toast.error(
          `Only ${freeSlots} more file${freeSlots === 1 ? "" : "s"} can be added (max ${MAX_ATTACHMENTS})`,
        );
      }

      const prepared = await Promise.all(
        files.slice(0, freeSlots).map(prepareReceiptFile),
      );
      const added: PendingFile[] = prepared.map((f, index) => ({
        key: `${Date.now()}-${index}-${f.name}`,
        file: f,
        src: URL.createObjectURL(f),
        isPdf: isPdfFile(f),
      }));
      const next = [...pendingFilesRef.current, ...added];
      setPending(next);
      await scanFiles(next);
    },
  });

  const removePendingFile = (key: string) => {
    const target = pendingFilesRef.current.find((p) => p.key === key);
    if (target) URL.revokeObjectURL(target.src);
    const next = pendingFilesRef.current.filter((p) => p.key !== key);
    setPending(next);
    void scanFiles(next);
  };

  const removeSavedAttachment = (attachment: SavedAttachment) => {
    if (attachment.id == null) return;
    setSavedAttachments((prev) => prev.filter((a) => a.id !== attachment.id));
    setRemovedAttachmentIds((prev) => [...prev, attachment.id as number]);
  };

  const vatAmount = (() => {
    const inc = toAmount(formData.inc_tax);
    const excl = toAmount(formData.excl_tax);
    return inc != null && excl != null ? round2(inc - excl) : null;
  })();

  const syncIncTaxFromItems = (nextItems: any[]) => {
    const sum = collectItemsSum(nextItems);
    if (sum <= 0) return;
    setFormData((prev) => ({
      ...prev,
      inc_tax: Number(sum.toFixed(2)),
    }));
  };

  const updateItem = (index: number, field: string, value: string) => {
    setItems((prev) => {
      const next = prev.map((item, idx) => {
        if (idx !== index) return item;
        const updated = { ...item, [field]: value };
        if (field === "qty" || field === "unit_price") {
          updated.total = lineTotal(updated.qty, updated.unit_price);
        }
        return updated;
      });
      if (field === "qty" || field === "unit_price") {
        syncIncTaxFromItems(next);
      }
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.project_id) {
      toast.error("Please select a project");
      return;
    }
    if (attachmentCount === 0) {
      toast.error("Receipt image is required");
      return;
    }
    if (attachmentCount > MAX_ATTACHMENTS) {
      toast.error(`You can add up to ${MAX_ATTACHMENTS} files`);
      return;
    }

    setIsSaving(true);
    try {
      const payload = new FormData();
      Object.entries(formData).forEach(([key, value]) => {
        if (value === null || value === undefined || value === "") return;
        if (key === "id" && !isEdit) return;
        payload.append(key, String(value));
      });

      if (isEdit && (formData.id || collectId)) {
        payload.set("id", String(formData.id || collectId));
      }
      if (isEdit && removedAttachmentIds.length > 0) {
        payload.append(
          "remove_attachment_ids",
          JSON.stringify(removedAttachmentIds),
        );
      }

      const filledItems = items.filter((it: any) => !isBlankCollectItem(it));
      const invalidItem = filledItems.find((it: any) => {
        const desc = String(it.description || it.item_name || "").trim();
        const qty = Number(it.qty);
        const unit_price = Number(it.unit_price ?? it.price);
        return (
          !desc ||
          !Number.isFinite(qty) ||
          qty <= 0 ||
          !Number.isFinite(unit_price) ||
          unit_price <= 0
        );
      });
      if (invalidItem) {
        toast.error(
          "Each item needs a description, and qty and unit price must be greater than 0",
        );
        setIsSaving(false);
        return;
      }

      const payloadItems = filledItems.map((it: any) => {
        const qty = Number(it.qty);
        const unit_price = Number(it.unit_price ?? it.price);
        const row: Record<string, any> = {
          description: String(it.description || it.item_name || "").trim(),
          qty,
          unit_price,
          total: Number(it.total ?? it.line_total) || qty * unit_price,
        };
        if (it.id) row.id = Number(it.id);
        return row;
      });
      payload.append("items", JSON.stringify(payloadItems));

      const endpoint = isEdit ? "po-collect/update" : "po-collect/create";
      const result = await postWithReceipts(
        endpoint,
        pendingFilesRef.current,
        payload,
      );

      if (result.data?.IsSuccess) {
        toast.success(result.data.message);
        const savedId = Number(
          result.data.info?.id ?? formData.id ?? collectId ?? 0,
        );
        onSuccess(savedId, !!isEdit);
        onClose();
      } else {
        // toast.error(result.data?.message || "Failed to save collect");
      }
    } catch (error) {
      console.error("Submit failed:", error);
      // toast.error("Failed to save collect");
    } finally {
      setIsSaving(false);
    }
  };

  // Numbers only, at most 2 decimals and 10000.10 (same rule as before).
  const amountChange =
    (field: "inc_tax" | "excl_tax") => (e: React.ChangeEvent<HTMLInputElement>) => {
      const value = e.target.value;
      if (!/^\d*\.?\d{0,2}$/.test(value)) return;
      if (value !== "" && Number(value) > 10000.1) return;
      setFormData((prev) => ({ ...prev, [field]: value }));
    };

  const itemsTotal = collectItemsSum(items);
  // Sum of the items' quantities (rows without a valid qty are skipped).
  const totalQty = round2(
    items.reduce((sum, item) => {
      const qty = Number(item?.qty);
      return Number.isFinite(qty) && qty > 0 ? sum + qty : sum;
    }, 0),
  );
  const scanSummary = scannedData
    ? [
        `${(scannedData.items || []).length} item${(scannedData.items || []).length === 1 ? "" : "s"}`,
        scannedData.inc_tax != null && `${money(scannedData.inc_tax)} incl. VAT`,
        scannedData.vat != null && `VAT ${money(scannedData.vat)}`,
        scannedData.supplier,
        scannedData.date,
      ]
        .filter(Boolean)
        .join(" · ")
    : "";

  const submitLabel =
    scanning && !isSaving
      ? "Scanning..."
      : isSaving
        ? isEdit
          ? "Updating..."
          : "Saving..."
        : fetching && isEdit
          ? "Loading..."
          : isEdit
            ? "Update"
            : "Save";

  return (
    <Drawer
      anchor="right"
      open={open}
      onClose={onClose}
      PaperProps={{
        sx: {
          width: { xs: "100%", sm: 520, md: 640 },
          borderRadius: 0,
          boxShadow: "none",
        },
      }}
      ModalProps={{
        disableEscapeKeyDown: isSaving,
      }}
    >
      <form
        onSubmit={handleSubmit}
        style={{ display: "flex", flexDirection: "column", height: "100%" }}
      >
        {/* Header */}
        <Box
          display="flex"
          alignItems="center"
          justifyContent="space-between"
          px={2}
          py={1.5}
          borderBottom="1px solid"
          borderColor="divider"
        >
          <Box display="flex" alignItems="center" gap={0.5}>
            <IconButton onClick={onClose} disabled={isSaving}>
              <ArrowBackIcon />
            </IconButton>
            <Box>
              <Typography variant="h6" fontWeight={700} lineHeight={1.2}>
                {isEdit ? "Edit Collect" : "Add Collect"}
              </Typography>
              <Typography variant="caption" color="textSecondary">
                Upload the receipt and the details are filled in for you
              </Typography>
            </Box>
          </Box>
          <IconButton onClick={onClose} disabled={isSaving}>
            <IconX />
          </IconButton>
        </Box>
        {(fetching || scanning) && <LinearProgress sx={{ height: 2 }} />}

        {/* Body */}
        <Box
          sx={{
            flex: 1,
            overflowY: "auto",
            bgcolor: "#f7f8fa",
            p: { xs: 2, sm: 2.5 },
            display: "flex",
            flexDirection: "column",
            gap: 2,
          }}
        >
          {/* Receipt files */}
          <Section
            title="Receipt"
            subtitle={`Images or PDFs, up to ${MAX_ATTACHMENTS} files`}
            action={
              <Chip
                size="small"
                label={`${attachmentCount}/${MAX_ATTACHMENTS}`}
                color={attachmentCount > 0 ? "primary" : "default"}
                variant="outlined"
              />
            }
          >
            {attachmentCount === 0 ? (
              <Box
                {...getRootProps()}
                sx={{
                  border: "2px dashed",
                  borderColor: isDragActive ? "primary.main" : "divider",
                  bgcolor: isDragActive ? "action.hover" : "grey.50",
                  borderRadius: 3,
                  py: 4,
                  px: 2,
                  cursor: "pointer",
                  textAlign: "center",
                  transition: "all .15s",
                  "&:hover": { borderColor: "primary.main" },
                }}
              >
                <input {...getInputProps()} />
                <Box color="primary.main" mb={1}>
                  <IconCloudUpload size={36} stroke={1.5} />
                </Box>
                <Typography variant="body1" fontWeight={600}>
                  Drag & drop receipt photos or PDFs
                </Typography>
                <Typography variant="body2" color="textSecondary">
                  or{" "}
                  <Box component="span" color="primary.main" fontWeight={600}>
                    browse files
                  </Box>
                  . Several photos of one long receipt are read together.
                </Typography>
              </Box>
            ) : (
              <Box display="flex" flexWrap="wrap" gap={1.5}>
                {savedAttachments.map((attachment, index) => (
                  <AttachmentTile
                    key={`saved-${attachment.id ?? index}`}
                    src={attachment.thumb_url || attachment.url}
                    isPdf={attachment.is_pdf}
                    label={attachment.original_name || `File ${index + 1}`}
                    onOpen={() =>
                      window.open(attachment.url, "_blank", "noopener")
                    }
                    onRemove={
                      attachment.id != null && !isSaving
                        ? () => removeSavedAttachment(attachment)
                        : undefined
                    }
                  />
                ))}
                {pendingFiles.map((pending) => (
                  <AttachmentTile
                    key={pending.key}
                    src={pending.src}
                    isPdf={pending.isPdf}
                    label={pending.file.name}
                    isNew
                    onOpen={() => window.open(pending.src, "_blank", "noopener")}
                    onRemove={
                      isSaving ? undefined : () => removePendingFile(pending.key)
                    }
                  />
                ))}
                {attachmentCount < MAX_ATTACHMENTS && (
                  <Box
                    {...getRootProps()}
                    sx={{
                      width: TILE_SIZE,
                      height: TILE_SIZE,
                      border: "2px dashed",
                      borderColor: isDragActive ? "primary.main" : "divider",
                      borderRadius: 2,
                      cursor: "pointer",
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      justifyContent: "center",
                      color: "primary.main",
                      transition: "all .15s",
                      "&:hover": { borderColor: "primary.main", bgcolor: "action.hover" },
                    }}
                  >
                    <input {...getInputProps()} />
                    <IconPlus size={20} />
                    <Typography variant="caption" fontWeight={600}>
                      Add more
                    </Typography>
                  </Box>
                )}
              </Box>
            )}

            {scanning && (
              <Box display="flex" alignItems="center" gap={1} mt={2}>
                <CircularProgress size={14} />
                <Typography variant="body2" color="textSecondary">
                  Reading {pendingFiles.length > 1 ? `${pendingFiles.length} files` : "the receipt"}...
                </Typography>
              </Box>
            )}

            {!scanning && scannedData && (
              <Box
                mt={2}
                p={1.5}
                borderRadius={2}
                sx={{ bgcolor: "rgba(46, 125, 50, 0.08)" }}
              >
                <Box display="flex" alignItems="center" gap={1}>
                  <Box color="success.main" display="flex">
                    <IconSparkles size={18} />
                  </Box>
                  <Typography variant="body2" fontWeight={600}>
                    Filled from scan
                  </Typography>
                </Box>
                <Typography variant="body2" color="textSecondary" mt={0.5}>
                  {scanSummary}. Check the values below before saving.
                </Typography>
                {Array.isArray(scannedData.attachments) &&
                  scannedData.attachments.length > 1 && (
                    <Box mt={1}>
                      {scannedData.attachments.map((a: any) => (
                        <Typography
                          key={a.index}
                          variant="caption"
                          color="textSecondary"
                          display="block"
                          noWrap
                        >
                          {a.original_name || `File ${a.index + 1}`}:{" "}
                          {[
                            a.invoice_number && `#${a.invoice_number}`,
                            a.inc_tax != null && `incl. ${money(a.inc_tax)}`,
                            a.vat != null && `VAT ${money(a.vat)}`,
                            `${a.items?.length || 0} item(s)`,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </Typography>
                      ))}
                    </Box>
                  )}
              </Box>
            )}
          </Section>

          {/* Details */}
          <Section title="Details">
            <Grid container spacing={2}>
              <Grid size={{ xs: 12, sm: 6 }}>
                <FieldLabel>Invoice number</FieldLabel>
                <CustomTextField
                  fullWidth
                  placeholder="Enter invoice number"
                  value={formData.invoice_number ?? ""}
                  inputProps={{ maxLength: 22 }}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                    setFormData((prev) => ({
                      ...prev,
                      invoice_number: e.target.value,
                    }))
                  }
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <FieldLabel>Date</FieldLabel>
                <CustomTextField
                  type="date"
                  fullWidth
                  placeholder="dd/mm/yyyy"
                  value={formData.receipt_date ?? ""}
                  onFocus={(e: any) => e.target.showPicker()}
                  onClick={(e: any) =>
                    (e.target as HTMLInputElement).showPicker()
                  }
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                    setFormData((prev) => ({
                      ...prev,
                      receipt_date: e.target.value,
                    }))
                  }
                />
              </Grid>

              <Grid size={{ xs: 12 }}>
                <FieldLabel required>Project</FieldLabel>
                <Autocomplete
                  options={projects}
                  getOptionLabel={(option) => option.name || ""}
                  value={
                    projects.find((p) => p.id === formData.project_id) || null
                  }
                  onChange={(_, value) =>
                    setFormData((prev) => {
                      const nextProjectId = value?.id ?? null;
                      const addressStillValid = addresses.some(
                        (address) =>
                          address.id === prev.address_id &&
                          Number(address.project_id) === Number(nextProjectId),
                      );
                      return {
                        ...prev,
                        project_id: nextProjectId,
                        address_id: addressStillValid ? prev.address_id : null,
                        address_manual: addressStillValid
                          ? prev.address_manual
                          : prev.address_id
                            ? ""
                            : prev.address_manual,
                      };
                    })
                  }
                  renderInput={(params) => (
                    <TextField {...params} placeholder="Select project" />
                  )}
                />
              </Grid>

              <Grid size={{ xs: 12 }}>
                <FieldLabel>Case</FieldLabel>
                <Autocomplete
                  freeSolo
                  disabled={!formData.project_id}
                  options={projectCases}
                  getOptionLabel={(option) =>
                    typeof option === "string" ? option : option.name || ""
                  }
                  getOptionKey={(option) =>
                    typeof option === "string" ? option : String(option.id)
                  }
                  isOptionEqualToValue={(a, b) => {
                    if (typeof a === "string" || typeof b === "string") {
                      return (
                        (typeof a === "string" ? a : a.name) ===
                        (typeof b === "string" ? b : b.name)
                      );
                    }
                    return a.id === b.id;
                  }}
                  value={
                    formData.address_id
                      ? projectCases.find((a) => a.id === formData.address_id) ||
                        null
                      : formData.address_manual || null
                  }
                  onChange={(_, value) => {
                    if (typeof value === "string") {
                      const match = projectCases.find(
                        (a) =>
                          a.name.toLowerCase() === value.trim().toLowerCase(),
                      );
                      setFormData((prev) => ({
                        ...prev,
                        address_id: match?.id ?? null,
                        address_manual: match ? "" : value,
                      }));
                      return;
                    }
                    if (value && typeof value === "object") {
                      setFormData((prev) => ({
                        ...prev,
                        address_id: value.id,
                        address_manual: "",
                      }));
                      return;
                    }
                    setFormData((prev) => ({
                      ...prev,
                      address_id: null,
                      address_manual: "",
                    }));
                  }}
                  onInputChange={(_, value, reason) => {
                    if (reason !== "input") return;
                    const match = projectCases.find(
                      (a) => a.name.toLowerCase() === value.trim().toLowerCase(),
                    );
                    setFormData((prev) => ({
                      ...prev,
                      address_id: match?.id ?? null,
                      address_manual: match ? "" : value,
                    }));
                  }}
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      placeholder={
                        formData.project_id
                          ? "Select or type a case"
                          : "Select a project first"
                      }
                    />
                  )}
                />
              </Grid>

              <Grid size={{ xs: 12 }}>
                <FieldLabel>Supplier</FieldLabel>
                <Autocomplete
                  options={suppliers}
                  getOptionLabel={(option) => option.name || ""}
                  value={
                    suppliers.find((s) => s.id === formData.supplier_id) || null
                  }
                  onChange={(_, value) =>
                    setFormData((prev) => ({
                      ...prev,
                      supplier_id: value?.id ?? null,
                    }))
                  }
                  renderInput={(params) => (
                    <TextField {...params} placeholder="Select supplier" />
                  )}
                />
              </Grid>
            </Grid>
          </Section>

          {/* Amounts */}
          <Section title="Amounts">
            <Grid container spacing={2}>
              <Grid size={{ xs: 12, sm: 3 }}>
                <FieldLabel>Excl. Tax</FieldLabel>
                <CustomTextField
                  fullWidth
                  placeholder="0.00"
                  value={formData.excl_tax ?? ""}
                  onChange={amountChange("excl_tax")}
                  InputProps={poundAdornment}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 3 }}>
                <FieldLabel>VAT</FieldLabel>
                <CustomTextField
                  fullWidth
                  disabled
                  placeholder="Auto"
                  value={vatAmount != null ? vatAmount.toFixed(2) : ""}
                  InputProps={poundAdornment}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 3 }}>
                <FieldLabel>Total Qty</FieldLabel>
                <CustomTextField
                  fullWidth
                  disabled
                  placeholder="0"
                  value={totalQty > 0 ? String(totalQty) : ""}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 3 }}>
                <FieldLabel>Incl. Tax</FieldLabel>
                <CustomTextField
                  fullWidth
                  placeholder="0.00"
                  value={formData.inc_tax ?? ""}
                  onChange={amountChange("inc_tax")}
                  InputProps={poundAdornment}
                  sx={{ "& input": { fontWeight: 600 } }}
                />
              </Grid>
            </Grid>
          </Section>

          {/* Items */}
          <Section
            title="Items"
            subtitle={
              items.length
                ? `${items.length} item${items.length === 1 ? "" : "s"}`
                : "Scan a receipt or add items by hand"
            }
            action={
              <Button
                size="small"
                variant="outlined"
                startIcon={<IconPlus size={16} />}
                onClick={() => setItems((prev) => [...prev, emptyCollectItem()])}
                sx={{ textTransform: "none", borderRadius: 2 }}
              >
                Add item
              </Button>
            }
          >
            {items.length === 0 ? (
              <Box
                py={3}
                textAlign="center"
                border="1px dashed"
                borderColor="divider"
                borderRadius={2}
              >
                <Box color="text.disabled" mb={0.5}>
                  <IconReceipt size={28} stroke={1.5} />
                </Box>
                <Typography variant="body2" color="textSecondary">
                  No items yet
                </Typography>
              </Box>
            ) : (
              <TableContainer
                sx={{
                  border: "1px solid",
                  borderColor: "divider",
                  borderRadius: 2,
                }}
              >
                <Table
                  size="small"
                  sx={{
                    "& td, & th": { px: 1, borderColor: "divider" },
                    "& th": {
                      fontWeight: 600,
                      color: "text.secondary",
                      fontSize: 12,
                      textTransform: "uppercase",
                      bgcolor: "grey.50",
                    },
                  }}
                >
                  <TableHead>
                    <TableRow>
                      <TableCell sx={{ width: 72 }}>Qty</TableCell>
                      <TableCell>Description</TableCell>
                      <TableCell sx={{ width: 110 }}>Unit price</TableCell>
                      <TableCell align="right" sx={{ width: 90 }}>
                        Total
                      </TableCell>
                      <TableCell sx={{ width: 40 }} />
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {items.map((it: any, idx: number) => (
                      <TableRow key={it.id ?? `new-${idx}`} hover>
                        <TableCell>
                          <CustomTextField
                            size="small"
                            placeholder="0"
                            value={it.qty ?? ""}
                            onChange={(e: any) => {
                              const value = e.target.value;
                              if (value !== "" && !/^\d*\.?\d{0,2}$/.test(value)) {
                                return;
                              }
                              if (isCompleteZeroAmount(value)) return;
                              updateItem(idx, "qty", value);
                            }}
                          />
                        </TableCell>
                        <TableCell>
                          <CustomTextField
                            size="small"
                            fullWidth
                            placeholder="Item description"
                            value={it.description || it.item_name || ""}
                            onChange={(e: any) =>
                              updateItem(idx, "description", e.target.value)
                            }
                          />
                        </TableCell>
                        <TableCell>
                          <CustomTextField
                            size="small"
                            placeholder="0.00"
                            value={it.unit_price ?? it.price ?? ""}
                            onChange={(e: any) => {
                              const value = e.target.value;
                              if (value !== "" && !/^\d*\.?\d{0,2}$/.test(value)) {
                                return;
                              }
                              if (isCompleteZeroAmount(value)) return;
                              updateItem(idx, "unit_price", value);
                            }}
                          />
                        </TableCell>
                        <TableCell align="right">
                          <Typography variant="body2" fontWeight={500}>
                            {money(it.total || it.line_total) || "-"}
                          </Typography>
                        </TableCell>
                        <TableCell>
                          <IconButton
                            size="small"
                            color="error"
                            onClick={() =>
                              setItems((prev) => {
                                const next = prev.filter(
                                  (_, itemIdx) => itemIdx !== idx,
                                );
                                syncIncTaxFromItems(next);
                                return next;
                              })
                            }
                          >
                            <IconTrash size={16} />
                          </IconButton>
                        </TableCell>
                      </TableRow>
                    ))}
                    <TableRow>
                      <TableCell colSpan={3} sx={{ borderBottom: 0 }}>
                        <Typography variant="body2" fontWeight={600}>
                          Items total
                        </Typography>
                      </TableCell>
                      <TableCell align="right" sx={{ borderBottom: 0 }}>
                        <Typography variant="body2" fontWeight={700}>
                          {money(itemsTotal)}
                        </Typography>
                      </TableCell>
                      <TableCell sx={{ borderBottom: 0 }} />
                    </TableRow>
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </Section>
        </Box>

        {/* Footer */}
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 2,
            px: { xs: 2, sm: 2.5 },
            py: 1.5,
            borderTop: "1px solid",
            borderColor: "divider",
            bgcolor: "background.paper",
          }}
        >
          <Box>
            <Typography variant="caption" color="textSecondary" display="block">
              Total incl. VAT
            </Typography>
            <Typography variant="h6" fontWeight={700} lineHeight={1.2}>
              {toAmount(formData.inc_tax) != null
                ? money(formData.inc_tax)
                : "£0.00"}
            </Typography>
          </Box>
          <Box display="flex" gap={1.5}>
            <Button
              color="inherit"
              variant="outlined"
              onClick={onClose}
              disabled={isSaving}
              sx={{ borderRadius: 2, minWidth: 100, borderColor: "divider" }}
            >
              Cancel
            </Button>
            <Button
              color="primary"
              variant="contained"
              type="submit"
              disabled={isSaving || fetching || scanning}
              sx={{ borderRadius: 2, minWidth: 120 }}
            >
              {submitLabel}
            </Button>
          </Box>
        </Box>
      </form>
    </Drawer>
  );
};

export default CollectAddEdit;
