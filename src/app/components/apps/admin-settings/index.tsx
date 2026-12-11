'use client';

import * as React from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Box, Button, Snackbar, Tab, Tabs, Typography } from '@mui/material';
import {
    IconAlertOctagon,
    IconAlertTriangle,
    IconBell,
    IconBriefcase,
    IconBuildingStore,
    IconCalendarOff,
    IconCalendarWeek,
    IconCategory2,
    IconCategoryPlus,
    IconCoin,
    IconCoinPound,
    IconDatabase,
    IconDeviceDesktopCog,
    IconDoorExit,
    IconExclamationCircle,
    IconFileAlert,
    IconFirstAidKit,
    IconLock,
    IconMapPinCog,
    IconRulerMeasure,
    IconSettings,
    IconSquarePercentage,
    IconTiltShift,
    IconUserCheck,
    IconUserCog,
    IconUsers,
    IconUsersGroup,
    IconUsersMinus,
} from '@tabler/icons-react';
import { useSession } from 'next-auth/react';
import { User } from 'next-auth';
import { usePermissions } from '@/hooks/usePermissions';
import { canAccessMenuItem } from '@/lib/permissions';
import { ADMIN_SECTIONS, adminSectionAccess, adminSectionHref } from './sections-meta';

// Each settings screen loads only when its tab is opened.
const load = <P,>(loader: () => Promise<{ default: React.ComponentType<P> }>) => dynamic(loader, { ssr: false });

// Admin General (the Admin Panel's own settings)
const NotificationSettings = load(() => import('@/app/components/apps/settings/notifications'));
const PermissionSettings = load(() => import('@/app/components/apps/settings/permissions'));
const TradeList = load(() => import('@/app/components/apps/settings/company-trades/list'));
const TradeCategoryList = load(() => import('@/app/components/apps/trade-categories/list'));
const ClientList = load(() => import('@/app/components/apps/clients/list'));
const RemoveUsers = load(() => import('@/app/components/apps/settings/remove-users/list'));
const RequestAction = load(() => import('@/app/components/apps/settings/request-action/list'));
const HistoryList = load(() => import('@/app/components/apps/settings/history'));
const AnalyticsScore = load(() => import('@/app/components/apps/analytics/score-settings'));
const UserSettings = load(() => import('@/app/components/apps/settings/user-settings'));
const TaskUserCheckinSettings = load(() => import('@/app/components/apps/tasks/settings/user-checkin-tasks'));
const UserGroupSettings = load(() => import('@/app/components/apps/settings/user-groups'));
const AdminProjects = load(() => import('@/app/components/apps/settings/projects'));
// Bookkeeper General (the Bookkeeper page's settings)
const BookkeeperGeneral = load(() => import('@/app/components/apps/time-clock/setting/menus/general'));
const ShiftLists = load(() => import('@/app/components/apps/time-clock/setting/menus/shift/index'));
const ShiftManagement = load(() => import('@/app/components/apps/time-clock/setting/menus/shift/shift-management'));
const Payroll = load(() => import('@/app/components/apps/time-clock/setting/menus/payroll'));
const RateSetting = load(() => import('@/app/components/apps/time-clock/setting/menus/rate-setting'));
const PenaltySettings = load(() => import('@/app/components/apps/time-clock/setting/menus/penalty-setting'));
const BookkeeperSetting = load(() => import('@/app/components/apps/time-clock/setting/menus/bookkeeper-setting'));
const ExpenseCategoryList = load(() => import('@/app/components/apps/time-clock/setting/menus/expense-categories/list'));
// Leaves General (the Leaves page's settings)
const LeavesGeneral = load(() => import('@/app/components/apps/leaves/settings/general'));
const LeaveTypeList = load(() => import('@/app/components/apps/leaves/settings/leaves/list'));
const HolidayList = load(() => import('@/app/components/apps/leaves/settings/holidays/list'));
// Commercial General (the Commercial page's settings)
const ProjectRolesList = load(() => import('@/app/components/apps/projects/setting/menus/roles'));
const CommercialGeneral = load(() => import('@/app/components/apps/projects/setting/menus/general'));
// H&S General (the Health & Safety page's settings)
const HazardList = load(() => import('@/app/components/apps/health-safety/setting/menus/hazards'));
const IncidentTypeList = load(() => import('@/app/components/apps/health-safety/setting/menus/incident-types'));
const ThreatLevelList = load(() => import('@/app/components/apps/health-safety/setting/menus/threat-levels'));
// Procurement (the Products page's settings)
const TeamPricing = load(() => import('@/app/components/apps/team-pricing/index'));
const StoreSettings = load(() => import('@/app/components/apps/settings/store-settings'));
const StoreLimit = load(() => import('@/app/components/apps/products/settings/store-limit'));
const UnitList = load(() => import('@/app/components/apps/units/list'));
const ProductSetting = load(() => import('@/app/components/apps/time-clock/setting/product-settings'));

