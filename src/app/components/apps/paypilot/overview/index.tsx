'use client';
import React, {useEffect, useState} from 'react';
import {Alert, Box, Button, Stack, Typography} from '@mui/material';
import {useRouter} from 'next/navigation';
import api from '@/utils/axios';
import PageShell, {StatCard} from '../shared/page-shell';
import {useCan} from '../shared/access';
import {money, ukDate} from '../shared/lib';

type Overview = {
    outstanding_pence: number;
    overdue_pence: number;
    overdue_count: number;
    received_pence: number;
    unallocated_pence: number;
    unallocated_count: number;
    draft_count: number;
    awaiting_approval_count: number;
    open_queries: number;
    answered_queries: number;
    uncertain_sends: number;
    failed_sends: number;
    today: string;
};

const PaypilotOverview = () => {
    const can = useCan();
    const router = useRouter();
    const [o, setO] = useState<Overview | null>(null);

    useEffect(() => {
        api.get('paypilot/overview/get')
            .then((res) => setO(res.data.info))
            .catch(() => undefined);
    }, []);

    const go = (href: string) => () => router.push(href);

    return (
        <PageShell
            title="PayPilot"
            subtitle={o ? `Customer invoices and payments · today in London ${ukDate(o.today)}` : undefined}
            actions={
                <>
                    {can.create && (
                        <Button variant="contained" onClick={go('/apps/paypilot/ready')}>
                            Ready to invoice
                        </Button>
                    )}
                    {can.recordPayment && (
                        <Button variant="outlined" onClick={go('/apps/paypilot/payments')}>
                            Record payment
                        </Button>
                    )}
                </>
            }
        >
            {o && (
                <>
                    {(o.uncertain_sends > 0 || o.failed_sends > 0) && (
                        <Alert severity="warning" sx={{mb: 2}} action={<Button onClick={go('/apps/paypilot/invoices')}>Check</Button>}>
                            {o.uncertain_sends > 0 && `${o.uncertain_sends} send${o.uncertain_sends === 1 ? ' is' : 's are'} uncertain and need${o.uncertain_sends === 1 ? 's' : ''} checking. `}
                            {o.failed_sends > 0 && `${o.failed_sends} invoice${o.failed_sends === 1 ? '' : 's'} failed to send.`}
                        </Alert>
                    )}
                    <Box sx={{display: 'grid', gap: 2, gridTemplateColumns: {xs: '1fr', sm: '1fr 1fr', lg: 'repeat(4, 1fr)'}, mb: 3}}>
                        <StatCard label="Outstanding" value={money(o.outstanding_pence)} hint="Sent invoices not yet paid" onClick={go('/apps/paypilot/invoices?status=outstanding')} />
                        <StatCard
                            label="Overdue"
                            value={money(o.overdue_pence)}
                            hint={`${o.overdue_count} invoice${o.overdue_count === 1 ? '' : 's'} past due`}
                            tone="error"
                            onClick={go('/apps/paypilot/invoices?status=overdue')}
                        />
                        <StatCard label="Received" value={money(o.received_pence)} hint="Allocated to sent invoices" tone="success" />
                        <StatCard
                            label="Unallocated cash"
                            value={money(o.unallocated_pence)}
                            hint={`${o.unallocated_count} payment${o.unallocated_count === 1 ? '' : 's'}; reduces no balance`}
                            tone="warning"
                            onClick={go('/apps/paypilot/payments?status=open')}
                        />
                    </Box>
                    <Typography variant="h6" mb={1.5}>
                        To do
                    </Typography>
                    <Stack gap={1}>
                        {[
                            {n: o.draft_count, text: 'draft invoices to send', href: '/apps/paypilot/invoices?status=draft', show: can.create || can.send},
                            {n: o.awaiting_approval_count, text: 'invoices awaiting approval', href: '/apps/paypilot/invoices?status=awaiting_approval', show: can.approve || can.send},
                            {n: o.open_queries, text: 'payment queries waiting for QS', href: '/apps/paypilot/queries', show: true},
                            {n: o.answered_queries, text: 'answered queries to allocate', href: '/apps/paypilot/queries', show: can.recordPayment},
                        ]
                            .filter((t) => t.show)
                            .map((t) => (
                                <Box
                                    key={t.text}
                                    onClick={go(t.href)}
                                    sx={{p: 1.5, border: 1, borderColor: 'divider', borderRadius: 2, cursor: 'pointer', display: 'flex', gap: 1.5, alignItems: 'center', '&:hover': {borderColor: 'primary.main'}}}
                                >
                                    <Typography variant="h5" sx={{minWidth: 36}} color={t.n ? 'primary.main' : 'text.secondary'}>
                                        {t.n}
                                    </Typography>
                                    <Typography>{t.text}</Typography>
                                </Box>
                            ))}
                    </Stack>
                </>
            )}
        </PageShell>
    );
};

export default PaypilotOverview;
