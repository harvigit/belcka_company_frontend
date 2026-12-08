'use client';
import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
    Box,
    Button,
    ButtonBase,
    Chip,
    Divider,
    Grid,
    IconButton,
    InputAdornment,
    MenuItem,
    Popover,
    Stack,
    TextField,
    ToggleButton,
    ToggleButtonGroup,
    Tooltip,
    Typography,
} from '@mui/material';
import {
    createColumnHelper,
    getCoreRowModel,
    getPaginationRowModel,
    getSortedRowModel,
    SortingState,
    useReactTable,
} from '@tanstack/react-table';
import {
    IconAlertTriangle,
    IconArchive,
    IconArrowBackUp,
    IconCalendar,
    IconCalendarX,
    IconCar,
    IconChecklist,
    IconClipboardCheck,
    IconDownload,
    IconEdit,
    IconPlus,
    IconSearch,
    IconTool,
    IconUserPlus,
} from '@tabler/icons-react';
import toast from 'react-hot-toast';
import {useSession} from 'next-auth/react';
import {User} from 'next-auth';
import TablePaginationFooter from '@/app/components/common/TablePaginationFooter';
import {usePersistentColumnVisibility} from '@/hooks/usePersistentColumnVisibility';
import ColumnVisibilityButton from '../../inventory-new/shared/ColumnVisibilityButton';
import FilterButton from '../../inventory-new/shared/FilterButton';
import InventoryTable from '../../inventory-new/shared/InventoryTable';
import ConfirmDialog from '../../inventory-new/shared/ConfirmDialog';
import {useRouter} from 'next/navigation';
import api from '@/utils/axios';
import AssignDriverDialog from '../shared/assign-dialog';
import {DriverName, DueCell, NoCompany, RegPlate, SELECT_MENU_PROPS} from '../shared';
import {downloadExcel} from '../lib/csv';
import {
    applyRules,
    applyTypes,
    DriverOption,
    dueItems,
    FLEET_TYPES,
    FleetSummary,
    formatDate,
    formatMiles,
    fuelLabel,
    money,
    nextDue,
    statusInfo,
    typeLabel,
    Vehicle,
    VEHICLE_STATUSES,
} from '../lib/types';
import {useDrivers} from '../hooks/useDrivers';
import {useVehicleEditor} from '../hooks/useVehicleEditor';
import FleetNav, {FLEET_PAGE_SX} from '../shared/fleet-nav';
import {CARD_TONE, StatCard} from '../shared/common';
import CustomTextField from '@/app/components/forms/theme-elements/CustomTextField';
import DateInput from '../shared/date-input';
import dayjs from 'dayjs';
import {vehicleDetailUrl} from '../lib/detail-link';

type QuickFilter = 'all' | 'active' | 'overdue' | 'service';
type View = 'current' | 'archived';
type Period = '30' | '90' | '365' | 'year' | 'all' | 'custom';

const PERIODS: Record<Period, {label: string; short: string}> = {
    '30': {label: 'Last 30 days', short: '30 days'},
    '90': {label: 'Last 90 days', short: '90 days'},
    '365': {label: 'Last 12 months', short: '12 months'},
    year: {label: 'This year', short: 'this year'},
    all: {label: 'All time', short: 'all time'},
    custom: {label: 'Choose dates...', short: 'dates'},
};

const noFilters = {type: '', status: ''};

// vehicles/get?usage=true: miles and costs in the chosen period, and the vehicle's permits
type VehicleRow = Vehicle & {miles: number; costs: number; permits: {total: number; attention: number}};

