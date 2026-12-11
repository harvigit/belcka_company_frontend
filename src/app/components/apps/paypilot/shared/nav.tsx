'use client';
import React from 'react';
import {Tab, Tabs} from '@mui/material';
import {IconCash, IconFileInvoice, IconHelpCircle, IconLayoutDashboard, IconListCheck, IconSettings, IconUsers} from '@tabler/icons-react';
import {usePathname, useRouter} from 'next/navigation';
import {useCan} from './access';

export const PAYPILOT_PAGE_SX = {minHeight: 'calc(100vh - 100px - var(--department-tabs-height, 0px))', display: 'flex', flexDirection: 'column'} as const;

const PaypilotNav = () => {
    const router = useRouter();
    const pathname = usePathname() ?? '';
    const can = useCan();
    const items = [
        {href: '/apps/paypilot/overview', label: 'Overview', icon: IconLayoutDashboard, show: can.view},
        {href: '/apps/paypilot/ready', label: 'Ready to invoice', icon: IconListCheck, show: can.create},
        {href: '/apps/paypilot/invoices', label: 'Invoices', icon: IconFileInvoice, show: can.view || can.create || can.send || can.recordPayment},
        {href: '/apps/paypilot/payments', label: 'Payments', icon: IconCash, show: can.view || can.recordPayment || can.answerQueries},
        {href: '/apps/paypilot/queries', label: 'Queries', icon: IconHelpCircle, show: can.view || can.recordPayment || can.answerQueries},
        {href: '/apps/paypilot/customers', label: 'Customers', icon: IconUsers, show: true},
        {href: '/apps/paypilot/settings', label: 'Settings', icon: IconSettings, show: can.settings},
    ].filter((i) => i.show);
    const current = items.find((i) => pathname.startsWith(i.href))?.href ?? false;

    return (
        <Tabs
            value={current}
            onChange={(_, href: string) => router.push(href)}
            variant="scrollable"
            scrollButtons="auto"
            allowScrollButtonsMobile
            sx={{
                px: 2,
                minHeight: {xs: 56, md: 64},
                '& .MuiTabs-indicator': {height: 3, bgcolor: 'primary.main'},
                '& .MuiTab-root': {
                    minHeight: {xs: 56, md: 64},
                    minWidth: {xs: 72, sm: 96},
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
                zIndex: 10,
                backgroundColor: 'background.paper',
            }}
        >
            {items.map((item) => {
                const Icon = item.icon;
                return <Tab key={item.href} value={item.href} icon={<Icon size={20} />} iconPosition="top" label={item.label} disableRipple />;
            })}
        </Tabs>
    );
};

export default PaypilotNav;
