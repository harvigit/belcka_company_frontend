'use client';
import React, {useState} from 'react';
import {Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Table, TableBody, TableCell, TableHead, TableRow, Typography} from '@mui/material';
import toast from 'react-hot-toast';
import api from '@/utils/axios';
import {money, toPence} from '../shared/lib';

// Minimal CSV reader: commas, quoted fields with "" escapes, CRLF or LF.
const parseCsv = (text: string): string[][] => {
    const rows: string[][] = [];
    let row: string[] = [];
    let field = '';
    let quoted = false;
    for (let i = 0; i < text.length; i++) {
        const c = text[i];
        if (quoted) {
            if (c === '"' && text[i + 1] === '"') (field += '"'), i++;
            else if (c === '"') quoted = false;
            else field += c;
        } else if (c === '"') quoted = true;
        else if (c === ',') row.push(field), (field = '');
        else if (c === '\n' || c === '\r') {
            if (c === '\r' && text[i + 1] === '\n') i++;
            row.push(field), rows.push(row), (row = []), (field = '');
        } else field += c;
    }
    if (field || row.length) row.push(field), rows.push(row);
    return rows.filter((r) => r.some((x) => x.trim()));
};

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

// 2026-01-31, or day first as Excel re-saves it: 31/01/2026, 31-01-26, 31.01.2026, 31-Jan-26, 31 January 2026.
const isoDate = (s: string) => {
    const t = s.trim();
    let y: number, mo: number, d: number;
    let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (m) [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
    else if ((m = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/))) [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
    else if ((m = t.match(/^(\d{1,2})[\s/.-]([a-z]{3,9})[\s/.-](\d{2}|\d{4})$/i))) {
        [d, mo, y] = [Number(m[1]), MONTHS.indexOf(m[2].slice(0, 3).toLowerCase()) + 1, Number(m[3])];
    } else return null;
    if (y < 100) y += 2000;
    const date = new Date(Date.UTC(y, mo - 1, d));
    if (!mo || date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) return null;
    return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
};

const COLUMNS = ['invoice_no', 'customer', 'issue_date', 'due_date', 'net', 'vat', 'description', 'po_number'];

type Row = {invoice_no: string; customer_id: number; customer: string; issue_date: string; due_date?: string; net_pence: number; vat_pence: number; description?: string; po_number?: string};

const ImportDialog = ({open, onClose, onDone, customers}: {open: boolean; onClose: () => void; onDone: () => void; customers: {id: number; name: string}[]}) => {
    const [rows, setRows] = useState<Row[]>([]);
    const [errors, setErrors] = useState<string[]>([]);
    const [busy, setBusy] = useState(false);

    const read = async (file: File) => {
        const data = parseCsv(await file.text());
        const header = data.shift()?.map((h) => h.trim().toLowerCase().replace(/\s+/g, '_')) ?? [];
        const missing = ['invoice_no', 'customer', 'issue_date', 'net', 'vat'].filter((c) => !header.includes(c));
        if (missing.length) {
            setRows([]);
            setErrors([`Missing columns: ${missing.join(', ')}. Expected: ${COLUMNS.join(', ')}.`]);
            return;
        }
        const col = (r: string[], name: string) => (r[header.indexOf(name)] ?? '').trim();
        const out: Row[] = [];
        const errs: string[] = [];
        data.forEach((r, i) => {
            const n = i + 2;
            const name = col(r, 'customer');
            const customer = customers.find((c) => c.name.toLowerCase() === name.toLowerCase());
            const issue = isoDate(col(r, 'issue_date'));
            const due = col(r, 'due_date') ? isoDate(col(r, 'due_date')) : undefined;
            const net = toPence(col(r, 'net'));
            const vat = toPence(col(r, 'vat') || '0');
            if (!col(r, 'invoice_no')) errs.push(`Row ${n}: invoice number missing.`);
            else if (!customer) errs.push(`Row ${n}: customer "${name}" not found. Add it in Customers first.`);
            else if (!issue || due === null) errs.push(`Row ${n}: dates must be day first, like 31/01/2026, or 2026-01-31.`);
            else if (net === null || vat === null) errs.push(`Row ${n}: net and VAT must be amounts like 1200.00.`);
            else
                out.push({
                    invoice_no: col(r, 'invoice_no'),
                    customer_id: customer.id,
                    customer: customer.name,
                    issue_date: issue,
                    ...(due && {due_date: due}),
                    net_pence: net,
                    vat_pence: vat,
                    description: col(r, 'description') || undefined,
                    po_number: col(r, 'po_number') || undefined,
                });
        });
        setRows(out);
        setErrors(errs);
    };

    const submit = async () => {
        setBusy(true);
        try {
            const res = await api.post('paypilot/invoices/import', {rows: rows.map(({customer, ...r}) => r)});
            toast.success(res.data.message);
            setRows([]);
            onDone();
        } catch {
            // shown by the interceptor
        } finally {
            setBusy(false);
        }
    };

    return (
        <Dialog open={open} onClose={() => !busy && onClose()} fullWidth maxWidth="md">
            <DialogTitle>Import previous invoices</DialogTitle>
            <DialogContent>
                <Typography variant="body2" color="text.secondary" mb={2}>
                    CSV with columns: {COLUMNS.join(', ')}. Amounts in pounds. They are added as sent invoices so payments can be allocated to them; no email is sent.
                </Typography>
                <Button variant="outlined" component="label">
                    Choose CSV
                    <input hidden type="file" accept=".csv,text/csv" onChange={(e) => e.target.files?.[0] && read(e.target.files[0])} />
                </Button>
                {errors.length > 0 && (
                    <Alert severity="error" sx={{mt: 2}}>
                        {errors.slice(0, 10).map((e) => (
                            <div key={e}>{e}</div>
                        ))}
                        {errors.length > 10 && <div>…and {errors.length - 10} more</div>}
                    </Alert>
                )}
                {rows.length > 0 && (
                    <Box sx={{mt: 2, maxHeight: 320, overflow: 'auto'}}>
                        <Table size="small" stickyHeader>
                            <TableHead>
                                <TableRow>
                                    <TableCell>Invoice</TableCell>
                                    <TableCell>Customer</TableCell>
                                    <TableCell>Issued</TableCell>
                                    <TableCell align="right">Gross</TableCell>
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {rows.map((r) => (
                                    <TableRow key={r.invoice_no}>
                                        <TableCell>{r.invoice_no}</TableCell>
                                        <TableCell>{r.customer}</TableCell>
                                        <TableCell>{r.issue_date}</TableCell>
                                        <TableCell align="right">{money(r.net_pence + r.vat_pence)}</TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </Box>
                )}
            </DialogContent>
            <DialogActions>
                <Button onClick={onClose} disabled={busy}>
                    Cancel
                </Button>
                <Button variant="contained" onClick={submit} disabled={busy || !rows.length || errors.length > 0}>
                    Import {rows.length || ''} invoice{rows.length === 1 ? '' : 's'}
                </Button>
            </DialogActions>
        </Dialog>
    );
};

export default ImportDialog;