type TabContext = { companyId: number; onSaved: () => void };

type SettingTab = {
    id: string;
    label: string;
    icon: React.ElementType;
    render: (ctx: TabContext) => React.ReactNode;
};

// The settings of each System Administration section. Admin General 1 holds the Admin Panel's own
// settings (unchanged); every other section holds its page's settings menu, same screens and order.
const SECTION_TABS: Record<string, SettingTab[]> = {
    admin_general: [
        { id: 'notification', label: 'Notification Setting', icon: IconBell, render: () => <NotificationSettings /> },
        { id: 'permissions', label: 'Permissions', icon: IconLock, render: () => <PermissionSettings /> },
        { id: 'company_trades', label: 'Company Trades', icon: IconCategory2, render: () => <TradeList /> },
        { id: 'trade_categories', label: 'Trade Categories', icon: IconCategoryPlus, render: () => <TradeCategoryList /> },
        { id: 'clients', label: 'Clients', icon: IconUsers, render: () => <ClientList /> },
        { id: 'remove_users', label: 'Remove Users', icon: IconUsersMinus, render: () => <RemoveUsers /> },
        { id: 'request_settings', label: 'Request Settings', icon: IconFileAlert, render: () => <RequestAction /> },
        { id: 'history', label: 'History', icon: IconExclamationCircle, render: () => <HistoryList /> },
        { id: 'analytics_score', label: 'Analytics Score', icon: IconSquarePercentage, render: () => <AnalyticsScore /> },
        { id: 'users_permissions', label: 'Users Permissions', icon: IconUserCog, render: () => <UserSettings /> },
        { id: 'user_access', label: 'User Access', icon: IconUserCheck, render: () => <TaskUserCheckinSettings /> },
        { id: 'groups', label: 'Groups', icon: IconUsersGroup, render: () => <UserGroupSettings /> },
        { id: 'project', label: 'Project', icon: IconBriefcase, render: () => <AdminProjects /> },
    ],
    bookkeeper_general: [
        { id: 'general', label: 'General', icon: IconSettings, render: ({ onSaved }) => <BookkeeperGeneral onSaveSuccess={onSaved} /> },
        { id: 'shift', label: 'Shift', icon: IconTiltShift, render: () => <ShiftLists /> },
        { id: 'shift_management', label: 'Shift Management', icon: IconDeviceDesktopCog, render: () => <ShiftManagement /> },
        { id: 'payroll', label: 'Payroll', icon: IconCalendarWeek, render: ({ onSaved }) => <Payroll onSaveSuccess={onSaved} /> },
        { id: 'rate_settings', label: 'Rate Settings', icon: IconCoinPound, render: () => <RateSetting /> },
        { id: 'penalty_setting', label: 'Penalty Setting', icon: IconMapPinCog, render: () => <PenaltySettings /> },
        { id: 'bookkeeper_setting', label: 'Bookkeeper Setting', icon: IconUserCog, render: ({ onSaved }) => <BookkeeperSetting onSaveSuccess={onSaved} /> },
        { id: 'expense_category', label: 'Expense Category', icon: IconCategoryPlus, render: () => <ExpenseCategoryList /> },
    ],
    leaves_general: [
        { id: 'general', label: 'General', icon: IconSettings, render: ({ onSaved }) => <LeavesGeneral onSaveSuccess={onSaved} /> },
        { id: 'leaves', label: 'Leaves', icon: IconDoorExit, render: () => <LeaveTypeList /> },
        { id: 'holidays', label: 'Holidays', icon: IconCalendarOff, render: () => <HolidayList /> },
    ],
    commercial_general: [
        { id: 'role', label: 'Role', icon: IconUserCheck, render: () => <ProjectRolesList /> },
        { id: 'general', label: 'General', icon: IconSettings, render: ({ onSaved }) => <CommercialGeneral onSaveSuccess={onSaved} /> },
    ],
    hs_general: [
        { id: 'hazards', label: 'Hazards', icon: IconAlertTriangle, render: ({ companyId }) => <HazardList companyId={companyId} /> },
        { id: 'incident_types', label: 'Incident Types', icon: IconFirstAidKit, render: ({ companyId }) => <IncidentTypeList companyId={companyId} /> },
        { id: 'threat_levels', label: 'Threat Levels', icon: IconAlertOctagon, render: ({ companyId }) => <ThreatLevelList companyId={companyId} /> },
    ],
    procurement: [
        { id: 'team_pricing', label: 'Team Pricing', icon: IconCoin, render: () => <TeamPricing /> },
        { id: 'store_settings', label: 'Store Settings', icon: IconBuildingStore, render: () => <StoreSettings /> },
        { id: 'store_limit', label: 'Store Limit', icon: IconDatabase, render: () => <StoreLimit /> },
        { id: 'units', label: 'Units', icon: IconRulerMeasure, render: () => <UnitList /> },
        { id: 'product_permissions', label: 'Product Permissions', icon: IconSettings, render: () => <ProductSetting /> },
    ],
};

