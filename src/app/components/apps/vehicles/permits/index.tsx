'use client';
import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
    Box,
    Button,
    Chip,
    Divider,
    Grid,
    IconButton,
    InputAdornment,
    Stack,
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
import {
    IconAlertTriangle,
    IconCheck,
    IconCircleCheck,
    IconDownload,
    IconParking,
    IconPlus,
    IconSearch,
    IconTrash,
    IconX,
} from '@tabler/icons-react';
import dayjs from 'dayjs';
import toast from 'react-hot-toast';
import {useRouter} from 'next/navigation';
import {useSession} from 'next-auth/react';
import {User} from 'next-auth';
import TablePaginationFooter from '@/app/components/common/TablePaginationFooter';
import api from '@/utils/axios';
import InventoryTable from '../../inventory-new/shared/InventoryTable';
import ConfirmDialog from '../../inventory-new/shared/ConfirmDialog';
import FilterButton from '../../inventory-new/shared/FilterButton';
import {selectColumn} from '../../inventory-new/shared/selectColumn';
import FleetNav, {FLEET_PAGE_SX} from '../shared/fleet-nav';
import {CARD_TONE, StatCard} from '../shared/common';
import {DriverName, NoCompany, RegPlate} from '../shared';
import {downloadExcel} from '../lib/csv';
import {PERMIT_ORDER, PermitDrawer, PermitRejectDialog} from '../shared/permit-forms';
import {applyRules, formatDate, ParkingPermit, PERMIT_STATE, PermitState, permitState, Vehicle} from '../lib/types';
import {NewPermit} from '../lib/requests';
import {vehicleDetailUrl} from '../lib/detail-link';

type Focus = 'all' | 'active' | 'attention';

// Needs the office: a request to approve, or a permit that is ending or has ended.
const ATTENTION: PermitState[] = ['pending', 'expiring', 'expired'];

