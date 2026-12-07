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
  Paper,
} from "@mui/material";
import { Grid } from "@mui/system";
import { IconPlus, IconTrash, IconX } from "@tabler/icons-react";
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

const TILE_SIZE = 96;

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
      borderColor: isNew ? "primary.light" : "divider",
      cursor: "pointer",
      bgcolor: "#f5f5f5",
    }}
  >
    {isPdf ? (
      <Box
        display="flex"
        alignItems="center"
        justifyContent="center"
        height="100%"
      >
        <Typography variant="body2" fontWeight={600} color="textSecondary">
          PDF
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
    {onRemove && (
      <IconButton
        color="error"
        size="small"
        sx={{
          position: "absolute",
          top: 4,
          right: 4,
          p: 0.5,
          backgroundColor: "#fff",
          "&:hover": { backgroundColor: "#fff", color: "red" },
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

  const [projects, setProjects] = useState<any[]>([]);
  const [addresses, setAddresses] = useState<any[]>([]);
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const projectCases = useMemo(
    () =>
      formData.address_id
        ? addresses.filter(
            (address) =>
              Number(address.id) === Number(formData.address_id),
          )
        : addresses,
    [addresses, formData.address_id],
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
      const res = await api.get(
        `po-invoices/get-resources?company_id=${companyId}`,
      );
      if (res.data && res.data.info) {
        setProjects(res.data.info.projects || []);
        setAddresses(
          (res.data.info.addresses || []).map((address: any) => ({
            ...address,
            name: address.address_name || address.name,
          })),
        );
        setSuppliers(res.data.info.suppliers || []);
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
  const scanFiles = async (files: File[]) => {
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
      files.forEach((f) => fd.append("files", f));
      if (companyId) {
        fd.append("company_id", String(companyId));
      }
      const res = await api.post("po-collect/ocr-scan", fd);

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

  const { getRootProps, getInputProps } = useDropzone({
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
      await scanFiles(next.map((p) => p.file));
    },
  });

  const removePendingFile = (key: string) => {
    const target = pendingFilesRef.current.find((p) => p.key === key);
    if (target) URL.revokeObjectURL(target.src);
    const next = pendingFilesRef.current.filter((p) => p.key !== key);
    setPending(next);
    void scanFiles(next.map((p) => p.file));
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

      pendingFiles.forEach((p) => payload.append("files", p.file));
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
      const result = await api.post(endpoint, payload);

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

  return (
    <Drawer
      anchor="right"
      open={open}
      onClose={onClose}
      PaperProps={{
        sx: {
          width: { xs: "100%", sm: 500, md: 600 },
          borderRadius: 0,
          boxShadow: "none",
        },
      }}
      ModalProps={{
        disableEscapeKeyDown: isSaving,
      }}
    >
      <Box
        p={3}
        pt={2}
        height="100%"
        overflow="auto"
        display="flex"
        flexDirection="column"
      >
        {/* Header */}
        <Box
          display="flex"
          alignItems="center"
          justifyContent="space-between"
          ml={-2}
          mb={1}
        >
          <Box display="flex" alignItems="center">
            <IconButton onClick={onClose} disabled={isSaving}>
              <ArrowBackIcon />
            </IconButton>
            <Typography variant="h6" fontWeight={700}>
              {isEdit ? "Edit Collect" : "Add Collect"}
            </Typography>
          </Box>
          <IconButton onClick={onClose} disabled={isSaving}>
            <IconX />
          </IconButton>
        </Box>

        <Box
          sx={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            overflow: "hidden",
          }}
        >
          <form
            style={{ display: "flex", flexDirection: "column", height: "100%" }}
            onSubmit={handleSubmit}
          >
            <Box sx={{ flex: 1, overflowY: "auto", paddingRight: 1, pb: 2 }}>
              <Grid container spacing={3}>
                <Grid size={{ xs: 12 }}>
                  <Typography variant="body2" gutterBottom>
                    Invoice number
                  </Typography>
                  <CustomTextField
                    fullWidth
                    placeholder="Enter invoice number"
                    value={formData.invoice_number}
                    inputProps={{ maxLength: 22 }}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                      setFormData((prev) => ({
                        ...prev,
                        invoice_number: e.target.value,
                      }))
                    }
                  />
                </Grid>

                <Grid size={{ xs: 12 }}>
                  <Typography variant="body2" gutterBottom>
                    Project
                  </Typography>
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
                      <TextField {...params} placeholder="Select Project" />
                    )}
                  />
                </Grid>

                <Grid size={{ xs: 12 }}>
                  <Typography variant="body2" gutterBottom>
                    Case
                  </Typography>
                  <Autocomplete
                    freeSolo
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
                        (a) =>
                          a.name.toLowerCase() === value.trim().toLowerCase(),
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
                            ? "Select case"
                            : "Select a project first"
                        }
                      />
                    )}
                  />
                </Grid>

                <Grid size={{ xs: 12 }}>
                  <Typography variant="body2" gutterBottom>
                    Supplier
                  </Typography>
                  <Autocomplete
                    options={suppliers}
                    getOptionLabel={(option) => option.name || ""}
                    value={
                      suppliers.find((s) => s.id === formData.supplier_id) ||
                      null
                    }
                    onChange={(_, value) =>
                      setFormData((prev) => ({
                        ...prev,
                        supplier_id: value?.id ?? null,
                      }))
                    }
                    renderInput={(params) => (
                      <TextField {...params} placeholder="Select Supplier" />
                    )}
                  />
                </Grid>
                <Grid size={{ xs: 12 }}>
                  <Typography variant="body2" gutterBottom>
                    Date
                  </Typography>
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

                <Grid size={{ xs: 6 }}>
                  <Typography variant="body2" gutterBottom>
                    Incl. Tax
                  </Typography>

                  <CustomTextField
                    fullWidth
                    value={formData.inc_tax ?? ""}
                    onChange={(e: any) => {
                      const value = e.target.value;

                      // Numbers only, maximum 2 decimal places
                      if (!/^\d*\.?\d{0,2}$/.test(value)) {
                        return;
                      }

                      // Maximum allowed: 10000.10
                      if (value !== "" && Number(value) > 10000.1) {
                        return;
                      }

                      setFormData((prev) => ({
                        ...prev,
                        inc_tax: value,
                      }));
                    }}
                    placeholder="0.00"
                  />
                </Grid>

                <Grid size={{ xs: 6 }}>
                  <Typography variant="body2" gutterBottom>
                    Excl. Tax
                  </Typography>

                  <CustomTextField
                    fullWidth
                    value={formData.excl_tax ?? ""}
                    onChange={(e: any) => {
                      const value = e.target.value;

                      // Numbers only, maximum 2 decimal places
                      if (!/^\d*\.?\d{0,2}$/.test(value)) {
                        return;
                      }

                      // Maximum allowed: 10000.10
                      if (value !== "" && Number(value) > 10000.1) {
                        return;
                      }

                      setFormData((prev) => ({
                        ...prev,
                        excl_tax: value,
                      }));
                    }}
                    placeholder="0.00"
                  />
                </Grid>

                {vatAmount != null && (
                  <Grid size={{ xs: 12 }} mt={-2}>
                    <Typography variant="body2" color="textSecondary">
                      VAT: £{vatAmount.toFixed(2)}
                    </Typography>
                  </Grid>
                )}

                <Grid size={{ xs: 12 }}>
                  <Typography variant="body2" gutterBottom mb={1}>
                    Files (Image / PDF) · {attachmentCount}/{MAX_ATTACHMENTS}
                  </Typography>
                  <Box display="flex" flexWrap="wrap" gap={1.5} mb={2}>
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
                        onOpen={() =>
                          window.open(pending.src, "_blank", "noopener")
                        }
                        onRemove={
                          isSaving
                            ? undefined
                            : () => removePendingFile(pending.key)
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
                          borderColor: "primary.main",
                          borderRadius: 2,
                          cursor: "pointer",
                          display: "flex",
                          flexDirection: "column",
                          alignItems: "center",
                          justifyContent: "center",
                          textAlign: "center",
                          p: 1,
                        }}
                      >
                        <input {...getInputProps()} />
                        <IconPlus size={22} />
                        <Typography variant="caption" color="textSecondary">
                          {attachmentCount === 0
                            ? "Click or drag images/PDFs"
                            : "Add more"}
                        </Typography>
                      </Box>
                    )}
                  </Box>
                </Grid>
              </Grid>
              <Box
                mt={2}
                p={2}
                bgcolor="#f8f9fa"
                borderRadius={2}
                border="1px solid #eef0f4"
              >
                <Box
                  display="flex"
                  alignItems="center"
                  justifyContent="space-between"
                  mb={1}
                >
                  <Typography variant="subtitle2">
                    Items ({items.length})
                  </Typography>
                  <Button
                    size="small"
                    startIcon={<IconPlus size={16} />}
                    onClick={() =>
                      setItems((prev) => [...prev, emptyCollectItem()])
                    }
                    sx={{ textTransform: "none" }}
                  >
                    Add item
                  </Button>
                </Box>
                {scannedData?.supplier && (
                  <Typography variant="body2">
                    <strong>Supplier:</strong> {scannedData.supplier}
                  </Typography>
                )}
                {scannedData?.amount && (
                  <Typography variant="body2">
                    <strong>Amount:</strong> {scannedData.amount}
                  </Typography>
                )}
                {scannedData?.vat != null && (
                  <Typography variant="body2">
                    <strong>VAT:</strong> {Number(scannedData.vat).toFixed(2)}
                  </Typography>
                )}
                {Array.isArray(scannedData?.attachments) &&
                  scannedData.attachments.length > 1 && (
                    <Box mt={0.5}>
                      {scannedData.attachments.map((a: any) => (
                        <Typography
                          key={a.index}
                          variant="caption"
                          color="textSecondary"
                          display="block"
                        >
                          {a.original_name || `File ${a.index + 1}`}:{" "}
                          {[
                            a.invoice_number && `#${a.invoice_number}`,
                            a.inc_tax != null &&
                              `incl. ${Number(a.inc_tax).toFixed(2)}`,
                            a.vat != null && `VAT ${Number(a.vat).toFixed(2)}`,
                            `${a.items?.length || 0} item(s)`,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </Typography>
                      ))}
                    </Box>
                  )}
                {scannedData?.date && (
                  <Typography variant="body2">
                    <strong>Date:</strong> {scannedData.date}
                  </Typography>
                )}
                <TableContainer
                  component={Paper}
                  variant="outlined"
                  sx={{ mt: 1 }}
                >
                  <Table size="small">
                    <TableHead sx={{ bgcolor: "background.default" }}>
                      <TableRow>
                        <TableCell sx={{ fontWeight: 600, width: 80 }}>
                          Qty
                        </TableCell>
                        <TableCell sx={{ fontWeight: 600 }}>
                          Description
                        </TableCell>
                        <TableCell sx={{ fontWeight: 600, width: 110 }}>
                          Unit Price
                        </TableCell>
                        <TableCell sx={{ fontWeight: 600, width: 90 }}>
                          Total
                        </TableCell>
                        <TableCell sx={{ width: 40 }} />
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {items.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={5}>
                            <Typography variant="body2" color="textSecondary">
                              No items yet. Scan a receipt or add an item.
                            </Typography>
                          </TableCell>
                        </TableRow>
                      ) : (
                        items.map((it: any, idx: number) => (
                          <TableRow key={it.id ?? `new-${idx}`}>
                            <TableCell>
                              <CustomTextField
                                size="small"
                                value={it.qty ?? ""}
                                onChange={(e: any) => {
                                  const value = e.target.value;
                                  if (
                                    value !== "" &&
                                    !/^\d*\.?\d{0,2}$/.test(value)
                                  ) {
                                    return;
                                  }
                                  if (isCompleteZeroAmount(value)) {
                                    return;
                                  }
                                  updateItem(idx, "qty", value);
                                }}
                              />
                            </TableCell>
                            <TableCell>
                              <CustomTextField
                                size="small"
                                fullWidth
                                value={it.description || it.item_name || ""}
                                onChange={(e: any) =>
                                  updateItem(idx, "description", e.target.value)
                                }
                              />
                            </TableCell>
                            <TableCell>
                              <CustomTextField
                                size="small"
                                value={it.unit_price ?? it.price ?? ""}
                                onChange={(e: any) => {
                                  const value = e.target.value;
                                  if (
                                    value !== "" &&
                                    !/^\d*\.?\d{0,2}$/.test(value)
                                  ) {
                                    return;
                                  }
                                  if (isCompleteZeroAmount(value)) {
                                    return;
                                  }
                                  updateItem(idx, "unit_price", value);
                                }}
                              />
                            </TableCell>
                            <TableCell>
                              <Typography variant="body2">
                                {it.total || it.line_total || ""}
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
                        ))
                      )}
                    </TableBody>
                  </Table>
                </TableContainer>
              </Box>
            </Box>

            {/* Sticky Footer */}
            <Box
              sx={{
                display: "flex",
                justifyContent: "start",
                gap: 2,
                // borderTop: "1px solid",
                // borderColor: "divider",
                position: "sticky",
                bottom: 0,
                bgcolor: "background.paper",
                zIndex: 10,
              }}
            >
              <Button
                color="primary"
                variant="contained"
                size="large"
                type="submit"
                disabled={isSaving || fetching || scanning}
                sx={{ borderRadius: 3, minWidth: 120 }}
              >
                {scanning && !isSaving
                  ? "Scanning..."
                  : isSaving
                  ? isEdit
                    ? "Updating..."
                    : "Saving..."
                  : fetching && isEdit
                    ? "Loading..."
                    : isEdit
                      ? "Update"
                      : "Save"}
              </Button>
              <Button
                color="inherit"
                onClick={onClose}
                variant="contained"
                size="large"
                disabled={isSaving}
                sx={{
                  backgroundColor: "transparent",
                  borderRadius: 3,
                  color: "GrayText",
                }}
              >
                Close
              </Button>
            </Box>
          </form>
        </Box>
      </Box>
    </Drawer>
  );
};

export default CollectAddEdit;
