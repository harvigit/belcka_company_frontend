'use client';
import React, {useEffect, useState} from 'react';
import {Box, Button, FormControlLabel, InputAdornment, Stack, TextField, Typography} from '@mui/material';
import toast from 'react-hot-toast';
import api from '@/utils/axios';
import IOSSwitch from '@/app/components/common/IOSSwitch';
import PageShell from '../shared/page-shell';
import {usePaypilotAccess} from '../shared/access';

type Settings = {
    approval_route: 'none' | 'single';
    invoice_prefix: string;
    next_invoice_number: number;
    vat_rate_bp: number;
    payment_terms_days: number;
    finance_cc_email: string | null;
    invoice_footer: string | null;
};

const PaypilotSettings = () => {
    const {reload} = usePaypilotAccess();
    const [s, setS] = useState<Settings | null>(null);
    const [vat, setVat] = useState('');
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        api.get('paypilot/settings/get')
            .then((res) => {
                setS(res.data.info);
                setVat(String(res.data.info.vat_rate_bp / 100));
            })
            .catch(() => undefined);
    }, []);

    const save = async () => {
        if (!s) return;
        const vatNum = Number(vat);
        if (!Number.isFinite(vatNum) || vatNum < 0 || vatNum > 100) return toast.error('VAT must be 0 to 100%.');
        setBusy(true);
        try {
            const res = await api.post('paypilot/settings/update', {
                approval_route: s.approval_route,
                invoice_prefix: s.invoice_prefix,
                next_invoice_number: Number(s.next_invoice_number),
                vat_rate_bp: Math.round(vatNum * 100),
                payment_terms_days: Number(s.payment_terms_days),
                finance_cc_email: s.finance_cc_email ?? '',
                invoice_footer: s.invoice_footer ?? '',
            });
            toast.success(res.data.message);
            reload();
        } catch {
            // shown by the interceptor
        } finally {
            setBusy(false);
        }
    };

    const set = <K extends keyof Settings>(k: K, v: Settings[K]) => setS((x) => (x ? {...x, [k]: v} : x));

    return (
        <PageShell title="PayPilot settings" actions={<Button variant="contained" onClick={save} disabled={busy || !s}>Save</Button>}>
            {s && (
                <Stack gap={3} sx={{maxWidth: 640}}>
                    <Box>
                        <Typography variant="h6" mb={1.5}>
                            Invoice numbering
                        </Typography>
                        <Stack direction="row" gap={2}>
                            <TextField label="Prefix" value={s.invoice_prefix} onChange={(e) => set('invoice_prefix', e.target.value)} />
                            <TextField
                                label="Next number"
                                type="number"
                                value={s.next_invoice_number}
                                onChange={(e) => set('next_invoice_number', Number(e.target.value))}
                                helperText={`Next invoice: ${s.invoice_prefix}${String(s.next_invoice_number || 1).padStart(4, '0')}`}
                            />
                        </Stack>
                        <Typography variant="caption" color="text.secondary">
                            A number is given when an invoice is first sent, so cancelled drafts leave no gaps.
                        </Typography>
                    </Box>
                    <Box>
                        <Typography variant="h6" mb={1.5}>
                            VAT and terms
                        </Typography>
                        <Stack direction="row" gap={2}>
                            <TextField label="VAT rate" value={vat} onChange={(e) => setVat(e.target.value)} InputProps={{endAdornment: <InputAdornment position="end">%</InputAdornment>}} />
                            <TextField
                                label="Default payment terms"
                                type="number"
                                value={s.payment_terms_days}
                                onChange={(e) => set('payment_terms_days', Number(e.target.value))}
                                InputProps={{endAdornment: <InputAdornment position="end">days</InputAdornment>}}
                                helperText="For new customers"
                            />
                        </Stack>
                    </Box>
                    <Box>
                        <Typography variant="h6" mb={1.5}>
                            Sending
                        </Typography>
                        <TextField
                            fullWidth
                            label="Finance CC email"
                            value={s.finance_cc_email ?? ''}
                            onChange={(e) => set('finance_cc_email', e.target.value)}
                            helperText="Copied on every invoice email unless the sender changes the CC"
                        />
                        <TextField
                            fullWidth
                            multiline
                            minRows={3}
                            sx={{mt: 2}}
                            label="Invoice footer"
                            value={s.invoice_footer ?? ''}
                            onChange={(e) => set('invoice_footer', e.target.value)}
                            helperText="Bank details and payment instructions printed on the PDF"
                        />
                    </Box>
                    <Box>
                        <Typography variant="h6" mb={1}>
                            Approval route
                        </Typography>
                        <FormControlLabel
                            sx={{ml: 0, gap: 1.5}}
                            control={<IOSSwitch checked={s.approval_route === 'single'} onChange={(e) => set('approval_route', e.target.checked ? 'single' : 'none')} />}
                            label="Invoices need approval before they are sent"
                        />
                        <Typography variant="caption" color="text.secondary" display="block">
                            Off by default: QS sends invoices directly. When on, users with Approve Invoices approve each one first.
                        </Typography>
                    </Box>
                </Stack>
            )}
        </PageShell>
    );
};

export default PaypilotSettings;
