'use client';
import React, {useCallback, useEffect, useState} from 'react';
import {
    Alert,
    Box,
    Button,
    CardContent,
    Chip,
    CircularProgress,
    IconButton,
    Stack,
    Tab,
    Tabs,
    Tooltip,
    Typography,
} from '@mui/material';
import {IconArchive, IconArrowBackUp, IconArrowLeft, IconEdit, IconTrash, IconUserPlus} from '@tabler/icons-react';
import {useRouter, useSearchParams} from 'next/navigation';
import dayjs from 'dayjs';
import {useSession} from 'next-auth/react';
import {User} from 'next-auth';
import toast from 'react-hot-toast';
import api from '@/utils/axios';
import BlankCard from '@/app/components/shared/BlankCard';
import ConfirmDialog from '../../inventory-new/shared/ConfirmDialog';
import AssignDriverDialog from '../shared/assign-dialog';
import {NoCompany, RegPlate} from '../shared';
import {
    Activity,
    applyRules,
    DriverLog,
    DriverOption,
    DUE_CHIP,
    EventKind,
    formatDate,
    fuelLabel,
    nextDue,
    OnboardingTemplate,
    ParkingPermit,
    statusInfo,
    typeLabel,
    Vehicle,
    VehicleDocument,
    VehicleEvent,
    VehicleOnboarding,
    VehicleOverview,
} from '../lib/types';
import {addEvent, attachFile, NewDocument, NewEvent, NewPermit, updateVehicle} from '../lib/requests';
import {vehicleDetailUrl} from '../lib/detail-link';
import {useDrivers} from '../hooks/useDrivers';
import {useVehicleEditor} from '../hooks/useVehicleEditor';
import Overview from './overview';
import {ActivityTab, FuelTab, MaintenanceTab, MileageTab, TyresTab} from './history';
import DocumentsTab from './documents';
import DriversTab from './drivers';
import PermitsTab from './permits';
import OnboardingTab from './onboarding';
import InvoicesTab from './invoices';
import EventDrawer from './event-drawer';
import TyreCheckDialog from './tyre-check-dialog';
import PhotoChecksTab from './photo-checks';

const TABS = [
    {value: 'overview', label: 'Overview'},
    {value: 'maintenance', label: 'MOT & Service'},
    {value: 'tyres', label: 'Tyres'},
    {value: 'fuel', label: 'Fuel'},
    {value: 'mileage', label: 'Mileage'},
    {value: 'permits', label: 'Parking permits'},
    {value: 'photos', label: 'Photo checks'},
    {value: 'onboarding', label: 'Onboarding'},
    {value: 'invoices', label: 'Invoices'},
    {value: 'documents', label: 'Documents'},
    {value: 'drivers', label: 'Driver history'},
    {value: 'activity', label: 'Activity'},
] as const;

type TabValue = (typeof TABS)[number]['value'];

// tabs that list the vehicle's records (vehicles/events/get)
const EVENT_TABS: TabValue[] = ['maintenance', 'tyres', 'fuel', 'mileage', 'photos', 'invoices', 'drivers', 'activity'];

