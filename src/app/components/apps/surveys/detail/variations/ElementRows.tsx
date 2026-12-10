"use client";

import React, { useEffect, useState } from "react";
import { Autocomplete, Box, Button, IconButton, InputAdornment, Link, Stack, Table, TableBody, TableCell, TableHead, TableRow, Tooltip, Typography } from "@mui/material";
import { IconCheck, IconPlus, IconTrash, IconX } from "@tabler/icons-react";
import api from "@/utils/axios";
import CustomTextField from "@/app/components/forms/theme-elements/CustomTextField";
import { SearchSelect } from "@/app/components/apps/surveys/shared/SearchSelect";
import { Highlight, matchGroup, queryWords } from "@/app/components/apps/surveys/shared/Highlight";
import { unitLabel, uomOptions, useUnits } from "@/app/components/apps/surveys/shared/units";
import { WARN_TEXT } from "@/app/components/apps/surveys/shared/colors";
import { NhfHit } from "../../settings/templates/types";
import { money } from "../scope";
import { VoArea, plural } from "./types";

// Many rows at once, like Template › Add elements: Area · Group · Element · Work (NHF code or words) · Note for the
// surveyor. In "priced" mode (QS adds priced lines while pricing) the note becomes Quantity · Unit · Rate · Amount.

export type ElRow = {
  key: string;
  id?: number | null;
  /** room node id as text, or "__new" */
  room: string;
  newRoom: string;
  /** node id of the group (the room's own id = in the area) */
  group: number | null;
  /** element name, "" or "__new" */
  el: string;
  newEl: string;
  work: string;
  code: string | null;
  codeInfo: { sheet: string; uom: string | null; rate: number | null } | null;
  ask: string;
  qty: string;
  unit: string;
  rate: string;
  err?: string;
  /** the field the error belongs to: it is shown under that field */
  errAt?: ErrAt;
};
export type ErrAt = "room" | "el" | "work" | "qty" | "rate";

let seq = 0;
export const newRow = (areas: VoArea[], like?: ElRow): ElRow => {
  const room = like?.room ?? (areas[0] ? String(areas[0].node_id) : "__new");
  return {
    key: `r${++seq}`,
    room,
    newRoom: "",
    group: like ? like.group : areas.find((a) => String(a.node_id) === room)?.node_id ?? null,
    el: "",
    newEl: "",
    work: "",
    code: null,
    codeInfo: null,
    ask: "",
    qty: "",
    unit: "it",
    rate: "",
  };
};

/** An item of the variation → an editable row. */
export const rowOf = (
  areas: VoArea[],
  it: { id: number; node_id: number | null; room: string; group: string; element: string; work_name: string; code: string | null; ask: string | null },
): ElRow => {
  const area = areas.find((a) => a.groups.some((g) => g.node_id === it.node_id)) ?? areas.find((a) => a.name.toLowerCase() === it.room.toLowerCase());
  const group = area?.groups.find((g) => g.node_id === it.node_id) ?? area?.groups[0];
  const known = !!group?.elements.includes(it.element);
  return {
    key: `r${++seq}`,
    id: it.id,
    room: area ? String(area.node_id) : "__new",
    newRoom: area ? "" : it.room,
    group: group?.node_id ?? null,
    el: area ? (known ? it.element : "__new") : "__new",
    newEl: area && known ? "" : it.element,
    work: it.work_name,
    code: it.code,
    codeInfo: null,
    ask: it.ask ?? "",
    qty: "",
    unit: "it",
    rate: "",
  };
};

const filled = (r: ElRow) => !!(r.work.trim() || r.code || r.el);
const roomName = (areas: VoArea[], r: ElRow) => (r.room === "__new" ? r.newRoom.trim() : areas.find((a) => String(a.node_id) === r.room)?.name ?? "");
const elName = (r: ElRow) => (r.el === "__new" ? r.newEl.trim() : r.el);

/** Checks the filled rows; returns the API rows, or null (errors are set on the rows). Empty rows are ignored. */
export function checkRows(areas: VoArea[], rows: ElRow[], priced: boolean, setRows: (r: ElRow[]) => void) {
  let bad = 0;
  const next = rows.map((r) => {
    if (!filled(r)) return { ...r, err: "", errAt: undefined };
    const [err, errAt]: [string, ErrAt | undefined] = !roomName(areas, r)
      ? ["Choose or type the area", "room"]
      : !elName(r)
        ? ["Choose or type the element", "el"]
        : !r.work.trim()
          ? ["Enter the work, or search an NHF code", "work"]
          : priced && !(Number(r.qty) > 0)
            ? ["Enter a quantity above 0", "qty"]
            : priced && r.rate !== "" && Number.isNaN(Number(r.rate))
              ? ["Enter a valid rate", "rate"]
              : ["", undefined];
    if (err) bad++;
    return { ...r, err, errAt };
  });
  setRows(next);
  if (bad) return null;
  return next.filter(filled).map((r) => ({
    id: r.id ?? null,
    node_id: r.room === "__new" ? null : r.group ?? Number(r.room),
    room_name: roomName(areas, r),
    element_name: elName(r),
    work_name: r.work.trim(),
    code: r.code ?? "",
    ask: r.ask.trim(),
    ...(priced ? { qty: Number(r.qty), unit: r.unit, rate: r.rate === "" ? null : Number(r.rate) } : {}),
  }));
}

