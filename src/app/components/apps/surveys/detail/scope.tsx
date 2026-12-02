"use client";

import React, { useState } from "react";
import { Box, Button, Divider, IconButton, ListItemIcon, Menu, MenuItem, Paper, Stack, Table, TableBody, TableCell, TableHead, TableRow, Tooltip, Typography } from "@mui/material";
import {
  IconArrowBackUp,
  IconArrowsExchange,
  IconBan,
  IconCheck,
  IconChevronDown,
  IconChevronRight,
  IconCurrencyPound,
  IconDotsVertical,
  IconEdit,
  IconEye,
  IconFileText,
  IconListDetails,
  IconPlus,
  IconSend,
  IconTrash,
  IconUser,
} from "@tabler/icons-react";
import Chip from "@/app/components/apps/surveys/shared/SurveyChip";
import { ScopeOfWorks, ScopeVariation, SurveyDetail, longDate } from "../list/types";
import { VoAction } from "./variations/types";

// Survey page (office): the totals cards above the tabs, and the Scope of Works card on the Overview tab —
// the Initial Scope and every variation, each with its own items, value and approval (same as the demo).

export const money = (n?: number | null) =>
  n === null || n === undefined ? "–" : (n < 0 ? "−£" : "£") + Math.abs(n).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const VO_STATUS: Record<string, { label: string; color: "default" | "primary" | "secondary" | "success" | "warning" }> = {
  draft: { label: "Draft", color: "default" },
  surveyor: { label: "With surveyor", color: "primary" },
  review: { label: "QS review", color: "secondary" },
  approved: { label: "Approved", color: "success" },
};

const IconBox: React.FC<{ tone: string; bg: string; children: React.ReactNode }> = ({ tone, bg, children }) => (
  <Box sx={{ width: 42, height: 42, borderRadius: 2, bgcolor: bg, color: tone, display: "grid", placeItems: "center", flexShrink: 0 }}>{children}</Box>
);

/** Total Initial Scope · Total VOs · Variations */
export const TotalsCards: React.FC<{ scope: ScopeOfWorks; onVariations: () => void; reopened?: boolean }> = ({ scope, onVariations, reopened = false }) => {
  const vs = scope.variations;
  const byStatus = Object.entries(VO_STATUS)
    .map(([k, m]) => [m.label.toLowerCase().replace(/\bqs\b/, "QS"), vs.filter((v) => v.status === k).length] as const)
    .filter(([, n]) => n)
    .map(([l, n]) => `${n} ${l}`)
    .join(" · ");
  const card = (icon: React.ReactNode, label: string, value: React.ReactNode, sub: React.ReactNode, onClick?: () => void) => (
    <Paper
      variant="outlined"
      onClick={onClick}
      sx={{ p: 2, borderRadius: 2, display: "flex", gap: 1.5, alignItems: "center", cursor: onClick ? "pointer" : "default", "&:hover": onClick ? { borderColor: "primary.main" } : undefined }}
    >
      {icon}
      <Box minWidth={0}>
        <Typography variant="caption" color="textSecondary" fontWeight={600}>
          {label}
        </Typography>
        <Typography variant="h5" fontWeight={700} lineHeight={1.2}>
          {value}
        </Typography>
        <Typography variant="caption" color="textSecondary" display="block">
          {sub}
        </Typography>
      </Box>
    </Paper>
  );
  return (
    <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", md: "repeat(3, 1fr)" } }}>
      {card(
        <IconBox tone="#13A574" bg="#E6FFFA"><IconFileText size={20} /></IconBox>,
        "Total Initial Scope",
        money(scope.initial.total),
        // after Reopen review the issued SOW is no longer the approved one: say so (approving again issues the next version)
        scope.initial.sow
          ? reopened
            ? `Review reopened · Priced SOW v${scope.initial.sow.version} is replaced when approved again`
            : `Priced SOW v${scope.initial.sow.version} · approved`
          : "Priced SOW not issued yet",
      )}
      {card(
        <IconBox tone="#7c3aed" bg="#f3e8ff"><IconCurrencyPound size={20} /></IconBox>,
        "Total VOs",
        money(scope.totals.vos_total),
        `${money(scope.totals.vos_approved)} approved`,
      )}
      {card(
        <IconBox tone="#2563eb" bg="#e8eefc"><IconListDetails size={20} /></IconBox>,
        "Variations",
        vs.length,
        <>
          {byStatus || "None yet"}
          {vs.length > 0 && (
            <Typography component="span" variant="caption" color="primary" fontWeight={600} display="block">
              Click to view details
            </Typography>
          )}
        </>,
        vs.length ? onVariations : undefined,
      )}
    </Box>
  );
};

