"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Avatar,
  Box,
  Button,
  Collapse,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Drawer,
  IconButton,
  InputAdornment,
  MenuItem,
  Paper,
  Slide,
  Stack,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import {
  Circle,
  GoogleMap,
  Marker,
  OverlayView,
  Polygon,
  Polyline,
  useJsApiLoader,
} from "@react-google-maps/api";
import {
  IconChevronDown,
  IconChevronLeft,
  IconChevronRight,
  IconChevronUp,
  IconEdit,
  IconEye,
  IconMapPin,
  IconSearch,
  IconTrash,
  IconUsers,
  IconX,
  IconEyeOff,
  IconFilter,
  IconBulb,
} from "@tabler/icons-react";
import { AxiosResponse } from "axios";
import { User } from "next-auth";
import { useSession } from "next-auth/react";
import toast from "react-hot-toast";
import api from "@/utils/axios";
import { tableFilterOptions } from "@/utils/uniqueFilterOptions";
import {
  GOOGLE_MAPS_SHARED_LOADER_OPTIONS,
  MAP_ZOOM_BUTTONS,
} from "@/utils/googleMaps";

import AddZone from "./AddZone";
import EditZone from "./EditZone";
import CustomSelect from "@/app/components/forms/theme-elements/CustomSelect";

interface DateTimePickerProps {
  value: Date;
  onChange: (date: Date) => void;
}

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function DateTimePicker({ value, onChange }: DateTimePickerProps) {
  const [open, setOpen] = useState(false);
  const [viewYear, setViewYear] = useState(value.getFullYear());
  const [viewMonth, setViewMonth] = useState(value.getMonth());
  const [pickedDate, setPickedDate] = useState<Date>(value);
  const [hours, setHours] = useState(value.getHours());
  const [minutes, setMinutes] = useState(value.getMinutes());
  const anchorRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const displayValue = useMemo(() => {
    const dd = String(value.getDate()).padStart(2, "0");
    const MM = String(value.getMonth() + 1).padStart(2, "0");
    const yyyy = value.getFullYear();
    const hh = String(value.getHours()).padStart(2, "0");
    const mm = String(value.getMinutes()).padStart(2, "0");

    return `${dd}/${MM}/${yyyy} ${hh}:${mm}`;
  }, [value]);

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (
        popoverRef.current &&
        !popoverRef.current.contains(e.target as Node) &&
        anchorRef.current &&
        !anchorRef.current.contains(e.target as Node)
      )
        setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  useEffect(() => {
    setViewYear(value.getFullYear());
    setViewMonth(value.getMonth());
    setPickedDate(value);
    setHours(value.getHours());
    setMinutes(value.getMinutes());
  }, [value]);

  const calendarDays = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1).getDay();
    const startOffset = firstDay === 0 ? 6 : firstDay - 1;
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const daysInPrevMonth = new Date(viewYear, viewMonth, 0).getDate();
    const cells: { day: number; month: "prev" | "current" | "next" }[] = [];
    for (let i = startOffset - 1; i >= 0; i--) {
      cells.push({ day: daysInPrevMonth - i, month: "prev" });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({ day: d, month: "current" });
    }
    const remaining = 42 - cells.length;
    for (let d = 1; d <= remaining; d++) {
      cells.push({ day: d, month: "next" });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else setViewMonth((m) => m - 1);
  };

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else setViewMonth((m) => m + 1);
  };

  const selectDay = (cell: { day: number; month: string }) => {
    let m = viewMonth,
      y = viewYear;
    if (cell.month === "prev") {
      m -= 1;
      if (m < 0) {
        m = 11;
        y -= 1;
      }
    }
    if (cell.month === "next") {
      m += 1;
      if (m > 11) {
        m = 0;
        y += 1;
      }
    }
    setPickedDate(new Date(y, m, cell.day, hours, minutes, 0, 0));
    if (cell.month !== "current") {
      setViewMonth(m);
      setViewYear(y);
    }
  };

  const handleApply = () => {
    const final = new Date(
      pickedDate.getFullYear(),
      pickedDate.getMonth(),
      pickedDate.getDate(),
      hours,
      minutes,
      0,
      0,
    );
    onChange(final);
    setOpen(false);
  };

  const isToday = (cell: { day: number; month: string }) => {
    const now = new Date();
    return (
      cell.month === "current" &&
      cell.day === now.getDate() &&
      viewMonth === now.getMonth() &&
      viewYear === now.getFullYear()
    );
  };

  const isSelected = (cell: { day: number; month: string }) =>
    cell.month === "current" &&
    cell.day === pickedDate.getDate() &&
    viewMonth === pickedDate.getMonth() &&
    viewYear === pickedDate.getFullYear();

  return (
    <Box sx={{ position: "relative", display: "inline-block" }} ref={anchorRef}>
      <TextField
        size="small"
        value={displayValue}
        onClick={() => setOpen((o) => !o)}
        inputProps={{
          readOnly: true,
          style: {
            cursor: "pointer",
            caretColor: "transparent",
            width: 150,
            fontSize: 14,
          },
        }}
        sx={{
          "& .MuiOutlinedInput-root": {
            cursor: "pointer",
            "&:hover fieldset": { borderColor: "#007bff" },
            "&.Mui-focused fieldset": { borderColor: "#007bff" },
          },
        }}
      />

      {open && (
        <Box
          ref={popoverRef}
          sx={{
            position: "absolute",
            top: "calc(100% + 6px)",
            left: 0,
            zIndex: 9999,
            backgroundColor: "#fff",
            borderRadius: 2,
            boxShadow: "0 8px 32px rgba(0,0,0,0.18)",
            width: 280,
            userSelect: "none",
          }}
        >
          <Box sx={{ p: 1.5 }}>
            <Box
              display="flex"
              alignItems="center"
              justifyContent="space-between"
              mb={1}
            >
              <IconButton size="small" onClick={prevMonth} sx={{ p: 0.5 }}>
                <IconChevronLeft size={18} />
              </IconButton>
              <Typography fontWeight={700} fontSize={14} color="#222">
                {MONTHS[viewMonth]}&nbsp;&nbsp;{viewYear}
              </Typography>
              <IconButton size="small" onClick={nextMonth} sx={{ p: 0.5 }}>
                <IconChevronRight size={18} />
              </IconButton>
            </Box>

            <Box display="grid" gridTemplateColumns="repeat(7, 1fr)" mb={0.5}>
              {DAYS.map((d) => (
                <Typography
                  key={d}
                  align="center"
                  sx={{
                    fontSize: 11,
                    fontWeight: 700,
                    color: "#999",
                    py: 0.25,
                  }}
                >
                  {d}
                </Typography>
              ))}
            </Box>

            <Box display="grid" gridTemplateColumns="repeat(7, 1fr)">
              {calendarDays.map((cell, i) => {
                const selected = isSelected(cell);
                const today = isToday(cell);
                const faded = cell.month !== "current";
                return (
                  <Box
                    key={i}
                    onClick={() => selectDay(cell)}
                    sx={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      height: 32,
                      width: 32,
                      mx: "auto",
                      borderRadius: "50%",
                      cursor: "pointer",
                      fontSize: 13,
                      fontWeight: selected ? 700 : today ? 600 : 400,
                      color: selected
                        ? "#fff"
                        : faded
                          ? "#ccc"
                          : today
                            ? "#1976d2"
                            : "#333",
                      backgroundColor: selected ? "#1976d2" : "transparent",
                      border: today && !selected ? "1px solid #1976d2" : "none",
                      "&:hover": {
                        backgroundColor: selected ? "#1565c0" : "#f0f4ff",
                      },
                      transition: "background 0.12s",
                    }}
                  >
                    {cell.day}
                  </Box>
                );
              })}
            </Box>
          </Box>

          <Divider />

          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <TextField
              type="number"
              value={String(hours).padStart(2, "0")}
              onChange={(e) => {
                let val = Number(e.target.value);
                if (isNaN(val)) val = 0;
                val = Math.max(0, Math.min(23, val));
                setHours(val);
              }}
              onKeyDown={(e) => {
                if (e.key === "ArrowUp") {
                  e.preventDefault();
                  setHours((prev) => (prev + 1) % 24);
                }
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  setHours((prev) => (prev - 1 + 24) % 24);
                }
              }}
              InputProps={{
                sx: {
                  "& fieldset": { border: "none" },
                  borderRadius: 8,
                  height: 48,
                  width: 110,
                },
              }}
              inputProps={{
                style: { textAlign: "center", fontSize: 18, fontWeight: 600 },
              }}
              sx={{ width: 110 }}
            />
            <Typography
              sx={{ fontSize: 26, fontWeight: 700, color: "#666", mx: 0.5 }}
            >
              :
            </Typography>
            <TextField
              type="number"
              value={String(minutes).padStart(2, "0")}
              onChange={(e) => {
                let val = Number(e.target.value);
                if (isNaN(val)) val = 0;
                val = Math.max(0, Math.min(59, val));
                setMinutes(val);
              }}
              onKeyDown={(e) => {
                if (e.key === "ArrowUp") {
                  e.preventDefault();
                  setMinutes((prev) => (prev + 5) % 60);
                }
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  setMinutes((prev) => (prev - 5 + 60) % 60);
                }
              }}
              InputProps={{
                sx: {
                  "& fieldset": { border: "none" },
                  borderRadius: 8,
                  height: 48,
                  width: 110,
                },
              }}
              inputProps={{ style: { textAlign: "center", fontSize: 18 } }}
              sx={{ width: 110 }}
            />
          </Box>

          <Divider />

          <Box sx={{ px: 1.5, py: 1.5, display: "flex", gap: 1 }}>
            <Button
              variant="outlined"
              onClick={() => {
                onChange(new Date());
                setOpen(false);
              }}
              sx={{
                textTransform: "none",
                fontWeight: 700,
                fontSize: 14,
                borderRadius: 1.5,
                minWidth: 72,
              }}
            >
              Now
            </Button>
            <Button
              fullWidth
              variant="contained"
              onClick={handleApply}
              sx={{
                backgroundColor: "#1976d2",
                textTransform: "none",
                fontWeight: 700,
                fontSize: 14,
                borderRadius: 1.5,
                "&:hover": { backgroundColor: "#1565c0" },
              }}
            >
              Search
            </Button>
          </Box>
        </Box>
      )}
    </Box>
  );
}

type Props = {
  open: boolean;
  onClose?: () => void;
  onUpdate?: () => void;
  projectId: number | null;
  companyId: number | null;
  hideClose?: boolean;
  projectScopeOnly?: boolean;
  hideAddZone?: boolean;
  showAllWorkingUsers?: boolean;
};

const LONDON_CENTER = { lat: 51.5074, lng: -0.1278 };
const DEFAULT_ZOOM = 18;

const toApiFormat = (date: Date): string => {
  const dd = String(date.getDate()).padStart(2, "0");
  const MM = String(date.getMonth() + 1).padStart(2, "0");
  const yyyy = date.getFullYear();
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  return `${dd}/${MM}/${yyyy} ${hh}:${mm}`;
};

const formatDateTime = (dtStr: string | null | undefined): string => {
  if (!dtStr) return "";
  try {
    const [datePart, timePart] = dtStr.split(" ");
    const [dd, MM, yyyy] = datePart.split("/");
    const [hh, mm] = timePart.split(":");
    const monthNames = [
      "January",
      "February",
      "March",
      "April",
      "May",
      "June",
      "July",
      "August",
      "September",
      "October",
      "November",
      "December",
    ];
    return `${Number(dd)} ${monthNames[Number(MM) - 1] ?? ""} ${yyyy} ${hh}:${mm}`;
  } catch {
    return dtStr;
  }
};

const groupByTeam = (users: any[]): Record<string, any[]> => {
  const groups: Record<string, any[]> = {};
  for (const u of users) {
    const key = u.team_name?.trim() || "No Team";
    if (!groups[key]) groups[key] = [];
    groups[key].push(u);
  }
  return Object.fromEntries(
    Object.entries(groups).sort(([a], [b]) => a.localeCompare(b)),
  );
};