export const filledCount = (rows: ElRow[]) => rows.filter(filled).length;

/** No line filled in: the message goes under the Work field of the first row. */
export const markEmpty = (rows: ElRow[], text: string): ElRow[] => rows.map((r, i) => (i === 0 ? { ...r, err: text, errAt: "work" } : r));

/** error / helperText of one field of a row (the row's error is shown under the field it belongs to). */
const fieldErr = (r: ElRow, at: ErrAt) => (r.err && r.errAt === at ? { error: true, helperText: r.err } : {});

// ---------- the Work cell: type words or a code; pick an NHF code to fill it ----------
const WorkCell: React.FC<{ row: ElRow; priced: boolean; onChange: (patch: Partial<ElRow>) => void; onEnter: () => void }> = ({ row, priced, onChange, onEnter }) => {
  const [hits, setHits] = useState<NhfHit[]>([]);
  const [loading, setLoading] = useState(false);
  const [focus, setFocus] = useState(false);
  const q = row.work.trim();
  useEffect(() => {
    if (!focus || row.code || q.length < 2) return setHits([]);
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await api.get(`nhf-rates/search?${new URLSearchParams({ q, limit: "8" })}`);
        setHits(res.data.data);
      } catch {
        setHits([]);
      }
      setLoading(false);
    }, 300);
    return () => clearTimeout(t);
  }, [q, focus, row.code]);
  const words = queryWords(q);
  return (
    <Box>
      <Autocomplete<NhfHit, false, false, true>
        freeSolo
        size="small"
        options={hits}
        filterOptions={(x) => x}
        loading={loading}
        inputValue={row.work}
        value={null}
        open={focus && !row.code && q.length >= 2 && (loading || hits.length > 0)}
        onInputChange={(_, v, reason) => reason === "input" && onChange({ work: v, err: "" })}
        onChange={(_, v) => {
          if (!v || typeof v === "string") return;
          const name = (v.short_name ?? v.code).trim();
          onChange({
            code: v.code,
            codeInfo: { sheet: v.sheet_name, uom: v.uom, rate: v.rate },
            work: name.charAt(0).toUpperCase() + name.slice(1),
            ...(priced ? { unit: v.uom || row.unit, rate: v.rate === null ? row.rate : String(v.rate) } : {}),
            err: "",
          });
        }}
        getOptionLabel={(o) => (typeof o === "string" ? o : `${o.code} · ${o.short_name ?? ""}`)}
        getOptionKey={(o) => (typeof o === "string" ? o : `${o.sheet_id}-${o.code}`)}
        groupBy={words.length > 1 ? matchGroup : undefined}
        renderOption={(props, o) => {
          const { key: _k, ...rest } = props as any;
          return (
            <Box component="li" key={`${o.sheet_id}-${o.code}`} {...rest}>
              <Box flex={1} minWidth={0}>
                <Typography className="f-14" fontWeight={600}>
                  <Highlight text={o.code} words={words} /> · <Highlight text={o.short_name} words={words} />
                </Typography>
                <Typography variant="caption" color="textSecondary">
                  {unitLabel(o.uom)} · {money(o.rate)} · {o.sheet_name}
                </Typography>
              </Box>
            </Box>
          );
        }}
        renderInput={(params) => (
          <CustomTextField
            {...params}
            {...fieldErr(row, "work")}
            placeholder="NHF code or words, e.g. 4328 carpet"
            onFocus={() => setFocus(true)}
            onBlur={() => setFocus(false)}
            onKeyDown={(e: React.KeyboardEvent) => {
              if (e.key === "Enter" && !(focus && hits.length && !row.code)) {
                e.preventDefault();
                onEnter();
              }
            }}
          />
        )}
      />
      {row.code ? (
        <Stack direction="row" spacing={0.5} alignItems="center" mt={0.5}>
          <IconCheck size={12} color="#13A574" />
          <Typography variant="caption" color="textSecondary" noWrap>
            {row.code}
            {row.codeInfo ? ` · ${row.codeInfo.sheet} · ${unitLabel(row.codeInfo.uom)}` : ""}
          </Typography>
          <Tooltip title="Remove the code">
            <IconButton size="small" sx={{ p: 0.25 }} onClick={() => onChange({ code: null, codeInfo: null })}>
              <IconX size={12} />
            </IconButton>
          </Tooltip>
        </Stack>
      ) : q && !hits.length && !loading ? (
        <Typography variant="caption" color="textSecondary" display="block" mt={0.5}>
          {priced ? "No NHF code · type the rate (star rate)" : "No NHF code · the QS adds it when pricing"}
        </Typography>
      ) : null}
    </Box>
  );
};

