'use client';
import React, {useCallback, useEffect, useState} from 'react';
import {
    Autocomplete,
    Box,
    Button,
    Chip,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    Drawer,
    FormControlLabel,
    IconButton,
    InputAdornment,
    MenuItem,
    Stack,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    TextField,
    Typography,
} from '@mui/material';
import {IconEdit, IconPlus, IconSearch, IconTrash, IconX} from '@tabler/icons-react';
import toast from 'react-hot-toast';
import api from '@/utils/axios';
import IOSSwitch from '@/app/components/common/IOSSwitch';
import PageShell from '../shared/page-shell';
import {useCan} from '../shared/access';
import {Customer, money} from '../shared/lib';

type Form = {
    id?: number;
    name: string;
    billing_address: string;
    invoice_email: string;
    finance_contact_name: string;
    finance_contact_email: string;
    vat_number: string;
    reference: string;
    payment_terms_days: string;
    requires_po: boolean;
    status: 'active' | 'archived';
    project_ids: number[];
};

const EMPTY: Form = {
    name: '',
    billing_address: '',
    invoice_email: '',
    finance_contact_name: '',
    finance_contact_email: '',
    vat_number: '',
    reference: '',
    payment_terms_days: '30',
    requires_po: false,
    status: 'active',
    project_ids: [],
};