/**
 * One System Administration section (sidebar: Admin General 1, Bookkeeper General 1, ...):
 * its settings as tabs at the top, like Permission Access. The open tab is kept in ?tab=…
 */
const AdminSettings = ({ sectionPath }: { sectionPath?: string }) => {
    const router = useRouter();
    const session = useSession();
    const user = session.data?.user as User & { company_id?: number | null; user_role_id?: number };
    const isAdmin = user?.user_role_id === 1;
    const { permissions, loading } = usePermissions();

    // Same rule as the sidebar: the section's switch on Permission Access (see adminSectionAccess).
    const allowed = React.useMemo(
        () => (loading ? [] : ADMIN_SECTIONS.filter((s) => canAccessMenuItem(adminSectionAccess(s), permissions, isAdmin))),
        [loading, permissions, isAdmin],
    );
    const section = allowed.find((s) => s.path === sectionPath);
    const tabs = section ? SECTION_TABS[section.id] ?? [] : [];

    // An unknown section, or one this user may not open: go to the first one they can.
    React.useEffect(() => {
        if (session.status !== 'authenticated' || loading || section || !allowed.length) return;
        router.replace(adminSectionHref(allowed[0]));
    }, [session.status, loading, section, allowed, router]);

    const [tabId, setTabId] = React.useState<string | null>(null);
    const [savedOpen, setSavedOpen] = React.useState(false);

    React.useEffect(() => {
        setTabId(new URLSearchParams(window.location.search).get('tab'));
    }, [sectionPath]);

    const tab = tabs.find((t) => t.id === tabId) ?? tabs[0];

    const openTab = (next: string) => {
        setTabId(next);
        const params = new URLSearchParams(window.location.search);
        params.set('tab', next);
        window.history.replaceState(null, '', `${window.location.pathname}?${params.toString()}`);
    };

    const ctx: TabContext = {
        companyId: Number(user?.company_id),
        onSaved: () => setSavedOpen(true),
    };

    if (!section) {
        if (loading || session.status !== 'authenticated' || allowed.length) return null;
        // Every section is switched off for this user (or they are not allowed any).
        return (
            <Box sx={{ minHeight: '60vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2, textAlign: 'center' }}>
                <Typography variant="h4" fontWeight={600}>
                    Access Denied
                </Typography>
                <Typography color="text.secondary">You don&apos;t have permission to access this page.</Typography>
                <Button component={Link} href="/dashboard" variant="contained">
                    Go to Dashboard
                </Button>
            </Box>
        );
    }

    return (
        // Fixed to the screen like Permission Access: tabs stay, the content scrolls inside.
        <Box sx={{ height: 'calc(100vh - 100px)', display: 'flex', flexDirection: 'column' }}>
            <Tabs
                value={tab?.id ?? false}
                onChange={(_, value: string) => openTab(value)}
                variant="scrollable"
                scrollButtons="auto"
                allowScrollButtonsMobile
                aria-label={`${section.title} settings`}
                sx={{
                    flexShrink: 0,
                    px: 2,
                    borderBottom: 1,
                    borderColor: 'divider',
                    '& .MuiTab-root': { textTransform: 'none', fontWeight: 500, minHeight: 64 },
                    '& .Mui-selected': { fontWeight: 700 },
                }}
            >
                {tabs.map((t) => {
                    const Icon = t.icon;
                    return <Tab key={t.id} value={t.id} icon={<Icon size={20} />} iconPosition="top" label={t.label} disableRipple />;
                })}
            </Tabs>
            <Box role="tabpanel" sx={{ flex: 1, minHeight: 0, overflow: 'auto', pt: 1 }}>
                {/* key: a new tab starts fresh, as switching settings menus did before */}
                {tab && <React.Fragment key={`${section.id}:${tab.id}`}>{tab.render(ctx)}</React.Fragment>}
            </Box>
            <Snackbar open={savedOpen} autoHideDuration={3000} onClose={() => setSavedOpen(false)} message="Settings saved!" />
        </Box>
    );
};

export default AdminSettings;
