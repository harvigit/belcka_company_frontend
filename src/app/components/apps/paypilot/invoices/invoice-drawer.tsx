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
    Divider,
    Drawer,
    IconButton,
    Stack,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableRow,
    TextField,
    Typography,
} from '@mui/material';
import {IconFileTypePdf, IconPlus, IconSend, IconTrash, IconX} from '@tabler/icons-react';
import toast from 'react-hot-toast';
import api from '@/utils/axios';
import {useCan} from '../shared/access';
import {InvoiceStatusChip, SendStatusChip} from '../shared/status-chip';
import {invoiceLabel, money, newKey, toPence, ukDate} from '../shared/lib';

type Detail = any;

const EVENT_LABEL: Record<string, string> = {
    created: 'Draft created',
    edited: 'Draft changed',
    submitted: 'Submitted for approval',
    approved: 'Approved',
    rejected: 'Sent back to draft',
    numbered: 'Invoice number given',
    sent: 'Sent to the council',
    resent: 'Sent again',
    send_failed: 'Send failed',
    send_uncertain: 'Send uncertain',
    send_checked: 'Send checked',
    allocated: 'Payment allocated',
    allocation_reversed: 'Allocation reversed',
    cancelled: 'Cancelled',
    imported: 'Imported (historical)',
};

const eventDetail = (e: any) => {
    const p = e.payload ?? {};
    if (e.type === 'allocated') return `${money(p.amount_pence)} · balance ${money(p.balance_pence)}`;
    if (e.type === 'allocation_reversed') return `${money(p.amount_pence)} · ${p.reason ?? ''}`;
    if (e.type === 'sent' || e.type === 'resent') return p.recipient;
    if (e.type === 'send_failed' || e.type === 'send_uncertain') return p.reason;
    if (e.type === 'send_checked') return p.outcome === 'sent' ? 'The council received it' : 'It was not sent';
    if (e.type === 'numbered') return p.invoice_no;
    if (e.type === 'cancelled' || e.type === 'rejected') return p.reason ?? p.comment ?? '';
    if (e.type === 'approved') return p.comment ?? '';
    return '';
};

