'use client';
import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
    Alert,
    Box,
    Button,
    Chip,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    Divider,
    Grid,
    IconButton,
    InputAdornment,
    Stack,
    Tab,
    Tabs,
    TextField,
    Tooltip,
    Typography,
} from '@mui/material';
import {
    createColumnHelper,
    SortingState,
    useReactTable,
    getCoreRowModel,
    getPaginationRowModel,
    getSortedRowModel,
} from '@tanstack/react-table';
import {IconArrowBackUp, IconCheck, IconFileText, IconSearch, IconX} from '@tabler/icons-react';
import dayjs from 'dayjs';
import toast from 'react-hot-toast';
import {useSession} from 'next-auth/react';
import {User} from 'next-auth';
import api from '@/utils/axios';
import TablePaginationFooter from '@/app/components/common/TablePaginationFooter';
import CustomTextField from '@/app/components/forms/theme-elements/CustomTextField';
import InventoryTable from '../../inventory-new/shared/InventoryTable';
import ConfirmDialog from '../../inventory-new/shared/ConfirmDialog';
import FilterButton from '../../inventory-new/shared/FilterButton';
import {selectColumn} from '../../inventory-new/shared/selectColumn';
import FleetNav, {FLEET_PAGE_SX} from '../shared/fleet-nav';
import {DriverName, FileLink, isImageFile, NoCompany, PersonInline, PhotoThumbs, RegPlate} from '../shared';
import {StatTile} from '../shared/common';
import DateRangeFilter, {DateRange, inDateRange, NO_DATES} from '../shared/date-range-filter';
import {EVENT_TYPES, EXPENSE_STATUS, ExpenseStatus, formatDate, money, VehicleEvent} from '../lib/types';

type View = ExpenseStatus | 'all';

type Row = VehicleEvent & {
    expense_id?: number;
    category_id?: number;
    category?: string;
    attachment_count?: number;
};

// one row of vehicles/expenses/get: a company expense in a vehicle category
type CompanyExpense = {
    id: number;
    date: string;
    amount: number;
    registration: string | null;
    category_id: number;
    category_name: string;
    project_name: string | null;
    note: string;
    status: 'pending' | 'approved' | 'sent' | 'rejected';
    user_name: string | null;
    user_image: string | null;
    decided_by: string | null;
    decided_by_image: string | null;
    decided_at: string | null;
    attachments: {url: string; thumb_url: string | null; type: string}[];
};

const fromCompanyExpense = (x: CompanyExpense): Row => {
    // images show as photos; a PDF opens as the receipt file
    const images = x.attachments.filter((a) => isImageFile(a.url)).map((a) => a.url);
    const file = x.attachments.find((a) => !isImageFile(a.url));

    return {
        id: -x.id,
        expense_id: x.id,
        vehicle_id: 0,
        registration: x.registration ?? undefined,
        type: 'other_cost',
        category_id: x.category_id,
        category: x.category_name || 'Expense',
        date: x.date,
        mileage: null,
        cost: x.amount,
        supplier: '',
        invoice_no: '',
        note: x.note,
        // sent to the bookkeeper counts as approved here
        status: x.status === 'sent' ? 'approved' : x.status,
        submitted_by: x.user_name ?? undefined,
        submitted_by_image: x.user_image,
        project: x.project_name ?? undefined,
        decided_by: x.decided_by ?? undefined,
        decided_by_image: x.decided_by_image,
        decided_at: x.decided_at ?? undefined,
        photos: images,
        ...(file && {file_url: file.url, file_name: decodeURIComponent(file.url.split('?')[0].split('/').pop() || 'Receipt')}),
        attachment_count: x.attachments.length,
        created_by: '',
        created_at: '',
    };
};

const typeOf = (e: Row) => (e.category ? {label: e.category, color: 'secondary' as const} : EVENT_TYPES[e.type]);

const describe = (e: Row) =>
    e.type === 'mileage_claim'
        ? `${e.claim_miles ?? 0} business miles × ${e.claim_rate ?? 0}p${e.note ? ` · ${e.note}` : ''}`
        : [e.supplier, e.note].filter(Boolean).join(' · ') || '-';

