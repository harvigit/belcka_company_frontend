'use client';

import * as React from 'react';
import dynamic from 'next/dynamic';
import PageContainer from '@/app/components/container/PageContainer';
import { Grid, Tabs, Tab, Box, Stack, Snackbar } from '@mui/material';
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
    IconChartPie,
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
    IconReportMedical,
    IconRulerMeasure,
    IconSettings,
    IconShoppingCart,
    IconSquarePercentage,
    IconTicket,
    IconTiltShift,
    IconUserCheck,
    IconUserCog,
    IconUsers,
    IconUsersGroup,
    IconUsersMinus,
} from '@tabler/icons-react';
import BlankCard from '@/app/components/shared/BlankCard';
import PermissionGuard from '@/app/auth/PermissionGuard';
import { useSession } from 'next-auth/react';
import { User } from 'next-auth';

// Each settings screen loads only when its tab is opened.
const load = <P,>(loader: () => Promise<{ default: React.ComponentType<P> }>) => dynamic(loader, { ssr: false });

// Admin General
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
    // Module settings (Bookkeeper, Leaves, H&S, ...) stay with company admins, as on their pages.
    adminOnly?: boolean;
};

type SettingSection = { id: string; title: string; icon: React.ElementType; tabs: SettingTab[] };

// Admin Panel = "System Administration" on Permission Access: its sub-departments on the left, in the
// same order. Admin General 1 holds the Admin Panel's own settings (unchanged); every other section
// holds the settings of its page (the same screens and order as that page's settings menu).
const SECTIONS: SettingSection[] = [
    {
        id: 'admin_general',
        title: 'Admin General 1',
        icon: IconSettings,
        tabs: [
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
    },
    {
        id: 'bookkeeper_general',
        title: 'Bookkeeper General 1',
        icon: IconTicket,
        tabs: [
            { id: 'general', label: 'General', icon: IconSettings, adminOnly: true, render: ({ onSaved }) => <BookkeeperGeneral onSaveSuccess={onSaved} /> },
            { id: 'shift', label: 'Shift', icon: IconTiltShift, adminOnly: true, render: () => <ShiftLists /> },
            { id: 'shift_management', label: 'Shift Management', icon: IconDeviceDesktopCog, adminOnly: true, render: () => <ShiftManagement /> },
            { id: 'payroll', label: 'Payroll', icon: IconCalendarWeek, adminOnly: true, render: ({ onSaved }) => <Payroll onSaveSuccess={onSaved} /> },
            { id: 'rate_settings', label: 'Rate Settings', icon: IconCoinPound, adminOnly: true, render: () => <RateSetting /> },
            { id: 'penalty_setting', label: 'Penalty Setting', icon: IconMapPinCog, adminOnly: true, render: () => <PenaltySettings /> },
            { id: 'bookkeeper_setting', label: 'Bookkeeper Setting', icon: IconUserCog, adminOnly: true, render: ({ onSaved }) => <BookkeeperSetting onSaveSuccess={onSaved} /> },
            { id: 'expense_category', label: 'Expense Category', icon: IconCategoryPlus, adminOnly: true, render: () => <ExpenseCategoryList /> },
        ],
    },
    {
        id: 'leaves_general',
        title: 'Leaves General 1',
        icon: IconDoorExit,
        tabs: [
            { id: 'general', label: 'General', icon: IconSettings, adminOnly: true, render: ({ onSaved }) => <LeavesGeneral onSaveSuccess={onSaved} /> },
            { id: 'leaves', label: 'Leaves', icon: IconDoorExit, adminOnly: true, render: () => <LeaveTypeList /> },
            { id: 'holidays', label: 'Holidays', icon: IconCalendarOff, adminOnly: true, render: () => <HolidayList /> },
        ],
    },
    {
        id: 'commercial_general',
        title: 'Commercial General 1',
        icon: IconChartPie,
        tabs: [
            { id: 'role', label: 'Role', icon: IconUserCheck, adminOnly: true, render: () => <ProjectRolesList /> },
            { id: 'general', label: 'General', icon: IconSettings, adminOnly: true, render: ({ onSaved }) => <CommercialGeneral onSaveSuccess={onSaved} /> },
        ],
    },
    {
        id: 'hs_general',
        title: 'H&S General 1',
        icon: IconReportMedical,
        tabs: [
            { id: 'hazards', label: 'Hazards', icon: IconAlertTriangle, adminOnly: true, render: ({ companyId }) => <HazardList companyId={companyId} /> },
            { id: 'incident_types', label: 'Incident Types', icon: IconFirstAidKit, adminOnly: true, render: ({ companyId }) => <IncidentTypeList companyId={companyId} /> },
            { id: 'threat_levels', label: 'Threat Levels', icon: IconAlertOctagon, adminOnly: true, render: ({ companyId }) => <ThreatLevelList companyId={companyId} /> },
        ],
    },
    {
        id: 'procurement',
        title: 'Procurement 1',
        icon: IconShoppingCart,
        tabs: [
            { id: 'team_pricing', label: 'Team Pricing', icon: IconCoin, adminOnly: true, render: () => <TeamPricing /> },
            { id: 'store_settings', label: 'Store Settings', icon: IconBuildingStore, adminOnly: true, render: () => <StoreSettings /> },
            { id: 'store_limit', label: 'Store Limit', icon: IconDatabase, adminOnly: true, render: () => <StoreLimit /> },
            { id: 'units', label: 'Units', icon: IconRulerMeasure, adminOnly: true, render: () => <UnitList /> },
            { id: 'product_permissions', label: 'Product Permissions', icon: IconSettings, adminOnly: true, render: () => <ProductSetting /> },
        ],
    },
];

// The open section and tab are kept in the address (?section=…&tab=…), so a refresh or a shared link
// opens the same settings screen.
const readLocation = () => {
    if (typeof window === 'undefined') return { section: null, tab: null };
    const params = new URLSearchParams(window.location.search);
    return { section: params.get('section'), tab: params.get('tab') };
};

const AdminSetting = () => {
    const session = useSession();
    const user = session.data?.user as User & { company_id?: number | null } & { user_role_id: number };
    const isAdmin = user?.user_role_id === 1;

    const sections = React.useMemo(
        () =>
            SECTIONS.map((section) => ({
                ...section,
                tabs: section.tabs.filter((tab) => isAdmin || !tab.adminOnly),
            })).filter((section) => section.tabs.length > 0),
        [isAdmin],
    );

    const [sectionId, setSectionId] = React.useState<string>(SECTIONS[0].id);
    const [tabId, setTabId] = React.useState<string>(SECTIONS[0].tabs[0].id);
    const [savedOpen, setSavedOpen] = React.useState(false);

    React.useEffect(() => {
        const { section, tab } = readLocation();
        if (section) setSectionId(section);
        if (tab) setTabId(tab);
    }, []);

    const section = sections.find((s) => s.id === sectionId) ?? sections[0];
    const tab = section?.tabs.find((t) => t.id === tabId) ?? section?.tabs[0];

    const open = (nextSection: string, nextTab: string) => {
        setSectionId(nextSection);
        setTabId(nextTab);
        const params = new URLSearchParams(window.location.search);
        params.set('section', nextSection);
        params.set('tab', nextTab);
        window.history.replaceState(null, '', `${window.location.pathname}?${params.toString()}`);
    };

    const ctx: TabContext = {
        companyId: Number(user?.company_id),
        onSaved: () => setSavedOpen(true),
    };

    const content = (
        <PageContainer title="Account Setting" description="This is Account Setting">
            <Grid container spacing={2} sx={{ height: 'calc(100vh - 120px)', minHeight: 0, overflow: 'hidden' }}>
                <Grid container display={'flex'} sx={{ height: '100%', minHeight: 0, overflow: 'hidden' }} size={{ xs: 12, lg: 12 }}>
                    {/* Sub-departments */}
                    <Grid size={{ xs: 12, lg: 2 }} sx={{ height: '100%', minHeight: 0 }}>
                        <BlankCard className="tab-balnkcard" sx={{ height: '100%', overflow: 'hidden' }}>
                            <Stack direction="row" mt={1} ml={2} mb={3} mr={2} sx={{ height: 'calc(100% - 32px)', minHeight: 0 }}>
                                <Tabs
                                    className="admin-settings-tabs"
                                    orientation="vertical"
                                    variant="scrollable"
                                    scrollButtons={false}
                                    value={section?.id ?? false}
                                    onChange={(_, value: string) => {
                                        const next = sections.find((s) => s.id === value);
                                        if (next) open(next.id, next.tabs[0].id);
                                    }}
                                    aria-label="System Administration"
                                    sx={{ height: '100%', minHeight: 0, '& .MuiTabs-scroller': { overflowY: 'auto !important' } }}
                                >
                                    {sections.map((s) => {
                                        const Icon = s.icon;
                                        return (
                                            <Tab
                                                key={s.id}
                                                value={s.id}
                                                className="admin-settings"
                                                iconPosition="start"
                                                icon={<Icon size="20" />}
                                                label={s.title}
                                                id={`admin-section-${s.id}`}
                                                aria-controls="admin-settings-panel"
                                            />
                                        );
                                    })}
                                </Tabs>
                            </Stack>
                        </BlankCard>
                    </Grid>

                    {/* The section's settings: tabs at the top, like Permission Access */}
                    <Grid display={'flex'} sx={{ height: '100%', minHeight: 0 }} size={{ xs: 12, lg: 10 }}>
                        <BlankCard sx={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                            {section && (
                                <Tabs
                                    value={tab?.id ?? false}
                                    onChange={(_, value: string) => open(section.id, value)}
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
                                    {section.tabs.map((t) => {
                                        const Icon = t.icon;
                                        return (
                                            <Tab
                                                key={t.id}
                                                value={t.id}
                                                icon={<Icon size={20} />}
                                                iconPosition="top"
                                                label={t.label}
                                                disableRipple
                                            />
                                        );
                                    })}
                                </Tabs>
                            )}
                            <Box
                                id="admin-settings-panel"
                                role="tabpanel"
                                sx={{ flex: 1, minHeight: 0, overflow: 'auto', pt: 1 }}
                            >
                                {/* key: a new tab starts fresh, as switching menus did before */}
                                {tab && <React.Fragment key={`${section?.id}:${tab.id}`}>{tab.render(ctx)}</React.Fragment>}
                            </Box>
                        </BlankCard>
                    </Grid>
                </Grid>
            </Grid>
            <Snackbar
                open={savedOpen}
                autoHideDuration={3000}
                onClose={() => setSavedOpen(false)}
                message="Settings saved!"
            />
        </PageContainer>
    );

    return isAdmin ? (
        content
    ) : (
        <PermissionGuard permission="Settings">
            {content}
        </PermissionGuard>
    );
};

export default AdminSetting;
