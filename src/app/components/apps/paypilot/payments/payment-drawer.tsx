'use client';
import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
    Alert,
    Box,
    Button,
    Chip,
    CircularProgress,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    Drawer,
    IconButton,
    MenuItem,
    Stack,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableRow,
    TextField,
    Typography,
} from '@mui/material';
import {IconX} from '@tabler/icons-react';
import toast from 'react-hot-toast';
import api from '@/utils/axios';
import {useCan} from '../shared/access';
import {PaymentStatusChip} from '../shared/status-chip';
import {methodLabel, money, ukDate} from '../shared/lib';
import AllocationEditor, {AllocationInput, allocationsOf} from './allocation-editor';
import InvoiceDrawer from '../invoices/invoice-drawer';

const PaymentDrawer = ({id, onClose, onChanged}: {id: number | null; onClose: () => void; onChanged?: () => void}) => {
    const can = useCan();
    const [p, setP] = useState<any>(null);
    const [busy, setBusy] = useState(false);
    const [allocating, setAllocating] = useState(false);
    const [alloc, setAlloc] = useState<AllocationInput>({});
    const [query, setQuery] = useState<{question: string; assigned_to: string} | null>(null);
    const [users, setUsers] = useState<{id: number; name: string}[]>([]);
    const [answers, setAnswers] = useState<Record<number, string>>({});
    const [reverse, setReverse] = useState<{id: number; reason: string} | null>(null);
    const [confirmDelete, setConfirmDelete] = useState(false);
    const [invoiceId, setInvoiceId] = useState<number | null>(null);
    const closeRef = useRef(onClose);
    closeRef.current = onClose;

    const load = useCallback(() => {
        if (!id) return;
        api.get('paypilot/payments/get', {params: {id}})
            .then((res) => setP(res.data.info))
            .catch(() => closeRef.current());
    }, [id]);

    useEffect(() => {
        setP(null);
        setAllocating(false);
        setAlloc({});
        load();
    }, [load]);

    const post = async (url: string, body: any, after?: () => void) => {
        setBusy(true);
        try {
            const res = await api.post(url, body);
            toast.success(res.data.message);
            after?.();
            load();
            onChanged?.();
        } catch {
            // shown by the interceptor
        } finally {
            setBusy(false);
        }
    };

    const openQuery = () => {
        setQuery({question: '', assigned_to: ''});
        if (!users.length)
            api.get('paypilot/users/get')
                .then((res) => setUsers(res.data.info ?? []))
                .catch(() => undefined);
    };

    const saveAllocation = () => {
        const allocations = allocationsOf(alloc);
        if (!allocations.length) return toast.error('Enter an amount for at least one invoice.');
        if (allocations.some((a) => a.amount_pence === null || (a.amount_pence ?? 0) < 0)) return toast.error('Check the allocation amounts.');
        post('paypilot/payments/allocate', {payment_id: id, allocations}, () => (setAllocating(false), setAlloc({})));
    };

    return (
        <Drawer anchor="right" open={!!id} onClose={onClose} PaperProps={{sx: {width: {xs: '100%', md: 720}}}}>
            {!p ? (
                <Box sx={{display: 'flex', justifyContent: 'center', py: 10}}>
                    <CircularProgress />
                </Box>
            ) : (
                <Box sx={{p: 3}}>
                    <Stack direction="row" justifyContent="space-between" alignItems="flex-start" mb={2}>
                        <Box>
                            <Stack direction="row" gap={1} alignItems="center">
                                <Typography variant="h4">{money(p.amount_pence)}</Typography>
                                <PaymentStatusChip status={p.allocation_status} />
                            </Stack>
                            <Typography color="text.secondary" mt={0.5}>
                                {p.customer.name} · {ukDate(p.received_on)} · {methodLabel(p.method)}
                                {p.bank_reference && ` · ${p.bank_reference}`}
                            </Typography>
                            {p.quickbooks_id && (
                                <Typography variant="caption" color="text.secondary">
                                    QuickBooks {p.quickbooks_id}
                                </Typography>
                            )}
                        </Box>
                        <IconButton onClick={onClose} aria-label="Close">
                            <IconX size={20} />
                        </IconButton>
                    </Stack>

                    <Stack direction="row" gap={2} mb={2.5}>
                        {[
                            ['Received', money(p.amount_pence)],
                            ['Allocated', money(p.allocated_pence)],
                            ['Unallocated', money(p.unallocated_pence)],
                        ].map(([l, v]) => (
                            <Box key={l} sx={{flex: 1, p: 1.5, border: 1, borderColor: 'divider', borderRadius: 2}}>
                                <Typography variant="caption" color="text.secondary">
                                    {l}
                                </Typography>
                                <Typography fontWeight={700} color={l === 'Unallocated' && p.unallocated_pence > 0 ? 'warning.main' : undefined}>
                                    {v}
                                </Typography>
                            </Box>
                        ))}
                    </Stack>

                    <Stack direction="row" gap={1} flexWrap="wrap" mb={2.5}>
                        {can.recordPayment && p.unallocated_pence > 0 && !allocating && (
                            <Button variant="contained" onClick={() => setAllocating(true)}>
                                Allocate
                            </Button>
                        )}
                        {can.recordPayment && (
                            <Button variant="outlined" onClick={openQuery}>
                                Ask QS what it covers
                            </Button>
                        )}
                        {can.recordPayment && p.allocated_pence === 0 && (
                            <Button color="error" onClick={() => setConfirmDelete(true)}>
                                Delete payment
                            </Button>
                        )}
                    </Stack>
                    {p.note && (
                        <Typography variant="body2" color="text.secondary" mb={2} sx={{whiteSpace: 'pre-line'}}>
                            {p.note}
                        </Typography>
                    )}

                    {allocating && (
                        <Box sx={{p: 2, mb: 3, border: 1, borderColor: 'primary.main', borderRadius: 2}}>
                            <AllocationEditor customerId={p.customer.id} available={p.unallocated_pence} value={alloc} onChange={setAlloc} />
                            <Stack direction="row" gap={1} justifyContent="flex-end" mt={1.5}>
                                <Button onClick={() => (setAllocating(false), setAlloc({}))} disabled={busy}>
                                    Cancel
                                </Button>
                                <Button variant="contained" onClick={saveAllocation} disabled={busy}>
                                    Save allocation
                                </Button>
                            </Stack>
                        </Box>
                    )}

                    <Typography variant="h6" mb={1}>
                        Allocations
                    </Typography>
                    {p.allocations.length === 0 ? (
                        <Typography variant="body2" color="text.secondary" mb={3}>
                            Nothing allocated yet.
                        </Typography>
                    ) : (
                        <Table size="small" sx={{mb: 3}}>
                            <TableHead>
                                <TableRow>
                                    <TableCell>Invoice</TableCell>
                                    <TableCell>By</TableCell>
                                    <TableCell align="right">Amount</TableCell>
                                    <TableCell />
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {p.allocations.map((a: any) => (
                                    <TableRow key={a.id} sx={{opacity: a.reversed_at ? 0.55 : 1}}>
                                        <TableCell>
                                            <Button size="small" sx={{p: 0, minWidth: 0}} onClick={() => setInvoiceId(a.invoice.id)}>
                                                {a.invoice.invoice_no}
                                            </Button>
                                            {a.reversed_at && (
                                                <Typography variant="caption" color="error.main" display="block">
                                                    Reversed by {a.reversed_by_name}: {a.reversal_reason}
                                                </Typography>
                                            )}
                                        </TableCell>
                                        <TableCell>
                                            {a.allocated_by_name}
                                            <Typography variant="caption" color="text.secondary" display="block">
                                                {new Date(a.allocated_at).toLocaleString('en-GB', {dateStyle: 'short', timeStyle: 'short'})}
                                            </Typography>
                                        </TableCell>
                                        <TableCell align="right" sx={{textDecoration: a.reversed_at ? 'line-through' : undefined}}>
                                            {money(a.amount_pence)}
                                        </TableCell>
                                        <TableCell align="right">
                                            {!a.reversed_at && can.recordPayment && (
                                                <Button size="small" color="error" onClick={() => setReverse({id: a.id, reason: ''})}>
                                                    Reverse
                                                </Button>
                                            )}
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    )}

                    <Typography variant="h6" mb={1}>
                        Queries to QS
                    </Typography>
                    {p.queries.length === 0 && (
                        <Typography variant="body2" color="text.secondary">
                            None.
                        </Typography>
                    )}
                    <Stack gap={1.5}>
                        {p.queries.map((q: any) => (
                            <Box key={q.id} sx={{p: 1.5, border: 1, borderColor: q.status === 'open' ? 'warning.main' : 'divider', borderRadius: 2}}>
                                <Stack direction="row" justifyContent="space-between" gap={1}>
                                    <Typography variant="body2">
                                        <b>{q.asked_by_name}</b>
                                        {q.assigned_to_name && ` → ${q.assigned_to_name}`}: {q.question}
                                    </Typography>
                                    <Chip size="small" label={q.status} color={q.status === 'open' ? 'warning' : q.status === 'answered' ? 'success' : 'default'} />
                                </Stack>
                                {q.answer && (
                                    <Alert severity="success" icon={false} sx={{mt: 1}}>
                                        <b>{q.answered_by_name}:</b> {q.answer}
                                    </Alert>
                                )}
                                {q.status !== 'closed' && can.answerQueries && (
                                    <Stack direction="row" gap={1} mt={1}>
                                        <TextField
                                            size="small"
                                            fullWidth
                                            placeholder={q.answer ? 'Update the answer' : 'Which invoices does it cover?'}
                                            value={answers[q.id] ?? ''}
                                            onChange={(e) => setAnswers({...answers, [q.id]: e.target.value})}
                                        />
                                        <Button
                                            variant="outlined"
                                            disabled={busy || !(answers[q.id] ?? '').trim()}
                                            onClick={() => post('paypilot/queries/answer', {id: q.id, answer: answers[q.id].trim()}, () => setAnswers({...answers, [q.id]: ''}))}
                                        >
                                            Answer
                                        </Button>
                                    </Stack>
                                )}
                                {q.status !== 'closed' && can.recordPayment && (
                                    <Button size="small" sx={{mt: 1}} onClick={() => post('paypilot/queries/close', {id: q.id})} disabled={busy}>
                                        Close query
                                    </Button>
                                )}
                            </Box>
                        ))}
                    </Stack>
                </Box>
            )}

            <Dialog open={!!query} onClose={() => setQuery(null)} fullWidth maxWidth="sm">
                <DialogTitle>Ask QS what this payment covers</DialogTitle>
                <DialogContent>
                    <Stack gap={2} mt={1}>
                        <TextField label="Question" multiline minRows={3} value={query?.question ?? ''} onChange={(e) => query && setQuery({...query, question: e.target.value})} />
                        <TextField select label="Ask" value={query?.assigned_to ?? ''} onChange={(e) => query && setQuery({...query, assigned_to: e.target.value})}>
                            <MenuItem value="">Anyone in QS</MenuItem>
                            {users.map((u) => (
                                <MenuItem key={u.id} value={String(u.id)}>
                                    {u.name}
                                </MenuItem>
                            ))}
                        </TextField>
                    </Stack>
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setQuery(null)}>Cancel</Button>
                    <Button
                        variant="contained"
                        disabled={busy || !query?.question.trim()}
                        onClick={() =>
                            query &&
                            post('paypilot/queries/create', {payment_id: id, question: query.question.trim(), ...(query.assigned_to && {assigned_to: Number(query.assigned_to)})}, () => setQuery(null))
                        }
                    >
                        Send query
                    </Button>
                </DialogActions>
            </Dialog>

            <Dialog open={!!reverse} onClose={() => setReverse(null)} fullWidth maxWidth="xs">
                <DialogTitle>Reverse this allocation?</DialogTitle>
                <DialogContent>
                    <Typography mb={2}>The invoice balance reopens and the amount goes back to unallocated.</Typography>
                    <TextField label="Reason" fullWidth required value={reverse?.reason ?? ''} onChange={(e) => reverse && setReverse({...reverse, reason: e.target.value})} />
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setReverse(null)}>Cancel</Button>
                    <Button
                        color="error"
                        variant="contained"
                        disabled={busy || !reverse?.reason.trim()}
                        onClick={() => reverse && post('paypilot/payments/allocations/reverse', {allocation_id: reverse.id, reason: reverse.reason.trim()}, () => setReverse(null))}
                    >
                        Reverse
                    </Button>
                </DialogActions>
            </Dialog>

            <Dialog open={confirmDelete} onClose={() => setConfirmDelete(false)} fullWidth maxWidth="xs">
                <DialogTitle>Delete this payment?</DialogTitle>
                <DialogContent>
                    <Typography>Only for a payment recorded by mistake. Its open queries are closed.</Typography>
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setConfirmDelete(false)}>Cancel</Button>
                    <Button
                        color="error"
                        variant="contained"
                        disabled={busy}
                        onClick={() => post('paypilot/payments/delete', {payment_ids: String(id)}, () => (setConfirmDelete(false), onClose()))}
                    >
                        Delete
                    </Button>
                </DialogActions>
            </Dialog>

            <InvoiceDrawer id={invoiceId} onClose={() => setInvoiceId(null)} onChanged={load} />
        </Drawer>
    );
};

export default PaymentDrawer;
