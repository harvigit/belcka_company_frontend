'use client';
import React, {useMemo} from 'react';
import {Badge, Tab, Tabs} from '@mui/material';
import {
    IconActivity,
    IconBolt,
    IconCar,
    IconGasStation,
    IconMapPin,
    IconParking,
    IconReceipt,
    IconRoad,
    IconSettings,
    IconUsers,
} from '@tabler/icons-react';
import {usePathname, useRouter} from 'next/navigation';
import {buildActions} from '../lib/actions';
import {
    Defect,
    DriverLicence,
    ImportConflict,
    ParkingPermit,
    Vehicle,
    VehicleEvent,
    VehicleOnboarding,
} from '../lib/types';

const ITEMS = [
    {href: '/apps/vehicles/list', label: 'Vehicles', icon: IconCar, count: '' as const},
    {href: '/apps/vehicles/action-centre', label: 'Action Centre', icon: IconBolt, count: 'actions' as const},
    {href: '/apps/vehicles/drivers', label: 'Drivers', icon: IconUsers, count: '' as const},
    {href: '/apps/vehicles/expenses', label: 'Expenses', icon: IconReceipt, count: 'expenses' as const},
    {href: '/apps/vehicles/map', label: 'Map', icon: IconMapPin, count: '' as const},
    {href: '/apps/vehicles/fuel-cards', label: 'Fuel cards', icon: IconGasStation, count: '' as const},
    {href: '/apps/vehicles/road-costs', label: 'Road costs', icon: IconRoad, count: 'conflicts' as const},
    {href: '/apps/vehicles/permits', label: 'Permits', icon: IconParking, count: 'permits' as const},
    {href: '/apps/vehicles/activity', label: 'Activity', icon: IconActivity, count: '' as const},
    {href: '/apps/vehicles/settings', label: 'Settings', icon: IconSettings, count: '' as const},
];

export interface FleetNavData {
    vehicles: Vehicle[];
    events: VehicleEvent[];
    defects: Defect[];
    permits: ParkingPermit[];
    onboardings: VehicleOnboarding[];
    licences: DriverLicence[];
    conflicts: ImportConflict[];
}

export const FLEET_PAGE_SX = {
    height: 'calc(100vh - 100px)',
    display: 'flex',
    flexDirection: 'column',
    overflowY: 'auto',
} as const;

const FleetNav: React.FC<{data: FleetNavData}> = ({data}) => {
    const router = useRouter();
    const pathname = usePathname() ?? '';
    const current = ITEMS.find((i) => pathname.startsWith(i.href))?.href ?? ITEMS[0].href;

    const actions = useMemo(() => buildActions(data), [data]);
    const urgent = actions.filter((a) => a.priority !== 'normal').length;
    const expenses = data.events.filter((e) => e.status === 'pending').length;
    const openConflicts = data.conflicts.filter((c) => !c.resolved).length;
    const archived = new Set(data.vehicles.filter((v) => v.status === 'archived').map((v) => v.id));
    const pendingPermits = data.permits.filter((p) => p.status === 'pending' && !archived.has(p.vehicle_id)).length;

    // Count shown on the tab icon, like a notification badge.
    const badge = (key: (typeof ITEMS)[number]['count']): {count: number; color: 'error' | 'primary' | 'warning'} | null => {
        if (key === 'actions' && actions.length > 0) return {count: actions.length, color: urgent > 0 ? 'error' : 'primary'};
        if (key === 'conflicts' && openConflicts > 0) return {count: openConflicts, color: 'error'};
        if (key === 'permits' && pendingPermits > 0) return {count: pendingPermits, color: 'warning'};
        if (key === 'expenses' && expenses > 0) return {count: expenses, color: 'warning'};
        return null;
    };

    return (
        <Tabs
            value={current}
            onChange={(_, href: string) => router.push(href)}
            variant="scrollable"
            scrollButtons="auto"
            allowScrollButtonsMobile
            // Same look as the project detail tabs: icon on top, label below.
            sx={{
                px: 2,
                minHeight: {xs: 60, md: 72},
                '& .MuiTabs-flexContainer': {gap: {xs: 0, md: 0.5}},
                '& .MuiTabs-indicator': {height: 3, bgcolor: 'primary.main'},
                '& .MuiTab-root': {
                    minHeight: {xs: 60, md: 72},
                    minWidth: {xs: 80, sm: 96},
                    px: {xs: 1, sm: 1.5},
                    textTransform: 'none',
                    fontSize: {xs: 12, sm: 14},
                    fontWeight: 500,
                    color: 'text.secondary',
                    '&.Mui-selected': {color: 'primary.main', fontWeight: 700},
                },
                borderBottom: 1,
                borderColor: 'divider',
                position: 'sticky',
                top: 0,
                // above the table's sticky header and pinned Actions column
                zIndex: 10,
                flexShrink: 0,
                backgroundColor: 'background.paper',
            }}
        >
            {ITEMS.map((item) => {
                const Icon = item.icon;
                const b = badge(item.count);
                return (
                    <Tab
                        key={item.href}
                        value={item.href}
                        icon={
                            <Badge
                                badgeContent={b?.count ?? 0}
                                color={b?.color ?? 'primary'}
                                max={99}
                                sx={{'& .MuiBadge-badge': {fontSize: 10, height: 16, minWidth: 16, px: 0.5}}}
                            >
                                <Icon size={22} />
                            </Badge>
                        }
                        iconPosition="top"
                        label={item.label}
                        disableRipple
                    />
                );
            })}
        </Tabs>
    );
};

export default FleetNav;
