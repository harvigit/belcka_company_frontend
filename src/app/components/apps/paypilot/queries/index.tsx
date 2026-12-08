'use client';
import React, {useCallback, useEffect, useState} from 'react';
import {Box, Button, Chip, FormControlLabel, Stack, Tab, Tabs, TextField, Typography} from '@mui/material';
import toast from 'react-hot-toast';
import api from '@/utils/axios';
import IOSSwitch from '@/app/components/common/IOSSwitch';
import PageShell from '../shared/page-shell';
import {useCan} from '../shared/access';
import {money, ukDate} from '../shared/lib';
import PaymentDrawer from '../payments/payment-drawer';

// Finance asks QS what a payment covers; QS answers here; Finance then allocates.
const QueryList = () => {
    const can = useCan();
    const [status, setStatus] = useState('open');
    const [mine, setMine] = useState(false);
    const [rows, setRows] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [answers, setAnswers] = useState<Record<number, string>>({});
    const [busy, setBusy] = useState(false);
    const [paymentId, setPaymentId] = useState<number | null>(null);

    const load = useCallback(() => {
        setLoading(true);
        api.get('paypilot/queries/get', {params: {status, mine: mine ? 'true' : undefined}})
            .then((res) => setRows(res.data.info ?? []))
            .catch(() => undefined)
            .finally(() => setLoading(false));
    }, [status, mine]);

    useEffect(load, [load]);

    const post = async (url: string, body: any) => {
        setBusy(true);
        try {
            const res = await api.post(url, body);
            toast.success(res.data.message);
            load();
        } catch {
            // shown by the interceptor
        } finally {
            setBusy(false);
        }
    };

    return (
        <PageShell title="Payment queries" subtitle="Payments Finance could not place. QS answers; Finance allocates.">
            <Stack direction="row" justifyContent="space-between" alignItems="center" mb={2} flexWrap="wrap" gap={1}>
                <Tabs value={status} onChange={(_, v) => setStatus(v)}>
                    <Tab value="open" label="Open" sx={{textTransform: 'none'}} />
                    <Tab value="answered" label="Answered" sx={{textTransform: 'none'}} />
                    <Tab value="closed" label="Closed" sx={{textTransform: 'none'}} />
                    <Tab value="all" label="All" sx={{textTransform: 'none'}} />
                </Tabs>
                <FormControlLabel sx={{ml: 0, gap: 1.5}} control={<IOSSwitch checked={mine} onChange={(e) => setMine(e.target.checked)} />} label="Asked to me" />
            </Stack>
            {!loading && rows.length === 0 && (
                <Typography color="text.secondary" sx={{py: 6, textAlign: 'center'}}>
                    No queries here.
                </Typography>
            )}
            <Stack gap={1.5}>
                {rows.map((q) => (
                    <Box key={q.id} sx={{p: 2, border: 1, borderColor: q.status === 'open' ? 'warning.main' : 'divider', borderRadius: 2}}>
                        <Stack direction={{xs: 'column', sm: 'row'}} justifyContent="space-between" gap={1}>
                            <Box>
                                <Button sx={{p: 0, minWidth: 0, fontWeight: 700}} onClick={() => setPaymentId(q.payment.id)}>
                                    {money(q.payment.amount_pence)} from {q.payment.customer.name}
                                </Button>
                                <Typography variant="caption" color="text.secondary" display="block">
                                    Received {ukDate(q.payment.received_on)}
                                    {q.payment.bank_reference && ` · ${q.payment.bank_reference}`} · {money(q.payment.unallocated_pence)} unallocated
                                </Typography>
                            </Box>
                            <Chip size="small" label={q.status} color={q.status === 'open' ? 'warning' : q.status === 'answered' ? 'success' : 'default'} />
                        </Stack>
                        <Typography mt={1}>
                            <b>{q.asked_by_name}</b>
                            {q.assigned_to_name && ` → ${q.assigned_to_name}`}: {q.question}
                        </Typography>
                        {q.answer && (
                            <Typography mt={1} color="success.main">
                                <b>{q.answered_by_name}:</b> {q.answer}
                            </Typography>
                        )}
                        {q.status !== 'closed' && (
                            <Stack direction="row" gap={1} mt={1.5} flexWrap="wrap">
                                {can.answerQueries && (
                                    <>
                                        <TextField
                                            size="small"
                                            sx={{flex: 1, minWidth: 240}}
                                            placeholder="Which invoices does it cover?"
                                            value={answers[q.id] ?? ''}
                                            onChange={(e) => setAnswers({...answers, [q.id]: e.target.value})}
                                        />
                                        <Button variant="outlined" disabled={busy || !(answers[q.id] ?? '').trim()} onClick={() => post('paypilot/queries/answer', {id: q.id, answer: answers[q.id].trim()})}>
                                            Answer
                                        </Button>
                                    </>
                                )}
                                {can.recordPayment && (
                                    <>
                                        <Button variant="contained" onClick={() => setPaymentId(q.payment.id)}>
                                            Allocate
                                        </Button>
                                        <Button disabled={busy} onClick={() => post('paypilot/queries/close', {id: q.id})}>
                                            Close
                                        </Button>
                                    </>
                                )}
                            </Stack>
                        )}
                    </Box>
                ))}
            </Stack>
            <PaymentDrawer id={paymentId} onClose={() => setPaymentId(null)} onChanged={load} />
        </PageShell>
    );
};

export default QueryList;
