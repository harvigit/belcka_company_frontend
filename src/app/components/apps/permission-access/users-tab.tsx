'use client';
import React, {useEffect, useMemo, useState} from 'react';
import {
    Avatar,
    Box,
    Button,
    Chip,
    Drawer,
    IconButton,
    InputAdornment,
    LinearProgress,
    MenuItem,
    Select,
    Stack,
    Tab,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    Tabs,
    TextField,
    Tooltip,
    Typography,
} from '@mui/material';
import {IconDeviceMobile, IconEye, IconPencil, IconSearch, IconShieldLock, IconWorld, IconX} from '@tabler/icons-react';
import toast from 'react-hot-toast';
import {getCoreRowModel, getPaginationRowModel, useReactTable} from '@tanstack/react-table';
import TablePaginationFooter from '@/app/components/common/TablePaginationFooter';
import api from '@/utils/axios';
import {AccessUser, apiMessage, Draft, Layout, SetDetail, SetSummary, toDraft, webOn} from './lib';

const initials = (name: string) =>
    name
        .split(' ')
        .map((x) => x[0])
        .join('')
        .slice(0, 2)
        .toUpperCase();

const NO_COLUMNS: never[] = [];

/** Read-only Web / App view of a user's set. */
const ViewDrawer = ({user, set, onClose, onEditSet}: {user: AccessUser | null; set: SetSummary | null; onClose: () => void; onEditSet: (id: number) => void}) => {
    const [detail, setDetail] = useState<{set: SetDetail; layout: Layout} | null>(null);
    const [tab, setTab] = useState<'web' | 'app'>('web');

    useEffect(() => {
        setDetail(null);
        setTab('web');
        if (!set) return;
        api.get('permission-sets/get', {params: {id: set.id}})
            .then((res) => setDetail(res.data.info))
            .catch((error) => toast.error(apiMessage(error, 'Could not load the set')));
    }, [set]);

    const draft: Draft | null = detail ? toDraft(detail.set) : null;

    // Groups with the permissions this set turns on (Web: department, App: section).
    const groups =
        detail && draft
            ? tab === 'web'
                ? detail.layout.web.map((dep) => ({
                      id: dep.id,
                      name: dep.name,
                      items: [...dep.items, ...dep.subs.flatMap((s) => s.items)].filter((i) => webOn(detail.layout, draft, i.permission_id)),
                  }))
                : detail.layout.app.map((section) => ({id: section.id, name: section.name, items: section.items.filter((i) => draft.app[i.permission_id])}))
            : [];
    const shown = groups.filter((g) => g.items.length);

    return (
        <Drawer anchor="right" open={!!user} onClose={onClose} sx={{'& .MuiDrawer-paper': {width: {xs: '100%', sm: 440}}}}>
            {user && (
                <Box sx={{height: '100%', display: 'flex', flexDirection: 'column'}}>
                    {/* Header: user */}
                    <Stack direction="row" alignItems="center" gap={1.5} px={3} py={2.5} borderBottom={1} borderColor="divider" flexShrink={0}>
                        <Avatar src={user.image ?? undefined} sx={{width: 48, height: 48, fontSize: 16}}>
                            {initials(user.name)}
                        </Avatar>
                        <Box flex={1} minWidth={0}>
                            <Typography variant="h6" noWrap>
                                {user.name}
                            </Typography>
                            <Typography variant="body2" color="text.secondary" noWrap>
                                {user.trade_name ?? '—'}
                            </Typography>
                        </Box>
                        <IconButton onClick={onClose} aria-label="Close" size="small">
                            <IconX size={20} />
                        </IconButton>
                    </Stack>

                    {/* Set summary */}
                    <Box px={3} pt={2.5} flexShrink={0}>
                        <Box sx={{border: 1, borderColor: 'divider', borderRadius: 2, p: 2, bgcolor: 'grey.50'}}>
                            <Stack direction="row" alignItems="center" justifyContent="space-between" gap={1}>
                                <Stack direction="row" alignItems="center" gap={1.25} minWidth={0}>
                                    <Box sx={{width: 36, height: 36, borderRadius: 1.5, bgcolor: 'primary.light', color: 'primary.main', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0}}>
                                        <IconShieldLock size={20} />
                                    </Box>
                                    <Box minWidth={0}>
                                        <Typography variant="caption" color="text.secondary">
                                            Permission set
                                        </Typography>
                                        <Typography fontWeight={700} noWrap>
                                            {set?.name ?? 'No set'}
                                        </Typography>
                                    </Box>
                                </Stack>
                                {set && (
                                    <Button size="small" variant="outlined" startIcon={<IconPencil size={16} />} onClick={() => onEditSet(set.id)} sx={{flexShrink: 0}}>
                                        Edit set
                                    </Button>
                                )}
                            </Stack>
                            {set && (
                                <Stack direction="row" gap={1} mt={1.5}>
                                    <Chip size="small" icon={<IconWorld size={14} />} label={`Web · ${set.web_count}`} />
                                    <Chip size="small" icon={<IconDeviceMobile size={14} />} label={`App · ${set.app_count}`} />
                                </Stack>
                            )}
                        </Box>
                    </Box>

                    {!set ? (
                        <Box px={3} py={4} textAlign="center">
                            <Typography variant="body2" color="text.secondary">
                                This user has no permission set. Choose one from the dropdown in the list.
                            </Typography>
                        </Box>
                    ) : (
                        <>
                            <Tabs
                                value={tab}
                                onChange={(_, v) => setTab(v)}
                                variant="fullWidth"
                                sx={{flexShrink: 0, mx: 3, mt: 2, borderBottom: 1, borderColor: 'divider', minHeight: 40, '& .MuiTab-root': {textTransform: 'none', minHeight: 40, fontWeight: 600}}}
                            >
                                <Tab value="web" label={`Web (${set.web_count})`} disableRipple />
                                <Tab value="app" label={`App (${set.app_count})`} disableRipple />
                            </Tabs>

                            {/* Permissions this set turns on */}
                            <Box sx={{flex: 1, minHeight: 0, overflowY: 'auto', px: 3, py: 2}}>
                                {!detail ? (
                                    <LinearProgress />
                                ) : !shown.length ? (
                                    <Typography variant="body2" color="text.secondary" textAlign="center" py={4}>
                                        No {tab === 'web' ? 'web' : 'app'} access.
                                    </Typography>
                                ) : (
                                    <Stack gap={1.5}>
                                        {shown.map((g) => (
                                            <Box key={g.id} sx={{border: 1, borderColor: 'divider', borderRadius: 2, p: 1.75}}>
                                                <Stack direction="row" justifyContent="space-between" alignItems="center" mb={1.25}>
                                                    <Typography variant="subtitle2" fontWeight={700}>
                                                        {g.name}
                                                    </Typography>
                                                    <Typography variant="caption" color="text.secondary">
                                                        {g.items.length}
                                                    </Typography>
                                                </Stack>
                                                <Stack direction="row" flexWrap="wrap" gap={0.75}>
                                                    {g.items.map((i) => (
                                                        <Chip key={i.permission_id} size="small" variant="outlined" color="primary" label={i.name} />
                                                    ))}
                                                </Stack>
                                            </Box>
                                        ))}
                                    </Stack>
                                )}
                            </Box>
                        </>
                    )}
                </Box>
            )}
        </Drawer>
    );
};

