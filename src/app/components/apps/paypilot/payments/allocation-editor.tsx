'use client';
import React, {useEffect, useState} from 'react';
import {Box, Button, InputAdornment, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography} from '@mui/material';
import api from '@/utils/axios';
import {InvoiceRow, invoiceLabel, money, penceInput, toPence, ukDate} from '../shared/lib';

export type AllocationInput = Record<number, string>; // invoice id → amount text in pounds

export const allocationsOf = (input: AllocationInput) =>
    Object.entries(input)
        .map(([id, text]) => ({invoice_id: Number(id), amount_pence: text.trim() ? toPence(text) : 0}))
        .filter((a) => a.amount_pence !== 0);

/** The customer's open invoices with an amount box each. Shows what is left of `available` as amounts are entered. */
const AllocationEditor = ({customerId, available, value, onChange}: {customerId: number | null; available: number; value: AllocationInput; onChange: (v: AllocationInput) => void}) => {
    const [invoices, setInvoices] = useState<InvoiceRow[]>([]);

    useEffect(() => {
        if (!customerId) return setInvoices([]);
        api.get('paypilot/invoices/get', {params: {customer_id: customerId, status: 'outstanding', limit: 500}})
            .then((res) => setInvoices(((res.data.info ?? []) as InvoiceRow[]).sort((a, b) => String(a.due_date).localeCompare(String(b.due_date)))))
            .catch(() => undefined);
    }, [customerId]);

    const entered = allocationsOf(value).reduce((a, x) => a + (x.amount_pence ?? 0), 0);
    const left = available - entered;
    const bad = allocationsOf(value).some((a) => a.amount_pence === null);

    // Oldest due first, each up to its balance, until the money runs out.
    const fillOldest = () => {
        let rest = available;
        const next: AllocationInput = {};
        for (const inv of invoices) {
            if (rest <= 0) break;
            const amount = Math.min(rest, inv.balance_pence);
            next[inv.id] = penceInput(amount);
            rest -= amount;
        }
        onChange(next);
    };

    if (!customerId) return null;
    if (!invoices.length)
        return (
            <Typography variant="body2" color="text.secondary">
                This customer has no open invoices. The payment stays unallocated.
            </Typography>
        );

    return (
        <Box>
            <Box sx={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1}}>
                <Typography variant="body2" color={left < 0 ? 'error.main' : 'text.secondary'}>
                    Allocating {money(entered)} · {left >= 0 ? `${money(left)} left unallocated` : `${money(-left)} more than available`}
                </Typography>
                <Button size="small" onClick={fillOldest} disabled={available <= 0}>
                    Fill oldest first
                </Button>
            </Box>
            <Box sx={{maxHeight: 300, overflow: 'auto', border: 1, borderColor: 'divider', borderRadius: 2}}>
                <Table size="small" stickyHeader>
                    <TableHead>
                        <TableRow>
                            <TableCell>Invoice</TableCell>
                            <TableCell>Due</TableCell>
                            <TableCell align="right">Balance</TableCell>
                            <TableCell align="right" sx={{width: 150}}>
                                Allocate
                            </TableCell>
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {invoices.map((inv) => {
                            const text = value[inv.id] ?? '';
                            const pence = text.trim() ? toPence(text) : 0;
                            const error = pence === null || (pence ?? 0) > inv.balance_pence;
                            return (
                                <TableRow key={inv.id}>
                                    <TableCell>
                                        {invoiceLabel(inv)}
                                        {inv.po_number && (
                                            <Typography variant="caption" color="text.secondary" display="block">
                                                PO {inv.po_number}
                                            </Typography>
                                        )}
                                    </TableCell>
                                    <TableCell sx={{color: inv.overdue ? 'error.main' : undefined}}>{ukDate(inv.due_date)}</TableCell>
                                    <TableCell align="right">{money(inv.balance_pence)}</TableCell>
                                    <TableCell align="right">
                                        <TextField
                                            size="small"
                                            value={text}
                                            error={error}
                                            onChange={(e) => onChange({...value, [inv.id]: e.target.value})}
                                            InputProps={{startAdornment: <InputAdornment position="start">£</InputAdornment>}}
                                            inputProps={{inputMode: 'decimal', 'aria-label': `Allocate to ${invoiceLabel(inv)}`}}
                                        />
                                    </TableCell>
                                </TableRow>
                            );
                        })}
                    </TableBody>
                </Table>
            </Box>
            {bad && (
                <Typography variant="caption" color="error.main">
                    Enter amounts like 1200.50.
                </Typography>
            )}
        </Box>
    );
};

export default AllocationEditor;