const InvoiceDrawer = ({id, onClose, onChanged}: {id: number | null; onClose: () => void; onChanged?: () => void}) => {
    const can = useCan();
    const [inv, setInv] = useState<Detail | null>(null);
    const [busy, setBusy] = useState(false);
    const [sendOpen, setSendOpen] = useState(false);
    const [send, setSend] = useState({key: '', recipient: '', cc: '', message: ''});
    const [cancelOpen, setCancelOpen] = useState(false);
    const [cancelReason, setCancelReason] = useState('');
    const [reverse, setReverse] = useState<{id: number; reason: string} | null>(null);
    const [decision, setDecision] = useState<{decision: 'approved' | 'rejected'; comment: string} | null>(null);
    const [edit, setEdit] = useState<{po_number: string; notes: string; remove: number[]; manual: {description: string; amount: string}[]} | null>(null);

    // Parents pass inline callbacks; keep the latest without reloading on every parent render.
    const closeRef = useRef(onClose);
    closeRef.current = onClose;

    const load = useCallback(() => {
        if (!id) return;
        api.get('paypilot/invoices/get', {params: {id}})
            .then((res) => setInv(res.data.info))
            .catch(() => closeRef.current());
    }, [id]);

    useEffect(() => {
        setInv(null);
        setEdit(null);
        load();
    }, [load]);

    const changed = () => {
        load();
        onChanged?.();
    };

    const post = async (url: string, body: any, after?: () => void) => {
        setBusy(true);
        try {
            const res = await api.post(url, body);
            toast.success(res.data.message);
            after?.();
            changed();
            return true;
        } catch {
            // the interceptor shows the API's message; refresh to show a failed or uncertain send
            changed();
            return false;
        } finally {
            setBusy(false);
        }
    };

    const openPdf = async () => {
        setBusy(true);
        try {
            const res = await api.get('paypilot/invoices/pdf/get', {params: {id}});
            window.open(res.data.info.url, '_blank', 'noopener');
        } catch {
            // shown by the interceptor
        } finally {
            setBusy(false);
        }
    };

    const openSend = () => {
        setSend({key: newKey(), recipient: inv.customer.invoice_email ?? '', cc: '', message: ''});
        setSendOpen(true);
    };

    const doSend = async () => {
        const cc = send.cc
            .split(/[,;\s]+/)
            .map((s) => s.trim())
            .filter(Boolean);
        // The key stays the same while this dialog is open, so a second click returns the first result.
        await post('paypilot/invoices/send', {id, idempotency_key: send.key, recipient: send.recipient || undefined, ...(cc.length && {cc}), message: send.message || undefined}, () =>
            setSendOpen(false),
        );
    };

    const saveEdit = async () => {
        if (!edit) return;
        const manual = edit.manual.filter((m) => m.description.trim() || m.amount.trim());
        for (const m of manual) {
            if (!m.description.trim() || toPence(m.amount) === null) return toast.error('Each new line needs a description and an amount like 120.50.');
        }
        await post(
            'paypilot/invoices/update',
            {
                id,
                po_number: edit.po_number,
                notes: edit.notes,
                remove_line_ids: edit.remove,
                add_manual_lines: manual.map((m) => ({description: m.description.trim(), net_pence: toPence(m.amount)})),
            },
            () => setEdit(null),
        );
    };

    const isDraft = inv?.status === 'draft';
    const issued = !!inv?.issue_date && inv?.status !== 'cancelled';
    const pendingSend = inv?.sends?.some((s: any) => s.status === 'uncertain' || s.status === 'sending');
    const canSendNow =
        can.send &&
        inv &&
        !pendingSend &&
        ((isDraft && !can.approvalOn) || ['approved', 'sent', 'partially_paid', 'paid'].includes(inv.status));
    const liveAllocations = inv?.allocations?.filter((a: any) => !a.reversed_at) ?? [];

    return (
        <Drawer anchor="right" open={!!id} onClose={onClose} PaperProps={{sx: {width: {xs: '100%', md: 760}}}}>
            {!inv ? (
                <Box sx={{display: 'flex', justifyContent: 'center', py: 10}}>
                    <CircularProgress />
                </Box>
            ) : (
                <Box sx={{p: 3}}>
                    <Stack direction="row" justifyContent="space-between" alignItems="flex-start" mb={2}>
                        <Box>
                            <Stack direction="row" gap={1} alignItems="center" flexWrap="wrap">
                                <Typography variant="h4">{invoiceLabel(inv)}</Typography>
                                <InvoiceStatusChip status={inv.status} overdue={inv.overdue} />
                                {inv.is_historical && <Chip size="small" variant="outlined" label="Imported" />}
                            </Stack>
                            <Typography color="text.secondary" mt={0.5}>
                                {inv.customer.name}
                                {inv.po_number && ` · PO ${inv.po_number}`}
                            </Typography>
                        </Box>
                        <IconButton onClick={onClose} aria-label="Close">
                            <IconX size={20} />
                        </IconButton>
                    </Stack>

                    <Stack direction="row" gap={1} flexWrap="wrap" mb={2.5}>
                        <Button variant="outlined" startIcon={<IconFileTypePdf size={18} />} onClick={openPdf} disabled={busy}>
                            {issued ? 'Open PDF' : 'Preview PDF'}
                        </Button>
                        {isDraft && can.create && !edit && (
                            <Button
                                variant="outlined"
                                onClick={() => setEdit({po_number: inv.po_number ?? '', notes: inv.notes ?? '', remove: [], manual: []})}
                                disabled={busy}
                            >
                                Edit draft
                            </Button>
                        )}
                        {isDraft && can.create && can.approvalOn && (
                            <Button variant="outlined" onClick={() => post('paypilot/invoices/submit', {id})} disabled={busy}>
                                Submit for approval
                            </Button>
                        )}
                        {inv.status === 'pending_approval' && can.approve && (
                            <>
                                <Button variant="contained" color="success" onClick={() => setDecision({decision: 'approved', comment: ''})} disabled={busy}>
                                    Approve
                                </Button>
                                <Button variant="outlined" color="warning" onClick={() => setDecision({decision: 'rejected', comment: ''})} disabled={busy}>
                                    Send back
                                </Button>
                            </>
                        )}
                        {canSendNow && (
                            <Button variant="contained" startIcon={<IconSend size={18} />} onClick={openSend} disabled={busy}>
                                {inv.sent_at ? 'Send again' : 'Send to council'}
                            </Button>
                        )}
                        {can.create && inv.status !== 'cancelled' && liveAllocations.length === 0 && (
                            <Button color="error" onClick={() => (setCancelReason(''), setCancelOpen(true))} disabled={busy}>
                                {issued ? 'Cancel invoice' : 'Cancel draft'}
                            </Button>
                        )}
                    </Stack>

                    {pendingSend && (
                        <Alert severity="warning" sx={{mb: 2}}>
                            A send is uncertain: the mail provider did not reply. Check with the council whether they received it, then mark it below. Sending again is blocked until then.
                        </Alert>
                    )}
                    {inv.status === 'cancelled' && (
                        <Alert severity="info" sx={{mb: 2}}>
                            Cancelled{inv.cancel_reason ? `: ${inv.cancel_reason}` : ''}.
                        </Alert>
                    )}

                    <Stack direction={{xs: 'column', sm: 'row'}} gap={2} mb={3}>
                        {[
                            ['Total', money(inv.gross_pence)],
                            ['Paid', money(inv.allocated_pence)],
                            ['Balance', money(inv.balance_pence)],
                            ['Issued', ukDate(inv.issue_date)],
                            ['Due', ukDate(inv.due_date)],
                        ].map(([l, v]) => (
                            <Box key={l} sx={{flex: 1, p: 1.5, border: 1, borderColor: 'divider', borderRadius: 2}}>
                                <Typography variant="caption" color="text.secondary">
                                    {l}
                                </Typography>
                                <Typography fontWeight={700} color={l === 'Balance' && inv.overdue ? 'error.main' : undefined}>
                                    {v}
                                </Typography>
                            </Box>
                        ))}
                    </Stack>

                    {edit && (
                        <Box sx={{p: 2, mb: 3, border: 1, borderColor: 'primary.main', borderRadius: 2}}>
                            <Typography variant="h6" mb={1.5}>
                                Edit draft
                            </Typography>
                            <Stack gap={1.5}>
                                <TextField size="small" label="PO number" value={edit.po_number} onChange={(e) => setEdit({...edit, po_number: e.target.value})} />
                                <TextField size="small" label="Notes on the invoice" multiline minRows={2} value={edit.notes} onChange={(e) => setEdit({...edit, notes: e.target.value})} />
                                {edit.manual.map((m, i) => (
                                    <Stack key={i} direction="row" gap={1}>
                                        <TextField
                                            size="small"
                                            label="Description"
                                            fullWidth
                                            value={m.description}
                                            onChange={(e) => setEdit({...edit, manual: edit.manual.map((x, j) => (j === i ? {...x, description: e.target.value} : x))})}
                                        />
                                        <TextField
                                            size="small"
                                            label="Net £"
                                            sx={{width: 140}}
                                            value={m.amount}
                                            onChange={(e) => setEdit({...edit, manual: edit.manual.map((x, j) => (j === i ? {...x, amount: e.target.value} : x))})}
                                        />
                                    </Stack>
                                ))}
                                <Box>
                                    <Button size="small" startIcon={<IconPlus size={16} />} onClick={() => setEdit({...edit, manual: [...edit.manual, {description: '', amount: ''}]})}>
                                        Add a line
                                    </Button>
                                </Box>
                                <Stack direction="row" gap={1} justifyContent="flex-end">
                                    <Button onClick={() => setEdit(null)} disabled={busy}>
                                        Cancel
                                    </Button>
                                    <Button variant="contained" onClick={saveEdit} disabled={busy}>
                                        Save draft
                                    </Button>
                                </Stack>
                            </Stack>
                        </Box>
                    )}

                    <Typography variant="h6" mb={1}>
                        Lines
                    </Typography>
                    <Table size="small" sx={{mb: 3}}>
                        <TableHead>
                            <TableRow>
                                <TableCell>Description</TableCell>
                                <TableCell align="right">Net</TableCell>
                                <TableCell align="right">VAT</TableCell>
                                {edit && <TableCell />}
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {inv.lines
                                .filter((l: any) => !edit?.remove.includes(l.id))
                                .map((l: any) => (
                                    <TableRow key={l.id}>
                                        <TableCell>
                                            {l.description}
                                            {l.project_name && (
                                                <Typography variant="caption" color="text.secondary" display="block">
                                                    {l.project_name}
                                                    {l.source_type !== 'manual' && ` · ${l.source_type === 'survey' ? 'Survey' : 'Variation'}`}
                                                </Typography>
                                            )}
                                        </TableCell>
                                        <TableCell align="right">{money(l.net_pence)}</TableCell>
                                        <TableCell align="right">{money(l.vat_pence)}</TableCell>
                                        {edit && (
                                            <TableCell align="right">
                                                <IconButton size="small" onClick={() => setEdit({...edit, remove: [...edit.remove, l.id]})} aria-label="Remove line">
                                                    <IconTrash size={16} />
                                                </IconButton>
                                            </TableCell>
                                        )}
                                    </TableRow>
                                ))}
                            <TableRow>
                                <TableCell sx={{fontWeight: 700}}>Total (VAT {inv.vat_rate_bp / 100}%)</TableCell>
                                <TableCell align="right" sx={{fontWeight: 700}}>
                                    {money(inv.net_pence)}
                                </TableCell>
                                <TableCell align="right" sx={{fontWeight: 700}}>
                                    {money(inv.vat_pence)}
                                </TableCell>
                                {edit && <TableCell />}
                            </TableRow>
                        </TableBody>
                    </Table>

                    {inv.notes && !edit && (
                        <Typography variant="body2" color="text.secondary" mb={3} sx={{whiteSpace: 'pre-line'}}>
                            {inv.notes}
                        </Typography>
                    )}

                    {inv.allocations.length > 0 && (
                        <>
                            <Typography variant="h6" mb={1}>
                                Payments allocated
                            </Typography>
                            <Table size="small" sx={{mb: 3}}>
                                <TableHead>
                                    <TableRow>
                                        <TableCell>Payment</TableCell>
                                        <TableCell>By</TableCell>
                                        <TableCell align="right">Amount</TableCell>
                                        <TableCell />
                                    </TableRow>
                                </TableHead>
                                <TableBody>
                                    {inv.allocations.map((a: any) => (
                                        <TableRow key={a.id} sx={{opacity: a.reversed_at ? 0.55 : 1}}>
                                            <TableCell>
                                                {ukDate(a.payment.received_on)} · {a.payment.bank_reference || `Payment #${a.payment_id}`}
                                                {a.reversed_at && (
                                                    <Typography variant="caption" color="error.main" display="block">
                                                        Reversed by {a.reversed_by}: {a.reversal_reason}
                                                    </Typography>
                                                )}
                                            </TableCell>
                                            <TableCell>{a.allocated_by}</TableCell>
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
                        </>
                    )}

                    {inv.sends.length > 0 && (
                        <>
                            <Typography variant="h6" mb={1}>
                                Sends
                            </Typography>
                            <Stack gap={1} mb={3}>
                                {inv.sends.map((s: any) => (
                                    <Box key={s.id} sx={{p: 1.5, border: 1, borderColor: s.status === 'uncertain' ? 'warning.main' : 'divider', borderRadius: 2}}>
                                        <Stack direction="row" justifyContent="space-between" alignItems="center" gap={1} flexWrap="wrap">
                                            <Box>
                                                <Typography variant="body2">
                                                    {new Date(s.attempt_at).toLocaleString('en-GB')} · to {s.recipient}
                                                    {s.cc && ` · cc ${s.cc}`}
                                                </Typography>
                                                <Typography variant="caption" color="text.secondary">
                                                    {s.sent_by}
                                                    {s.reason && ` · ${s.reason}`}
                                                </Typography>
                                            </Box>
                                            <Stack direction="row" gap={1} alignItems="center">
                                                <SendStatusChip status={s.status} />
                                                {s.status === 'uncertain' && can.send && (
                                                    <>
                                                        <Button size="small" variant="outlined" onClick={() => post('paypilot/invoices/sends/resolve', {send_id: s.id, outcome: 'sent'})} disabled={busy}>
                                                            Council received it
                                                        </Button>
                                                        <Button size="small" onClick={() => post('paypilot/invoices/sends/resolve', {send_id: s.id, outcome: 'not_sent'})} disabled={busy}>
                                                            It was not sent
                                                        </Button>
                                                    </>
                                                )}
                                            </Stack>
                                        </Stack>
                                    </Box>
                                ))}
                            </Stack>
                        </>
                    )}

                    {inv.approvals.length > 0 && (
                        <>
                            <Typography variant="h6" mb={1}>
                                Approvals
                            </Typography>
                            {inv.approvals.map((a: any) => (
                                <Typography key={a.id} variant="body2" mb={0.5}>
                                    {a.decision === 'approved' ? 'Approved' : 'Sent back'} by {a.user_name} · {new Date(a.decided_at).toLocaleString('en-GB')}
                                    {a.comment && ` — ${a.comment}`}
                                </Typography>
                            ))}
                            <Box mb={3} />
                        </>
                    )}

                    <Divider sx={{mb: 2}} />
                    <Typography variant="h6" mb={1}>
                        Timeline
                    </Typography>
                    <Stack gap={1}>
                        {inv.events.map((e: any) => (
                            <Stack key={e.id} direction="row" gap={1.5}>
                                <Typography variant="caption" color="text.secondary" sx={{minWidth: 128}}>
                                    {new Date(e.created_at).toLocaleString('en-GB', {dateStyle: 'short', timeStyle: 'short'})}
                                </Typography>
                                <Typography variant="body2">
                                    <b>{EVENT_LABEL[e.type] ?? e.type}</b>
                                    {eventDetail(e) && ` · ${eventDetail(e)}`}
                                    {e.actor_name && <Typography component="span" variant="caption" color="text.secondary">{` — ${e.actor_name}`}</Typography>}
                                </Typography>
                            </Stack>
                        ))}
                    </Stack>
                </Box>
            )}

            <Dialog open={sendOpen} onClose={() => !busy && setSendOpen(false)} fullWidth maxWidth="sm">
                <DialogTitle>Send {inv && invoiceLabel(inv)} to the council</DialogTitle>
                <DialogContent>
                    <Stack gap={2} mt={1}>
                        {inv && !inv.issue_date && <Alert severity="info">The invoice gets its number and today&apos;s date when it is sent. It cannot be edited after that.</Alert>}
                        <TextField label="To" value={send.recipient} onChange={(e) => setSend({...send, recipient: e.target.value})} helperText="The customer's invoice email" />
                        <TextField label="CC" value={send.cc} onChange={(e) => setSend({...send, cc: e.target.value})} helperText="Optional, separate with commas. Empty uses the Finance CC from settings." />
                        <TextField label="Message" multiline minRows={3} value={send.message} onChange={(e) => setSend({...send, message: e.target.value})} />
                        <Typography variant="body2" color="text.secondary">
                            The PDF is attached. Total {inv && money(inv.gross_pence)}.
                        </Typography>
                    </Stack>
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setSendOpen(false)} disabled={busy}>
                        Cancel
                    </Button>
                    <Button variant="contained" onClick={doSend} disabled={busy || !send.recipient}>
                        {busy ? 'Sending…' : 'Send'}
                    </Button>
                </DialogActions>
            </Dialog>

            <Dialog open={cancelOpen} onClose={() => setCancelOpen(false)} fullWidth maxWidth="xs">
                <DialogTitle>{issued ? 'Cancel this invoice?' : 'Cancel this draft?'}</DialogTitle>
                <DialogContent>
                    <Typography mb={2}>Its flats go back to Ready to invoice.</Typography>
                    <TextField label={issued ? 'Reason (required)' : 'Reason'} fullWidth value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} />
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setCancelOpen(false)}>Keep it</Button>
                    <Button
                        color="error"
                        variant="contained"
                        disabled={busy || (issued && !cancelReason.trim())}
                        onClick={() => post('paypilot/invoices/delete', {invoice_ids: String(id), reason: cancelReason.trim() || undefined}, () => setCancelOpen(false))}
                    >
                        Cancel invoice
                    </Button>
                </DialogActions>
            </Dialog>

            <Dialog open={!!reverse} onClose={() => setReverse(null)} fullWidth maxWidth="xs">
                <DialogTitle>Reverse this allocation?</DialogTitle>
                <DialogContent>
                    <Typography mb={2}>The invoice balance reopens and the money goes back to unallocated on the payment. Both steps stay in the timeline.</Typography>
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

            <Dialog open={!!decision} onClose={() => setDecision(null)} fullWidth maxWidth="xs">
                <DialogTitle>{decision?.decision === 'approved' ? 'Approve this invoice?' : 'Send back to draft?'}</DialogTitle>
                <DialogContent>
                    <TextField
                        label={decision?.decision === 'rejected' ? 'What should change (required)' : 'Comment'}
                        fullWidth
                        multiline
                        minRows={2}
                        sx={{mt: 1}}
                        value={decision?.comment ?? ''}
                        onChange={(e) => decision && setDecision({...decision, comment: e.target.value})}
                    />
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setDecision(null)}>Cancel</Button>
                    <Button
                        variant="contained"
                        disabled={busy || (decision?.decision === 'rejected' && !decision.comment.trim())}
                        onClick={() => decision && post('paypilot/invoices/approve', {id, decision: decision.decision, comment: decision.comment.trim() || undefined}, () => setDecision(null))}
                    >
                        {decision?.decision === 'approved' ? 'Approve' : 'Send back'}
                    </Button>
                </DialogActions>
            </Dialog>
        </Drawer>
    );
};

export default InvoiceDrawer;
