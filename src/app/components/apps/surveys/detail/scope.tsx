"use client";

import React, { useState } from "react";
import { Box, Divider, IconButton, ListItemIcon, Menu, MenuItem, Paper, Stack, Table, TableBody, TableCell, TableHead, TableRow, Tooltip, Typography } from "@mui/material";
import { IconChevronDown, IconChevronRight, IconCurrencyPound, IconDotsVertical, IconEye, IconFileText, IconListDetails } from "@tabler/icons-react";
import Chip from "@/app/components/apps/surveys/shared/SurveyChip";
import { ScopeOfWorks, SurveyDetail, longDate } from "../list/types";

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
export const TotalsCards: React.FC<{ scope: ScopeOfWorks; onVariations: () => void }> = ({ scope, onVariations }) => {
  const vs = scope.variations;
  const byStatus = Object.entries(VO_STATUS)
    .map(([k, m]) => [m.label.toLowerCase(), vs.filter((v) => v.status === k).length] as const)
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
        scope.initial.sow ? `Priced SOW v${scope.initial.sow.version} · approved` : "Priced SOW not issued yet",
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

export const ScopeOfWorksCard: React.FC<{
  s: SurveyDetail;
  scope: ScopeOfWorks;
  openAll: boolean;
  onTab: (t: string) => void;
  /** version 0 = preview (not issued yet) */
  onDoc: (kind: "report" | "sow", version: number) => void;
}> = ({ s, scope, openAll, onTab, onDoc }) => {
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [menu, setMenu] = useState<HTMLElement | null>(null);
  const isOpen = (k: string) => open[k] ?? (openAll && k !== "init");
  const ini = scope.initial;
  const client = s.client_approval;
  return (
    <Paper variant="outlined" sx={{ borderRadius: 2 }} id="scope-of-works">
      <Box sx={{ px: 2, pt: 2 }}>
        <Typography variant="h6" fontWeight={700}>
          Scope of Works
        </Typography>
        <Typography variant="caption" color="textSecondary">
          Initial Scope and every variation, each with its own items, value and approval. Use ⋮ for the actions.
        </Typography>
      </Box>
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
                  (Approved)
                </Typography>
              )}
            </>
          }
          sub={ini.sow ? `Priced SOW v${ini.sow.version} · issued ${longDate(ini.sow.issued_at)}` : "Priced SOW not issued yet"}
          amount={money(ini.total)}
          chips={
            ini.sow ? (
              <>
                <Chip size="small" color="success" label="Approved" />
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
        {scope.variations.map((v) => {
          const st = VO_STATUS[v.status] ?? { label: v.status, color: "default" as const };
          return (
            <SowRow
              key={v.id}
              accent="#7c3aed"
              open={isOpen(String(v.id))}
              onToggle={() => setOpen((o) => ({ ...o, [v.id]: !isOpen(String(v.id)) }))}
              title={
                <>
                  Variation {v.number}{" "}
                  <Typography component="span" variant="caption" sx={{ px: 0.75, py: 0.1, borderRadius: 1, bgcolor: "#f3e8ff", color: "#7c3aed", fontWeight: 700 }}>
                    {v.label}
                  </Typography>
                </>
              }
              sub={`${longDate(v.at)} · ${v.title}`}
              amount={v.total === null ? <Typography component="span" className="f-14" color="textSecondary">Not priced</Typography> : money(v.total)}
              chips={<Chip size="small" color={st.color} label={st.label} />}
              items={v.items}
            >
              <Typography className="f-14" color="textSecondary" sx={{ px: 1, py: 1.5 }}>
                The items of {v.label} show here.
              </Typography>
            </SowRow>
          );
        })}
        {!scope.variations.length && (
          <Typography variant="caption" color="textSecondary">
            No variations yet. A variation lists what the surveyor should check later; the QS (or Admin) then prices and approves it.
          </Typography>
        )}
      </Stack>
    </Paper>
  );
};
