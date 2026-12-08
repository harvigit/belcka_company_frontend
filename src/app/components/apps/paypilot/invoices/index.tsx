'use client';
import React, {useCallback, useEffect, useState} from 'react';
import {
    Box,
    Button,
    InputAdornment,
    MenuItem,
    Stack,
    Tab,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TablePagination,
    TableRow,
    Tabs,
    TextField,
    Typography,
} from '@mui/material';
import {IconSearch, IconUpload} from '@tabler/icons-react';
import {useSearchParams} from 'next/navigation';
import api from '@/utils/axios';
import PageShell from '../shared/page-shell';
import {useCan} from '../shared/access';
import {InvoiceStatusChip, SendStatusChip} from '../shared/status-chip';
import {InvoiceRow, invoiceLabel, money, ukDate} from '../shared/lib';
import InvoiceDrawer from './invoice-drawer';
import ImportDialog from './import-dialog';

const FILTERS = [
    {value: '', label: 'All'},
    {value: 'draft', label: 'Drafts'},
    {value: 'awaiting_approval', label: 'Awaiting approval'},
    {value: 'outstanding', label: 'Outstanding'},
    {value: 'overdue', label: 'Overdue'},
    {value: 'paid', label: 'Paid'},
    {value: 'cancelled', label: 'Cancelled'},
];

const InvoiceList = () => {
    const can = useCan();
    const params = useSearchParams();
    const [status, setStatus] = useState(params?.get('status') ?? '');
    const [search, setSearch] = useState('');
    const [customerId, setCustomerId] = useState('');
    const [customers, setCustomers] = useState<{id: number; name: string}[]>([]);
    const [rows, setRows] = useState<InvoiceRow[]>([]);
    const [total, setTotal] = useState(0);
    const [page, setPage] = useState(0);
    const [limit, setLimit] = useState(20);
    const [loading, setLoading] = useState(true);
    const [openId, setOpenId] = useState<number | null>(params?.get('id') ? Number(params.get('id')) : null);
    const [importOpen, setImportOpen] = useState(false);

    const load = useCallback(() => {
        setLoading(true);
        api.get('paypilot/invoices/get', {params: {status: status || undefined, search: search || undefined, customer_id: customerId || undefined, page: page + 1, limit}})
            .then((res) => {
                setRows(res.data.info ?? []);
                setTotal(res.data.pagination?.total ?? 0);
            })
            .catch(() => undefined)
            .finally(() => setLoading(false));
    }, [status, search, customerId, page, limit]);

    useEffect(() => {
        const t = setTimeout(load, 250);
        return () => clearTimeout(t);
    }, [load]);

    useEffect(() => {
        api.get('paypilot/customers/get', {params: {status: 'all', limit: 200}})
            .then((res) => setCustomers(res.data.info ?? []))
            .catch(() => undefined);
    }, []);

    return (
        <PageShell
            title="Invoices"
            subtitle="Every customer invoice. The balance is the total less the payments allocated to it."
            actions={
                can.settings && (
                    <Button variant="outlined" startIcon={<IconUpload size={18} />} onClick={() => setImportOpen(true)}>
                        Import previous invoices
                    </Button>
                )
            }
        >
            <Tabs value={status} onChange={(_, v) => (setStatus(v), setPage(0))} variant="scrollable" sx={{mb: 2, borderBottom: 1, borderColor: 'divider'}}>
                {FILTERS.map((f) => (
                    <Tab key={f.value} value={f.value} label={f.label} sx={{textTransform: 'none'}} />
                ))}
            </Tabs>
            <Stack direction={{xs: 'column', sm: 'row'}} gap={1.5} mb={2}>
                <TextField
                    size="small"
                    placeholder="Search invoice no., PO or customer"
                    value={search}
                    onChange={(e) => (setSearch(e.target.value), setPage(0))}
                    sx={{minWidth: {sm: 320}}}
                    InputProps={{startAdornment: <InputAdornment position="start"><IconSearch size={16} /></InputAdornment>}}
                />
                <TextField select size="small" label="Customer" value={customerId} onChange={(e) => (setCustomerId(e.target.value), setPage(0))} sx={{minWidth: 220}}>
                    <MenuItem value="">All customers</MenuItem>
                    {customers.map((c) => (
                        <MenuItem key={c.id} value={String(c.id)}>
                            {c.name}
                        </MenuItem>
                    ))}
                </TextField>
            </Stack>

            <TableContainer sx={{border: 1, borderColor: 'divider', borderRadius: 2}}>
                <Table size="small">
                    <TableHead>
                        <TableRow>
                            <TableCell>Invoice</TableCell>
                            <TableCell>Customer</TableCell>
                            <TableCell>Status</TableCell>
                            <TableCell>Issued</TableCell>
                            <TableCell>Due</TableCell>
                            <TableCell align="right">Total</TableCell>
                            <TableCell align="right">Balance</TableCell>
                            <TableCell>Last send</TableCell>
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {!loading && rows.length === 0 && (
                            <TableRow>
                                <TableCell colSpan={8} align="center" sx={{py: 6, color: 'text.secondary'}}>
                                    No invoices here.
                                </TableCell>
                            </TableRow>
                        )}
                        {rows.map((r) => (
                            <TableRow key={r.id} hover sx={{cursor: 'pointer'}} onClick={() => setOpenId(r.id)}>
                                <TableCell>
                                    <Typography fontWeight={600}>{invoiceLabel(r)}</Typography>
                                    {r.po_number && (
                                        <Typography variant="caption" color="text.secondary">
                                            PO {r.po_number}
                                        </Typography>
                                    )}
                                </TableCell>
                                <TableCell>{r.customer.name}</TableCell>
                                <TableCell>
                                    <InvoiceStatusChip status={r.status} overdue={r.overdue} />
                                </TableCell>
                                <TableCell>{ukDate(r.issue_date)}</TableCell>
                                <TableCell sx={{color: r.overdue ? 'error.main' : undefined}}>{ukDate(r.due_date)}</TableCell>
                                <TableCell align="right">{money(r.gross_pence)}</TableCell>
                                <TableCell align="right" sx={{fontWeight: 600}}>
                                    {money(r.balance_pence)}
                                </TableCell>
                                <TableCell>{r.last_send ? <SendStatusChip status={r.last_send.status} /> : <Box component="span" color="text.secondary">—</Box>}</TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
                <TablePagination
                    component="div"
                    count={total}
                    page={page}
                    onPageChange={(_, p) => setPage(p)}
                    rowsPerPage={limit}
                    onRowsPerPageChange={(e) => (setLimit(Number(e.target.value)), setPage(0))}
                    rowsPerPageOptions={[20, 50, 100]}
                />
            </TableContainer>

            <InvoiceDrawer id={openId} onClose={() => setOpenId(null)} onChanged={load} />
            <ImportDialog open={importOpen} onClose={() => setImportOpen(false)} onDone={() => (setImportOpen(false), load())} customers={customers} />
        </PageShell>
    );
};

export default InvoiceList;
