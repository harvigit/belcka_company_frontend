'use client';
import React, {useEffect, useState} from 'react';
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
import api from '@/utils/axios';
import {FleetSummary} from '../lib/types';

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

export const FLEET_PAGE_SX = {
    height: 'calc(100vh - 100px)',
    display: 'flex',
    flexDirection: 'column',
    overflowY: 'auto',
} as const;

interface FleetNavProps {
    // change it after a save on the page to read the counts again
    refresh?: number;
    // the Vehicles list shows the same summary in its tiles
    onSummary?: (summary: FleetSummary) => void;
}

const FleetNav: React.FC<FleetNavProps> = ({refresh = 0, onSummary}) => {
    const router = useRouter();
    const pathname = usePathname() ?? '';
    const current = ITEMS.find((i) => pathname.startsWith(i.href))?.href ?? ITEMS[0].href;
    const [summary, setSummary] = useState<FleetSummary | null>(null);

    useEffect(() => {
        let cancelled = false;
        api.get('vehicles/summary/get')
            .then((res) => {
                if (cancelled || !res.data?.info) return;
                setSummary(res.data.info);
                onSummary?.(res.data.info);
            })
            .catch(() => undefined); // the API's message is already shown
        return () => {
            cancelled = true;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [refresh]);

    // Count shown on the tab icon, like a notification badge.
    const badge = (key: (typeof ITEMS)[number]['count']): {count: number; color: 'error' | 'primary' | 'warning'} | null => {
        if (!summary) return null;
        if (key === 'actions' && summary.actions > 0)
            return {count: summary.actions, color: summary.urgent > 0 ? 'error' : 'primary'};
        if (key === 'conflicts' && summary.conflicts > 0) return {count: summary.conflicts, color: 'error'};
        if (key === 'permits' && summary.permits > 0) return {count: summary.permits, color: 'warning'};
        if (key === 'expenses' && summary.expenses > 0) return {count: summary.expenses, color: 'warning'};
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
                minHeight: {xs: 56, md: 64},
                '& .MuiTabs-flexContainer': {gap: {xs: 0, md: 0.5}},
                '& .MuiTabs-indicator': {height: 3, bgcolor: 'primary.main'},
                '& .MuiTab-root': {
                    minHeight: {xs: 56, md: 64},
                    minWidth: {xs: 72, sm: 88},
                    px: {xs: 1, sm: 1.5},
                    textTransform: 'none',
                    fontSize: {xs: 12, sm: 13},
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
                                <Icon size={20} />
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