const AreaTable: React.FC<{ areas: ScopeOfWorks["initial"]["areas"]; priced: boolean }> = ({ areas, priced }) => {
  if (!areas.length)
    return (
      <Typography className="f-14" color="textSecondary" sx={{ px: 1, py: 1.5 }}>
        No items yet.
      </Typography>
    );
  const total = Math.round(areas.reduce((a, g) => a + g.value, 0) * 100) / 100;
  const n = areas.reduce((a, g) => a + g.items, 0);
  return (
    <Table size="small">
      <TableHead>
        <TableRow>
          <TableCell sx={{ fontWeight: 600 }}>Area / discipline</TableCell>
          <TableCell sx={{ fontWeight: 600 }}>Description (summary)</TableCell>
          <TableCell align="right" sx={{ fontWeight: 600 }}>Items</TableCell>
          <TableCell align="right" sx={{ fontWeight: 600 }}>Value</TableCell>
        </TableRow>
      </TableHead>
      <TableBody>
        {areas.map((g) => (
          <TableRow key={g.room}>
            <TableCell sx={{ fontWeight: 600 }}>{g.room}</TableCell>
            <TableCell sx={{ color: "text.secondary" }}>{g.summary}</TableCell>
            <TableCell align="right">{g.items}</TableCell>
            <TableCell align="right">{priced ? money(g.value) : "–"}</TableCell>
          </TableRow>
        ))}
        <TableRow sx={{ "& td": { fontWeight: 700, borderBottom: 0 } }}>
          <TableCell colSpan={2}>Total</TableCell>
          <TableCell align="right">{n}</TableCell>
          <TableCell align="right">{priced ? money(total) : "–"}</TableCell>
        </TableRow>
      </TableBody>
    </Table>
  );
};

/** One row of the Scope of Works: a header line that opens to show the items by area. */
const SowRow: React.FC<{
  open: boolean;
  onToggle: () => void;
  title: React.ReactNode;
  sub: string;
  amount: React.ReactNode;
  chips: React.ReactNode;
  items: number;
  menu?: React.ReactNode;
  children: React.ReactNode;
  accent: string;
}> = ({ open, onToggle, title, sub, amount, chips, items, menu, children, accent }) => (
  <Paper variant="outlined" sx={{ borderRadius: 2, overflow: "hidden", borderLeft: `3px solid ${accent}` }}>
    <Stack direction="row" alignItems="center" gap={1.5} sx={{ px: 1.5, py: 1.25, flexWrap: "wrap" }}>
      <Stack direction="row" alignItems="center" gap={1.25} onClick={onToggle} sx={{ cursor: "pointer", flex: "1 1 260px", minWidth: 0 }} aria-expanded={open}>
        {open ? <IconChevronDown size={16} /> : <IconChevronRight size={16} />}
        <IconBox tone="#5A6A85" bg="#f4f6f8"><IconFileText size={18} /></IconBox>
        <Box minWidth={0}>
          <Typography className="f-14" fontWeight={700} noWrap>
            {title}
          </Typography>
          <Typography variant="caption" color="textSecondary" noWrap display="block">
            {sub}
          </Typography>
        </Box>
      </Stack>
      <Typography className="f-14" fontWeight={700} sx={{ minWidth: 90, textAlign: "right" }}>
        {amount}
      </Typography>
      <Stack direction="row" gap={0.75} alignItems="center">
        {chips}
      </Stack>
      <Typography variant="caption" color="textSecondary" sx={{ minWidth: 56, textAlign: "right" }}>
        {items} {items === 1 ? "item" : "items"}
      </Typography>
      {menu}
    </Stack>
    {open && <Box sx={{ px: 1.5, pb: 1.5, borderTop: 1, borderColor: "divider" }}>{children}</Box>}
  </Paper>
);