const flyToZone = (map: google.maps.Map, zone: any) => {
  if (zone.type === "circle") {
    const center = { lat: Number(zone.latitude), lng: Number(zone.longitude) };
    if (isNaN(center.lat) || isNaN(center.lng)) return;
    const circleBounds = new google.maps.Circle({
      center,
      radius: Number(zone.radius) || 0,
    }).getBounds();
    if (circleBounds && Number(zone.radius) > 0) {
      map.fitBounds(circleBounds, 40);
    } else {
      map.panTo(center);
      map.setZoom(DEFAULT_ZOOM);
    }
  } else if (Array.isArray(zone.coordinates) && zone.coordinates.length > 0) {
    const bounds = new google.maps.LatLngBounds();
    zone.coordinates.forEach((pt: any) =>
      bounds.extend({ lat: Number(pt.lat), lng: Number(pt.lng) }),
    );
    map.fitBounds(bounds);
  }
};

const buildBoundsFromZones = (
  zones: any[],
): google.maps.LatLngBounds | null => {
  if (!zones.length) return null;
  const bounds = new google.maps.LatLngBounds();
  zones.forEach((zone) => {
    if (zone.type === "circle") {
      bounds.extend({
        lat: Number(zone.latitude),
        lng: Number(zone.longitude),
      });
    } else if (
      (zone.type === "polygon" || zone.type === "polyline") &&
      Array.isArray(zone.coordinates) &&
      zone.coordinates.length > 0
    ) {
      zone.coordinates.forEach((pt: any) =>
        bounds.extend({ lat: Number(pt.lat), lng: Number(pt.lng) }),
      );
    }
  });
  return bounds;
};

const spreadOverlappingUsers = (users: any[]): any[] => {
  const groups: Record<string, any[]> = {};
  for (const u of users) {
    const key = `${Number(u.latitude).toFixed(6)},${Number(u.longitude).toFixed(6)}`;
    if (!groups[key]) groups[key] = [];
    groups[key].push(u);
  }
  const result: any[] = [];
  const OFFSET = 0.00008;
  for (const group of Object.values(groups)) {
    if (group.length === 1) {
      result.push(group[0]);
    } else {
      group.forEach((u, i) => {
        const angle = (2 * Math.PI * i) / group.length;
        result.push({
          ...u,
          latitude: (Number(u.latitude) + OFFSET * Math.sin(angle)).toString(),
          longitude: (
            Number(u.longitude) +
            OFFSET * Math.cos(angle)
          ).toString(),
          _originalLatitude: u.latitude,
          _originalLongitude: u.longitude,
        });
      });
    }
  }
  return result;
};

const CLUSTER_RADIUS_PX = 44;

// Groups user markers that would overlap on screen at the current zoom level.
const clusterUsers = (users: any[], zoom: number): any[][] => {
  const clusters: { lat: number; lng: number; members: any[] }[] = [];
  for (const u of users) {
    const lat = Number(u.latitude);
    const lng = Number(u.longitude);
    const metersPerPixel =
      (156543.03392 * Math.cos((lat * Math.PI) / 180)) / Math.pow(2, zoom);
    const threshold = CLUSTER_RADIUS_PX * metersPerPixel;
    const match = clusters.find((c) => {
      const dLat = (c.lat - lat) * 111320;
      const dLng = (c.lng - lng) * 111320 * Math.cos((lat * Math.PI) / 180);
      return Math.sqrt(dLat * dLat + dLng * dLng) < threshold;
    });
    if (match) match.members.push(u);
    else clusters.push({ lat, lng, members: [u] });
  }
  return clusters.map((c) => c.members);
};

const uniqueZonesWithProjectCount = (zones: any[]) => {
  const groups = new Map<string, any>();
  for (const zone of zones || []) {
    const incomingIds =
      Array.isArray(zone.project_ids) && zone.project_ids.length
        ? zone.project_ids
        : zone.project_id != null
          ? [zone.project_id]
          : [];
    const incomingNames =
      Array.isArray(zone.project_names) && zone.project_names.length
        ? zone.project_names
        : zone.project_name
          ? [zone.project_name]
          : [];
    const key = [
      String(zone.name || "")
        .trim()
        .toLowerCase(),
      Number(zone.latitude).toFixed(6),
      Number(zone.longitude).toFixed(6),
      String(zone.type || ""),
    ].join("|");
    const existing = groups.get(key);
    if (!existing) {
      const projectIds = [
        ...new Set(
          incomingIds
            .map(Number)
            .filter((id: any) => Number.isFinite(id) && id > 0),
        ),
      ];
      const projectNames = [...new Set(incomingNames.filter(Boolean))];
      groups.set(key, {
        ...zone,
        project_ids: projectIds,
        project_names: projectNames,
        project_count: Math.max(
          Number(zone.project_count) || 0,
          projectIds.length,
        ),
      });
      continue;
    }
    const projectIds = [
      ...new Set(
        [...(existing.project_ids || []), ...incomingIds]
          .map(Number)
          .filter((id) => Number.isFinite(id) && id > 0),
      ),
    ];
    const projectNames = [
      ...new Set(
        [...(existing.project_names || []), ...incomingNames].filter(Boolean),
      ),
    ];
    existing.project_ids = projectIds;
    existing.project_names = projectNames;
    existing.project_count = Math.max(
      existing.project_count || 0,
      projectIds.length,
    );
    existing.project_id = projectIds[0] ?? existing.project_id ?? null;
    existing.project_name =
      projectIds.length === 1
        ? projectNames[0] || existing.project_name
        : projectNames.join(", ");
    if (Number(zone.id) < Number(existing.id)) {
      existing.id = zone.id;
    }
  }
  return [...groups.values()];
};

const zoneProjectLabel = (zone: any) => {
  const count = Number(zone.project_count || zone.project_ids?.length || 0);
  if (count > 1) return `${count} projects`;
  return zone.project_name || "Unassigned";
};