export const ElementRows: React.FC<{ areas: VoArea[]; rows: ElRow[]; setRows: (r: ElRow[]) => void; priced?: boolean; uplift?: number; editing?: boolean }> = ({
  areas,
  rows,
  setRows,
  priced = false,
  uplift = 0,
  editing = false,
}) => {
  const { codes } = useUnits();
  const set = (i: number, patch: Partial<ElRow>) => setRows(rows.map((r, k) => (k === i ? { ...r, ...patch } : r)));
  const add = () => setRows([...rows, newRow(areas, rows[rows.length - 1])]);
  const roomOptions = [...areas.map((a) => ({ value: String(a.node_id), label: a.name })), { value: "__new", label: "+ New area…" }];

  return (
    <Box>
      <Box sx={{ overflowX: "auto", border: 1, borderColor: "divider", borderRadius: 2 }}>
        <Table size="small" sx={{ minWidth: priced ? 1080 : 980, "& td": { verticalAlign: "top", py: 1 } }}>
          <TableHead>
            <TableRow>
              <TableCell sx={{ width: 36 }} />
              <TableCell sx={{ width: "14%", fontWeight: 600 }}>Area *</TableCell>
              <TableCell sx={{ width: "15%", fontWeight: 600 }}>Group</TableCell>
              <TableCell sx={{ width: "17%", fontWeight: 600 }}>Element *</TableCell>
              <TableCell sx={{ fontWeight: 600 }}>Work · NHF code *</TableCell>
              {priced ? (
                <>
                  <TableCell sx={{ width: 90, fontWeight: 600 }}>Qty *</TableCell>
                  <TableCell sx={{ width: 110, fontWeight: 600 }}>Unit</TableCell>
                  <TableCell sx={{ width: 110, fontWeight: 600 }}>Rate (£)</TableCell>
                  <TableCell sx={{ width: 90, fontWeight: 600 }} align="right">
                    Amount
                  </TableCell>
                </>
              ) : (
                <TableCell sx={{ width: "19%", fontWeight: 600 }}>Note for the surveyor</TableCell>
              )}
              <TableCell sx={{ width: 44 }} />
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map((r, i) => {
              const area = areas.find((a) => String(a.node_id) === r.room);
              const groups = area?.groups ?? [];
              const hasGroups = groups.length > 1;
              const g = groups.find((x) => x.node_id === r.group) ?? groups[0];
              const els = g?.elements ?? [];
              const elOptions = [...els.map((e) => ({ value: e, label: e })), ...(r.el && r.el !== "__new" && !els.includes(r.el) ? [{ value: r.el, label: r.el }] : []), { value: "__new", label: "+ New element…" }];
              const q = Number(r.qty);
              const rt = r.rate === "" ? null : Number(r.rate);
              const amount = priced && q > 0 && rt !== null && !Number.isNaN(rt) ? Math.round(q * rt * (1 + uplift / 100) * 100) / 100 : null;
              return (
                <React.Fragment key={r.key}>
                  <TableRow sx={{ bgcolor: r.err ? "#fff5f5" : undefined }}>
                    <TableCell sx={{ color: "text.secondary", pt: "14px !important" }}>
                      {i + 1}
                      {editing && !r.id && (
                        <Typography variant="caption" color="primary" display="block" fontWeight={600}>
                          new
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell>
                      <SearchSelect
                        options={roomOptions}
                        value={r.room}
                        clearable={false}
                        {...(r.room === "__new" ? {} : fieldErr(r, "room"))}
                        onChange={(v) => {
                          const a = areas.find((x) => String(x.node_id) === v);
                          set(i, { room: v ?? "__new", group: a?.node_id ?? null, el: "", newEl: "", err: "" });
                        }}
                      />
                      {r.room === "__new" && (
                        <CustomTextField fullWidth size="small" sx={{ mt: 0.75 }} placeholder="Area name" {...fieldErr(r, "room")} value={r.newRoom} onChange={(e: any) => set(i, { newRoom: e.target.value.slice(0, 191), err: "" })} />
                      )}
                    </TableCell>
                    <TableCell>
                      {hasGroups ? (
                        <SearchSelect
                          options={groups.map((x) => ({ value: String(x.node_id), label: x.path || "In the area" }))}
                          value={String(g?.node_id ?? "")}
                          clearable={false}
                          onChange={(v) => set(i, { group: v ? Number(v) : null, el: "", newEl: "" })}
                        />
                      ) : (
                        <Typography variant="caption" color="textSecondary" sx={{ display: "block", pt: 1 }}>
                          No groups
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell>
                      {r.room === "__new" ? (
                        <CustomTextField fullWidth size="small" placeholder="Element name" {...fieldErr(r, "el")} value={r.newEl} onChange={(e: any) => set(i, { el: "__new", newEl: e.target.value.slice(0, 255), err: "" })} />
                      ) : (
                        <>
                          <SearchSelect options={elOptions} value={r.el} placeholder="Choose…" clearable={false} {...(r.el === "__new" ? {} : fieldErr(r, "el"))} onChange={(v) => set(i, { el: v ?? "", err: "" })} />
                          {r.el === "__new" && (
                            <CustomTextField fullWidth size="small" sx={{ mt: 0.75 }} placeholder="Element name" {...fieldErr(r, "el")} value={r.newEl} onChange={(e: any) => set(i, { newEl: e.target.value.slice(0, 255), err: "" })} />
                          )}
                        </>
                      )}
                    </TableCell>
                    <TableCell>
                      <WorkCell row={r} priced={priced} onChange={(p) => set(i, p)} onEnter={add} />
                    </TableCell>
                    {priced ? (
                      <>
                        <TableCell>
                          <CustomTextField
                            fullWidth
                            size="small"
                            placeholder="Qty"
                            {...fieldErr(r, "qty")}
                            value={r.qty}
                            inputProps={{ inputMode: "decimal" }}
                            onChange={(e: any) => /^\d{0,8}(\.\d{0,3})?$/.test(e.target.value) && set(i, { qty: e.target.value, err: "" })}
                          />
                        </TableCell>
                        <TableCell>
                          <SearchSelect options={uomOptions(codes, r.unit)} value={r.unit} clearable={false} onChange={(v) => v && set(i, { unit: v })} />
                        </TableCell>
                        <TableCell>
                          <CustomTextField
                            fullWidth
                            size="small"
                            placeholder="Rate"
                            {...fieldErr(r, "rate")}
                            value={r.rate}
                            inputProps={{ inputMode: "decimal" }}
                            onChange={(e: any) => /^\d{0,8}(\.\d{0,4})?$/.test(e.target.value) && set(i, { rate: e.target.value, err: "" })}
                            slotProps={{ input: { startAdornment: <InputAdornment position="start">£</InputAdornment> } }}
                          />
                        </TableCell>
                        <TableCell align="right" sx={{ pt: "14px !important", fontWeight: 700 }}>
                          {amount === null ? "–" : money(amount)}
                        </TableCell>
                      </>
                    ) : (
                      <TableCell>
                        <CustomTextField fullWidth size="small" placeholder="Optional" value={r.ask} onChange={(e: any) => set(i, { ask: e.target.value.slice(0, 2000) })} />
                      </TableCell>
                    )}
                    <TableCell>
                      <Tooltip title="Remove this row">
                        <span>
                          <IconButton size="small" color="error" disabled={rows.length < 2} onClick={() => setRows(rows.filter((_, k) => k !== i))} aria-label={`Remove row ${i + 1}`}>
                            <IconTrash size={16} />
                          </IconButton>
                        </span>
                      </Tooltip>
                    </TableCell>
                  </TableRow>
                </React.Fragment>
              );
            })}
          </TableBody>
        </Table>
      </Box>
      <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} alignItems={{ sm: "center" }} mt={1}>
        <Button size="small" variant="outlined" startIcon={<IconPlus size={14} />} onClick={add}>
          Add row
        </Button>
        <Typography variant="caption" color="textSecondary" flex={1}>
          Search an NHF code or words and pick it, or type your own work. Press <b>Enter</b> for a new row.
          {priced ? ` Amounts include the ${uplift}% project uplift.` : ""}
        </Typography>
        <Typography variant="caption" fontWeight={600} sx={{ color: filledCount(rows) ? "text.primary" : WARN_TEXT }}>
          {plural(filledCount(rows), priced ? "line" : "element")}
        </Typography>
      </Stack>
      {!areas.length && (
        <Link component="span" variant="caption" color="textSecondary">
          This survey has no areas yet: use + New area.
        </Link>
      )}
    </Box>
  );
};