/** A variation row: status, value, the items by area, and every action of the variation in its ⋮ menu. */
const VoRow: React.FC<{ v: ScopeVariation; open: boolean; onToggle: () => void; onOpenVo: (id: number, action?: VoAction) => void }> = ({ v, open, onToggle, onOpenVo }) => {
  const [menu, setMenu] = useState<HTMLElement | null>(null);
  const st = VO_STATUS[v.status] ?? { label: v.status, color: "default" as const };
  const go = (action?: VoAction) => {
    setMenu(null);
    onOpenVo(v.id, action);
  };
  const item = (icon: React.ReactNode, label: string, action?: VoAction, danger = false) => (
    <MenuItem key={label} onClick={() => go(action)} sx={danger ? { color: "error.main" } : undefined}>
      <ListItemIcon sx={danger ? { color: "error.main" } : undefined}>{icon}</ListItemIcon>
      {label}
    </MenuItem>
  );
  const items: React.ReactNode[] = [
    item(<IconEye size={18} />, v.status === "draft" ? "View & edit details" : v.status === "review" ? "View details & price" : "View details"),
  ];
  if (v.status === "draft")
    items.push(
      item(<IconEdit size={18} />, "Add or edit elements", "elements"),
      item(<IconBan size={18} />, "Omit from Initial Scope", "omit"),
      item(<IconSend size={18} />, `Send to ${v.surveyor}`, "send"),
    );
  if (v.can_recall) items.push(item(<IconUser size={18} />, "Change surveyor", "surveyor"), item(<IconArrowBackUp size={18} />, "Recall to draft (edit the list)", "recall"));
  if (v.status === "review") {
    if (v.to_price) items.push(item(<IconCheck size={18} />, "Confirm all with a rate", "confirm_all"));
    items.push(
      item(<IconPlus size={18} />, "Add priced line", "priced"),
      item(<IconBan size={18} />, "Omit from Initial Scope", "omit"),
      item(<IconArrowsExchange size={18} />, "Send back to surveyor", "rework"),
      item(<IconCheck size={18} />, "Approve variation", "approve"),
    );
  }
  if (v.status === "approved") items.push(v.client_approved ? item(<IconArrowBackUp size={18} />, "Undo client approval", "client_undo") : item(<IconCheck size={18} />, "Mark client approved", "client"));
  items.push(item(<IconFileText size={18} />, "View PDF", "pdf"));
  if (v.status === "draft") items.push(<Divider key="sep" />, item(<IconTrash size={18} />, "Delete draft", "delete", true));
  const sub = [
    longDate(v.at),
    v.title,
    v.status === "surveyor" ? `with ${v.surveyor} · ${v.checked.done} / ${v.checked.total} checked` : v.status === "review" && v.to_price ? `${v.to_price} to price` : "",
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <SowRow
      accent="#7c3aed"
      open={open}
      onToggle={onToggle}
      title={
        <>
          Variation {v.number}{" "}
          <Typography component="span" variant="caption" sx={{ px: 0.75, py: 0.1, borderRadius: 1, bgcolor: "#f3e8ff", color: "#7c3aed", fontWeight: 700 }}>
            {v.label}
          </Typography>
        </>
      }
      sub={sub}
      amount={
        v.priced ? (
          <Box component="span" sx={{ color: v.total < 0 ? "error.main" : undefined }}>
            {money(v.total)}
          </Box>
        ) : (
          <Typography component="span" className="f-14" color="textSecondary">
            Not priced
          </Typography>
        )
      }
      chips={
        <>
          <Chip size="small" color={st.color} label={st.label} />
          {v.status === "approved" && <Chip size="small" variant="outlined" color={v.client_approved ? "success" : "warning"} label={v.client_approved ? "Client approved" : "Awaiting client"} />}
        </>
      }
      items={v.items}
      menu={
        <>
          <Tooltip title="Actions">
            <IconButton size="small" onClick={(e) => setMenu(e.currentTarget)} aria-haspopup="menu">
              <IconDotsVertical size={18} />
            </IconButton>
          </Tooltip>
          <Menu anchorEl={menu} open={!!menu} onClose={() => setMenu(null)}>
            {items}
          </Menu>
        </>
      }
    >
      {v.description && (
        <Typography variant="body2" color="textSecondary" sx={{ px: 1, pt: 1 }}>
          {v.description}
        </Typography>
      )}
      <AreaTable areas={v.areas} priced={v.priced} />
      {!v.priced && v.areas.length > 0 && (
        <Typography variant="caption" color="textSecondary" sx={{ px: 1 }}>
          Priced after the surveyor’s check.
        </Typography>
      )}
    </SowRow>
  );
};

