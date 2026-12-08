'use client';
import React, {useEffect, useState} from 'react';
import {Button, Dialog, DialogActions, DialogContent, DialogTitle, Divider, InputAdornment, MenuItem, Stack, TextField, Typography} from '@mui/material';
import toast from 'react-hot-toast';
import api from '@/utils/axios';
import {PAYMENT_METHODS, newKey, toPence, todayIso} from '../shared/lib';
import AllocationEditor, {AllocationInput, allocationsOf} from './allocation-editor';

/** Record one bank transfer once, and optionally allocate it now. Unclear amounts can stay unallocated. */
const PaymentDialog = ({open, onClose, onSaved}: {open: boolean; onClose: () => void; onSaved: (id: number) => void}) => {
    const [customers, setCustomers] = useState<{id: number; name: string}[]>([]);
    const [form, setForm] = useState({customer_id: '', amount: '', received_on: todayIso(), method: 'bank_transfer', bank_reference: '', quickbooks_id: '', note: ''});
    const [alloc, setAlloc] = useState<AllocationInput>({});
    const [key, setKey] = useState('');
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        if (!open) return;
        // A new key per dialog: saving twice from the same dialog records the payment once.
        setKey(newKey());
        setForm({customer_id: '', amount: '', received_on: todayIso(), method: 'bank_transfer', bank_reference: '', quickbooks_id: '', note: ''});
        setAlloc({});
        api.get('paypilot/customers/get', {params: {status: 'all', limit: 200}})
            .then((res) => setCustomers(res.data.info ?? []))
            .catch(() => undefined);
    }, [open]);

    const amount = toPence(form.amount);
    const set = (k: keyof typeof form, v: string) => setForm((f) => ({...f, [k]: v}));

    const save = async () => {
        if (!form.customer_id) return toast.error('Choose the customer.');
        if (!amount) return toast.error('Enter the amount received, like 12500.00.');
        const allocations = allocationsOf(alloc);
        if (allocations.some((a) => a.amount_pence === null || (a.amount_pence ?? 0) < 0)) return toast.error('Check the allocation amounts.');
        setBusy(true);
        try {
            const res = await api.post('paypilot/payments/create', {
                customer_id: Number(form.customer_id),
                amount_pence: amount,
                received_on: form.received_on,
                method: form.method,
                bank_reference: form.bank_reference || undefined,
                quickbooks_id: form.quickbooks_id || undefined,
                note: form.note || undefined,
                idempotency_key: key,
                ...(allocations.length && {allocations}),
            });
            toast.success(res.data.message);
            onSaved(res.data.info.id);
        } catch {
            // shown by the interceptor
        } finally {
            setBusy(false);
        }
    };

    return (
        <Dialog open={open} onClose={() => !busy && onClose()} fullWidth maxWidth="md">
            <DialogTitle>Record a payment</DialogTitle>
            <DialogContent>
                <Stack gap={2} mt={1}>
                    <Stack direction={{xs: 'column', sm: 'row'}} gap={2}>
                        <TextField select label="Customer" fullWidth value={form.customer_id} onChange={(e) => (set('customer_id', e.target.value), setAlloc({}))}>
                            {customers.map((c) => (
                                <MenuItem key={c.id} value={String(c.id)}>
                                    {c.name}
                                </MenuItem>
                            ))}
                        </TextField>
                        <TextField
                            label="Amount received"
                            fullWidth
                            value={form.amount}
                            onChange={(e) => set('amount', e.target.value)}
                            error={!!form.amount && amount === null}
                            InputProps={{startAdornment: <InputAdornment position="start">£</InputAdornment>}}
                            inputProps={{inputMode: 'decimal'}}
                        />
                    </Stack>
                    <Stack direction={{xs: 'column', sm: 'row'}} gap={2}>
                        <TextField label="Date received" type="date" fullWidth value={form.received_on} onChange={(e) => set('received_on', e.target.value)} InputLabelProps={{shrink: true}} />
                        <TextField select label="Method" fullWidth value={form.method} onChange={(e) => set('method', e.target.value)}>
                            {PAYMENT_METHODS.map((m) => (
                                <MenuItem key={m.value} value={m.value}>
                                    {m.label}
                                </MenuItem>
                            ))}
                        </TextField>
                    </Stack>
                    <Stack direction={{xs: 'column', sm: 'row'}} gap={2}>
                        <TextField label="Bank reference" fullWidth value={form.bank_reference} onChange={(e) => set('bank_reference', e.target.value)} helperText="As on the bank statement, to check it later" />
                        <TextField label="QuickBooks ID" fullWidth value={form.quickbooks_id} onChange={(e) => set('quickbooks_id', e.target.value)} helperText="Optional; a QuickBooks payment is recorded once" />
                    </Stack>
                    <TextField label="Note" multiline minRows={2} value={form.note} onChange={(e) => set('note', e.target.value)} />
                    <Divider />
                    <Typography variant="h6">Allocate to invoices</Typography>
                    {form.customer_id ? (
                        <AllocationEditor customerId={Number(form.customer_id)} available={amount ?? 0} value={alloc} onChange={setAlloc} />
                    ) : (
                        <Typography variant="body2" color="text.secondary">
                            Choose the customer to see its open invoices.
                        </Typography>
                    )}
                    <Typography variant="caption" color="text.secondary">
                        Not sure what it covers? Save it unallocated and raise a query to QS from the payment.
                    </Typography>
                </Stack>
            </DialogContent>
            <DialogActions>
                <Button onClick={onClose} disabled={busy}>
                    Cancel
                </Button>
                <Button variant="contained" onClick={save} disabled={busy}>
                    {busy ? 'Saving…' : 'Save payment'}
                </Button>
            </DialogActions>
        </Dialog>
    );
};

export default PaymentDialog;