const Expenses: React.FC = () => {
    const session = useSession();
    const user = session.data?.user as User & {company_id?: number | null; id?: number};
    const companyId = user?.company_id;
    const [expenses, setExpenses] = useState<Row[]>([]);

    const [loading, setLoading] = useState(true);
    const [navRefresh, setNavRefresh] = useState(0);

    const [view, setView] = useState<View>('pending');
    const [search, setSearch] = useState('');
    const [filters, setFilters] = useState({vehicle: '', category: ''});
    const [dates, setDates] = useState<DateRange>(NO_DATES);
    const [sorting, setSorting] = useState<SortingState>([]);
    const [pagination, setPagination] = useState({pageIndex: 0, pageSize: 50});
    const [selected, setSelected] = useState<Set<number>>(new Set());
    const [openId, setOpenId] = useState<number | null>(null);
    const [toReject, setToReject] = useState<number[]>([]);
    const [reason, setReason] = useState('');

    const loadExpenses = useCallback(async () => {
        if (!companyId) return;
        const [events, companyExpenses] = await Promise.all([
            api
                .get('vehicles/events/get', {params: {status: 'any'}})
                .then((res) => (res.data?.info ?? []) as Row[])
                .catch(() => [] as Row[]),
            api
                .get('vehicles/expenses/get')
                .then((res) => ((res.data?.info ?? []) as CompanyExpense[]).map(fromCompanyExpense))
                .catch(() => [] as Row[]),
        ]);
        setExpenses([...events, ...companyExpenses]);
    }, [companyId]);

    useEffect(() => {
        if (!companyId) {
            if (companyId === null) setLoading(false);
            return;
        }
        setLoading(true);
        loadExpenses().finally(() => setLoading(false));
    }, [companyId, loadExpenses]);

    // after a decision: the list and the tab count
    const refresh = () => {
        loadExpenses();
        setNavRefresh((n) => n + 1);
    };

    // only expenses still waiting can be decided; company expenses go through the expense approval
    const decideExpenses = async (ids: number[], approve: boolean, reason = '') => {
        const waiting = expenses.filter((e) => ids.includes(e.id) && e.status === 'pending');
        const eventIds = waiting.filter((e) => !e.expense_id).map((e) => e.id);
        const expenseIds = waiting.filter((e) => e.expense_id).map((e) => e.expense_id);
        if (!waiting.length) return;
        await Promise.all([
            eventIds.length
                ? api.post('vehicles/events/decide', {event_ids: eventIds.join(','), approve, reason})
                : null,
            expenseIds.length
                ? api.post(approve ? 'expense/approve' : 'expense/reject', {ids: expenseIds, note: reason})
                : null,
        ]);
        refresh();
    };

    const reopenExpense = async (id: number) => {
        const e = expenses.find((x) => x.id === id);
        if (!e || !e.status || e.status === 'pending') return;
        if (e.expense_id) await api.post('expense/unapprove', {ids: [e.expense_id]});
        else await api.post('vehicles/events/reopen', {id});
        refresh();
    };

    // Expenses are what drivers send from the app (they have a status).
    const all = useMemo(
        () => expenses.filter((e) => e.status).sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id),
        [expenses],
    );
    const pending = all.filter((e) => e.status === 'pending');
    const monthStart = dayjs().startOf('month').format('YYYY-MM-DD');
    const approvedMonth = all.filter((e) => e.status === 'approved' && (e.decided_at ?? e.date) >= monthStart);
    const claimMiles = all
        .filter((e) => e.type === 'mileage_claim' && e.status !== 'rejected' && e.date >= monthStart)
        .reduce((s, e) => s + (e.claim_miles ?? 0), 0);

    const rows = useMemo(() => {
        const term = search.trim().toLowerCase();
        return all.filter((e) => {
            if (view !== 'all' && e.status !== view) return false;
            if (filters.vehicle && (e.registration ?? '') !== filters.vehicle) return false;
            if (filters.category && String(e.category_id ?? '') !== filters.category) return false;
            if (!inDateRange(e.date, dates)) return false;
            if (!term) return true;
            return [
                e.registration ?? '',
                e.submitted_by ?? '',
                e.supplier,
                e.note,
                e.project ?? '',
                e.category ?? '',
            ]
                .join(' ')
                .toLowerCase()
                .includes(term);
        });
    }, [all, view, filters, dates, search]);

    const selectedPending = [...selected].filter((id) => pending.some((p) => p.id === id));

    const approve = async (ids: number[]) => {
        await decideExpenses(ids, true);
        toast.success(ids.length > 1 ? `${ids.length} expenses approved.` : 'Expense approved.');
        setSelected(new Set());
        setOpenId(null);
    };

    const reject = async () => {
        if (!reason.trim()) {
            toast.error('Please add a reason for rejecting!');
            return;
        }
        await decideExpenses(toReject, false, reason.trim());
        toast.success(toReject.length > 1 ? `${toReject.length} expenses rejected.` : 'Expense rejected.');
        setToReject([]);
        setReason('');
        setSelected(new Set());
        setOpenId(null);
    };

    const columnHelper = createColumnHelper<Row>();
    const columns = [
        ...(view === 'pending' ? [selectColumn(rows, selected, setSelected) as any] : []),
        columnHelper.accessor('date', {
            header: 'Date',
            cell: ({row}) => (
                <Typography className="f-14" sx={{pl: 1}}>
                    {formatDate(row.original.date)}
                </Typography>
            ),
        }),
        columnHelper.accessor((e) => e.registration ?? '', {
            id: 'vehicle',
            header: 'Vehicle',
            cell: ({row}) => (
                <Box sx={{pl: 1}}>
                    <RegPlate registration={row.original.registration ?? '-'} />
                </Box>
            ),
        }),
        columnHelper.accessor((e) => e.submitted_by ?? '', {
            id: 'driver',
            header: 'Sent by',
            cell: ({row}) =>
                row.original.submitted_by ? (
                    <Box sx={{pl: 1}}>
                        <DriverName name={row.original.submitted_by} image={row.original.submitted_by_image} />
                    </Box>
                ) : (
                    <Typography className="f-14" sx={{pl: 1}}>
                        -
                    </Typography>
                ),
        }),
        // company expenses show their category; a driver-app expense shows what it is (Fuel, Repair...)
        columnHelper.accessor((e) => typeOf(e).label, {
            id: 'category',
            header: 'Category',
            cell: ({row}) => (
                <Typography className="f-14" sx={{pl: 1}}>
                    {typeOf(row.original).label}
                </Typography>
            ),
        }),
        columnHelper.accessor((e) => describe(e), {
            id: 'details',
            header: 'Details',
            // one line each, cut with "..."; the full text shows on hover
            cell: ({row}) => {
                const text = describe(row.original);
                const {project} = row.original;
                return (
                    <Tooltip
                        title={
                            <>
                                {text}
                                {project && <Box sx={{opacity: 0.8}}>{project}</Box>}
                            </>
                        }
                    >
                        <Box sx={{pl: 1, maxWidth: 260}}>
                            <Typography className="f-14" noWrap>
                                {text}
                            </Typography>
                            {project && (
                                <Typography variant="caption" color="textSecondary" noWrap display="block">
                                    {project}
                                </Typography>
                            )}
                        </Box>
                    </Tooltip>
                );
            },
        }),
        columnHelper.accessor((e) => e.file_name ?? '', {
            id: 'receipt',
            header: 'Receipt',
            cell: ({row}) =>
                row.original.file_name ? (
                    <Tooltip title={row.original.file_name}>
                        <Stack direction="row" spacing={0.5} alignItems="center" sx={{pl: 1}}>
                            <IconFileText size={16} />
                            <Typography variant="body2">Photo</Typography>
                        </Stack>
                    </Tooltip>
                ) : row.original.attachment_count ? (
                    <Stack direction="row" spacing={0.5} alignItems="center" sx={{pl: 1}}>
                        <IconFileText size={16} />
                        <Typography variant="body2">
                            {row.original.attachment_count > 1 ? `${row.original.attachment_count} files` : 'Photo'}
                        </Typography>
                    </Stack>
                ) : row.original.type === 'mileage_claim' ? (
                    <Typography variant="body2" color="textSecondary" sx={{pl: 1}}>
                        Not needed
                    </Typography>
                ) : (
                    <Chip size="small" color="warning" variant="outlined" label="Missing" />
                ),
        }),
        columnHelper.accessor('cost', {
            header: 'Amount',
            cell: ({row}) => (
                <Typography className="f-14" fontWeight={700} sx={{pl: 1, fontVariantNumeric: 'tabular-nums'}}>
                    {money(row.original.cost)}
                </Typography>
            ),
        }),
        columnHelper.accessor('status', {
            header: 'Status',
            cell: ({row}) => {
                const e = row.original;
                const s = EXPENSE_STATUS[e.status ?? 'pending'];
                return (
                    <Tooltip
                        title={
                            e.status === 'rejected' && e.reject_reason
                                ? `Reason: ${e.reject_reason}`
                                : e.decided_by
                                  ? `${s.label} by ${e.decided_by} · ${formatDate(e.decided_at)}`
                                  : ''
                        }
                    >
                        <Chip size="small" color={s.color} label={s.label} />
                    </Tooltip>
                );
            },
        }),
        columnHelper.display({
            id: 'actions',
            header: 'Actions',
            cell: ({row}) =>
                row.original.status === 'pending' ? (
                    <Stack direction="row" spacing={0.5}>
                        <Tooltip title="Approve">
                            <IconButton color="success" onClick={() => approve([row.original.id])}>
                                <IconCheck size={18} />
                            </IconButton>
                        </Tooltip>
                        <Tooltip title="Reject">
                            <IconButton
                                color="error"
                                onClick={() => {
                                    setReason('');
                                    setToReject([row.original.id]);
                                }}
                            >
                                <IconX size={18} />
                            </IconButton>
                        </Tooltip>
                    </Stack>
                ) : (
                    <Typography variant="body2" color="textSecondary">
                        -
                    </Typography>
                ),
        }),
    ];

    const table = useReactTable({
        data: rows,
        columns,
        state: {sorting, pagination},
        onSortingChange: setSorting,
        onPaginationChange: setPagination,
        getCoreRowModel: getCoreRowModel(),
        getSortedRowModel: getSortedRowModel(),
        getPaginationRowModel: getPaginationRowModel(),
        autoResetPageIndex: true,
    });

    const open = all.find((e) => e.id === openId) ?? null;

    // the vehicles that have an expense
    const vehicleOptions = [...new Set(all.map((e) => e.registration ?? '').filter(Boolean))].map((registration) => ({
        value: registration,
        label: registration,
    }));
    
    const categoryOptions = [
        ...new Map(all.filter((e) => e.category_id).map((e) => [String(e.category_id), e.category ?? ''])).entries(),
    ]
        .map(([value, label]) => ({value, label}))
        .sort((a, b) => a.label.localeCompare(b.label));


    if (companyId === null) return <NoCompany />;

    return (
        <Box sx={FLEET_PAGE_SX}>
            <FleetNav refresh={navRefresh} />

            <Box px={2} pt={2}>
                <Typography variant="h5" fontWeight={700}>
                    Expenses
                </Typography>
                <Typography variant="body2" color="textSecondary">
                    Costs and mileage claims drivers send from the app. Approved ones are added to the vehicle&apos;s
                    costs; the driver sees the decision in the app.
                </Typography>
            </Box>

            <Grid container spacing={2} sx={{px: 2, pt: 2}}>
                <Grid size={{xs: 12, sm: 4}}>
                    <StatTile
                        tone="blue"
                        label="Waiting for approval"
                        value={pending.length}
                        sub={
                            pending.length
                                ? money(pending.reduce((s, e) => s + (e.cost ?? 0), 0))
                                : 'Nothing to approve'
                        }
                    />
                </Grid>
                <Grid size={{xs: 6, sm: 4}}>
                    <StatTile
                        tone="purple"
                        label="Approved this month"
                        value={money(approvedMonth.reduce((s, e) => s + (e.cost ?? 0), 0))}
                        sub={`${approvedMonth.length} expense${approvedMonth.length === 1 ? '' : 's'}`}
                    />
                </Grid>
                <Grid size={{xs: 6, sm: 4}}>
                    <StatTile
                        tone="green"
                        label="Mileage claimed this month"
                        value={`${claimMiles} mi`}
                        sub="Private cars, not rejected"
                    />
                </Grid>
            </Grid>

            <Tabs
                value={view}
                onChange={(_, v: View) => {
                    setView(v);
                    setSelected(new Set());
                }}
                sx={{px: 2, mt: 1}}
            >
                <Tab value="pending" label={`Waiting (${pending.length})`} />
                <Tab value="approved" label="Approved" />
                <Tab value="rejected" label="Rejected" />
                <Tab value="all" label="All" />
            </Tabs>
            <Divider />

            <Stack direction={{xs: 'column', sm: 'row'}} justifyContent="space-between" mx={2} my={1.5} spacing={1}>
                <Stack direction="row" spacing={1} alignItems="center">
                    <TextField
                        size="small"
                        placeholder="Search vehicle, driver, supplier or project..."
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        sx={{minWidth: {sm: 320}}}
                        slotProps={{
                            input: {
                                endAdornment: (
                                    <InputAdornment position="end">
                                        <IconSearch size={16} />
                                    </InputAdornment>
                                ),
                            },
                        }}
                    />
                    <FilterButton
                        value={filters}
                        onApply={(v) =>
                            setFilters({vehicle: v.vehicle ?? '', category: v.category ?? ''})
                        }
                        fields={[
                            {key: 'vehicle', label: 'Vehicle', options: vehicleOptions, searchable: true},
                            {key: 'category', label: 'Category', options: categoryOptions},
                        ]}
                    />
                    <DateRangeFilter value={dates} onChange={setDates} />
                </Stack>
                {view === 'pending' && selectedPending.length > 0 && (
                    <Stack direction="row" spacing={1}>
                        <Button
                            variant="outlined"
                            color="success"
                            startIcon={<IconCheck size={18} />}
                            onClick={() => approve(selectedPending)}
                        >
                            Approve {selectedPending.length}
                        </Button>
                        <Button
                            variant="outlined"
                            color="error"
                            startIcon={<IconX size={18} />}
                            onClick={() => {
                                setReason('');
                                setToReject(selectedPending);
                            }}
                        >
                            Reject {selectedPending.length}
                        </Button>
                    </Stack>
                )}
            </Stack>
            <Divider />

            {!loading && rows.length === 0 ? (
                <Stack alignItems="center" spacing={1} py={6}>
                    <Typography variant="h6">{view === 'pending' ? 'All caught up' : 'Nothing here'}</Typography>
                    <Typography color="textSecondary">
                        {view === 'pending' && !search && !filters.vehicle && !filters.category && !dates.start && !dates.end
                            ? 'No expenses are waiting for approval.'
                            : 'No expenses match this view.'}
                    </Typography>
                </Stack>
            ) : (
                <>
                    <InventoryTable
                        table={table}
                        loading={loading}
                        rowCount={rows.length}
                        onRowClick={(e: Row) => setOpenId(e.id)}
                    />
                    <Divider />
                    <TablePaginationFooter
                        table={table}
                        totalRows={rows.length}
                        selectedCount={selectedPending.length}
                    />
                </>
            )}

            {open && (
                <Dialog open onClose={() => setOpenId(null)} fullWidth maxWidth="xs">
                    <DialogTitle>
                        <Stack direction="row" spacing={1} alignItems="center">
                            <span>{typeOf(open).label}</span>
                            <RegPlate registration={open.registration ?? '-'} />
                        </Stack>
                    </DialogTitle>
                    <DialogContent>
                        <Typography variant="h4" fontWeight={700} mb={1}>
                            {money(open.cost)}
                        </Typography>
                        <Stack spacing={0.75}>
                            {(
                                [
                                    ['Date', formatDate(open.date)],
                                    [
                                        'Sent by',
                                        open.submitted_by ? (
                                            <PersonInline name={open.submitted_by} image={open.submitted_by_image} />
                                        ) : (
                                            '-'
                                        ),
                                    ],
                                    ['Project', open.project ?? '-'],
                                    ...(open.type === 'mileage_claim'
                                        ? [
                                              [
                                                  'Claim',
                                                  `${open.claim_miles} business miles × ${open.claim_rate}p per mile`,
                                              ],
                                          ]
                                        : open.expense_id
                                          ? [['Category', open.category ?? '-']]
                                          : [['Supplier', open.supplier || '-']]),
                                    ['Note', open.note || '-'],
                                ] as [string, React.ReactNode][]
                            ).map(([label, value]) => (
                                <Stack key={label} direction="row" justifyContent="space-between" spacing={2}>
                                    <Typography variant="body2" color="textSecondary">
                                        {label}
                                    </Typography>
                                    <Typography
                                        variant="body2"
                                        fontWeight={600}
                                        textAlign="right"
                                        sx={{minWidth: 0, overflowWrap: 'anywhere'}}
                                    >
                                        {value}
                                    </Typography>
                                </Stack>
                            ))}
                        </Stack>
                        <Stack
                            direction="row"
                            justifyContent="space-between"
                            alignItems="flex-start"
                            spacing={2}
                            mt={0.75}
                        >
                            <Typography variant="body2" color="textSecondary">
                                Receipt
                            </Typography>
                            {open.file_url && (isImageFile(open.file_name) || isImageFile(open.file_url)) ? (
                                <PhotoThumbs photos={[open.file_url]} size={96} />
                            ) : open.file_url ? (
                                <Stack direction="row" spacing={0.5} alignItems="center" sx={{minWidth: 0}}>
                                    <IconFileText size={16} />
                                    <Typography variant="body2" fontWeight={600} noWrap title={open.file_name}>
                                        <FileLink url={open.file_url} name="Open receipt" />
                                    </Typography>
                                </Stack>
                            ) : open.photos?.length ? (
                                <PhotoThumbs photos={open.photos} size={96} />
                            ) : (
                                <Typography variant="body2" fontWeight={600}>
                                    {open.type === 'mileage_claim' ? 'Not needed' : 'Missing'}
                                </Typography>
                            )}
                        </Stack>
                        {!open.file_name &&
                            !open.photos?.length &&
                            !open.attachment_count &&
                            open.type !== 'mileage_claim' &&
                            open.status === 'pending' && (
                                <Alert severity="warning" sx={{mt: 2}}>
                                    No receipt photo. Ask the driver for one before approving.
                                </Alert>
                            )}
                        {open.status !== 'pending' && (
                            <Alert severity={open.status === 'approved' ? 'success' : 'error'} sx={{mt: 2}}>
                                {EXPENSE_STATUS[open.status ?? 'pending'].label} by{' '}
                                <PersonInline name={open.decided_by} image={open.decided_by_image} /> ·{' '}
                                {formatDate(open.decided_at)}
                                {open.reject_reason ? `. Reason: ${open.reject_reason}` : ''}
                            </Alert>
                        )}
                    </DialogContent>
                    <DialogActions>
                        {open.status === 'pending' ? (
                            <>
                                <Button
                                    color="error"
                                    onClick={() => {
                                        setReason('');
                                        setToReject([open.id]);
                                    }}
                                    sx={{mr: 'auto'}}
                                >
                                    Reject
                                </Button>
                                <Button variant="outlined" onClick={() => setOpenId(null)}>
                                    Close
                                </Button>
                                <Button variant="contained" color="success" onClick={() => approve([open.id])}>
                                    Approve
                                </Button>
                            </>
                        ) : (
                            <>
                                <Tooltip title="Use this if it was approved or rejected by mistake. The driver sees it as waiting again.">
                                    <Button
                                        sx={{mr: 'auto'}}
                                        startIcon={<IconArrowBackUp size={16} />}
                                        onClick={async () => {
                                            await reopenExpense(open.id);
                                            toast.success('Moved back to Waiting for approval.');
                                            setOpenId(null);
                                            setView('pending');
                                        }}
                                    >
                                        Move back to waiting
                                    </Button>
                                </Tooltip>
                                <Button variant="outlined" onClick={() => setOpenId(null)}>
                                    Close
                                </Button>
                            </>
                        )}
                    </DialogActions>
                </Dialog>
            )}

            <ConfirmDialog
                open={toReject.length > 0}
                title={toReject.length > 1 ? `Reject ${toReject.length} expenses` : 'Reject expense'}
                message="The driver sees your reason in the app."
                confirmLabel="Reject"
                onClose={() => {
                    setToReject([]);
                    setReason('');
                }}
                onConfirm={reject}
            >
                <CustomTextField
                    autoFocus
                    fullWidth
                    multiline
                    minRows={2}
                    placeholder="Reason..."
                    value={reason}
                    onChange={(e: any) => setReason(e.target.value.slice(0, 200))}
                    sx={{mt: 2}}
                />
            </ConfirmDialog>
        </Box>
    );
};

export default Expenses;