export const ScopeOfWorksCard: React.FC<{
  s: SurveyDetail;
  scope: ScopeOfWorks;
  openAll: boolean;
  onTab: (t: string) => void;
  /** version 0 = preview (not issued yet) */
  onDoc: (kind: "report" | "sow", version: number) => void;
  onOpenVo: (id: number, action?: VoAction) => void;
  onNewVo: () => void;
}> = ({ s, scope, openAll, onTab, onDoc, onOpenVo, onNewVo }) => {
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [menu, setMenu] = useState<HTMLElement | null>(null);
  const isOpen = (k: string) => open[k] ?? (openAll && k !== "init");
  const ini = scope.initial;
  const client = s.client_approval;
  // a survey approved before and now back in QS review (Reopen review)
  const reopened = !!ini.sow && s.status !== "completed";
  return (
    <Paper variant="outlined" sx={{ borderRadius: 2 }} id="scope-of-works">
      <Stack direction={{ xs: "column", sm: "row" }} spacing={1} alignItems={{ sm: "center" }} sx={{ px: 2, pt: 2 }}>
        <Box flex={1}>
          <Typography variant="h6" fontWeight={700}>
            Scope of Works
          </Typography>
          <Typography variant="caption" color="textSecondary">
            Initial Scope and every variation, each with its own items, value and approval. Use ⋮ for the actions.
          </Typography>
        </Box>
        <Tooltip title="List what the surveyor should check, then send it to the app">
          <Button variant="contained" startIcon={<IconPlus size={16} />} onClick={onNewVo}>
            Add Variation
          </Button>
        </Tooltip>
      </Stack>
      <Stack
        direction="row"
        flexWrap="wrap"
        columnGap={2}
        rowGap={0.5}
        alignItems="center"
        sx={{ mx: 2, mt: 1.5, px: 1.5, py: 1, bgcolor: "#f8fafc", borderRadius: 1.5, "& b": { fontWeight: 700 } }}
      >
        <Typography className="f-14">
          Initial Scope: <b>{money(ini.total)}</b>
        </Typography>
        <Typography className="f-14">
          Total VOs: <b>{money(scope.totals.vos_total)}</b>
        </Typography>
        <Typography className="f-14">
          Variations: <b>{scope.variations.length}</b>
        </Typography>
        <Typography className="f-14" sx={{ ml: "auto" }}>
          Current total (Initial + approved VOs): <b>{money(scope.totals.current)}</b>
        </Typography>
      </Stack>
      <Stack spacing={1.25} sx={{ p: 2 }}>
        <SowRow
          accent="#13A574"
          open={isOpen("init")}
          onToggle={() => setOpen((o) => ({ ...o, init: !isOpen("init") }))}
          title={
            <>
              Initial Scope of Works{" "}
              {ini.sow && (
                <Typography component="span" className="f-14" color="textSecondary" fontWeight={400}>
                  {reopened ? "(Review reopened)" : "(Approved)"}
                </Typography>
              )}
            </>
          }
          sub={
            ini.sow
              ? reopened
                ? `Priced SOW v${ini.sow.version} (issued ${longDate(ini.sow.issued_at)}) · the QS is changing it; approving again issues v${ini.sow.version + 1}`
                : `Priced SOW v${ini.sow.version} · issued ${longDate(ini.sow.issued_at)}`
              : "Priced SOW not issued yet"
          }
          amount={money(ini.total)}
          chips={
            ini.sow ? (
              <>
                {reopened ? <Chip size="small" color="warning" label="Review reopened" /> : <Chip size="small" color="success" label="Approved" />}
                {client && <Chip size="small" color={client.approved ? "success" : "warning"} variant="outlined" label={client.approved ? "Client approved" : "Awaiting client"} />}
              </>
            ) : (
              <Chip size="small" variant="outlined" label="Not issued" />
            )
          }
          items={ini.items}
          menu={
            <>
              <Tooltip title="Actions">
                <IconButton size="small" onClick={(e) => setMenu(e.currentTarget)} aria-haspopup="menu">
                  <IconDotsVertical size={18} />
                </IconButton>
              </Tooltip>
              <Menu anchorEl={menu} open={!!menu} onClose={() => setMenu(null)}>
                <MenuItem
                  onClick={() => {
                    setMenu(null);
                    onDoc("sow", ini.sow?.version ?? 0);
                  }}
                >
                  <ListItemIcon><IconEye size={18} /></ListItemIcon>
                  View Priced SOW{ini.sow ? ` v${ini.sow.version}` : ""}
                </MenuItem>
                <MenuItem
                  onClick={() => {
                    setMenu(null);
                    onDoc("report", ini.report?.version ?? 0);
                  }}
                >
                  <ListItemIcon><IconFileText size={18} /></ListItemIcon>
                  View Photo Survey Report{ini.report ? ` v${ini.report.version}` : ""}
                </MenuItem>
                <Divider />
                <MenuItem
                  onClick={() => {
                    setMenu(null);
                    onTab("qs");
                  }}
                >
                  <ListItemIcon><IconCurrencyPound size={18} /></ListItemIcon>
                  Open QS pricing
                </MenuItem>
              </Menu>
            </>
          }
        >
          <AreaTable areas={ini.areas} priced />
        </SowRow>
        {scope.variations.map((v) => (
          <VoRow key={v.id} v={v} open={isOpen(String(v.id))} onToggle={() => setOpen((o) => ({ ...o, [v.id]: !isOpen(String(v.id)) }))} onOpenVo={onOpenVo} />
        ))}
        {!scope.variations.length && (
          <Typography variant="caption" color="textSecondary">
            No variations yet. <b>Add Variation</b>: list what the surveyor should check and send it; the surveyor checks it in the app, then the QS (or Admin) prices and approves it.
          </Typography>
        )}
      </Stack>
    </Paper>
  );
};