const VehicleDetail: React.FC<{vehicleId: number}> = ({vehicleId}) => {
    const router = useRouter();
    const searchParams = useSearchParams();
    const session = useSession();
    const user = session.data?.user as User & {company_id?: number | null; name?: string | null};
    const companyId = user?.company_id;

    const [vehicle, setVehicle] = useState<Vehicle | null>(null);
    // counts on the Permits, Onboarding and Documents tabs (vehicles/get with an id)
    const [tabCounts, setTabCounts] = useState({permits: 0, onboarding: 0, documents: 0});
    // Overview numbers (vehicles/get with an id)
    const [stats, setStats] = useState<VehicleOverview | null>(null);
    // the vehicle's records, read by the tabs that list them
    const [events, setEvents] = useState<VehicleEvent[]>([]);
    const [loading, setLoading] = useState(true);
    // read again by the open tab after a change
    const [version, setVersion] = useState(0);
    const {drivers, busyDriverIds, load: loadDrivers} = useDrivers();

    const loadVehicle = useCallback(async () => {
        try {
            const res = await api.get('vehicles/get', {params: {id: vehicleId}});
            applyRules(res.data?.data?.rules);
            setVehicle(res.data?.info?.[0] ?? null);
            if (res.data?.data?.tabs) setTabCounts(res.data.data.tabs);
            setStats(res.data?.data?.overview ?? null);
        } catch {
            // not found or no access: the screen shows "Vehicle not found"
        }
    }, [vehicleId]);

    useEffect(() => {
        if (!companyId || !(vehicleId > 0)) {
            setLoading(false);
            return;
        }
        setLoading(true);
        loadVehicle().finally(() => setLoading(false));
    }, [companyId, vehicleId, loadVehicle]);

    // After a change: the vehicle (dates, mileage, numbers, tab counts) and the open tab's list.
    const refresh = (driverChanged = false) => {
        loadVehicle();
        setVersion((n) => n + 1);
        if (driverChanged) loadDrivers(true);
    };

    const editor = useVehicleEditor({
        vehicles: vehicle ? [vehicle] : [],
        drivers,
        busyDriverIds,
        onOpen: loadDrivers,
        onSaved: () => refresh(true),
    });

    const initialTab = searchParams?.get('tab') as TabValue | null;
    const [tab, setTab] = useState<TabValue>(
        TABS.some((t) => t.value === initialTab) ? (initialTab as TabValue) : 'overview',
    );
    const [addKind, setAddKind] = useState<EventKind | null>(null);
    const [assignOpen, setAssignOpen] = useState(false);
    const [archiveOpen, setArchiveOpen] = useState(false);
    const [deleteOpen, setDeleteOpen] = useState(false);

    // What the open tab lists besides the records.
    const [permits, setPermits] = useState<ParkingPermit[]>([]);
    const [onboardings, setOnboardings] = useState<VehicleOnboarding[]>([]);
    const [templates, setTemplates] = useState<OnboardingTemplate[]>([]);
    const [docs, setDocs] = useState<VehicleDocument[]>([]);
    const [logs, setLogs] = useState<DriverLog[]>([]);
    const [changes, setChanges] = useState<Activity[]>([]);
    const hasVehicle = !!vehicle;

    useEffect(() => {
        if (!hasVehicle) return;
        const params = {vehicle_id: vehicleId};
        const read = (url: string, set: (info: any) => void) =>
            api.get(url, {params}).then((res) => set(res.data?.info)).catch(() => undefined);
        if (EVENT_TABS.includes(tab)) read('vehicles/events/get', (info) => setEvents(info ?? []));
        if (tab === 'permits') read('vehicles/permits/get', (info) => setPermits(info ?? []));
        if (tab === 'documents') read('vehicles/documents/get', (info) => setDocs(info ?? []));
        if (tab === 'onboarding') {
            read('vehicles/onboardings/get', (info) => setOnboardings(info ?? []));
            api.get('vehicles/settings/get')
                .then((res) => setTemplates(res.data?.info?.templates ?? []))
                .catch(() => undefined);
        }
        if (tab === 'drivers' || tab === 'activity')
            read('vehicles/drivers/get', (info) => setLogs(info?.driver_logs ?? []));
        if (tab === 'activity') read('vehicles/activities/get', (info) => setChanges(info ?? []));
    }, [tab, vehicleId, version, hasVehicle]);

    // the change driver popup lists the company's people
    useEffect(() => {
        if (assignOpen) loadDrivers();
    }, [assignOpen, loadDrivers]);

    const changeTab = (value: TabValue) => {
        setTab(value);
        router.replace(vehicleDetailUrl(vehicleId, value), {scroll: false});
    };

    if (companyId === null) return <NoCompany />;

    if (loading || !companyId) {
        return (
            <Box display="flex" justifyContent="center" alignItems="center" minHeight="300px">
                <CircularProgress />
            </Box>
        );
    }

    if (!vehicle) {
        return (
            <BlankCard>
                <CardContent>
                    <Stack alignItems="center" spacing={2} py={6}>
                        <Typography variant="h6">Vehicle not found</Typography>
                        <Typography color="textSecondary">It may have been removed, or the link is wrong.</Typography>
                        <Button variant="contained" onClick={() => router.push('/apps/vehicles/list')}>
                            Back to vehicles
                        </Button>
                    </Stack>
                </CardContent>
            </BlankCard>
        );
    }

    const isArchived = vehicle.status === 'archived';
    const readOnly = isArchived;
    const status = statusInfo(vehicle.status);
    const pendingPermits = tabCounts.permits;
    const openSteps = tabCounts.onboarding;
    const next = nextDue(vehicle);

    // Saves of this screen; each reads the vehicle again. They throw on failure so forms stay open.
    const saveVehicle = async (patch: Partial<Vehicle>) => {
        await updateVehicle(vehicle.id, patch);
        refresh();
    };
    const saveEvent = async (event: NewEvent) => {
        try {
            await addEvent(event);
        } finally {
            // the record is saved even when a file could not be uploaded
            refresh();
        }
    };
    const saveFile = async (eventId: number, file: File) => {
        await attachFile(eventId, file);
        refresh();
    };
    const addPermit = async (permit: NewPermit) => {
        await api.post('vehicles/permits/create', permit);
        refresh();
    };
    // a reason is required to reject
    const decidePermit = async (id: number, approve: boolean, reason = '') => {
        await api.post('vehicles/permits/decide', {id, approve, reason});
        refresh();
    };
    const removePermit = async (id: number) => {
        await api.post('vehicles/permits/delete', {permit_ids: String(id)});
        refresh();
    };
    const addDocument = async (doc: NewDocument, file: File) => {
        const form = new FormData();
        form.append('file', file);
        form.append('vehicle_id', String(doc.vehicle_id));
        form.append('kind', doc.kind);
        form.append('number', doc.number ?? '');
        form.append('date', doc.date ?? '');
        form.append('expires_on', doc.expires_on ?? '');
        form.append('note', doc.note ?? '');
        await api.post('vehicles/documents/create', form, {headers: {'Content-Type': 'multipart/form-data'}});
        refresh();
    };
    const removeDocument = async (id: number) => {
        await api.post('vehicles/documents/delete', {document_ids: String(id)});
        refresh();
    };
    // starting a list replaces the unfinished one of the same driver
    const startOnboarding = async (templateId: number) => {
        await api.post('vehicles/onboardings/start', {vehicle_id: vehicle.id, template_id: templateId});
        refresh();
    };
    const toggleOnboardingStep = async (onboardingId: number, stepId: number) => {
        await api.post('vehicles/onboardings/toggle-step', {onboarding_id: onboardingId, step_id: stepId});
        refresh();
    };

    const handleAssign = async (_v: unknown, driver: DriverOption | null) => {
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
        setAssignOpen(false);
    };

    const tabProps = {vehicle, events, onAdd: setAddKind, readOnly};

    return (
        <BlankCard>
            <CardContent sx={{pt: 1.5}}>
                <Stack
                    direction={{xs: 'column', md: 'row'}}
                    justifyContent="space-between"
                    alignItems={{md: 'center'}}
                    spacing={2}
                >
                    <Stack direction="row" alignItems="center" spacing={1.5}>
                        <Tooltip title="Back to vehicles">
                            <IconButton onClick={() => router.push('/apps/vehicles/list')}>
                                <IconArrowLeft />
                            </IconButton>
                        </Tooltip>
                        <RegPlate registration={vehicle.registration} size="medium" />
                        <Box>
                            <Typography variant="h5" fontWeight={700} lineHeight={1.2}>
                                {vehicle.make_model}
                            </Typography>
                            <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" mt={0.5}>
                                <Chip size="small" color={status.color} label={status.label} />
                                <Typography variant="body2" color="textSecondary">
                                    {typeLabel(vehicle.type)} · {fuelLabel(vehicle.fuel_type)}
                                </Typography>
                                {!isArchived && next && next.state !== 'ok' && next.state !== 'missing' && (
                                    <Chip
                                        size="small"
                                        variant="outlined"
                                        color={DUE_CHIP[next.state].color}
                                        label={`${next.label} ${next.state === 'overdue' ? 'overdue' : 'due'} · ${formatDate(next.date)}`}
                                    />
                                )}
                            </Stack>
                        </Box>
                    </Stack>

                    {!readOnly && (
                        <Stack direction="row" spacing={1} flexWrap="wrap">
                            <Button
                                variant="outlined"
                                startIcon={<IconEdit size={16} />}
                                onClick={() => editor.openEdit(vehicle)}
                            >
                                Edit
                            </Button>
                            <Button
                                variant="outlined"
                                startIcon={<IconUserPlus size={16} />}
                                onClick={() => setAssignOpen(true)}
                            >
                                {vehicle.driver_id ? 'Change driver' : 'Assign driver'}
                            </Button>
                            <Tooltip title="Archive (sold or removed)">
                                <IconButton color="error" onClick={() => setArchiveOpen(true)}>
                                    <IconArchive size={20} />
                                </IconButton>
                            </Tooltip>
                            <Tooltip title="Delete">
                                <IconButton color="error" onClick={() => setDeleteOpen(true)}>
                                    <IconTrash size={20} />
                                </IconButton>
                            </Tooltip>
                        </Stack>
                    )}
                </Stack>

                {isArchived && (
                    <Alert
                        severity="info"
                        sx={{mt: 2}}
                        action={
                            <Stack direction="row" spacing={1}>
                                <Button
                                    color="inherit"
                                    size="small"
                                    startIcon={<IconArrowBackUp size={16} />}
                                    onClick={async () => {
                                        try {
                                            await api.post('vehicles/unarchive', {vehicle_ids: String(vehicle.id)});
                                        } catch {
                                            return;
                                        }
                                        refresh();
                                        toast.success(`${vehicle.registration} restored as Inactive.`);
                                    }}
                                >
                                    Restore
                                </Button>
                                <Button
                                    color="error"
                                    size="small"
                                    startIcon={<IconTrash size={16} />}
                                    onClick={() => setDeleteOpen(true)}
                                >
                                    Delete
                                </Button>
                            </Stack>
                        }
                    >
                        Archived on {formatDate(vehicle.archived_at)}. Its history is read-only until you restore it.
                    </Alert>
                )}

                <Tabs
                    value={tab}
                    onChange={(_, value: TabValue) => changeTab(value)}
                    variant="scrollable"
                    scrollButtons="auto"
                    sx={{mt: 2, borderBottom: 1, borderColor: 'divider'}}
                >
                    {TABS.map((t) => (
                        <Tab
                            key={t.value}
                            value={t.value}
                            label={
                                <Stack direction="row" spacing={0.75} alignItems="center">
                                    <span>{t.label}</span>
                                    {t.value === 'permits' && pendingPermits > 0 && (
                                        <Chip size="small" color="warning" label={pendingPermits} sx={{height: 20}} />
                                    )}
                                    {t.value === 'onboarding' && openSteps > 0 && (
                                        <Chip size="small" color="primary" label={openSteps} sx={{height: 20}} />
                                    )}
                                    {t.value === 'documents' && tabCounts.documents > 0 && (
                                        <Typography component="span" variant="body2" color="textSecondary">
                                            ({tabCounts.documents})
                                        </Typography>
                                    )}
                                </Stack>
                            }
                        />
                    ))}
                </Tabs>

                <Box pt={3}>
                    {tab === 'overview' && (
                        <Overview
                            vehicle={vehicle}
                            stats={stats}
                            readOnly={readOnly}
                            onAssign={() => setAssignOpen(true)}
                            onEdit={() => editor.openEdit(vehicle)}
                            onUpdate={saveVehicle}
                            onUpdateMileage={() => setAddKind('mileage')}
                            onAddAccident={() => setAddKind('accident')}
                        />
                    )}
                    {tab === 'maintenance' && <MaintenanceTab {...tabProps} />}
                    {tab === 'tyres' && <TyresTab {...tabProps} />}
                    {tab === 'fuel' && (
                        <FuelTab
                            {...tabProps}
                            onSetLimit={(litres) => saveVehicle({weekly_fuel_limit: litres})}
                            onSetRange={(min, max) =>
                                saveVehicle({
                                    fuel_use_min: min,
                                    fuel_use_max: max,
                                })
                            }
                        />
                    )}
                    {tab === 'mileage' && <MileageTab {...tabProps} />}
                    {tab === 'permits' && (
                        <PermitsTab
                            vehicle={vehicle}
                            permits={permits}
                            readOnly={readOnly}
                            onAdd={addPermit}
                            onDecide={decidePermit}
                            onRemove={removePermit}
                        />
                    )}
                    {tab === 'photos' && (
                        <PhotoChecksTab
                            vehicle={vehicle}
                            events={events}
                            readOnly={readOnly}
                            onAskNow={() => saveVehicle({next_photo_check: dayjs().format('YYYY-MM-DD')})}
                        />
                    )}
                    {tab === 'onboarding' && (
                        <OnboardingTab
                            vehicle={vehicle}
                            onboardings={onboardings}
                            templates={templates}
                            readOnly={readOnly}
                            onAssign={() => setAssignOpen(true)}
                            onStart={startOnboarding}
                            onToggle={toggleOnboardingStep}
                        />
                    )}
                    {tab === 'invoices' && (
                        <InvoicesTab
                            vehicle={vehicle}
                            events={events}
                            readOnly={readOnly}
                            onAdd={saveEvent}
                            onAttach={saveFile}
                            onOpenTab={(value) => changeTab(value as TabValue)}
                        />
                    )}
                    {tab === 'documents' && (
                        <DocumentsTab
                            vehicle={vehicle}
                            documents={docs}
                            readOnly={readOnly}
                            onAdd={addDocument}
                            onRemove={removeDocument}
                        />
                    )}
                    {tab === 'drivers' && (
                        <DriversTab
                            vehicle={vehicle}
                            logs={logs}
                            events={events}
                            readOnly={readOnly}
                            onAssign={() => setAssignOpen(true)}
                        />
                    )}
                    {tab === 'activity' && (
                        <ActivityTab
                            events={events}
                            driverLogs={logs}
                            changes={changes}
                            onOpenLog={() => router.push('/apps/vehicles/activity')}
                        />
                    )}
                </Box>
            </CardContent>

            {editor.drawer}

            <TyreCheckDialog
                open={addKind === 'tyre_check'}
                vehicle={vehicle}
                onClose={() => setAddKind(null)}
                onSave={saveEvent}
            />

            <EventDrawer
                kind={addKind === 'tyre_check' ? null : addKind}
                vehicle={vehicle}
                onClose={() => setAddKind(null)}
                onSave={saveEvent}
            />

            <AssignDriverDialog
                vehicle={assignOpen ? vehicle : null}
                drivers={drivers}
                busyDriverIds={busyDriverIds}
                onClose={() => setAssignOpen(false)}
                onSave={handleAssign}
            />

            <ConfirmDialog
                open={archiveOpen}
                title="Archive vehicle"
                message={`Archive ${vehicle.registration}? Use this when the vehicle is sold or no longer used. ${
                    vehicle.driver_name ? `${vehicle.driver_name} will no longer see it in their app. ` : ''
                }Its history stays, and you can restore it later.`}
                confirmLabel="Archive"
                onClose={() => setArchiveOpen(false)}
                onConfirm={async () => {
                    try {
                        await api.post('vehicles/archive', {vehicle_ids: String(vehicle.id)});
                    } catch {
                        return;
                    }
                    refresh(!!vehicle.driver_id);
                    toast.success(`${vehicle.registration} moved to Archived.`);
                    setArchiveOpen(false);
                }}
            />

            <ConfirmDialog
                open={deleteOpen}
                title="Delete vehicle"
                message={`Delete ${vehicle.registration}? It disappears from the list and the archive, and its registration can be added again. ${
                    vehicle.driver_name ? `${vehicle.driver_name} will no longer see it in their app. ` : ''
                }Use Archive instead when the vehicle is sold and you want to keep it with the past vehicles.`}
                confirmLabel="Delete"
                onClose={() => setDeleteOpen(false)}
                onConfirm={async () => {
                    try {
                        await api.post('vehicles/delete', {vehicle_ids: String(vehicle.id)});
                    } catch {
                        return;
                    }
                    toast.success(`${vehicle.registration} deleted.`);
                    setDeleteOpen(false);
                    router.push('/apps/vehicles/list');
                }}
            />
        </BlankCard>
    );
};

export default VehicleDetail;