const PermitsPage: React.FC = () => {
    const router = useRouter();
    const session = useSession();
    const user = session.data?.user as User & {company_id?: number | null};
    const companyId = user?.company_id;

    const [permits, setPermits] = useState<ParkingPermit[]>([]);
    // current vehicles: the add form's picker and the rows' make / model
    const [vehicles, setVehicles] = useState<Vehicle[]>([]);
    const [loading, setLoading] = useState(true);
    const [navRefresh, setNavRefresh] = useState(0);

    const loadPermits = useCallback(async () => {
        if (!companyId) return;
        try {
            const res = await api.get('vehicles/permits/get');
            setPermits(res.data?.info ?? []);
        } catch {
            // the API's message is already shown
        }
    }, [companyId]);

    const loadVehicles = useCallback(async () => {
        if (!companyId) return;
        try {
            const res = await api.get('vehicles/get');
            applyRules(res.data?.data?.rules);
            setVehicles(res.data?.info ?? []);
        } catch {
            // the API's message is already shown
        }
    }, [companyId]);

    useEffect(() => {
        if (!companyId) return;
        setLoading(true);
        Promise.all([loadPermits(), loadVehicles()]).finally(() => setLoading(false));
    }, [companyId, loadPermits, loadVehicles]);

    // after a change: the permits and the tab counts (pending permits)
    const refresh = () => {
        loadPermits();
        setNavRefresh((n) => n + 1);
    };

    // office-added permits are approved by the API straight away
    const addPermit = async (permit: NewPermit) => {
        await api.post('vehicles/permits/create', permit);
        refresh();
    };

    const decidePermit = async (id: number, approve: boolean, reason = '') => {
        await api.post('vehicles/permits/decide', {id, approve, reason});
        refresh();
    };

    // make / model by vehicle (the rows are current vehicles only)

    const [focus, setFocus] = useState<Focus>('all');
    const [search, setSearch] = useState('');
    const [filters, setFilters] = useState({state: '', vehicle: '', zone: ''});
    const [sorting, setSorting] = useState<SortingState>([]);
    const [pagination, setPagination] = useState({pageIndex: 0, pageSize: 50});
    const [selected, setSelected] = useState<Set<number>>(new Set());
    const [adding, setAdding] = useState(false);
    const [toReject, setToReject] = useState<ParkingPermit | null>(null);
    const [toRemove, setToRemove] = useState<ParkingPermit | null>(null);

    // Fleet vehicles only; needing action first, then by end date.
    const all = useMemo(
        () =>
            permits
                .filter((p) => p.vehicle_status !== 'archived')
                .sort(
                    (a, b) =>
                        PERMIT_ORDER[permitState(a)] - PERMIT_ORDER[permitState(b)] ||
                        a.valid_until.localeCompare(b.valid_until),
                ),
        [permits],
    );
    const counts = {
        all: all.length,
        active: all.filter((p) => permitState(p) === 'active').length,
        attention: all.filter((p) => ATTENTION.includes(permitState(p))).length,
        pending: all.filter((p) => p.status === 'pending').length,
    };

    const rows = useMemo(() => {
        const term = search.trim().toLowerCase();
        return all.filter((p) => {
            const state = permitState(p);
            if (focus === 'active' && state !== 'active') return false;
            if (focus === 'attention' && !ATTENTION.includes(state)) return false;
            if (filters.state && state !== filters.state) return false;
            if (filters.vehicle && String(p.vehicle_id) !== filters.vehicle) return false;
            if (filters.zone && p.zone.trim().toLowerCase() !== filters.zone) return false;
            if (!term) return true;
            return [p.registration ?? '', p.zone, p.issuer, p.reference, p.driver ?? '', p.requested_by]
                .join(' ')
                .toLowerCase()
                .includes(term);
        });
    }, [all, focus, filters, search]);

    const openVehicle = (p: ParkingPermit) => router.push(vehicleDetailUrl(p.vehicle_id, 'permits'));

    const exportCsv = async () => {
        const list = selected.size ? rows.filter((p) => selected.has(p.id)) : rows;
        if (!list.length) {
            toast.error('No permits to export.');
            return;
        }
        try {
            await downloadExcel(
                `parking-permits-${dayjs().format('YYYY-MM-DD')}`,
                [
                    'Registration',
                    'Zone / car park',
                    'Issued by',
                    'Driver',
                    'Reference',
                    'Valid from',
                    'Valid until',
                    'Status',
                    'Approved by',
                ],
                list.map((p) => [
                    p.registration ?? '',
                    p.zone,
                    p.issuer,
                    p.driver ?? '',
                    p.reference,
                    formatDate(p.valid_from),
                    formatDate(p.valid_until),
                    PERMIT_STATE[permitState(p)].label,
                    p.status === 'pending' ? '' : p.decided_by,
                ]),
            );
        } catch (e: any) {
            toast.error(e?.response?.data?.message || 'Export failed. Please try again.');
            return;
        }
        toast.success(`${list.length} permit${list.length === 1 ? '' : 's'} exported.`);
    };

    const columnHelper = createColumnHelper<ParkingPermit>();
    const columns = [
        selectColumn(rows, selected, setSelected) as any,
        columnHelper.accessor((p) => p.registration ?? '', {
            id: 'vehicle',
            header: 'Vehicle',
            cell: ({row}) => (
                <Box sx={{pl: 1}}>
                    <RegPlate registration={row.original.registration ?? '-'} />
                    <Typography variant="caption" color="textSecondary" display="block" mt={0.25} noWrap>
                        {row.original.make_model}
                    </Typography>
                </Box>
            ),
        }),
        columnHelper.accessor('zone', {
            header: 'Zone / issuer',
            cell: ({row}) => (
                <Box sx={{pl: 1}}>
                    <Typography className="f-14" fontWeight={600}>
                        {row.original.zone}
                    </Typography>
                    <Typography variant="caption" color="textSecondary">
                        {row.original.issuer}
                    </Typography>
                </Box>
            ),
        }),
        columnHelper.accessor((p) => p.driver ?? '', {
            id: 'driver',
            header: 'Driver',
            cell: ({row}) => (
                <Box sx={{pl: 1}}>
                    {row.original.driver ? (
                        <DriverName name={row.original.driver} image={row.original.driver_image} />
                    ) : (
                        <Typography className="f-14">-</Typography>
                    )}
                </Box>
            ),
        }),
        columnHelper.accessor('reference', {
            header: 'Reference',
            cell: ({row}) => (
                <Typography className="f-14" sx={{pl: 1}}>
                    {row.original.reference || '-'}
                </Typography>
            ),
        }),
        columnHelper.accessor('valid_from', {
            header: 'Valid from',
            cell: ({row}) => (
                <Typography className="f-14" sx={{pl: 1}}>
                    {formatDate(row.original.valid_from)}
                </Typography>
            ),
        }),
        columnHelper.accessor('valid_until', {
            header: 'Valid until',
            cell: ({row}) => {
                const state = permitState(row.original);
                return (
                    <Typography
                        className="f-14"
                        sx={{pl: 1}}
                        color={state === 'expired' ? 'error' : state === 'expiring' ? 'warning.dark' : undefined}
                        fontWeight={state === 'expiring' || state === 'expired' ? 600 : undefined}
                    >
                        {formatDate(row.original.valid_until)}
                    </Typography>
                );
            },
        }),
        columnHelper.accessor((p) => PERMIT_ORDER[permitState(p)], {
            id: 'status',
            header: 'Status',
            cell: ({row}) => {
                const p = row.original;
                const s = PERMIT_STATE[permitState(p)];
                return (
                    <Tooltip title={p.status === 'rejected' && p.reject_reason ? `Reason: ${p.reject_reason}` : ''}>
                        <Chip size="small" color={s.color} label={s.label} />
                    </Tooltip>
                );
            },
        }),
        columnHelper.accessor((p) => (p.status === 'pending' ? p.requested_by : p.decided_by), {
            id: 'by',
            header: 'Requested / approved by',
            cell: ({row}) => {
                const p = row.original;
                const name = p.status === 'pending' ? p.requested_by : p.decided_by;
                const image = p.status === 'pending' ? p.requested_by_image : p.decided_by_image;
                return (
                    <Box sx={{pl: 1}}>
                        {name ? (
                            <DriverName name={name} image={image} />
                        ) : (
                            <Typography className="f-14" noWrap>
                                -
                            </Typography>
                        )}
                        <Typography variant="caption" color="textSecondary">
                            {p.status === 'pending'
                                ? 'Requested in the app'
                                : `${p.status === 'approved' ? 'Approved' : 'Rejected'} · ${formatDate(p.decided_at)}`}
                        </Typography>
                    </Box>
                );
            },
        }),
        columnHelper.display({
            id: 'actions',
            header: 'Actions',
            cell: ({row}) => {
                const p = row.original;
                return (
                    <Stack direction="row" spacing={0.5}>
                        {p.status === 'pending' && (
                            <>
                                <Tooltip title="Approve">
                                    <IconButton
                                        color="success"
                                        onClick={async () => {
                                            try {
                                                await decidePermit(p.id, true);
                                            } catch {
                                                return;
                                            }
                                            toast.success(`${p.zone} approved.`);
                                        }}
                                    >
                                        <IconCheck size={18} />
                                    </IconButton>
                                </Tooltip>
                                <Tooltip title="Reject">
                                    <IconButton color="error" onClick={() => setToReject(p)}>
                                        <IconX size={18} />
                                    </IconButton>
                                </Tooltip>
                            </>
                        )}
                        <Tooltip title="Remove">
                            <IconButton color="error" onClick={() => setToRemove(p)}>
                                <IconTrash size={18} />
                            </IconButton>
                        </Tooltip>
                    </Stack>
                );
            },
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

    // the vehicles that have a permit
    const vehicleOptions = [...new Map(all.map((p) => [p.vehicle_id, p.registration ?? ''])).entries()].map(
        ([id, registration]) => ({value: String(id), label: registration}),
    );
    // the zones on permits; one zone typed in another letter case counts once
    const zoneOptions = [...new Map(all.map((p) => [p.zone.trim().toLowerCase(), p.zone.trim()])).entries()]
        .map(([value, label]) => ({value, label}))
        .sort((a, b) => a.label.localeCompare(b.label));
    const stateOptions = (Object.keys(PERMIT_STATE) as PermitState[]).map((s) => ({
        value: s,
        label: PERMIT_STATE[s].label,
    }));

    const cards: {
        key: Focus;
        label: string;
        count: number;
        hint: string;
        icon: React.ReactNode;
        color: 'primary' | 'success' | 'warning';
    }[] = [
        {
            key: 'all',
            label: 'Permits',
            count: counts.all,
            hint: 'Across the fleet',
            icon: <IconParking size={22} />,
            color: 'primary',
        },
        {
            key: 'active',
            label: 'Active',
            count: counts.active,
            hint: 'Valid today',
            icon: <IconCircleCheck size={22} />,
            color: 'success',
        },
        {
            key: 'attention',
            label: 'Needs attention',
            count: counts.attention,
            hint: counts.pending ? `${counts.pending} waiting for approval` : 'Ending soon or ended',
            icon: <IconAlertTriangle size={22} />,
            color: 'warning',
        },
    ];

    if (companyId === null) return <NoCompany />;

    return (
        <Box sx={FLEET_PAGE_SX}>
            <FleetNav refresh={navRefresh} />

            <Box px={2} pt={2}>
                <Typography variant="h5" fontWeight={700}>
                    Parking permits
                </Typography>
                <Typography variant="body2" color="textSecondary">
                    Every parking permit across the fleet. Drivers can request one in the app; you approve it here or on
                    the vehicle. A renewal reminder shows 30 days before a permit ends.
                </Typography>
            </Box>

            <Grid container spacing={2} sx={{px: 2, pt: 2}}>
                {cards.map((card) => (
                    <Grid key={card.key} size={{xs: 12, sm: 4}}>
                        <StatCard
                            icon={card.icon}
                            tone={CARD_TONE[card.color]}
                            value={card.count}
                            label={`${card.label} · ${card.hint}`}
                            active={focus === card.key && card.key !== 'all'}
                            onClick={() => {
                                setFocus(focus === card.key && card.key !== 'all' ? 'all' : card.key);
                                setSelected(new Set());
                            }}
                        />
                    </Grid>
                ))}
            </Grid>

            <Stack direction={{xs: 'column', sm: 'row'}} justifyContent="space-between" mx={2} my={1.5} spacing={1}>
                <Stack direction="row" spacing={1} alignItems="center">
                    <TextField
                        size="small"
                        placeholder="Search vehicle, zone, issuer or reference..."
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
                        onApply={(v) => setFilters({state: v.state ?? '', vehicle: v.vehicle ?? '', zone: v.zone ?? ''})}
                        fields={[
                            {key: 'state', label: 'Status', options: stateOptions},
                            {key: 'vehicle', label: 'Vehicle', options: vehicleOptions, searchable: true},
                            {key: 'zone', label: 'Zone', options: zoneOptions, searchable: true},
                        ]}
                    />
                </Stack>
                <Stack direction="row" spacing={1}>
                    <Button variant="outlined" startIcon={<IconDownload size={18} />} onClick={exportCsv}>
                        {selected.size ? `Export ${selected.size} selected` : 'Export Excel'}
                    </Button>
                    <Button
                        variant="contained"
                        startIcon={<IconPlus size={18} />}
                        onClick={() => setAdding(true)}
                        disabled={!vehicles.length}
                    >
                        Add permit
                    </Button>
                </Stack>
            </Stack>
            <Divider />

            <InventoryTable table={table} loading={loading} rowCount={rows.length} onRowClick={openVehicle} />
            <Divider />
            <TablePaginationFooter table={table} totalRows={rows.length} selectedCount={selected.size} />

            <PermitDrawer open={adding} vehicles={vehicles} onClose={() => setAdding(false)} onAdd={addPermit} />

            <PermitRejectDialog
                permit={toReject}
                onClose={() => setToReject(null)}
                onReject={(id, reason) => decidePermit(id, false, reason)}
            />

            <ConfirmDialog
                open={!!toRemove}
                title="Remove permit"
                message={
                    toRemove
                        ? `Remove ${toRemove.zone} from ${toRemove.registration ?? 'this vehicle'}?`
                        : ''
                }
                onClose={() => setToRemove(null)}
                onConfirm={async () => {
                    if (!toRemove) return;
                    try {
                        await api.post('vehicles/permits/delete', {permit_ids: String(toRemove.id)});
                    } catch {
                        return;
                    }
                    refresh();
                    setSelected((prev) => {
                        const next = new Set(prev);
                        next.delete(toRemove.id);
                        return next;
                    });
                    toast.success('Permit removed.');
                    setToRemove(null);
                }}
            />
        </Box>
    );
};

export default PermitsPage;
