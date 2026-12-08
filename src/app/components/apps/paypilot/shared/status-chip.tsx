'use client';
import React from 'react';
import {Chip} from '@mui/material';

const INVOICE: Record<string, {label: string; color: 'default' | 'primary' | 'secondary' | 'success' | 'error' | 'warning' | 'info'}> = {
    draft: {label: 'Draft', color: 'default'},
    pending_approval: {label: 'Awaiting approval', color: 'secondary'},
    approved: {label: 'Approved', color: 'info'},
    sent: {label: 'Sent', color: 'primary'},
    partially_paid: {label: 'Partially paid', color: 'warning'},
    paid: {label: 'Paid', color: 'success'},
    cancelled: {label: 'Cancelled', color: 'default'},
};

// An invoice can be Partially paid and Overdue at once: both are shown.
export const InvoiceStatusChip = ({status, overdue}: {status: string; overdue?: boolean}) => {
    const s = INVOICE[status] ?? {label: status, color: 'default' as const};
    return (
        <>
            <Chip size="small" label={s.label} color={s.color} variant={status === 'cancelled' ? 'outlined' : 'filled'} />
            {overdue && <Chip size="small" label="Overdue" color="error" sx={{ml: 0.5}} />}
        </>
    );
};

const PAYMENT: Record<string, {label: string; color: 'default' | 'success' | 'warning'}> = {
    unallocated: {label: 'Unallocated', color: 'warning'},
    partial: {label: 'Part allocated', color: 'warning'},
    allocated: {label: 'Allocated', color: 'success'},
};

export const PaymentStatusChip = ({status}: {status: string}) => {
    const s = PAYMENT[status] ?? {label: status, color: 'default' as const};
    return <Chip size="small" label={s.label} color={s.color} variant={status === 'allocated' ? 'filled' : 'outlined'} />;
};

const SEND: Record<string, {label: string; color: 'default' | 'success' | 'error' | 'warning' | 'info'}> = {
    sending: {label: 'Sending', color: 'info'},
    sent: {label: 'Sent', color: 'success'},
    resolved: {label: 'Sent (checked)', color: 'success'},
    failed: {label: 'Failed', color: 'error'},
    uncertain: {label: 'Uncertain', color: 'warning'},
};

export const SendStatusChip = ({status}: {status: string}) => {
    const s = SEND[status] ?? {label: status, color: 'default' as const};
    return <Chip size="small" label={s.label} color={s.color} variant="outlined" />;
};