export default function MapGantt({
  open,
  onClose,
  onUpdate,
  projectId,
  companyId,
  hideClose = false,
  projectScopeOnly = false,
  hideAddZone = false,
  showAllWorkingUsers = false,
}: Props) {
  const session = useSession();
  const user = session.data?.user as User & { company_id?: number | null };

  const mainMapRef = useRef<google.maps.Map | null>(null);

  // Size the list + map row to the space left in the viewport so the page
  // itself doesn't scroll while working with the map.
  const contentRowRef = useRef<HTMLDivElement | null>(null);
  const [contentHeight, setContentHeight] = useState<number | null>(null);
  useEffect(() => {
    const measure = () => {
      const el = contentRowRef.current;
      if (!el) return;
      // Fit inside the nearest scrolling container (e.g. the project tab
      // panel), or the window when there is none. 24px leaves room for the
      // root's bottom padding.
      let bottom = window.innerHeight;
      for (let p = el.parentElement; p; p = p.parentElement) {
        if (/(auto|scroll)/.test(getComputedStyle(p).overflowY)) {
          bottom = Math.min(bottom, p.getBoundingClientRect().bottom);
          break;
        }
      }
      const top = el.getBoundingClientRect().top;
      setContentHeight(Math.max(450, Math.floor(bottom - top - 24)));
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);

  const [filterDateTime, setFilterDateTime] = useState<Date>(() => new Date());
  const apiDateTime = useMemo(
    () => toApiFormat(filterDateTime),
    [filterDateTime],
  );

  const [filterDialogOpen, setFilterDialogOpen] = useState<any | null>(null);
  const [resources, setResources] = useState<{
    teams: any[];
    trades: any[];
    projects: any[];
  }>({
    teams: [],
    trades: [],
    projects: [],
  });

  const [filters, setFilters] = useState({
    teams: [] as number[],
    trades: [] as number[],
    projects: [] as number[],
  });
  const [tempFilters, setTempFilters] = useState({
    teams: [] as number[],
    trades: [] as number[],
    projects: [] as number[],
  });
  const emptyMapFilters = {
    teams: [] as number[],
    trades: [] as number[],
    projects: [] as number[],
  };
  const activeFilterCount =
    filters.teams.length +
    filters.trades.length +
    (projectScopeOnly ? 0 : filters.projects.length);

  const handleClearAppliedFilters = () => {
    setTempFilters(emptyMapFilters);
    setFilters(emptyMapFilters);
    setFilterDialogOpen(false);
    fetchUserLocationsWithFilters(emptyMapFilters);
    fetchProjectDetail(activeProjectId, emptyMapFilters);
  };

  const [geofences, setGeofences] = useState<any[]>([]);
  const [selected, setSelected] = useState<any | null>(null);
  const [addresses, setAddresses] = useState<any[]>([]);
  // Add/Edit Zone need every active company project. resources.projects only
  // holds projects with users on the map today (get-resources filter), so it
  // can't be used for the zone forms.
  const [zoneProjects, setZoneProjects] = useState<any[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [activeTab, setActiveTab] = useState(0);
  // Zone picked in the list or on the map: its row is highlighted and its pin enlarged.
  const [activeZoneId, setActiveZoneId] = useState<number | null>(null);
  // Hint that a row's actions open on hover. Closing it hides it only until the user
  // switches the Project / Case tab or opens the map page again.
  const [showRowActionsHint, setShowRowActionsHint] = useState(true);
  useEffect(() => {
    setShowRowActionsHint(true);
  }, [activeTab]);
  const dismissRowActionsHint = () => setShowRowActionsHint(false);

  const [activeProjectId, setActiveProjectId] = useState<number | null>(null);
  const [hiddenZoneIds, setHiddenZoneIds] = useState<Set<number>>(new Set());

  const [addZoneOpen, setAddZoneOpen] = useState(false);

  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<number | null>(null);

  const [usersDrawerOpen, setUsersDrawerOpen] = useState(false);
  const [usersSearch, setUsersSearch] = useState("");
  const [userLocations, setUserLocations] = useState<any[]>([]);
  const [userLocationsLoading, setUserLocationsLoading] = useState(false);
  const [totalUsers, setTotalUsers] = useState(0);
  const [usersOnMapVisible] = useState(true);
  const [focusedUserId, setFocusedUserId] = useState<number | string | null>(
    null,
  );
  const [expandedTeams, setExpandedTeams] = useState<Record<string, boolean>>(
    {},
  );

  // ── Zones list pagination ──
  const [zonePage, setZonePage] = useState(0);
  const [zonePageSize, setZonePageSize] = useState(50);

  const { isLoaded } = useJsApiLoader({
    ...GOOGLE_MAPS_SHARED_LOADER_OPTIONS,
    googleMapsApiKey: process.env.NEXT_PUBLIC_GOOGLE_MAPS_KEY!,
  });

  const fetchResources = async () => {
    try {
      const day = `${String(filterDateTime.getDate()).padStart(2, "0")}/${String(filterDateTime.getMonth() + 1).padStart(2, "0")}/${filterDateTime.getFullYear()}`;
      const { data } = await api.get("work-zone/get-resources", {
        params: {
          company_id: user.company_id,
          // start_date: day,
          // end_date: day,
        },
      });

      const mapped = Object.fromEntries(
        (data.info || []).map((i: any) => [i.key, i.data]),
      );

      setResources({
        teams: mapped.teams ?? [],
        trades: mapped.trades ?? [],
        projects: mapped.projects ?? [],
      });
    } catch (err) {
      console.error("Resources fetch error:", err);
    }
  };

  const fetchProjectDetail = async (
    pid: number | null,
    activeFilters?: typeof filters,
  ) => {
    const currentFilters = activeFilters || filters;
    try {
      const params: any = { company_id: user.company_id };
      let pIds = "";
      if (projectScopeOnly && pid) {
        pIds = pid.toString();
      } else if (
        currentFilters.projects &&
        currentFilters.projects.length > 0
      ) {
        pIds = currentFilters.projects.join(",");
      } else if (pid) {
        pIds = pid.toString();
      }

      if (pIds) {
        params.project_id = pIds;
      }

      if (activeTab === 0) {
        params.is_project = true;
        const res = await api.get("work-zone/get", { params });
        setGeofences(uniqueZonesWithProjectCount(res.data.info ?? []));
      } else {
        // has_cases makes the API restrict parents to those with cases in project_id
        const res: AxiosResponse<any> = await api.get("address/get-parent", {
          params: {
            ...params,
            ...(pIds && { has_cases: "true" }),
            page: 1,
            limit: 10000,
          },
        });
        const responseData =
          res.data.info?.data || res.data.info || res.data.data || [];
        // const filteredData = responseData.filter(
        //   (p: any) => p.type == "location",
        // );
        const mapped = responseData
          .filter((p: any) => Number(p.status) !== 4)
          .map((p: any) => {
            let radius = 150;
            if (p.boundary) {
              try {
                const b =
                  typeof p.boundary === "string"
                    ? JSON.parse(p.boundary)
                    : p.boundary;
                if (b.radius) radius = Number(b.radius);
              } catch (e) {}
            }
            return {
              ...p,
              id: p.id,
              name: p.short_name || p.name,
              address_name: p.name,
              address: p.pin_code,
              latitude: p.lat ?? p.latitude,
              longitude: p.lng ?? p.longitude,
              radius: radius,
              type: "circle",
            };
          })
          .filter((p: any) => {
            const lat = Number(p.latitude);
            const lng = Number(p.longitude);
            return (
              p.latitude != null &&
              p.latitude !== "" &&
              p.longitude != null &&
              p.longitude !== "" &&
              !isNaN(lat) &&
              !isNaN(lng)
            );
          });
        setGeofences(mapped);
      }
    } catch (err) {
      console.error("Geofence fetch error:", err);
    }
  };

  const loadZoneProjects = async () => {
    if (!user?.company_id) return;
    try {
      const res = await api.get(`project/get?company_id=${user.company_id}`);
      if (res.data?.IsSuccess) {
        setZoneProjects(
          (res.data.info || [])
            .filter((p: any) => p.status !== false)
            .map((p: any) => ({ id: p.id, name: p.name })),
        );
      }
    } catch (err) {
      console.error("Zone projects fetch error:", err);
    }
  };

  const loadAddressList = async () => {
    try {
      const res = await api.get("address/get", {
        params: { project_id: activeProjectId },
      });
      setAddresses(res.data.info || []);
    } catch (err) {
      console.error("Address list fetch error:", err);
    }
  };

  const fetchUserLocationsWithFilters = async (
    activeFilters: typeof filters,
  ) => {
    setUserLocationsLoading(true);
    try {
      const params: Record<string, any> = {
        company_id: user.company_id,
        datetime: apiDateTime,
      };

      if (showAllWorkingUsers) params.show_all_working_users = true;

      if (activeFilters.teams.length > 0)
        params.teams = activeFilters.teams.join(",");
      if (activeFilters.trades.length > 0)
        params.trades = activeFilters.trades.join(",");
      if (projectScopeOnly && activeProjectId) {
        params.projects = String(activeProjectId);
      } else if (activeFilters.projects.length > 0) {
        params.projects = activeFilters.projects.join(",");
      }

      const res = await api.get("user-location/get-user-locations", { params });

      if (res.data?.IsSuccess) {
        const data: any[] = res.data.info ?? [];
        setUserLocations(data);
        setTotalUsers(Number(res.data.total_users ?? 0));

        if (projectId) {
          setResources((prev) => ({
            teams: tableFilterOptions(
              undefined,
              data,
              "team_id",
              "team_name",
              prev.teams,
            ),
            trades: tableFilterOptions(
              undefined,
              data,
              "trade_id",
              "trade_name",
              prev.trades,
            ),
            projects: prev.projects,
          }));
        }

        const teams = groupByTeam(data);
        const initial: Record<string, boolean> = {};
        Object.keys(teams).forEach((t) => {
          initial[t] = true;
        });
        setExpandedTeams(initial);
      }
    } catch (err) {
      console.error("Failed to fetch user locations", err);
    }
    setUserLocationsLoading(false);
  };

  const handleDeleteZone = async () => {
    if (!deleteId) return;
    try {
      let res;
      if (activeTab === 0) {
        const query = projectId
          ? `?id=${deleteId}&projectId=${projectId}`
          : `?id=${deleteId}`;

        res = await api.delete(`work-zone/delete${query}`);
      } else {
        res = await api.post("address/parent-delete", {
          address_ids: deleteId.toString(),
        });
      }
      if (res.data.IsSuccess) {
        toast.success(res.data.message);
        onUpdate?.();
        setAddZoneOpen(false);
        setSelected(null);
        setGeofences((prev) => prev.filter((z) => z.id !== deleteId));
        setDeleteConfirmOpen(false);
        setDeleteId(null);
        fetchProjectDetail(activeProjectId);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleTabChange = (_: any, v: number) => {
    setActiveTab(v);
    setSelected(null);
    setActiveZoneId(null);
  };

  const handleCloseUsers = () => {
    setUsersDrawerOpen(false);
    setUsersSearch("");
  };

  const toggleTeam = (teamName: string) => {
    setExpandedTeams((prev) => ({ ...prev, [teamName]: !prev[teamName] }));
  };

  useEffect(() => {
    if (addZoneOpen || selected?.mode === "edit") loadAddressList();
  }, [addZoneOpen, selected]);

  useEffect(() => {
    if (addZoneOpen || selected?.mode === "edit") loadZoneProjects();
  }, [addZoneOpen, selected?.mode, user?.company_id]);

  // get-resources only sends company_id (its date params are disabled), so
  // changing the date doesn't need a refetch.
  useEffect(() => {
    if (open) {
      setActiveProjectId(projectId);
      fetchResources();
    }
  }, [open, projectId]);

  // Zones/addresses don't depend on the date, and user locations don't depend
  // on the tab, so each only refetches when its own inputs change.
  useEffect(() => {
    if (open && activeProjectId === projectId) {
      fetchProjectDetail(activeProjectId);
    }
  }, [open, activeProjectId, activeTab, projectId]);

  useEffect(() => {
    if (open && activeProjectId === projectId) {
      fetchUserLocationsWithFilters(filters);
    }
  }, [open, activeProjectId, apiDateTime, projectId]);

  const handleOpenUsers = () => {
    setUsersDrawerOpen(true);
    fetchUserLocationsWithFilters(filters);
  };

  const filterData = useMemo(() => {
    let data = geofences;
    const s = searchTerm.trim().toLowerCase();
    if (s)
      data = data.filter(
        (z) =>
          z.address?.toLowerCase().includes(s) ||
          z.address_name?.toLowerCase().includes(s) ||
          z.name?.toLowerCase().includes(s),
      );
    return data;
  }, [geofences, searchTerm]);

  // Reset to page 0 whenever the filtered list changes
  useEffect(() => {
    setZonePage(0);
  }, [filterData]);

  // Paginated slice of filterData for the table
  const paginatedZones = useMemo(() => {
    const start = zonePage * zonePageSize;
    return filterData.slice(start, start + zonePageSize);
  }, [filterData, zonePage, zonePageSize]);

  // A zone picked on the map: open its page in the list and bring its row into view.
  const [scrollToZoneId, setScrollToZoneId] = useState<number | null>(null);
  const selectZoneFromMap = (id: number) => {
    setActiveZoneId(id);
    const index = filterData.findIndex((z) => z.id === id);
    if (index >= 0) setZonePage(Math.floor(index / zonePageSize));
    setScrollToZoneId(id);
  };
  useEffect(() => {
    if (scrollToZoneId == null) return;
    const row = document.querySelector(
      `[data-zone-row="${scrollToZoneId}"]`,
    ) as HTMLElement | null;
    if (row) {
      row.scrollIntoView({ block: "center", behavior: "smooth" });
      setScrollToZoneId(null);
    }
  }, [scrollToZoneId, paginatedZones]);

  const totalZonePages = Math.max(
    1,
    Math.ceil(filterData.length / zonePageSize),
  );

  const visibleZones = useMemo(
    () => filterData.filter((z) => !hiddenZoneIds.has(z.id)),
    [filterData, hiddenZoneIds],
  );

  const allZonesHidden =
    filterData.length > 0 && filterData.every((z) => hiddenZoneIds.has(z.id));

  const toggleAllZones = () => {
    setHiddenZoneIds((prev) => {
      const next = new Set(prev);
      filterData.forEach((z) => {
        if (allZonesHidden) next.delete(z.id);
        else next.add(z.id);
      });
      return next;
    });
  };

  const zoomToZone = (zone: any) => {
    if (!mainMapRef.current) return;
    if (hiddenZoneIds.has(zone.id)) {
      setHiddenZoneIds((prev) => {
        const next = new Set(prev);
        next.delete(zone.id);
        return next;
      });
    }
    flyToZone(mainMapRef.current, zone);
    setSelected(null);
    setActiveZoneId(zone.id);
  };

  const filteredUserLocations = useMemo(() => {
    let data = userLocations;
    const s = usersSearch.trim().toLowerCase();
    if (s) {
      data = data.filter(
        (u) =>
          u.user_name?.toLowerCase().includes(s) ||
          u.first_name?.toLowerCase().includes(s) ||
          u.last_name?.toLowerCase().includes(s) ||
          u.team_name?.toLowerCase().includes(s) ||
          u.trade_name?.toLowerCase().includes(s) ||
          u.project_name?.toLowerCase().includes(s),
      );
    }
    return data;
  }, [userLocations, usersSearch]);

  const groupedUsers = useMemo(
    () => groupByTeam(filteredUserLocations),
    [filteredUserLocations],
  );

  const usersWithLocation = useMemo(
    () =>
      spreadOverlappingUsers(
        userLocations.filter((u) => u.latitude && u.longitude),
      ),
    [userLocations],
  );

  const workingUserCount = useMemo(
    () => userLocations.filter((u) => u.is_working ?? false).length,
    [userLocations],
  );

  const focusStaffOnMap = (member: any) => {
    if (!mainMapRef.current || !member.latitude || !member.longitude) return;
    const mapped =
      usersWithLocation.find((u) => String(u.id) === String(member.id)) ??
      member;
    setFocusedUserId(member.id);
    handleCloseUsers();
    setTimeout(() => {
      if (!mainMapRef.current) return;
      mainMapRef.current.panTo({
        lat: Number(mapped.latitude),
        lng: Number(mapped.longitude),
      });
      mainMapRef.current.setZoom(17);
    }, 320);
  };

  return (
    <Box p={{ xs: 1, sm: 2 }}>
      <Box
        display="flex"
        justifyContent="space-between"
        alignItems={{ xs: "flex-start", sm: "center" }}
        flexDirection={{ xs: "column", sm: "row" }}
        gap={{ xs: 1, sm: 0 }}
      >
        <Box
          display="flex"
          width={{ xs: "100%", sm: "80%" }}
          gap={1}
          alignItems="center"
          flexWrap="wrap"
        >
          <Tabs
            value={activeTab}
            onChange={handleTabChange}
            sx={{
              minHeight: 36,
              "& .MuiTabs-indicator": { backgroundColor: "#007bff", height: 2 },
              "& .MuiTab-root": {
                minHeight: 36,
                textTransform: "none",
                fontSize: 14,
                fontWeight: 400,
                color: "#555",
                padding: "0 8px",
              },
              "& .Mui-selected": { color: "#007bff", fontWeight: 600 },
            }}
          >
            <Tab label="Project" />
            <Tab label="Case" />
          </Tabs>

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
            sx={{ width: { xs: "100%", sm: "50%", md: "30%", lg: "25%" } }}
          />

          <DateTimePicker value={filterDateTime} onChange={setFilterDateTime} />

          <Button
            variant="contained"
            onClick={() => {
              setFilterDialogOpen(true);
              fetchResources();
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

        <Box
          display="flex"
          alignItems="center"
          gap={1}
          flexWrap="wrap"
          justifyContent={{ xs: "flex-start", sm: "flex-end" }}
          width={{ xs: "100%", sm: "auto" }}
          mt={{ xs: 0.5, sm: 0 }}
        >
          {!hideAddZone && !(projectId == null && activeTab === 1) && (
            <Button
              variant="contained"
              color="primary"
              size="small"
              onClick={() => setAddZoneOpen(true)}
              sx={{
                textTransform: "none",
                fontWeight: 600,
                height: 36,
                px: 2,
                whiteSpace: "nowrap",
              }}
            >
              Add Zone
            </Button>
          )}

          <Button
            variant="outlined"
            size="small"
            onClick={handleOpenUsers}
            startIcon={<IconUsers size={16} />}
            sx={{
              borderColor: "#1976d2",
              color: "#1976d2",
              textTransform: "none",
              fontWeight: 600,
              height: 36,
              px: 2,
              whiteSpace: "nowrap",
            }}
          >
            {projectScopeOnly
              ? `${workingUserCount} Users`
              : `${workingUserCount} / ${totalUsers} Users`}
          </Button>

          {!hideClose && onClose && (
            <IconButton onClick={onClose}>
              <IconX />
            </IconButton>
          )}
        </Box>
      </Box>

      {/* ── Filter Dialog ── */}
      <Dialog
        open={Boolean(filterDialogOpen)}
        onClose={() => setFilterDialogOpen(false)}
        fullWidth
        maxWidth="sm"
        PaperProps={{
          sx: {
            position: "fixed",
            top: 80,
            left: "50%",
            transform: "translateX(-50%)",
            m: 0,
            borderRadius: 2,
          },
        }}
      >
        <DialogTitle sx={{ pb: 1 }}>
          <Box
            display="flex"
            justifyContent="space-between"
            alignItems="center"
          >
            <Typography fontWeight={700} fontSize={16}>
              Filters
            </Typography>
            <IconButton size="small" onClick={() => setFilterDialogOpen(false)}>
              <IconX size={20} />
            </IconButton>
          </Box>
        </DialogTitle>

        <DialogContent>
          <Stack spacing={3} mt={1}>
            <TextField
              select
              label="Trade"
              value={tempFilters.trades}
              onChange={(e) =>
                setTempFilters({
                  ...tempFilters,
                  trades:
                    typeof e.target.value === "string"
                      ? e.target.value.split(",").map(Number).filter(Boolean)
                      : (e.target.value as number[]),
                })
              }
              SelectProps={{
                multiple: true,
                renderValue: (selected) =>
                  (selected as number[])
                    .map(
                      (id) =>
                        resources.trades.find((t: any) => t.id === id)?.name ??
                        id,
                    )
                    .join(", "),
              }}
              fullWidth
            >
              {resources.trades.map((t: any) => (
                <MenuItem key={t.id} value={t.id}>
                  {t.name}
                </MenuItem>
              ))}
            </TextField>

            <TextField
              select
              label="Team"
              value={tempFilters.teams}
              onChange={(e) =>
                setTempFilters({
                  ...tempFilters,
                  teams:
                    typeof e.target.value === "string"
                      ? e.target.value.split(",").map(Number).filter(Boolean)
                      : (e.target.value as number[]),
                })
              }
              SelectProps={{
                multiple: true,
                renderValue: (selected) =>
                  (selected as number[])
                    .map(
                      (id) =>
                        resources.teams.find((t: any) => t.id === id)?.name ??
                        id,
                    )
                    .join(", "),
              }}
              fullWidth
            >
              {resources.teams.map((t: any) => (
                <MenuItem key={t.id} value={t.id}>
                  {t.name}
                </MenuItem>
              ))}
            </TextField>

            {!projectScopeOnly && (
              <TextField
                select
                label="Project"
                value={tempFilters.projects}
                onChange={(e) =>
                  setTempFilters({
                    ...tempFilters,
                    projects:
                      typeof e.target.value === "string"
                        ? e.target.value.split(",").map(Number).filter(Boolean)
                        : (e.target.value as number[]),
                  })
                }
                SelectProps={{
                  multiple: true,
                  renderValue: (selected) =>
                    (selected as number[])
                      .map(
                        (id) =>
                          resources.projects.find((p: any) => p.id === id)
                            ?.name ?? id,
                      )
                      .join(", "),
                }}
                fullWidth
              >
                {resources.projects.map((p: any) => (
                  <MenuItem key={p.id} value={p.id}>
                    {p.name}
                  </MenuItem>
                ))}
              </TextField>
            )}
          </Stack>
        </DialogContent>

        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={handleClearAppliedFilters} color="inherit">
            Clear All
          </Button>

          <Button
            variant="contained"
            onClick={() => {
              setFilters(tempFilters);
              setFilterDialogOpen(false);
              fetchUserLocationsWithFilters(tempFilters);
              fetchProjectDetail(activeProjectId, tempFilters);
            }}
          >
            Apply Filters
          </Button>
        </DialogActions>
      </Dialog>

      <Box
        ref={contentRowRef}
        display="flex"
        gap={2}
        mt={2}
        sx={{
          height: {
            xs: "auto",
            md: contentHeight ? `${contentHeight}px` : "calc(100vh - 130px)",
          },
          flexDirection: { xs: "column", md: "row" },
          overflow: { xs: "visible", md: "hidden" },
        }}
      >
        {/* ── Zones list panel ── */}
        <Box
          sx={{
            width: { xs: "100%", md: "32%" },
            minWidth: { md: 260 },
            flexShrink: 0,
            display: "flex",
            flexDirection: "column",
            height: { xs: 360, md: "100%" },
          }}
        >
          {showRowActionsHint && filterData.length > 0 && (
            <Box
              sx={{
                display: "flex",
                alignItems: "center",
                gap: 1,
                mb: 1,
                px: 1.25,
                py: 0.75,
                borderRadius: 1.5,
                fontSize: 12.5,
                lineHeight: 1.4,
                color: "#1e3a8a",
                backgroundColor: "rgba(37, 99, 235, 0.07)",
                border: "1px solid rgba(37, 99, 235, 0.18)",
              }}
            >
              <IconBulb size={16} style={{ flexShrink: 0 }} />
              <Box sx={{ flex: 1 }}>
                Hover over a row (or tap it) to show, edit or delete the zone.
              </Box>
              <IconButton
                size="small"
                aria-label="Dismiss tip"
                onClick={dismissRowActionsHint}
                sx={{ p: 0.25, color: "inherit" }}
              >
                <IconX size={14} />
              </IconButton>
            </Box>
          )}
          <TableContainer
            sx={{
              flex: 1,
              minHeight: 0,
              overflow: "auto",
            }}
          >
            <Table
              stickyHeader
              size="small"
              aria-label="sticky table"
              sx={{
                "& .MuiTableCell-root": { py: 0.9, px: 1.5 },
                "& .MuiTableCell-head": {
                  height: 36,
                  py: 0.5,
                  fontSize: 11,
                  fontWeight: 700,
                  lineHeight: 1.2,
                  color: "#64748b",
                  textTransform: "uppercase",
                  letterSpacing: "0.06em",
                  backgroundColor: "#f8fafc",
                  borderBottom: "1px solid #e2e8f0",
                },
              }}
            >
              <TableHead>
                <TableRow>
                  <TableCell>
                    <Box
                      display="flex"
                      alignItems="center"
                      justifyContent="space-between"
                      gap={1}
                    >
                      <span>
                        Name
                        {activeTab == 0 && (
                          <Box
                            component="span"
                            sx={{ ml: 1, fontWeight: 500, color: "#94a3b8" }}
                          >
                            · Projects
                          </Box>
                        )}
                      </span>
                      <Tooltip
                        title={
                          allZonesHidden
                            ? "Show all on map"
                            : "Hide all from map"
                        }
                        arrow
                      >
                        <span>
                          <IconButton
                            size="small"
                            sx={{
                              p: 0.25,
                              width: 22,
                              height: 22,
                              minWidth: 0,
                              minHeight: 0,
                            }}
                            color={allZonesHidden ? "default" : "success"}
                            onClick={toggleAllZones}
                            disabled={filterData.length === 0}
                          >
                            {allZonesHidden ? (
                              <IconEyeOff size={16} />
                            ) : (
                              <IconEye size={16} />
                            )}
                          </IconButton>
                        </span>
                      </Tooltip>
                    </Box>
                  </TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {filterData.length === 0 ? (
                  <TableRow>
                    <TableCell align="center" sx={{ py: 4 }}>
                      No zones found.
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedZones.map((z) => {
                    const isHidden = hiddenZoneIds.has(z.id);
                    const isActive = activeZoneId === z.id;
                    const projectCount = Number(
                      z.project_count || z.project_ids?.length || 0,
                    );
                    const projectNames =
                      (z.project_names || []).filter(Boolean).join(", ") ||
                      z.project_name ||
                      "No projects";
                    return (
                      <TableRow
                        key={z.id}
                        data-zone-row={z.id}
                        hover
                        selected={isActive}
                        onClick={() => zoomToZone(z)}
                        sx={{
                          cursor: "pointer",
                          "& > td:first-of-type": {
                            borderLeft: "3px solid transparent",
                          },
                          "&.Mui-selected, &.Mui-selected:hover": {
                            backgroundColor: "rgba(37, 99, 235, 0.08)",
                          },
                          "&.Mui-selected > td:first-of-type": {
                            borderLeftColor: "#2563eb",
                          },
                          // Actions appear on hover, on keyboard focus and on the selected row
                          // (a tap selects the row, so touch screens get them too).
                          "&:hover .zone-row-actions, &:has(:focus-visible) .zone-row-actions, &.Mui-selected .zone-row-actions":
                            {
                              opacity: 1,
                              transform: "translateY(-50%)",
                              pointerEvents: "auto",
                            },
                        }}
                      >
                        {/* maxWidth 0 keeps long names inside the panel; the cell gets the full width. */}
                        <TableCell
                          sx={{
                            maxWidth: 0,
                            width: "100%",
                            position: "relative",
                          }}
                        >
                          <Box sx={{ opacity: isHidden ? 0.55 : 1 }}>
                            <Box display="flex" alignItems="center" gap={0.75}>
                              <Typography
                                sx={{
                                  flex: 1,
                                  minWidth: 0,
                                  color: isActive ? "#1d4ed8" : "text.primary",
                                  fontWeight: 600,
                                  fontSize: 13.5,
                                  lineHeight: 1.35,
                                  wordBreak: "break-word",
                                }}
                              >
                                {z.name}
                              </Typography>
                              {isHidden && (
                                <Tooltip title="Hidden from map" arrow>
                                  <Box
                                    component="span"
                                    sx={{
                                      display: "inline-flex",
                                      color: "#94a3b8",
                                    }}
                                  >
                                    <IconEyeOff size={15} />
                                  </Box>
                                </Tooltip>
                              )}
                              {activeTab == 0 && (
                                <Tooltip title={projectNames} arrow>
                                  <Box
                                    component="span"
                                    sx={{
                                      flexShrink: 0,
                                      minWidth: 22,
                                      height: 20,
                                      px: 0.75,
                                      borderRadius: 10,
                                      display: "inline-flex",
                                      alignItems: "center",
                                      justifyContent: "center",
                                      fontSize: 11.5,
                                      fontWeight: 700,
                                      color: projectCount
                                        ? "#1d4ed8"
                                        : "#94a3b8",
                                      backgroundColor: projectCount
                                        ? "rgba(37, 99, 235, 0.1)"
                                        : "#f1f5f9",
                                    }}
                                  >
                                    {projectCount}
                                  </Box>
                                </Tooltip>
                              )}
                            </Box>
                            <Typography
                              sx={{
                                color: "text.secondary",
                                fontSize: 12,
                                lineHeight: 1.4,
                                mt: 0.25,
                                maxWidth: "100%",
                                // Up to two lines, then "…" so a very long address never makes the row tall.
                                display: "-webkit-box",
                                WebkitLineClamp: 2,
                                WebkitBoxOrient: "vertical",
                                overflow: "hidden",
                                wordBreak: "break-word",
                              }}
                            >
                              {z.address_name || z.address}
                            </Typography>
                          </Box>

                          {/* Floating actions, shown on row hover / focus / selection. */}
                          <Box
                            className="zone-row-actions"
                            onClick={(e) => e.stopPropagation()}
                            sx={{
                              position: "absolute",
                              right: 8,
                              top: "50%",
                              transform: "translate(4px, -50%)",
                              opacity: 0,
                              pointerEvents: "none",
                              transition:
                                "opacity 120ms ease, transform 120ms ease",
                              display: "flex",
                              alignItems: "center",
                              gap: 0.25,
                              p: 0.375,
                              borderRadius: 2,
                              backgroundColor: "background.paper",
                              border: "1px solid #e2e8f0",
                              boxShadow: "0 4px 14px rgba(15, 23, 42, 0.12)",
                              zIndex: 1,
                              "& .MuiIconButton-root": {
                                width: 30,
                                height: 30,
                                minWidth: 0,
                                minHeight: 0,
                                p: 0.5,
                              },
                            }}
                          >
                            <Tooltip
                              title={isHidden ? "Show on map" : "Hide from map"}
                              arrow
                            >
                              <IconButton
                                size="small"
                                color={isHidden ? "default" : "success"}
                                onClick={() => {
                                  setHiddenZoneIds((prev) => {
                                    const newSet = new Set(prev);
                                    if (isHidden) newSet.delete(z.id);
                                    else newSet.add(z.id);
                                    return newSet;
                                  });
                                }}
                              >
                                {isHidden ? (
                                  <IconEyeOff size={18} />
                                ) : (
                                  <IconEye size={18} />
                                )}
                              </IconButton>
                            </Tooltip>

                            <Tooltip title="Show on map" arrow>
                              <IconButton
                                size="small"
                                color="primary"
                                onClick={() => zoomToZone(z)}
                              >
                                <IconMapPin size={18} />
                              </IconButton>
                            </Tooltip>

                            <Tooltip title="Edit" arrow>
                              <IconButton
                                size="small"
                                color="primary"
                                onClick={() => {
                                  setAddZoneOpen(false);
                                  setSelected({ ...z, mode: "edit" });
                                }}
                              >
                                <IconEdit size={18} />
                              </IconButton>
                            </Tooltip>

                            <Tooltip title="Delete" arrow>
                              <IconButton
                                size="small"
                                color="error"
                                onClick={() => {
                                  setDeleteId(z.id);
                                  setDeleteConfirmOpen(true);
                                }}
                              >
                                <IconTrash size={18} />
                              </IconButton>
                            </Tooltip>
                          </Box>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </TableContainer>

          {filterData.length > 0 && (
            <>
              <Divider />
              <Stack
                direction="row"
                alignItems="center"
                justifyContent="space-between"
                px={1.5}
                py={0.75}
                flexShrink={0}
                flexWrap="wrap"
                gap={0.5}
              >
                <Typography color="textSecondary" fontSize={12.5}>
                  {filterData.length} Zones
                </Typography>

                <Box
                  display="flex"
                  alignItems="center"
                  gap={0.5}
                  flexWrap="nowrap"
                >
                  <Typography
                    color="textSecondary"
                    fontSize={12.5}
                    sx={{ whiteSpace: "nowrap", mr: 0.5 }}
                  >
                    Page {zonePage + 1} of {totalZonePages}
                  </Typography>
                  <CustomSelect
                    size="small"
                    sx={{
                      height: 28,
                      minWidth: 62,
                      fontSize: 12.5,
                      borderRadius: "6px",
                      "& .MuiSelect-select": {
                        py: 0.25,
                        pl: 1,
                        pr: "24px !important",
                      },
                      "& .MuiSvgIcon-root": { fontSize: 18, right: 4 },
                    }}
                    value={zonePageSize}
                    onChange={(e: { target: { value: any } }) => {
                      setZonePageSize(Number(e.target.value));
                      setZonePage(0);
                    }}
                  >
                    {[10, 25, 50, 100, 200].map((size) => (
                      <MenuItem key={size} value={size}>
                        {size}
                      </MenuItem>
                    ))}
                  </CustomSelect>
                  <IconButton
                    size="small"
                    sx={{ width: 28, height: 28 }}
                    onClick={() => setZonePage((p) => p - 1)}
                    disabled={zonePage === 0}
                  >
                    <IconChevronLeft size={18} />
                  </IconButton>
                  <IconButton
                    size="small"
                    sx={{ width: 28, height: 28 }}
                    onClick={() => setZonePage((p) => p + 1)}
                    disabled={
                      (zonePage + 1) * zonePageSize >= filterData.length
                    }
                  >
                    <IconChevronRight size={18} />
                  </IconButton>
                </Box>
              </Stack>
            </>
          )}
        </Box>

        {/* ── Map / Edit / Add panel ── */}
        <Box
          sx={{
            flex: 1,
            minWidth: 0,
            display: "flex",
            flexDirection: "column",
            overflow: "hidden",
            height: { xs: 460, md: "100%" },
          }}
        >
          <Box
            sx={{
              display:
                !addZoneOpen && selected?.mode !== "edit" ? "flex" : "none",
              flex: 1,
              flexDirection: "column",
              minHeight: { xs: 420, md: "unset" },
            }}
          >
            <AllZonesMap
              zones={visibleZones}
              fitZones={filterData}
              isLoaded={isLoaded}
              markerMode={activeTab === 1 ? "pin" : "label"}
              activeZoneId={activeZoneId}
              onZoneSelect={selectZoneFromMap}
              userLocations={usersOnMapVisible ? usersWithLocation : []}
              focusedUserId={focusedUserId}
              onFocusedUserChange={setFocusedUserId}
              onMapLoad={(map) => {
                mainMapRef.current = map;
              }}
            />
          </Box>

          {selected?.mode === "view" && !addZoneOpen && (
            <ViewZoneMap
              key={selected.id}
              zone={selected}
              isLoaded={isLoaded}
            />
          )}
        </Box>
      </Box>

      <Drawer
        anchor="bottom"
        open={selected?.mode === "edit"}
        onClose={() => setSelected(null)}
        sx={{
          "& .MuiDrawer-paper": {
            height: "95vh",
            width: "100%",
            maxWidth: "100vw",
            display: "flex",
            flexDirection: "column",
            overflow: "hidden",
            backgroundColor: "#fff",
          },
        }}
      >
        {selected?.mode === "edit" && (
          <EditZone
            key={selected.id}
            zone={selected}
            activeTab={activeTab}
            onSaved={() => fetchProjectDetail(activeProjectId!)}
            onCancel={() => setSelected(null)}
            projectId={activeProjectId}
            companyId={user.company_id ?? null}
            addresses={addresses}
            projects={zoneProjects}
          />
        )}
      </Drawer>

      <Drawer
        anchor="bottom"
        open={addZoneOpen}
        onClose={() => setAddZoneOpen(false)}
        sx={{
          "& .MuiDrawer-paper": {
            height: "95vh",
            width: { xs: "100%" },
            display: "flex",
            flexDirection: "column",
            backgroundColor: "#fff",
          },
        }}
      >
        <AddZone
          projectId={activeProjectId}
          companyId={companyId}
          addresses={addresses}
          projects={zoneProjects}
          activeTab={activeTab}
          onAdded={() => {
            fetchProjectDetail(activeProjectId);
            setAddZoneOpen(false);
          }}
          onCancel={() => setAddZoneOpen(false)}
        />
      </Drawer>

      {/* ── Staff on Site Drawer ── */}
      <Drawer
        anchor="right"
        open={usersDrawerOpen}
        onClose={handleCloseUsers}
        sx={{
          "& .MuiDrawer-paper": {
            width: { xs: "100%", sm: 460 },
            display: "flex",
            flexDirection: "column",
            backgroundColor: "#fff",
          },
        }}
      >
        <Box
          display="flex"
          justifyContent="space-between"
          alignItems="center"
          px={2.5}
          py={1.75}
          sx={{ borderBottom: "1px solid #f0f0f0" }}
        >
          <Typography
            fontWeight={700}
            fontSize={13}
            letterSpacing={1}
            sx={{ textTransform: "uppercase", color: "#444" }}
          >
            Staff on Site
          </Typography>
          <IconButton size="small" onClick={handleCloseUsers}>
            <IconX size={18} />
          </IconButton>
        </Box>

        <Box
          display="flex"
          gap={1}
          px={2}
          py={1.5}
          sx={{ borderBottom: "1px solid #f0f0f0" }}
        >
          <TextField
            fullWidth
            size="small"
            placeholder="Search..."
            value={usersSearch}
            onChange={(e) => setUsersSearch(e.target.value)}
            sx={{
              "& .MuiOutlinedInput-root": {
                borderRadius: 2,
                backgroundColor: "#fafafa",
                fontSize: 14,
              },
            }}
          />
        </Box>

        <Box sx={{ flex: 1, overflowY: "auto", px: 1.5, py: 1.5 }}>
          {userLocationsLoading ? (
            <Typography
              color="textSecondary"
              textAlign="center"
              py={4}
              fontSize={14}
            >
              Loading staff...
            </Typography>
          ) : Object.keys(groupedUsers).length === 0 ? (
            <Typography
              color="textSecondary"
              textAlign="center"
              py={4}
              fontSize={14}
            >
              No staff found.
            </Typography>
          ) : (
            Object.entries(groupedUsers).map(([teamName, members]) => {
              const isExpanded = expandedTeams[teamName] ?? true;
              return (
                <Box
                  key={teamName}
                  sx={{
                    mb: 1.5,
                    border: "1px solid #e8e8e8",
                    borderRadius: 2,
                    overflow: "hidden",
                    backgroundColor: "#fff",
                    boxShadow: "0 1px 3px rgba(0,0,0,0.04)",
                  }}
                >
                  <Box
                    display="flex"
                    alignItems="center"
                    justifyContent="space-between"
                    px={2}
                    py={1.25}
                    onClick={() => toggleTeam(teamName)}
                    sx={{
                      cursor: "pointer",
                      userSelect: "none",
                      "&:hover": { backgroundColor: "#fafafa" },
                    }}
                  >
                    <Typography
                      variant="body2"
                      fontWeight={600}
                      color="#1a1a1a"
                      fontSize={14}
                    >
                      {teamName}
                    </Typography>
                    {isExpanded ? (
                      <IconChevronDown size={17} color="#888" />
                    ) : (
                      <IconChevronUp size={17} color="#888" />
                    )}
                  </Box>
                  <Collapse in={isExpanded}>
                    <Box sx={{ borderTop: "1px solid #f2f2f2" }}>
                      {members.map((member: any, idx: number) => (
                        <StaffMemberRow
                          key={member.id}
                          member={member}
                          isLast={idx === members.length - 1}
                          onPinClick={() => focusStaffOnMap(member)}
                        />
                      ))}
                    </Box>
                  </Collapse>
                </Box>
              );
            })
          )}
        </Box>
      </Drawer>

      {/* ── Delete Confirm Dialog ── */}
      <Dialog
        open={deleteConfirmOpen}
        onClose={() => setDeleteConfirmOpen(false)}
      >
        <DialogTitle>
          Delete Zone
          <IconButton
            onClick={() => setDeleteConfirmOpen(false)}
            sx={{ position: "absolute", right: 12, top: 8 }}
          >
            <IconX size={20} />
          </IconButton>
        </DialogTitle>
        <DialogContent>
          <Typography color="textSecondary">
            Are you sure you want to delete this zone?
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button
            variant="outlined"
            onClick={() => setDeleteConfirmOpen(false)}
          >
            Cancel
          </Button>
          <Button variant="contained" color="error" onClick={handleDeleteZone}>
            Delete
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}

const StaffMemberRow = ({
  member,
  isLast,
  onPinClick,
}: {
  member: any;
  isLast: boolean;
  onPinClick?: () => void;
}) => {
  const isWorking = member.is_working ?? false;
  const hasLocation = Boolean(member.latitude && member.longitude);
  const initials =
    `${member.first_name?.[0] ?? ""}${member.last_name?.[0] ?? ""}`.toUpperCase();
  const statusLabel = isWorking ? "Working" : "Not Working";
  const statusColor = isWorking ? "#00c292" : "#fc4b6c";

  return (
    <Box
      display="flex"
      alignItems="center"
      gap={1.5}
      px={2}
      py={1.1}
      sx={{
        borderBottom: isLast ? "none" : "1px solid #f5f5f5",
        "&:hover": { backgroundColor: "#fafafa" },
        transition: "background 0.1s",
      }}
    >
      <Box sx={{ position: "relative", flexShrink: 0 }}>
        <Avatar
          src={member.user_thumb_image || member.user_image || undefined}
          sx={{
            width: 40,
            height: 40,
            fontSize: 13,
            fontWeight: 700,
            backgroundColor: isWorking ? "#1976d2" : "#bdbdbd",
          }}
        >
          {!(member.user_thumb_image || member.user_image) && initials}
        </Avatar>
        <Box
          sx={{
            position: "absolute",
            bottom: 1,
            right: 1,
            width: 10,
            height: 10,
            borderRadius: "50%",
            backgroundColor: isWorking ? "#4caf50" : "#fc4b6c",
            border: "2px solid white",
          }}
        />
      </Box>

      <Box flex={1} minWidth={0}>
        <Typography
          variant="body2"
          fontWeight={600}
          noWrap
          sx={{ fontSize: 14, color: "#1a1a1a" }}
        >
          {member.user_name ||
            `${member.first_name ?? ""} ${member.last_name ?? ""}`.trim()}
        </Typography>
        <Typography
          variant="caption"
          color="textSecondary"
          sx={{ fontSize: 12 }}
        >
          {formatDateTime(member.last_seen)}
        </Typography>
      </Box>

      <Typography
        variant="caption"
        fontWeight={600}
        sx={{
          color: statusColor,
          whiteSpace: "nowrap",
          flexShrink: 0,
          fontSize: 13,
        }}
      >
        {statusLabel}
      </Typography>

      <IconButton
        size="small"
        onClick={hasLocation ? onPinClick : undefined}
        sx={{
          color: "#555",
          flexShrink: 0,
          p: 0.5,
          "&:hover": { color: "#1976d2" },
        }}
      >
        <IconMapPin size={17} />
      </IconButton>
    </Box>
  );
};

const UserMarker = ({
  user,
  isFocused,
  onSelect,
}: {
  user: any;
  isFocused?: boolean;
  onSelect?: (id: number | string) => void;
}) => {
  const [hovered, setHovered] = useState(false);
  const showTooltip = hovered || Boolean(isFocused);
  const position = { lat: Number(user.latitude), lng: Number(user.longitude) };
  const initials =
    `${user.first_name?.[0] ?? ""}${user.last_name?.[0] ?? ""}`.toUpperCase();
  const isWorking = user.is_working ?? false;
  const pinColor = isWorking ? "#1976d2" : "#fc4b6c";
  const dotColor = isWorking ? "#4caf50" : "#fc4b6c";

  return (
    <OverlayView
      position={position}
      mapPaneName={OverlayView.OVERLAY_MOUSE_TARGET}
      getPixelPositionOffset={() => ({ x: 0, y: 0 })}
    >
      <div style={{ position: "relative", width: 0, height: 0 }}>
        {showTooltip && (
          <Box
            sx={{
              position: "absolute",
              bottom: 66,
              left: "50%",
              transform: "translateX(-50%)",
              background: "white",
              borderRadius: 2,
              boxShadow: "0 4px 16px rgba(0,0,0,0.18)",
              px: 1.5,
              py: 1,
              minWidth: 170,
              zIndex: 9999,
              whiteSpace: "nowrap",
              border: "1px solid #e0e0e0",
              pointerEvents: "none",
            }}
          >
            <Box
              sx={{
                position: "absolute",
                bottom: -7,
                left: "50%",
                transform: "translateX(-50%)",
                width: 0,
                height: 0,
                borderLeft: "7px solid transparent",
                borderRight: "7px solid transparent",
                borderTop: "7px solid white",
              }}
            />
            <Typography variant="body2" fontWeight={700} sx={{ mb: 0.25 }}>
              {user.user_name ||
                `${user.first_name ?? ""} ${user.last_name ?? ""}`.trim()}
            </Typography>
            {user.trade_name && (
              <Typography
                variant="caption"
                color="textSecondary"
                display="block"
              >
                {user.trade_name}
              </Typography>
            )}
            {user.team_name && (
              <Typography
                variant="caption"
                color="textSecondary"
                display="block"
              >
                Team: {user.team_name}
              </Typography>
            )}
            {user.supervisor_name && (
              <Typography
                variant="caption"
                color="textSecondary"
                display="block"
              >
                Supervisor: {user.supervisor_name}
              </Typography>
            )}
            {user.last_seen && (
              <Typography
                variant="caption"
                color="textSecondary"
                display="block"
              >
                {formatDateTime(user.last_seen)}
              </Typography>
            )}
            <Box display="inline-flex" alignItems="center" gap={0.5} mt={0.5}>
              <Box
                sx={{
                  width: 7,
                  height: 7,
                  borderRadius: "50%",
                  backgroundColor: dotColor,
                }}
              />
              <Typography
                variant="caption"
                sx={{ color: dotColor, fontWeight: 600 }}
              >
                {isWorking ? "Working" : "Offline"}
              </Typography>
            </Box>
          </Box>
        )}

        <Box
          onMouseEnter={() => setHovered(true)}
          onMouseLeave={() => setHovered(false)}
          onClick={(e) => {
            e.stopPropagation();
            onSelect?.(user.id);
          }}
          sx={{
            position: "absolute",
            width: 48,
            height: 58,
            left: -24,
            top: -58,
            cursor: "pointer",
            filter: showTooltip
              ? "drop-shadow(0 6px 14px rgba(0,0,0,0.38))"
              : "drop-shadow(0 3px 6px rgba(0,0,0,0.26))",
            transform: showTooltip
              ? "scale(1.12) translateY(-2px)"
              : "scale(1)",
            transition: "filter 0.15s ease, transform 0.15s ease",
          }}
        >
          <svg
            width="48"
            height="58"
            viewBox="0 0 48 58"
            style={{ position: "absolute", top: 0, left: 0 }}
          >
            <path
              d="M24 0C13.507 0 5 8.507 5 19c0 14.25 19 39 19 39S43 33.25 43 19C43 8.507 34.493 0 24 0z"
              fill={pinColor}
            />
            <circle cx="24" cy="19" r="16" fill="white" />
          </svg>

          <Box
            sx={{
              position: "absolute",
              top: 3,
              left: 8,
              width: 32,
              height: 32,
              borderRadius: "50%",
              overflow: "hidden",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: isWorking ? "#1976d2" : "#bdbdbd",
            }}
          >
            {user.user_thumb_image ? (
              <img
                src={user.user_thumb_image}
                alt={user.user_name}
                style={{
                  width: "100%",
                  height: "100%",
                  objectFit: "cover",
                  display: "block",
                }}
              />
            ) : (
              <Typography
                sx={{
                  color: "white",
                  fontWeight: 700,
                  fontSize: 13,
                  lineHeight: 1,
                  userSelect: "none",
                }}
              >
                {initials || <IconUsers size={16} color="white" />}
              </Typography>
            )}
          </Box>

          <Box
            sx={{
              position: "absolute",
              top: 28,
              right: 7,
              width: 11,
              height: 11,
              borderRadius: "50%",
              backgroundColor: dotColor,
              border: "2px solid white",
              zIndex: 1,
            }}
          />
        </Box>
      </div>
    </OverlayView>
  );
};

const UserClusterMarker = ({
  members,
  onClick,
}: {
  members: any[];
  onClick: () => void;
}) => {
  const position = {
    lat: members.reduce((s, m) => s + Number(m.latitude), 0) / members.length,
    lng: members.reduce((s, m) => s + Number(m.longitude), 0) / members.length,
  };
  const workingCount = members.filter((m) => m.is_working).length;
  const color = workingCount > 0 ? "#1976d2" : "#fc4b6c";
  const names = members
    .map(
      (m) => m.user_name || `${m.first_name ?? ""} ${m.last_name ?? ""}`.trim(),
    )
    .filter(Boolean);

  return (
    <OverlayView
      position={position}
      mapPaneName={OverlayView.OVERLAY_MOUSE_TARGET}
    >
      <div style={{ position: "relative", width: 0, height: 0 }}>
        <Tooltip
          arrow
          title={
            <Box>
              {names.slice(0, 10).map((n, i) => (
                <Typography key={i} variant="caption" display="block">
                  {n}
                </Typography>
              ))}
              {names.length > 10 && (
                <Typography variant="caption" display="block">
                  +{names.length - 10} more
                </Typography>
              )}
            </Box>
          }
        >
          <Box
            onClick={(e) => {
              e.stopPropagation();
              onClick();
            }}
            sx={{
              position: "absolute",
              left: -22,
              top: -22,
              width: 44,
              height: 44,
              borderRadius: "50%",
              backgroundColor: color,
              border: "3px solid white",
              boxShadow: `0 0 0 4px ${color}55, 0 3px 8px rgba(0,0,0,0.3)`,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              cursor: "pointer",
              color: "white",
              fontWeight: 700,
              fontSize: 15,
              userSelect: "none",
              "&:hover": { transform: "scale(1.08)" },
              transition: "transform 0.15s ease",
            }}
          >
            {members.length}
          </Box>
        </Tooltip>
      </div>
    </OverlayView>
  );
};

const fitMapToZones = (map: google.maps.Map, zones: any[]) => {
  const bounds = buildBoundsFromZones(zones);
  if (!bounds || bounds.isEmpty()) {
    map.setCenter(LONDON_CENTER);
    map.setZoom(12);
    return;
  }
  map.fitBounds(bounds);
};

// Where a zone's pin sits: the circle's centre, the polygon's centroid or the line's midpoint.
const zoneAnchor = (zone: any): google.maps.LatLngLiteral | null => {
  if (zone.type === "circle") {
    const lat = Number(zone.latitude);
    const lng = Number(zone.longitude);
    return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
  }
  const path = Array.isArray(zone.coordinates) ? zone.coordinates : [];
  if (!path.length) return null;
  if (zone.type === "polyline") {
    const mid = path[Math.floor(path.length / 2)];
    return { lat: Number(mid.lat), lng: Number(mid.lng) };
  }
  return {
    lat:
      path.reduce((sum: number, p: any) => sum + Number(p.lat), 0) /
      path.length,
    lng:
      path.reduce((sum: number, p: any) => sum + Number(p.lng), 0) /
      path.length,
  };
};

const PIN_RED = "#e53935";
const PIN_RED_DARK = "#b71c1c";

// One case on the map (Case tab): a red map pin; its name and address show on hover.
// The selected case's pin is larger, darker and has a soft ring at its tip.
// A colour with transparency when it is a plain #rrggbb value.
const withAlpha = (color: string, alpha: string) =>
  /^#[0-9a-f]{6}$/i.test(color) ? `${color}${alpha}` : "rgba(0, 0, 0, 0.15)";

const ZonePin = ({
  zone,
  position,
  active,
  onClick,
  onHover,
  color,
}: {
  zone: any;
  position: google.maps.LatLngLiteral;
  active: boolean;
  onClick: () => void;
  onHover: (hovered: boolean) => void;
  /** Pin colour; cases use red, project zones their own colour. */
  color?: string;
}) => {
  const w = active ? 34 : 26;
  const h = Math.round(w * 1.33);
  const base = color || PIN_RED;
  const fill = active && !color ? PIN_RED_DARK : base;
  const projectCount = Number(
    zone.project_count || zone.project_ids?.length || 0,
  );
  return (
    <OverlayView
      position={position}
      mapPaneName={OverlayView.OVERLAY_MOUSE_TARGET}
    >
      <div
        style={{
          position: "relative",
          width: 0,
          height: 0,
          zIndex: active ? 3 : 1,
        }}
      >
        {active && (
          <Box
            sx={{
              position: "absolute",
              left: -14,
              top: -7,
              width: 28,
              height: 14,
              borderRadius: "50%",
              backgroundColor: withAlpha(base, "40"),
              border: `1.5px solid ${base}`,
            }}
          />
        )}
        <Tooltip
          arrow
          placement="top"
          title={
            <Box sx={{ py: 0.25 }}>
              <Typography
                sx={{ fontSize: 12.5, fontWeight: 700, lineHeight: 1.3 }}
              >
                {zone.name}
              </Typography>
              {(zone.address_name || zone.address) && (
                <Typography
                  sx={{ fontSize: 11.5, opacity: 0.85, lineHeight: 1.3 }}
                >
                  {zone.address_name || zone.address}
                </Typography>
              )}
              {projectCount > 0 && (
                <Typography
                  sx={{ fontSize: 11.5, opacity: 0.85, lineHeight: 1.3 }}
                >
                  {projectCount} project{projectCount === 1 ? "" : "s"}
                </Typography>
              )}
            </Box>
          }
        >
          <Box
            onClick={(e) => {
              e.stopPropagation();
              onClick();
            }}
            onMouseEnter={() => onHover(true)}
            onMouseLeave={() => onHover(false)}
            sx={{
              position: "absolute",
              left: -w / 2,
              top: -h,
              width: w,
              height: h,
              cursor: "pointer",
              lineHeight: 0,
              transformOrigin: "50% 100%",
              transition: "transform 0.15s ease",
              filter: "drop-shadow(0 2px 2px rgba(0,0,0,0.35))",
              "&:hover": { transform: "scale(1.15)" },
            }}
          >
            <svg width={w} height={h} viewBox="0 0 24 32" aria-hidden="true">
              <path d={PIN_PATH} fill={fill} stroke="#fff" strokeWidth="1.5" />
              <circle cx="12" cy="12" r="4.6" fill="#fff" />
            </svg>
          </Box>
        </Tooltip>
      </div>
    </OverlayView>
  );
};

type ZonePoint = { zone: any; latitude: number; longitude: number };

const PIN_PATH =
  "M12 0C5.37 0 0 5.37 0 12c0 8.4 10.2 18.6 11.2 19.6a1.1 1.1 0 0 0 1.6 0C13.8 30.6 24 20.4 24 12 24 5.37 18.63 0 12 0z";

const pointsCentre = (members: ZonePoint[]) => ({
  lat: members.reduce((s, m) => s + m.latitude, 0) / members.length,
  lng: members.reduce((s, m) => s + m.longitude, 0) / members.length,
});

// Largest distance (metres) between any member and the group's centre.
const pointsSpread = (members: ZonePoint[]) => {
  const c = pointsCentre(members);
  return Math.max(
    ...members.map((m) => {
      const dLat = (m.latitude - c.lat) * 111320;
      const dLng =
        (m.longitude - c.lng) * 111320 * Math.cos((c.lat * Math.PI) / 180);
      return Math.sqrt(dLat * dLat + dLng * dLng);
    }),
  );
};

// Several cases at (almost) the same place: the same red pin as a single case, with a count badge.
const ZoneClusterMarker = ({
  members,
  open,
  active,
  onClick,
}: {
  members: ZonePoint[];
  open: boolean;
  /** Holds the selected case: darker, larger, with a ring at the tip. */
  active: boolean;
  onClick: () => void;
}) => {
  const position = pointsCentre(members);
  const w = active ? 34 : 30;
  const h = Math.round(w * 1.33);
  const names = members.map((m) => m.zone.name).filter(Boolean);
  const label = members.length > 99 ? "99+" : String(members.length);
  return (
    <OverlayView
      position={position}
      mapPaneName={OverlayView.OVERLAY_MOUSE_TARGET}
    >
      <div
        style={{
          position: "relative",
          width: 0,
          height: 0,
          zIndex: open || active ? 4 : 2,
        }}
      >
        {(active || open) && (
          <Box
            sx={{
              position: "absolute",
              left: -14,
              top: -7,
              width: 28,
              height: 14,
              borderRadius: "50%",
              // Selected case: red ring. Group whose list is open: blue ring.
              backgroundColor: active ? `${PIN_RED}40` : "#2563eb33",
              border: `1.5px solid ${active ? PIN_RED : "#2563eb"}`,
            }}
          />
        )}
        <Tooltip
          arrow
          placement="top"
          disableHoverListener={open}
          title={
            open ? (
              ""
            ) : (
              <Box
                onClick={(e) => {
                  e.stopPropagation();
                  onClick();
                }}
                sx={{ cursor: "pointer" }}
              >
                <Typography sx={{ fontSize: 12, fontWeight: 700, mb: 0.25 }}>
                  {members.length} cases here
                </Typography>
                {names.slice(0, 5).map((n, i) => (
                  <Typography key={i} variant="caption" display="block">
                    {n}
                  </Typography>
                ))}
                {names.length > 5 && (
                  <Typography
                    variant="caption"
                    display="block"
                    sx={{ opacity: 0.8 }}
                  >
                    +{names.length - 5} more
                  </Typography>
                )}
                <Box
                  sx={{
                    mt: 0.75,
                    px: 1,
                    py: 0.4,
                    borderRadius: 1,
                    backgroundColor: "rgba(255,255,255,0.16)",
                    fontSize: 12,
                    fontWeight: 700,
                    textAlign: "center",
                    "&:hover": { backgroundColor: "rgba(255,255,255,0.28)" },
                  }}
                >
                  View all {members.length} cases ›
                </Box>
              </Box>
            )
          }
        >
          <Box
            onClick={(e) => {
              e.stopPropagation();
              onClick();
            }}
            sx={{
              position: "absolute",
              left: -w / 2,
              top: -h,
              width: w,
              height: h,
              cursor: "pointer",
              lineHeight: 0,
              transformOrigin: "50% 100%",
              transition: "transform 0.15s ease",
              filter: "drop-shadow(0 2px 2px rgba(0,0,0,0.35))",
              "&:hover": { transform: "scale(1.12)" },
            }}
          >
            <svg width={w} height={h} viewBox="0 0 24 32" aria-hidden="true">
              <path
                d={PIN_PATH}
                fill={active ? PIN_RED_DARK : PIN_RED}
                stroke="#fff"
                strokeWidth="1.5"
              />
              <circle cx="12" cy="12" r="4.6" fill="#fff" />
            </svg>
            <Box
              sx={{
                position: "absolute",
                top: -7,
                right: -12,
                minWidth: 20,
                height: 20,
                px: 0.6,
                borderRadius: "10px",
                backgroundColor: open ? "#2563eb" : "#fff",
                color: open ? "#fff" : PIN_RED_DARK,
                border: `1.5px solid ${open ? "#2563eb" : PIN_RED}`,
                fontSize: 11,
                fontWeight: 800,
                lineHeight: "17px",
                textAlign: "center",
                boxShadow: "0 1px 3px rgba(0,0,0,0.3)",
              }}
            >
              {label}
            </Box>
          </Box>
        </Tooltip>
      </div>
    </OverlayView>
  );
};

// The cases at one place (e.g. the flats of one building), to pick one.
const ZoneClusterList = ({
  members,
  activeZoneId,
  onPick,
  onClose,
}: {
  members: ZonePoint[];
  activeZoneId: number | null;
  onPick: (zone: any) => void;
  onClose: () => void;
}) => {
  const position = pointsCentre(members);
  const address =
    members[0]?.zone.address_name || members[0]?.zone.address || "";
  const listRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    // The overlay mounts its content a moment after this component renders.
    const timer = setTimeout(() => {
      const list = listRef.current;
      const el = list?.querySelector(
        '[data-active="true"]',
      ) as HTMLElement | null;
      if (list && el) list.scrollTop = el.offsetTop - 60;
    }, 80);
    return () => clearTimeout(timer);
  }, [activeZoneId]);
  const sorted = [...members].sort((a, b) =>
    String(a.zone.name || "").localeCompare(
      String(b.zone.name || ""),
      undefined,
      { numeric: true },
    ),
  );
  return (
    <OverlayView position={position} mapPaneName={OverlayView.FLOAT_PANE}>
      <Paper
        elevation={8}
        onClick={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
        onWheel={(e) => e.stopPropagation()}
        sx={{
          position: "absolute",
          left: -150,
          bottom: 52,
          width: 300,
          borderRadius: 2,
          overflow: "hidden",
          cursor: "default",
        }}
      >
        <Box
          sx={{
            display: "flex",
            alignItems: "flex-start",
            gap: 1,
            px: 1.5,
            py: 1,
            borderBottom: "1px solid #e2e8f0",
            backgroundColor: "#fef2f2",
          }}
        >
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography
              sx={{ fontSize: 13, fontWeight: 700, color: PIN_RED_DARK }}
            >
              {members.length} cases at this location
            </Typography>
            <Typography sx={{ fontSize: 11, color: "text.secondary" }}>
              Click a case to select it
            </Typography>
            {address && (
              <Typography
                sx={{
                  fontSize: 11.5,
                  color: "text.secondary",
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {address}
              </Typography>
            )}
          </Box>
          <IconButton
            size="small"
            sx={{ p: 0.25, mt: -0.25 }}
            onClick={onClose}
            aria-label="Close"
          >
            <IconX size={16} />
          </IconButton>
        </Box>
        <Box
          ref={listRef}
          sx={{
            maxHeight: 260,
            overflowY: "auto",
            py: 0.5,
            position: "relative",
          }}
        >
          {sorted.map((m) => {
            const isActive = m.zone.id === activeZoneId;
            return (
              <Box
                key={m.zone.id}
                data-active={isActive ? "true" : "false"}
                data-case-item="true"
                onClick={() => onPick(m.zone)}
                sx={{
                  display: "flex",
                  alignItems: "center",
                  gap: 1,
                  px: 1.5,
                  py: 0.75,
                  cursor: "pointer",
                  backgroundColor: isActive
                    ? "rgba(37, 99, 235, 0.08)"
                    : "transparent",
                  "&:hover": {
                    backgroundColor: isActive
                      ? "rgba(37, 99, 235, 0.12)"
                      : "#f8fafc",
                  },
                }}
              >
                <Box
                  sx={{
                    width: 8,
                    height: 8,
                    borderRadius: "50%",
                    flexShrink: 0,
                    backgroundColor: isActive ? "#2563eb" : PIN_RED,
                  }}
                />
                <Typography
                  sx={{
                    fontSize: 12.5,
                    fontWeight: isActive ? 700 : 500,
                    color: isActive ? "#1d4ed8" : "text.primary",
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  {m.zone.name}
                </Typography>
              </Box>
            );
          })}
        </Box>
      </Paper>
    </OverlayView>
  );
};

const AllZonesMap = ({
  zones,
  fitZones,
  isLoaded,
  userLocations = [],
  focusedUserId,
  onFocusedUserChange,
  onMapLoad,
  markerMode = "label",
  activeZoneId = null,
  onZoneSelect,
}: {
  zones: any[];
  fitZones?: any[];
  isLoaded: boolean;
  userLocations?: any[];
  focusedUserId?: number | string | null;
  onFocusedUserChange?: (id: number | string | null) => void;
  onMapLoad?: (map: google.maps.Map) => void;
  /** "pin": a red pin per zone with the name on hover; "label": the name box on the map. */
  markerMode?: "label" | "pin";
  activeZoneId?: number | null;
  onZoneSelect?: (id: number) => void;
}) => {
  const mapRef = useRef<google.maps.Map | null>(null);
  const ignoreNextMapClickRef = useRef(false);
  const [zoom, setZoom] = useState(12);

  // Auto-fit only when the loaded zone set changes. Toggling a zone's
  // visibility must keep the current viewport.
  const boundsZones = fitZones ?? zones;
  const boundsKey = boundsZones.map((z) => z.id).join(",");
  const boundsZonesRef = useRef(boundsZones);
  boundsZonesRef.current = boundsZones;

  useEffect(() => {
    if (!mapRef.current) return;
    fitMapToZones(mapRef.current, boundsZonesRef.current);
  }, [boundsKey]);

  const handleMapLoad = (map: google.maps.Map) => {
    mapRef.current = map;
    onMapLoad?.(map);
    fitMapToZones(map, boundsZonesRef.current);
  };

  const onZoneClick = (zone: any) => {
    if (mapRef.current) flyToZone(mapRef.current, zone);
    onZoneSelect?.(zone.id);
  };

  const userClusters = useMemo(() => {
    const focused = userLocations.filter(
      (u) => focusedUserId != null && String(u.id) === String(focusedUserId),
    );
    const rest = userLocations.filter((u) => !focused.includes(u));
    return [...clusterUsers(rest, zoom), ...focused.map((u) => [u])];
  }, [userLocations, zoom, focusedUserId]);

  // Case tab: pins grouped by screen distance. A group holding the selected case is highlighted.
  const [hoveredZoneId, setHoveredZoneId] = useState<number | null>(null);
  // Cases listed in a popup: a group at one place (same building) or one seen at full zoom.
  const [listedCluster, setListedCluster] = useState<ZonePoint[] | null>(null);
  useEffect(() => setListedCluster(null), [markerMode]);
  // A click on a pin or group may or may not also reach the map; ignore it only for a moment so
  // it never swallows the next real map click.
  const ignoreMapClickBriefly = () => {
    ignoreNextMapClickRef.current = true;
    setTimeout(() => {
      ignoreNextMapClickRef.current = false;
    }, 300);
  };
  const onZoneClusterClick = (members: ZonePoint[]) => {
    ignoreMapClickBriefly();
    const atOnePlace = pointsSpread(members) < 25;
    if (atOnePlace || (mapRef.current?.getZoom() ?? 0) >= 18) {
      setListedCluster(members);
      // Bring the group below the middle so the list above it is fully in view.
      const map = mapRef.current;
      if (map) {
        map.panTo(pointsCentre(members));
        map.panBy(0, -150);
      }
    } else {
      setListedCluster(null);
      onClusterClick(members);
    }
  };
  const zoneClusters = useMemo(() => {
    if (markerMode !== "pin") return [];
    const points = zones
      .map((zone) => {
        const at = zoneAnchor(zone);
        return at ? { zone, latitude: at.lat, longitude: at.lng } : null;
      })
      .filter(Boolean) as ZonePoint[];
    return clusterUsers(points, zoom) as ZonePoint[][];
  }, [markerMode, zones, zoom]);
  const outlinedZones =
    markerMode === "pin"
      ? zones.filter((z) => z.id === activeZoneId || z.id === hoveredZoneId)
      : [];

  const onClusterClick = (members: any[]) => {
    const map = mapRef.current;
    if (!map) return;
    ignoreNextMapClickRef.current = true;
    const bounds = new google.maps.LatLngBounds();
    members.forEach((m) =>
      bounds.extend({ lat: Number(m.latitude), lng: Number(m.longitude) }),
    );
    const currentZoom = map.getZoom() ?? zoom;
    map.fitBounds(bounds, 80);
    // Members sit (almost) on the same spot: fitBounds can't zoom in further
    // than the current level, so force a deeper zoom to separate them.
    // Zoom 20 is close enough for spreadOverlappingUsers pins to separate.
    google.maps.event.addListenerOnce(map, "idle", () => {
      const newZoom = map.getZoom() ?? 0;
      if (newZoom <= currentZoom) {
        map.setCenter(bounds.getCenter());
        map.setZoom(Math.max(currentZoom + 2, 20));
      } else if (newZoom > 20) {
        map.setZoom(20);
      }
    });
  };

  if (!isLoaded) return <Typography p={2}>Loading map...</Typography>;

  return (
    <Paper sx={{ height: "100%", width: "100%", minHeight: 400 }}>
      <GoogleMap
        mapContainerStyle={{ width: "100%", height: "100%", minHeight: 400 }}
        zoom={12}
        center={LONDON_CENTER}
        options={{ ...MAP_ZOOM_BUTTONS, gestureHandling: "greedy" }}
        onLoad={handleMapLoad}
        onZoomChanged={() => {
          const z = mapRef.current?.getZoom();
          if (z != null) setZoom(z);
          setListedCluster(null);
        }}
        onClick={() => {
          if (ignoreNextMapClickRef.current) {
            ignoreNextMapClickRef.current = false;
            return;
          }
          onFocusedUserChange?.(null);
          setListedCluster(null);
        }}
      >
        {markerMode !== "pin" &&
          zones.map((zone) => {
            const color = zone.color || "#1976d2";

            if (zone.type === "circle") {
              const center = {
                lat: Number(zone.latitude),
                lng: Number(zone.longitude),
              };
              return (
                <React.Fragment key={zone.id}>
                  <ZonePin
                    zone={zone}
                    position={center}
                    color={color}
                    active={activeZoneId === zone.id}
                    onClick={() => onZoneClick(zone)}
                    onHover={() => {}}
                  />
                  <Circle
                    center={center}
                    radius={Number(zone.radius)}
                    options={{ strokeColor: color, fillColor: color + "33" }}
                    onClick={() => onZoneClick(zone)}
                  />
                </React.Fragment>
              );
            }

            if (zone.type === "polygon") {
              if (
                !Array.isArray(zone.coordinates) ||
                zone.coordinates.length < 3
              )
                return null;
              const path = zone.coordinates.map((p: any) => ({
                lat: Number(p.lat),
                lng: Number(p.lng),
              }));
              const centroid = {
                lat:
                  path.reduce((s: number, p: any) => s + p.lat, 0) /
                  path.length,
                lng:
                  path.reduce((s: number, p: any) => s + p.lng, 0) /
                  path.length,
              };
              return (
                <React.Fragment key={zone.id}>
                  <ZonePin
                    zone={zone}
                    position={centroid}
                    color={color}
                    active={activeZoneId === zone.id}
                    onClick={() => onZoneClick(zone)}
                    onHover={() => {}}
                  />
                  <Polygon
                    paths={path}
                    options={{
                      strokeColor: color,
                      fillColor: color + "33",
                      strokeWeight: 2,
                    }}
                    onClick={() => onZoneClick(zone)}
                  />
                </React.Fragment>
              );
            }

            if (zone.type === "polyline") {
              const path = zone.coordinates.map((p: any) => ({
                lat: Number(p.lat),
                lng: Number(p.lng),
              }));
              const midpoint = path[Math.floor(path.length / 2)];
              return (
                <React.Fragment key={zone.id}>
                  <ZonePin
                    zone={zone}
                    position={midpoint}
                    color={color}
                    active={activeZoneId === zone.id}
                    onClick={() => onZoneClick(zone)}
                    onHover={() => {}}
                  />
                  <Polyline
                    path={path}
                    options={{ strokeColor: color, strokeWeight: 3 }}
                    onClick={() => onZoneClick(zone)}
                  />
                </React.Fragment>
              );
            }

            return null;
          })}

        {outlinedZones.map((zone) => {
          const shape = {
            strokeColor: PIN_RED,
            strokeWeight: 1.5,
            fillColor: PIN_RED,
            fillOpacity: zone.id === activeZoneId ? 0.12 : 0.06,
            clickable: false,
          };
          if (zone.type === "circle")
            return (
              <Circle
                key={`outline-${zone.id}`}
                center={{
                  lat: Number(zone.latitude),
                  lng: Number(zone.longitude),
                }}
                radius={Number(zone.radius)}
                options={shape}
              />
            );
          const path = (zone.coordinates || []).map((p: any) => ({
            lat: Number(p.lat),
            lng: Number(p.lng),
          }));
          if (zone.type === "polygon" && path.length >= 3)
            return (
              <Polygon
                key={`outline-${zone.id}`}
                paths={path}
                options={shape}
              />
            );
          if (zone.type === "polyline" && path.length >= 2)
            return (
              <Polyline
                key={`outline-${zone.id}`}
                path={path}
                options={{
                  strokeColor: PIN_RED,
                  strokeWeight: 3,
                  clickable: false,
                }}
              />
            );
          return null;
        })}

        {zoneClusters.map((members) =>
          members.length === 1 ? (
            <ZonePin
              key={`pin-${members[0].zone.id}`}
              zone={members[0].zone}
              position={{ lat: members[0].latitude, lng: members[0].longitude }}
              active={members[0].zone.id === activeZoneId}
              onClick={() => {
                ignoreMapClickBriefly();
                onZoneClick(members[0].zone);
              }}
              onHover={(on) => setHoveredZoneId(on ? members[0].zone.id : null)}
            />
          ) : (
            <ZoneClusterMarker
              key={`zone-cluster-${members.map((m) => m.zone.id).join("-")}`}
              members={members}
              open={
                !!listedCluster &&
                listedCluster.length === members.length &&
                listedCluster.every((m, i) => m.zone.id === members[i].zone.id)
              }
              active={members.some((m) => m.zone.id === activeZoneId)}
              onClick={() => onZoneClusterClick(members)}
            />
          ),
        )}

        {markerMode === "pin" && listedCluster && (
          <ZoneClusterList
            members={listedCluster}
            activeZoneId={activeZoneId}
            onClose={() => setListedCluster(null)}
            onPick={(zone) => {
              setListedCluster(null);
              onZoneClick(zone);
            }}
          />
        )}

        {userClusters.map((members) =>
          members.length === 1 ? (
            <UserMarker
              key={`user-${members[0].id}`}
              user={members[0]}
              isFocused={String(focusedUserId) === String(members[0].id)}
              onSelect={(id) => {
                ignoreNextMapClickRef.current = true;
                onFocusedUserChange?.(id);
              }}
            />
          ) : (
            <UserClusterMarker
              key={`cluster-${members.map((m) => m.id).join("-")}`}
              members={members}
              onClick={() => onClusterClick(members)}
            />
          ),
        )}
      </GoogleMap>
    </Paper>
  );
};

const ViewZoneMap = ({ zone, isLoaded }: { zone: any; isLoaded: boolean }) => {
  if (!isLoaded) return <Typography p={2}>Loading map...</Typography>;

  const color = zone.color || "#1976d2";
  const center = { lat: Number(zone.latitude), lng: Number(zone.longitude) };
  const path = zone?.coordinates ?? [];

  const polygonCenter =
    path.length > 0
      ? {
          lat: path.reduce((s: number, p: any) => s + p.lat, 0) / path.length,
          lng: path.reduce((s: number, p: any) => s + p.lng, 0) / path.length,
        }
      : center;

  const polylineCenter =
    path.length > 0 ? path[Math.floor(path.length / 2)] : center;
  const markerPosition =
    zone.type === "circle"
      ? center
      : zone.type === "polygon"
        ? polygonCenter
        : polylineCenter;

  const handleMapLoad = (map: google.maps.Map) => {
    const bounds = new google.maps.LatLngBounds();
    if (zone.type === "circle") {
      const circleCenter = new google.maps.LatLng(center.lat, center.lng);
      const radius = Number(zone.radius);
      [0, 90, 180, 270].forEach((deg) =>
        bounds.extend(
          google.maps.geometry.spherical.computeOffset(
            circleCenter,
            radius,
            deg,
          ),
        ),
      );
    } else if (path.length > 0) {
      path.forEach((p: any) =>
        bounds.extend(new google.maps.LatLng(p.lat, p.lng)),
      );
    }
    map.fitBounds(bounds);
    map.setZoom(DEFAULT_ZOOM);
  };

  return (
    <Paper sx={{ height: "100%", minHeight: 400 }}>
      <GoogleMap
        mapContainerStyle={{ width: "100%", height: "100%" }}
        zoom={DEFAULT_ZOOM}
        center={markerPosition}
        options={MAP_ZOOM_BUTTONS}
        onLoad={handleMapLoad}
      >
        <Marker
          position={markerPosition}
          label={{ text: zone.name || "", color, className: "map-site-label" }}
          icon={{ path: google.maps.SymbolPath.CIRCLE, scale: 0 }}
        />
        {zone.type === "circle" && (
          <Circle
            center={center}
            radius={Number(zone.radius)}
            options={{ strokeColor: color, fillColor: `${color}33` }}
          />
        )}
        {zone.type === "polygon" && (
          <Polygon
            paths={path}
            options={{ strokeColor: color, fillColor: `${color}33` }}
          />
        )}
        {zone.type === "polyline" && (
          <Polyline
            path={path}
            options={{ strokeColor: color, strokeWeight: 3 }}
          />
        )}
      </GoogleMap>
    </Paper>
  );
};