const UsersTab = ({sets, onChanged, onEditSet}: {sets: SetSummary[]; onChanged: () => void; onEditSet: (id: number) => void}) => {
    const [users, setUsers] = useState<AccessUser[]>([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [viewing, setViewing] = useState<AccessUser | null>(null);
    const [saving, setSaving] = useState(false);

    const setById = useMemo(() => new Map(sets.map((s) => [s.id, s])), [sets]);
    const assignable = useMemo(() => sets.filter((s) => s.type !== 'admin'), [sets]);

    const load = () => {
        setLoading(true);
        api.get('permission-sets/users/get')
            .then((res) => setUsers(res.data.info || []))
            .catch((error) => toast.error(apiMessage(error, 'Could not load users')))
            .finally(() => setLoading(false));
    };

    useEffect(load, []);

    // Memoised: a new array every render makes the table reset its page every render (endless re-render loop).
    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase();
        if (!q) return users;
        return users.filter((u) => [u.name, u.trade_name, setById.get(u.permission_set_id ?? 0)?.name].some((v) => v?.toLowerCase().includes(q)));
    }, [users, search, setById]);

    // Paged like the Users screen (same footer: rows count, page size, first / previous / next / last).
    const [pagination, setPagination] = useState({pageIndex: 0, pageSize: 50});
    const table = useReactTable({
        data: filtered,
        columns: NO_COLUMNS,
        state: {pagination},
        // Page goes back to 1 on a new search (below); keep the page after an assignment.
        autoResetPageIndex: false,
        onPaginationChange: setPagination,
        getCoreRowModel: getCoreRowModel(),
        getPaginationRowModel: getPaginationRowModel(),
        getRowId: (row) => String(row.id),
    });
    const pageRows = table.getRowModel().rows.map((r) => r.original);

    useEffect(() => {
        setPagination((p) => ({...p, pageIndex: 0}));
    }, [search]);

    const assign = async (setId: number, userIds: number[]) => {
        setSaving(true);
        try {
            const res = await api.post('permission-sets/assign', {set_id: setId, user_ids: userIds});
            toast.success(res.data.message || 'Set assigned');
            setUsers((prev) => prev.map((u) => (userIds.includes(u.id) ? {...u, permission_set_id: setId} : u)));
            onChanged();
        } catch (error) {
            toast.error(apiMessage(error, 'Could not assign the set'));
        } finally {
            setSaving(false);
        }
    };

    return (
        <Box sx={{flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column'}}>
            <Stack direction={{xs: 'column', sm: 'row'}} justifyContent="space-between" alignItems={{xs: 'flex-start', sm: 'center'}} gap={2} mb={2.5} flexShrink={0}>
                <Box>
                    <Typography variant="h5">Users</Typography>
                    <Typography variant="body2" color="text.secondary" mt={0.5}>
                        Change a user&apos;s set from the dropdown.
                    </Typography>
                </Box>
                <Stack direction="row" gap={1} alignItems="center">
                    <TextField
                        size="small"
                        placeholder="Search"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        InputProps={{
                            startAdornment: (
                                <InputAdornment position="start">
                                    <IconSearch size={16} />
                                </InputAdornment>
                            ),
                        }}
                    />
                </Stack>
            </Stack>

            {loading && <LinearProgress />}
            <TableContainer sx={{flex: 1, minHeight: 0, overflowX: 'auto', overflowY: 'auto', border: 1, borderColor: 'divider', borderRadius: 2}}>
                <Table size="small" stickyHeader>
                    <TableHead>
                        <TableRow>
                            <TableCell>Name</TableCell>
                            <TableCell>Trade</TableCell>
                            <TableCell sx={{minWidth: 200}}>Permission set</TableCell>
                            <TableCell align="right">Web</TableCell>
                            <TableCell align="right">App</TableCell>
                            <TableCell />
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {pageRows.map((u) => {
                            const set = setById.get(u.permission_set_id ?? 0) ?? null;
                            return (
                                <TableRow key={u.id} hover>
                                    <TableCell>
                                        <Stack direction="row" gap={1.25} alignItems="center">
                                            <Avatar src={u.image ?? undefined} sx={{width: 30, height: 30, fontSize: 12}}>
                                                {initials(u.name)}
                                            </Avatar>
                                            <Typography variant="body2" fontWeight={500} noWrap>
                                                {u.name}
                                            </Typography>
                                        </Stack>
                                    </TableCell>
                                    <TableCell>{u.trade_name ?? '—'}</TableCell>
                                    <TableCell>
                                        {u.is_admin ? (
                                            <Tooltip title="Company admins always have the Admin set. Use Remove admin on the Users page to change it.">
                                                <Chip size="small" color="error" variant="outlined" label={set?.name ?? 'Admin'} />
                                            </Tooltip>
                                        ) : (
                                            <Select
                                                size="small"
                                                fullWidth
                                                displayEmpty
                                                value={u.permission_set_id ?? ''}
                                                disabled={saving}
                                                onChange={(e) => assign(Number(e.target.value), [u.id])}
                                                inputProps={{'aria-label': `Set for ${u.name}`}}
                                            >
                                                {!u.permission_set_id && (
                                                    <MenuItem value="" disabled>
                                                        No set
                                                    </MenuItem>
                                                )}
                                                {assignable.map((s) => (
                                                    <MenuItem key={s.id} value={s.id}>
                                                        {s.name}
                                                    </MenuItem>
                                                ))}
                                            </Select>
                                        )}
                                    </TableCell>
                                    <TableCell align="right">{set?.web_count ?? 0}</TableCell>
                                    <TableCell align="right">{set?.app_count ?? 0}</TableCell>
                                    <TableCell align="right">
                                        <Button size="small" startIcon={<IconEye size={16} />} onClick={() => setViewing(u)}>
                                            View
                                        </Button>
                                    </TableCell>
                                </TableRow>
                            );
                        })}
                        {!loading && !filtered.length && (
                            <TableRow>
                                <TableCell colSpan={6} align="center" sx={{py: 4}}>
                                    No users found.
                                </TableCell>
                            </TableRow>
                        )}
                    </TableBody>
                </Table>
            </TableContainer>
            <Box flexShrink={0}>
                <TablePaginationFooter table={table} totalRows={filtered.length} />
            </Box>

            <ViewDrawer
                user={viewing}
                set={viewing ? setById.get(viewing.permission_set_id ?? 0) ?? null : null}
                onClose={() => setViewing(null)}
                onEditSet={(id) => {
                    setViewing(null);
                    onEditSet(id);
                }}
            />
        </Box>
    );
};

export default UsersTab;
