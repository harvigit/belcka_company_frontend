'use client';
import React, {useCallback, useEffect, useState} from 'react';
import {Button, Chip, InputAdornment, Stack, Tab, Table, TableBody, TableCell, TableContainer, TableHead, TablePagination, TableRow, Tabs, TextField, Typography} from '@mui/material';
import {IconPlus, IconSearch} from '@tabler/icons-react';
import {useSearchParams} from 'next/navigation';
import api from '@/utils/axios';
import PageShell from '../shared/page-shell';
import {useCan} from '../shared/access';
import {PaymentStatusChip} from '../shared/status-chip';
import {PaymentRow, methodLabel, money, ukDate} from '../shared/lib';
import PaymentDialog from './payment-dialog';
import PaymentDrawer from './payment-drawer';

const FILTERS = [
    {value: 'all', label: 'All'},
    {value: 'open', label: 'Not fully allocated'},
    {value: 'allocated', label: 'Allocated'},
];

const PaymentList = () => {
    const can = useCan();
    const params = useSearchParams();
    const [status, setStatus] = useState(params?.get('status') ?? 'all');
    const [search, setSearch] = useState('');
    const [rows, setRows] = useState<PaymentRow[]>([]);
    const [total, setTotal] = useState(0);
    const [page, setPage] = useState(0);
    const [limit, setLimit] = useState(20);
    const [loading, setLoading] = useState(true);
    const [recordOpen, setRecordOpen] = useState(false);
    const [openId, setOpenId] = useState<number | null>(null);

    const load = useCallback(() => {
        setLoading(true);
        api.get('paypilot/payments/get', {params: {allocation_status: status, search: search || undefined, page: page + 1, limit}})
            .then((res) => {
                setRows(res.data.info ?? []);
                setTotal(res.data.pagination?.total ?? 0);
            })
            .catch(() => undefined)
            .finally(() => setLoading(false));
    }, [status, search, page, limit]);

    useEffect(() => {
        const t = setTimeout(load, 250);
        return () => clearTimeout(t);
    }, [load]);

    return (
        <PageShell
            title="Payments"
            subtitle="Each bank transfer recorded once, then allocated across the invoices it pays."
            actions={
                can.recordPayment && (
                    <Button variant="contained" startIcon={<IconPlus size={18} />} onClick={() => setRecordOpen(true)}>
                        Record payment
                    </Button>
                )
            }
        >
            <Tabs value={status} onChange={(_, v) => (setStatus(v), setPage(0))} sx={{mb: 2, borderBottom: 1, borderColor: 'divider'}}>
                {FILTERS.map((f) => (
                    <Tab key={f.value} value={f.value} label={f.label} sx={{textTransform: 'none'}} />
                ))}
            </Tabs>
            <TextField
                size="small"
                placeholder="Search reference, QuickBooks ID or customer"
                value={search}
                onChange={(e) => (setSearch(e.target.value), setPage(0))}
                sx={{mb: 2, minWidth: {sm: 340}}}
                InputProps={{startAdornment: <InputAdornment position="start"><IconSearch size={16} /></InputAdornment>}}
            />
            <TableContainer sx={{border: 1, borderColor: 'divider', borderRadius: 2}}>
                <Table size="small">
                    <TableHead>
                        <TableRow>
                            <TableCell>Received</TableCell>
                            <TableCell>Customer</TableCell>
                            <TableCell>Reference</TableCell>
                            <TableCell>Status</TableCell>
                            <TableCell align="right">Amount</TableCell>
                            <TableCell align="right">Unallocated</TableCell>
                            <TableCell>Recorded by</TableCell>
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {!loading && rows.length === 0 && (
                            <TableRow>
                                <TableCell colSpan={7} align="center" sx={{py: 6, color: 'text.secondary'}}>
                                    No payments here.
                                </TableCell>
                            </TableRow>
                        )}
                        {rows.map((p) => (
                            <TableRow key={p.id} hover sx={{cursor: 'pointer'}} onClick={() => setOpenId(p.id)}>
                                <TableCell>{ukDate(p.received_on)}</TableCell>
                                <TableCell>{p.customer.name}</TableCell>
                                <TableCell>
                                    {p.bank_reference ?? '—'}
                                    <Typography variant="caption" color="text.secondary" display="block">
                                        {methodLabel(p.method)}
                                        {p.quickbooks_id && ` · QB ${p.quickbooks_id}`}
                                    </Typography>
                                </TableCell>
                                <TableCell>
                                    <Stack direction="row" gap={0.5} flexWrap="wrap">
                                        <PaymentStatusChip status={p.allocation_status} />
                                        {!!p.open_queries && <Chip size="small" color="warning" label="Query open" />}
                                        {!!p.answered_queries && <Chip size="small" color="success" label="QS answered" />}
                                    </Stack>
                                </TableCell>
                                <TableCell align="right">{money(p.amount_pence)}</TableCell>
                                <TableCell align="right" sx={{fontWeight: p.unallocated_pence ? 700 : undefined, color: p.unallocated_pence ? 'warning.main' : undefined}}>
                                    {money(p.unallocated_pence)}
                                </TableCell>
                                <TableCell>{p.recorded_by_name}</TableCell>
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

            <PaymentDialog open={recordOpen} onClose={() => setRecordOpen(false)} onSaved={(id) => (setRecordOpen(false), load(), setOpenId(id))} />
            <PaymentDrawer id={openId} onClose={() => setOpenId(null)} onChanged={load} />
        </PageShell>
    );
};

export default PaymentList;