// The odometer, changed from the list: click the reading, type the new one, Save.
const MileageCell: React.FC<{vehicle: VehicleRow; periodName: string; onSaved: () => void}> = ({
    vehicle,
    periodName,
    onSaved,
}) => {
    const [anchor, setAnchor] = useState<HTMLElement | null>(null);
    const [value, setValue] = useState('');
    const [saving, setSaving] = useState(false);
    const editable = vehicle.status !== 'archived';
    const miles = value === '' ? NaN : Number(value);
    const valid = Number.isInteger(miles) && miles >= 0;

    const save = async () => {
        if (!valid || miles === vehicle.mileage) {
            setAnchor(null);
            return;
        }
        setSaving(true);
        try {
            await api.post('vehicles/update', {id: vehicle.id, mileage: miles});
        } catch {
            // the API's message is already shown
            return;
        } finally {
            setSaving(false);
        }
        toast.success(`${vehicle.registration} mileage set to ${formatMiles(miles)}.`);
        setAnchor(null);
        onSaved();
    };

    const reading = (
        <>
            <Typography className="f-14" fontWeight={600}>
                {formatMiles(vehicle.mileage)}
            </Typography>
            <Typography variant="caption" color="textSecondary">
                +{formatMiles(vehicle.miles)}
            </Typography>
        </>
    );

    if (!editable) return <Box sx={{pl: 1, fontVariantNumeric: 'tabular-nums'}}>{reading}</Box>;

    return (
        <>
            <Tooltip title="Change mileage">
                <ButtonBase
                    onClick={(e) => {
                        setValue(String(vehicle.mileage ?? ''));
                        setAnchor(e.currentTarget);
                    }}
                    sx={{
                        px: 1,
                        py: 0.25,
                        borderRadius: 1,
                        display: 'block',
                        textAlign: 'left',
                        fontVariantNumeric: 'tabular-nums',
                        '&:hover': {backgroundColor: 'action.hover'},
                    }}
                    aria-label={`Change mileage of ${vehicle.registration}, ${periodName}`}
                >
                    {reading}
                </ButtonBase>
            </Tooltip>
            <Popover
                open={!!anchor}
                anchorEl={anchor}
                onClose={() => !saving && setAnchor(null)}
                anchorOrigin={{vertical: 'bottom', horizontal: 'left'}}
                // clicks inside must not open the vehicle (the popup sits inside the row in React)
                onClick={(e) => e.stopPropagation()}
            >
                <Box
                    component="form"
                    sx={{p: 2, width: 260}}
                    onSubmit={(e: React.FormEvent) => {
                        e.preventDefault();
                        save();
                    }}
                >
                    <Typography variant="subtitle2" mb={1}>
                        {vehicle.registration} · mileage
                    </Typography>
                    <CustomTextField
                        autoFocus
                        fullWidth
                        size="small"
                        type="number"
                        value={value}
                        onChange={(e: any) => setValue(e.target.value)}
                        error={value !== '' && !valid}
                        helperText={
                            value !== '' && !valid
                                ? 'Enter whole miles, 0 or more.'
                                : valid && miles < vehicle.mileage
                                  ? `Lower than now (${formatMiles(vehicle.mileage)}).`
                                  : 'The odometer reading now.'
                        }
                        slotProps={{
                            input: {endAdornment: <InputAdornment position="end">mi</InputAdornment>},
                            htmlInput: {min: 0, step: 1},
                        }}
                    />
                    <Stack direction="row" spacing={1} justifyContent="flex-end" mt={1.5}>
                        <Button size="small" onClick={() => setAnchor(null)} disabled={saving}>
                            Cancel
                        </Button>
                        <Button size="small" variant="contained" type="submit" disabled={!valid || saving}>
                            Save
                        </Button>
                    </Stack>
                </Box>
            </Popover>
        </>
    );
};