const CustomerList = () => {
    const can = useCan();
    const [rows, setRows] = useState<Customer[]>([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [status, setStatus] = useState('active');
    const [projects, setProjects] = useState<{id: number; name: string}[]>([]);
    const [form, setForm] = useState<Form | null>(null);
    const [saving, setSaving] = useState(false);
    const [toDelete, setToDelete] = useState<Customer | null>(null);

    const load = useCallback(() => {
        setLoading(true);
        api.get('paypilot/customers/get', {params: {search: search || undefined, status, limit: 200}})
            .then((res) => setRows(res.data.info ?? []))
            .catch(() => undefined)
            .finally(() => setLoading(false));
    }, [search, status]);

    useEffect(() => {
        const t = setTimeout(load, 250);
        return () => clearTimeout(t);
    }, [load]);

    useEffect(() => {
        api.get('paypilot/projects/get')
            .then((res) => setProjects(res.data.info ?? []))
            .catch(() => undefined);
    }, []);

    const edit = (c?: Customer) =>
        setForm(
            c
                ? {
                      id: c.id,
                      name: c.name,
                      billing_address: c.billing_address ?? '',
                      invoice_email: c.invoice_email ?? '',
                      finance_contact_name: c.finance_contact_name ?? '',
                      finance_contact_email: c.finance_contact_email ?? '',
                      vat_number: c.vat_number ?? '',
                      reference: c.reference ?? '',
                      payment_terms_days: String(c.payment_terms_days),
                      requires_po: c.requires_po,
                      status: c.status,
                      project_ids: c.projects.map((p) => p.id),
                  }
                : {...EMPTY},
        );

    const save = async () => {
        if (!form) return;
        if (!form.name.trim()) return toast.error('Enter the customer name.');
        const terms = Number(form.payment_terms_days);
        if (!Number.isInteger(terms) || terms < 0 || terms > 365) return toast.error('Payment terms must be 0 to 365 days.');
        setSaving(true);
        try {
            const {id, payment_terms_days, ...rest} = form;
            const body = {...rest, payment_terms_days: terms, ...(id && {id})};
            const res = await api.post(id ? 'paypilot/customers/update' : 'paypilot/customers/create', body);
            toast.success(res.data.message);
            setForm(null);
            load();
        } catch {
            // the API's message is already shown
        } finally {
            setSaving(false);
        }
    };

    const remove = async () => {
        if (!toDelete) return;
        try {
            const res = await api.post('paypilot/customers/delete', {customer_ids: String(toDelete.id)});
            toast.success(res.data.message);
            setToDelete(null);
            load();
        } catch {
            // shown by the API interceptor
        }
    };

    const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => (f ? {...f, [k]: v} : f));

    return (
        <PageShell
            title="Customers"
            subtitle="Councils and other organisations you invoice. Link each one to the projects it pays for."
            actions={
                can.customers && (
                    <Button variant="contained" startIcon={<IconPlus size={18} />} onClick={() => edit()}>
                        Add customer
                    </Button>
                )
            }
        >
            <Stack direction={{xs: 'column', sm: 'row'}} gap={1.5} mb={2}>
                <TextField
                    size="small"
                    placeholder="Search name, email or reference"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    sx={{minWidth: {sm: 320}}}
                    InputProps={{startAdornment: <InputAdornment position="start"><IconSearch size={16} /></InputAdornment>}}
                />
                <TextField select size="small" value={status} onChange={(e) => setStatus(e.target.value)} sx={{minWidth: 160}}>
                    <MenuItem value="active">Active</MenuItem>
                    <MenuItem value="archived">Archived</MenuItem>
                    <MenuItem value="all">All</MenuItem>
                </TextField>
            </Stack>

            <TableContainer sx={{border: 1, borderColor: 'divider', borderRadius: 2}}>
                <Table size="small">
                    <TableHead>
                        <TableRow>
                            <TableCell>Customer</TableCell>
                            <TableCell>Invoice email</TableCell>
                            <TableCell>Projects</TableCell>
                            <TableCell align="right">Terms</TableCell>
                            <TableCell align="right">Outstanding</TableCell>
                            <TableCell align="right">Overdue</TableCell>
                            {can.customers && <TableCell align="right" />}
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {!loading && rows.length === 0 && (
                            <TableRow>
                                <TableCell colSpan={7} align="center" sx={{py: 6, color: 'text.secondary'}}>
                                    No customers yet.
                                </TableCell>
                            </TableRow>
                        )}
                        {rows.map((c) => (
                            <TableRow key={c.id} hover>
                                <TableCell>
                                    <Typography fontWeight={600}>{c.name}</Typography>
                                    <Stack direction="row" gap={0.5} mt={0.25}>
                                        {c.requires_po && <Chip size="small" label="PO required" variant="outlined" />}
                                        {c.status === 'archived' && <Chip size="small" label="Archived" />}
                                    </Stack>
                                </TableCell>
                                <TableCell>{c.invoice_email ?? <Typography color="error.main" variant="body2">Missing</Typography>}</TableCell>
                                <TableCell sx={{maxWidth: 280}}>
                                    {c.projects.length ? c.projects.map((p) => p.name).join(', ') : <Typography color="text.secondary" variant="body2">None linked</Typography>}
                                </TableCell>
                                <TableCell align="right">{c.payment_terms_days} days</TableCell>
                                <TableCell align="right">{money(c.outstanding_pence)}</TableCell>
                                <TableCell align="right" sx={{color: c.overdue_pence ? 'error.main' : undefined}}>
                                    {money(c.overdue_pence)}
                                </TableCell>
                                {can.customers && (
                                    <TableCell align="right" sx={{whiteSpace: 'nowrap'}}>
                                        <IconButton size="small" onClick={() => edit(c)} aria-label="Edit customer">
                                            <IconEdit size={18} />
                                        </IconButton>
                                        <IconButton size="small" onClick={() => setToDelete(c)} aria-label="Delete customer">
                                            <IconTrash size={18} />
                                        </IconButton>
                                    </TableCell>
                                )}
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </TableContainer>

            <Drawer anchor="right" open={!!form} onClose={() => !saving && setForm(null)} PaperProps={{sx: {width: {xs: '100%', sm: 480}}}}>
                {form && (
                    <Box sx={{p: 3, display: 'flex', flexDirection: 'column', gap: 2, height: '100%'}}>
                        <Stack direction="row" justifyContent="space-between" alignItems="center">
                            <Typography variant="h5">{form.id ? 'Edit customer' : 'Add customer'}</Typography>
                            <IconButton onClick={() => setForm(null)} aria-label="Close">
                                <IconX size={20} />
                            </IconButton>
                        </Stack>
                        <TextField label="Name" required value={form.name} onChange={(e) => set('name', e.target.value)} />
                        <TextField label="Billing address" multiline minRows={3} value={form.billing_address} onChange={(e) => set('billing_address', e.target.value)} />
                        <TextField label="Invoice email" type="email" value={form.invoice_email} onChange={(e) => set('invoice_email', e.target.value)} helperText="Invoices are sent here." />
                        <Stack direction="row" gap={1.5}>
                            <TextField label="Finance contact" fullWidth value={form.finance_contact_name} onChange={(e) => set('finance_contact_name', e.target.value)} />
                            <TextField label="Finance contact email" fullWidth type="email" value={form.finance_contact_email} onChange={(e) => set('finance_contact_email', e.target.value)} />
                        </Stack>
                        <Stack direction="row" gap={1.5}>
                            <TextField label="VAT number" fullWidth value={form.vat_number} onChange={(e) => set('vat_number', e.target.value)} />
                            <TextField label="Their reference for us" fullWidth value={form.reference} onChange={(e) => set('reference', e.target.value)} />
                        </Stack>
                        <TextField
                            label="Payment terms"
                            type="number"
                            value={form.payment_terms_days}
                            onChange={(e) => set('payment_terms_days', e.target.value)}
                            InputProps={{endAdornment: <InputAdornment position="end">days</InputAdornment>}}
                        />
                        <Autocomplete
                            multiple
                            options={projects}
                            getOptionLabel={(o) => o.name}
                            value={projects.filter((p) => form.project_ids.includes(p.id))}
                            onChange={(_, v) => set('project_ids', v.map((p) => p.id))}
                            isOptionEqualToValue={(a, b) => a.id === b.id}
                            renderInput={(params) => <TextField {...params} label="Projects billed to this customer" helperText="Flats on these projects appear in Ready to invoice." />}
                        />
                        <FormControlLabel sx={{ml: 0, gap: 1.5}} control={<IOSSwitch checked={form.requires_po} onChange={(e) => set('requires_po', e.target.checked)} />} label="Every invoice needs a PO number" />
                        {form.id && (
                            <FormControlLabel
                                sx={{ml: 0, gap: 1.5}}
                                control={<IOSSwitch checked={form.status === 'archived'} onChange={(e) => set('status', e.target.checked ? 'archived' : 'active')} />}
                                label="Archived (no new invoices)"
                            />
                        )}
                        <Box sx={{mt: 'auto', display: 'flex', gap: 1, justifyContent: 'flex-end'}}>
                            <Button onClick={() => setForm(null)} disabled={saving}>
                                Cancel
                            </Button>
                            <Button variant="contained" onClick={save} disabled={saving}>
                                {saving ? 'Saving…' : 'Save'}
                            </Button>
                        </Box>
                    </Box>
                )}
            </Drawer>

            <Dialog open={!!toDelete} onClose={() => setToDelete(null)}>
                <DialogTitle>Delete {toDelete?.name}?</DialogTitle>
                <DialogContent>
                    <Typography>A customer with invoices or payments cannot be deleted. Archive it instead.</Typography>
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setToDelete(null)}>Cancel</Button>
                    <Button color="error" variant="contained" onClick={remove}>
                        Delete
                    </Button>
                </DialogActions>
            </Dialog>
        </PageShell>
    );
};

export default CustomerList;