const VehicleList: React.FC = () => {
    const session = useSession();
    const user = session.data?.user as User & {company_id?: number | null; id?: number};
    const companyId = user?.company_id;
    const {columnVisibility, onColumnVisibilityChange} = usePersistentColumnVisibility({
        storageKey: `cv_${user?.company_id}_${user?.id}_vehicles`,
        enabled: !!user?.id,
    });

    const [vehicles, setVehicles] = useState<VehicleRow[]>([]);
    const [loading, setLoading] = useState(true);
    // vehicles in the Current and Archived tabs (vehicles/get data.counts)
    const [counts, setCounts] = useState({current: 0, archived: 0});
    // tiles above the list; the tab bar reads them (vehicles/summary/get)
    const [summary, setSummary] = useState<FleetSummary | null>(null);
    const [navRefresh, setNavRefresh] = useState(0);
    const {drivers, busyDriverIds, load: loadDrivers} = useDrivers();
    const router = useRouter();
    const openVehicle = (v: Vehicle) => router.push(vehicleDetailUrl(v.id));

    const [view, setView] = useState<View>('current');
    const [searchTerm, setSearchTerm] = useState('');
    const [filters, setFilters] = useState(noFilters);
    const [quick, setQuick] = useState<QuickFilter>('all');
    const [sorting, setSorting] = useState<SortingState>([]);
    const [pagination, setPagination] = useState({pageIndex: 0, pageSize: 50});
    // Period for the miles and costs columns
    const [period, setPeriod] = useState<Period>('30');
    const [custom, setCustom] = useState({
        from: dayjs().subtract(1, 'month').format('YYYY-MM-DD'),
        to: dayjs().format('YYYY-MM-DD'),
    });
    const [assignFor, setAssignFor] = useState<Vehicle | null>(null);
    const [toArchive, setToArchive] = useState<Vehicle | null>(null);

    const today = dayjs().format('YYYY-MM-DD');
    const range = useMemo(() => {
        if (period === 'all') return {from: '', to: today, name: 'all time'};
        if (period === 'year')
            return {
                from: dayjs().startOf('year').format('YYYY-MM-DD'),
                to: today,
                name: 'this year',
            };
        if (period === 'custom') {
            const from = custom.from && custom.to && custom.from > custom.to ? custom.to : custom.from;
            return {
                from,
                to: custom.to || today,
                name: `${formatDate(from)} – ${formatDate(custom.to || today)}`,
            };
        }
        return {
            from: dayjs().subtract(Number(period), 'day').format('YYYY-MM-DD'),
            to: today,
            name: PERIODS[period].short,
        };
    }, [period, custom, today]);

    // The open tab's vehicles (current by default, or archived), with the miles and costs of the period.
    const loadVehicles = useCallback(async () => {
        if (!companyId) return;
        setLoading(true);
        try {
            const res = await api.get('vehicles/get', {
                params: {...(view === 'archived' && {status: 'archived'}), usage: true, from: range.from, to: range.to},
            });
            applyRules(res.data?.data?.rules);
            applyTypes(res.data?.data?.types);
            setVehicles(res.data?.info ?? []);
            if (res.data?.data?.counts) setCounts(res.data.data.counts);
        } catch {
            // the API's message is already shown
        } finally {
            setLoading(false);
        }
    }, [companyId, view, range.from, range.to]);

    useEffect(() => {
        loadVehicles();
    }, [loadVehicles]);

    // after a change: the list, the tab counts and (driver changes) who drives what
    const refresh = (driverChanged = false) => {
        loadVehicles();
        setNavRefresh((n) => n + 1);
        if (driverChanged) loadDrivers(true);
    };

    const editor = useVehicleEditor({
        vehicles,
        drivers,
        busyDriverIds,
        onOpen: loadDrivers,
        onSaved: () => refresh(true),
    });
    const {openCreate, openEdit} = editor;

    // the change driver popup lists the company's people
    useEffect(() => {
        if (assignFor) loadDrivers();
    }, [assignFor, loadDrivers]);

    const isArchiveView = view === 'archived';

    // Any date (label: one date) overdue, worked out as on the vehicle page and Action Centre
    const isOverdue = (v: Vehicle, label?: 'Service') =>
        (v.status === 'active' || v.status === 'in_service') &&
        dueItems(v).some((i) => (!label || i.label === label) && i.state === 'overdue');

    const stats = {
        active: summary?.active ?? 0,
        actions: summary?.actions ?? 0,
        defects: summary?.defects ?? 0,
        checksDone: summary?.checks_done ?? 0,
        checksNeeded: summary?.checks_needed ?? 0,
        overdue: summary?.overdue ?? 0,
        service: summary?.service ?? 0,
    };

    const rows = useMemo(() => {
        const term = searchTerm.trim().toLowerCase();
        return vehicles.filter((v) => {
            if (filters.type && String(v.type_id) !== filters.type) return false;
            if (!isArchiveView) {
                if (filters.status && v.status !== filters.status) return false;
                if (quick === 'active' && v.status !== 'active') return false;
                if (quick === 'overdue' && !isOverdue(v)) return false;
                if (quick === 'service' && !isOverdue(v, 'Service')) return false;
            }
            if (!term) return true;
            return [v.registration, v.make_model, v.driver_name ?? '', v.gps_tracker]
                .join(' ')
                .toLowerCase()
                .includes(term);
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [vehicles, searchTerm, filters, quick, isArchiveView]);

    const handleAssign = async (vehicle: Vehicle, driver: DriverOption | null) => {
        try {
            await api.post('vehicles/update', {id: vehicle.id, driver_id: driver?.id ?? null});
        } catch {
            return;
        }
        refresh(true);
        toast.success(
            driver
                ? `${vehicle.registration} assigned to ${driver.name}.`
                : `Driver removed from ${vehicle.registration}.`,
        );
        setAssignFor(null);
    };

    const handleArchive = async () => {
        if (!toArchive) return;
        try {
            await api.post('vehicles/archive', {vehicle_ids: String(toArchive.id)});
        } catch {
            return;
        }
        refresh(!!toArchive.driver_id);
        toast.success(`${toArchive.registration} moved to Archived.`);
        setToArchive(null);
    };

    const handleRestore = async (v: Vehicle) => {
        try {
            await api.post('vehicles/unarchive', {vehicle_ids: String(v.id)});
        } catch {
            return;
        }
        refresh();
        toast.success(`${v.registration} is back in the list as Inactive. Assign a driver to use it again.`);
    };

    const columnHelper = createColumnHelper<VehicleRow>();
    const columns = [
        columnHelper.accessor('registration', {
            header: 'Vehicle',
            meta: {width: '15%'},
            cell: ({row}) => {
                const v = row.original;
                const content = (
                    <Stack spacing={0.5} alignItems="flex-start">
                        <RegPlate registration={v.registration} />
                        <Typography className="f-14" color="textSecondary" noWrap>
                            {v.make_model}
                        </Typography>
                    </Stack>
                );
                return (
                    <Tooltip title="Open vehicle" placement="right">
                        <ButtonBase
                            onClick={() => openVehicle(v)}
                            sx={{pl: 1, borderRadius: 1, textAlign: 'left', justifyContent: 'flex-start'}}
                        >
                            {content}
                        </ButtonBase>
                    </Tooltip>
                );
            },
        }),
        columnHelper.accessor('type', {
            header: 'Type',
            meta: {width: '10%'},
            cell: ({row}) => (
                <Box sx={{pl: 1}}>
                    <Typography className="f-14" noWrap>
                        {typeLabel(row.original)}
                    </Typography>
                    <Typography variant="caption" color="textSecondary">
                        {fuelLabel(row.original.fuel_type)}
                    </Typography>
                </Box>
            ),
        }),
        columnHelper.accessor((v) => v.driver_name ?? '', {
            id: 'driver',
            header: 'Driver',
            meta: {width: '15%'},
            cell: ({row}) => {
                const v = row.original;
                if (v.status === 'archived') return <Typography className="f-14">-</Typography>;
                // The driver cell opens the change driver popup (role="button" keeps it from opening the vehicle).
                if (v.driver_name || v.status === 'in_service') {
                    return (
                        <Tooltip title={v.driver_name ? 'Change driver' : 'In service: no driver'}>
                            <Box
                                role="button"
                                tabIndex={0}
                                onClick={() => setAssignFor(v)}
                                onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && setAssignFor(v)}
                                sx={{
                                    display: 'inline-flex',
                                    maxWidth: '100%',
                                    cursor: 'pointer',
                                    borderRadius: 1,
                                    px: 0.75,
                                    py: 0.5,
                                    mx: -0.75,
                                    '&:hover, &:focus-visible': {backgroundColor: 'action.hover', outline: 'none'},
                                }}
                            >
                                {v.driver_name ? (
                                    <DriverName name={v.driver_name} image={v.driver_image} />
                                ) : (
                                    <Typography className="f-14">-</Typography>
                                )}
                            </Box>
                        </Tooltip>
                    );
                }
                return (
                    <Button
                        size="small"
                        variant="outlined"
                        startIcon={<IconUserPlus size={16} />}
                        onClick={() => setAssignFor(v)}
                    >
                        Assign
                    </Button>
                );
            },
        }),
        columnHelper.accessor('mileage', {
            header: `Mileage / ${range.name}`,
            meta: {width: '11%'},
            cell: ({row}) => <MileageCell vehicle={row.original} periodName={range.name} onSaved={() => refresh()} />,
        }),
        columnHelper.accessor((v) => (v.status === 'archived' ? (v.archived_at ?? '') : (nextDue(v)?.date ?? '')), {
            id: 'next_due',
            header: isArchiveView ? 'Archived on' : 'Next due',
            meta: {width: '15%'},
            cell: ({row}) =>
                row.original.status === 'archived' ? (
                    <Typography className="f-14" sx={{pl: 1}}>
                        {formatDate(row.original.archived_at)}
                    </Typography>
                ) : (
                    <DueCell item={nextDue(row.original)} />
                ),
        }),
        columnHelper.accessor((v) => v.costs, {
            id: 'costs',
            header: `Costs · ${range.name}`,
            meta: {width: '9%'},
            cell: ({row}) => (
                <Typography className="f-14" sx={{pl: 1, fontVariantNumeric: 'tabular-nums'}}>
                    {money(row.original.costs)}
                </Typography>
            ),
        }),
        columnHelper.accessor((v) => v.permits.total, {
            id: 'permits',
            header: 'Parking permits',
            meta: {width: '10%'},
            cell: ({row}) => {
                const {total, attention} = row.original.permits;
                return (
                    <Tooltip
                        title={attention ? `${attention} need${attention === 1 ? 's' : ''} attention` : 'Open permits'}
                    >
                        <Chip
                            size="small"
                            variant={total ? 'filled' : 'outlined'}
                            color={attention ? 'warning' : total ? 'primary' : 'default'}
                            label={`${total} permit${total === 1 ? '' : 's'}`}
                            onClick={() => router.push(vehicleDetailUrl(row.original.id, 'permits'))}
                        />
                    </Tooltip>
                );
            },
        }),
        columnHelper.accessor('status', {
            header: 'Status',
            meta: {width: '8%'},
            cell: ({row}) => {
                const s = statusInfo(row.original.status);
                return (
                    <Tooltip title={s.hint}>
                        <Chip size="small" color={s.color} label={s.label} />
                    </Tooltip>
                );
            },
        }),
        columnHelper.display({
            id: 'actions',
            header: 'Actions',
            cell: ({row}) => {
                const v = row.original;
                // vehicles are archived, not deleted
                if (v.status === 'archived') {
                    return (
                        <Button
                            size="small"
                            variant="outlined"
                            startIcon={<IconArrowBackUp size={16} />}
                            onClick={() => handleRestore(v)}
                        >
                            Restore
                        </Button>
                    );
                }
                return (
                    <Stack direction="row" spacing={0.5}>
                        <Tooltip title="Edit">
                            <IconButton color="primary" onClick={() => openEdit(v)}>
                                <IconEdit size={18} />
                            </IconButton>
                        </Tooltip>
                        <Tooltip title="Archive (sold or removed)">
                            <IconButton color="error" onClick={() => setToArchive(v)}>
                                <IconArchive size={18} />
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
        state: {sorting, pagination, columnVisibility},
        onSortingChange: setSorting,
        onPaginationChange: setPagination,
        onColumnVisibilityChange,
        getCoreRowModel: getCoreRowModel(),
        getSortedRowModel: getSortedRowModel(),
        getPaginationRowModel: getPaginationRowModel(),
        autoResetPageIndex: true,
    });

    // Visible vehicles (search, filters, tiles applied), sorted like the table.
    const exportCsv = async () => {
        const list = table.getSortedRowModel().rows.map((r) => r.original);
        if (!list.length) {
            toast.error('No vehicles to export.');
            return;
        }
        const due = (v: Vehicle, label: string) => {
            const item = dueItems(v).find((i) => i.label === label);
            return item ? formatDate(item.date) : '';
        };
        try {
            await downloadExcel(
                `vehicles-${isArchiveView ? 'archived-' : ''}${dayjs().format('YYYY-MM-DD')}`,
                [
                    'Registration',
                    'Make and model',
                    'Type',
                    'Fuel',
                    'Status',
                    'Driver',
                    'Mileage',
                    'MOT due',
                    'Service due',
                    'Insurance due',
                    'Road tax due',
                    'Tyre check due',
                    'Next due',
                    `Miles (${range.name})`,
                    `Costs (${range.name})`,
                    'Parking permits',
                    'GPS tracker',
                ],
                list.map((v) => {
                    const next = nextDue(v);
                    return [
                        v.registration,
                        v.make_model,
                        typeLabel(v),
                        fuelLabel(v.fuel_type),
                        statusInfo(v.status).label,
                        v.driver_name ?? '',
                        v.mileage,
                        due(v, 'MOT'),
                        due(v, 'Service'),
                        due(v, 'Insurance'),
                        due(v, 'Road tax'),
                        due(v, 'Tyre check'),
                        next ? (next.date ? `${next.label} · ${formatDate(next.date)}` : next.label) : '',
                        v.miles,
                        v.costs.toFixed(2),
                        v.permits.total,
                        v.gps_tracker,
                    ];
                }),
                {numberColumns: [6, 13, 15], moneyColumns: [14]},
            );
        } catch (e: any) {
            toast.error(e?.response?.data?.message || 'Export failed. Please try again.');
            return;
        }
        toast.success(`${list.length} vehicle${list.length === 1 ? '' : 's'} exported.`);
    };

    const STAT_HINT: Record<string, string> = {
        active: 'In use now',
        actions: 'In the Action Centre',
        defects: 'From daily checklists',
        checks: 'Done / needed today',
        overdue: 'MOT, service, insurance, tax, tyres...',
        service: 'Past the service date',
    };

    // Vehicle tiles filter this list; the others open the Action Centre.
    const statCards: {
        key: string;
        label: string;
        value: string | number;
        icon: React.ReactNode;
        color: 'primary' | 'error' | 'warning' | 'secondary' | 'info' | 'success';
        filter?: QuickFilter;
        href?: string;
        alert?: boolean;
    }[] = [
        {
            key: 'active',
            label: 'Active vehicles',
            value: stats.active,
            icon: <IconCar size={22} />,
            color: 'primary',
            filter: 'active',
        },
        {
            key: 'actions',
            label: 'Open actions',
            value: stats.actions,
            icon: <IconChecklist size={22} />,
            color: 'secondary',
            href: '/apps/vehicles/action-centre',
        },
        {
            key: 'defects',
            label: 'Open defects',
            value: stats.defects,
            icon: <IconTool size={22} />,
            color: 'warning',
            href: '/apps/vehicles/action-centre?section=register',
            alert: stats.defects > 0,
        },
        {
            key: 'checks',
            label: 'Checklists today',
            value: `${stats.checksDone} / ${stats.checksNeeded}`,
            icon: <IconClipboardCheck size={22} />,
            color: stats.checksDone < stats.checksNeeded ? 'info' : 'success',
            href: '/apps/vehicles/action-centre?section=checks',
        },
        {
            key: 'overdue',
            label: 'Overdue',
            value: stats.overdue,
            icon: <IconCalendarX size={22} />,
            color: 'error',
            filter: 'overdue',
            alert: stats.overdue > 0,
        },
        {
            key: 'service',
            label: 'Service overdue',
            value: stats.service,
            icon: <IconAlertTriangle size={22} />,
            color: 'error',
            filter: 'service',
            alert: stats.service > 0,
        },
    ];

    if (companyId === null) return <NoCompany />;

    return (
        <Box sx={FLEET_PAGE_SX}>
            <FleetNav refresh={navRefresh} onSummary={setSummary} />

            {!isArchiveView && (
                <Grid container spacing={2} sx={{px: 2, pt: 2, pb: 1}}>
                    {statCards.map((card) => (
                        <Grid key={card.key} size={{xs: 6, sm: 4, lg: 2}}>
                            <StatCard
                                icon={card.icon}
                                tone={CARD_TONE[card.color]}
                                value={card.value}
                                label={card.label}
                                hint={STAT_HINT[card.key]}
                                active={!!card.filter && quick === card.filter}
                                alert={card.alert}
                                link={!!card.href}
                                title={
                                    card.href
                                        ? 'Open in the Action Centre'
                                        : quick === card.filter
                                          ? 'Show all vehicles'
                                          : 'Show these vehicles'
                                }
                                onClick={() =>
                                    card.href
                                        ? router.push(card.href)
                                        : setQuick(quick === card.filter ? 'all' : (card.filter as QuickFilter))
                                }
                            />
                        </Grid>
                    ))}
                </Grid>
            )}

            <Box sx={{flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column'}}>
                <Stack mx={2} my={1.5} justifyContent="space-between" direction={{xs: 'column', sm: 'row'}} spacing={2}>
                    <Grid display="flex" gap={1} alignItems="center" flexWrap="wrap">
                        <TextField
                            size="small"
                            placeholder="Search registration, model or driver..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            sx={{minWidth: {sm: 300}}}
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
                            onApply={(v) => setFilters({type: v.type ?? '', status: v.status ?? ''})}
                            fields={[
                                {
                                    key: 'type',
                                    label: 'Type',
                                    options: FLEET_TYPES.map((t) => ({value: String(t.id), label: t.name})),
                                },
                                ...(isArchiveView
                                    ? []
                                    : [
                                          {
                                              key: 'status',
                                              label: 'Status',
                                              options: VEHICLE_STATUSES.filter((s) => s.value !== 'archived').map(
                                                  (s) => ({
                                                      value: s.value,
                                                      label: s.label,
                                                  }),
                                              ),
                                          },
                                      ]),
                            ]}
                        />
                        <CustomTextField
                            select
                            size="small"
                            value={period}
                            onChange={(e: any) => setPeriod(e.target.value)}
                            sx={{minWidth: 170}}
                            slotProps={{
                                select: {MenuProps: SELECT_MENU_PROPS},
                                input: {
                                    startAdornment: (
                                        <InputAdornment position="start">
                                            <IconCalendar size={16} />
                                        </InputAdornment>
                                    ),
                                },
                            }}
                            aria-label="Period for miles and costs"
                        >
                            {(Object.keys(PERIODS) as Period[]).map((p) => (
                                <MenuItem key={p} value={p}>
                                    {PERIODS[p].label}
                                </MenuItem>
                            ))}
                        </CustomTextField>
                        {period === 'custom' && (
                            <>
                                <DateInput
                                    size="small"
                                    value={custom.from}
                                    onChange={(v) => setCustom((c) => ({...c, from: v}))}
                                    max={custom.to || today}
                                    ariaLabel="From"
                                />
                                <Typography color="textSecondary">to</Typography>
                                <DateInput
                                    size="small"
                                    value={custom.to}
                                    onChange={(v) => setCustom((c) => ({...c, to: v}))}
                                    min={custom.from || undefined}
                                    max={today}
                                    ariaLabel="To"
                                />
                            </>
                        )}
                        {quick !== 'all' && !isArchiveView && (
                            <Chip
                                label={statCards.find((c) => c.filter === quick)?.label}
                                onDelete={() => setQuick('all')}
                                color="primary"
                                variant="outlined"
                            />
                        )}
                    </Grid>

                    <Stack direction="row" alignItems="center" spacing={1}>
                        <ToggleButtonGroup
                            exclusive
                            size="small"
                            color="primary"
                            value={view}
                            onChange={(_, value: View | null) => {
                                if (!value) return;
                                setView(value);
                                setQuick('all');
                                setFilters(noFilters);
                            }}
                        >
                            <ToggleButton value="current" sx={{textTransform: 'none', px: 1.5}}>
                                Current ({counts.current})
                            </ToggleButton>
                            <ToggleButton value="archived" sx={{textTransform: 'none', px: 1.5}}>
                                Archived ({counts.archived})
                            </ToggleButton>
                        </ToggleButtonGroup>
                        <Button variant="outlined" startIcon={<IconDownload size={18} />} onClick={exportCsv}>
                            Export Excel
                        </Button>
                        {!isArchiveView && (
                            <Button variant="contained" startIcon={<IconPlus size={18} />} onClick={openCreate}>
                                Add vehicle
                            </Button>
                        )}
                        <ColumnVisibilityButton table={table} />
                    </Stack>
                </Stack>
                <Divider />

                <InventoryTable
                    table={table}
                    loading={loading}
                    rowCount={rows.length}
                    onRowClick={openVehicle}
                />
                <Divider />
                <TablePaginationFooter table={table} totalRows={rows.length} />
            </Box>

            {editor.drawer}

            <AssignDriverDialog
                vehicle={assignFor}
                drivers={drivers}
                busyDriverIds={busyDriverIds}
                onClose={() => setAssignFor(null)}
                onSave={handleAssign}
            />

            <ConfirmDialog
                open={!!toArchive}
                title="Archive vehicle"
                message={
                    toArchive
                        ? `Archive ${toArchive.registration}? Use this when the vehicle is sold or no longer used. ${
                              toArchive.driver_name
                                  ? `${toArchive.driver_name} will no longer see it in their app. `
                                  : ''
                          }Its history stays, and you can restore it from the Archived tab.`
                        : ''
                }
                confirmLabel="Archive"
                onClose={() => setToArchive(null)}
                onConfirm={handleArchive}
            />
        </Box>
    );
};

export default VehicleList;
