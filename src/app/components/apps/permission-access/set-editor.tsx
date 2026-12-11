'use client';
import React, {useEffect, useState} from 'react';
import {
    Alert,
    Box,
    Button,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    FormControlLabel,
    IconButton,
    LinearProgress,
    Stack,
    Tab,
    Tabs,
    TextField,
    Tooltip,
    Typography,
} from '@mui/material';
import {IconArrowLeft, IconChevronDown, IconChevronRight, IconCopy, IconLock} from '@tabler/icons-react';
import toast from 'react-hot-toast';
import api from '@/utils/axios';
import IOSSwitch from '@/app/components/common/IOSSwitch';
import {CopySetDialog} from './sets-list';
import {apiMessage, appCount, appPermissionIds, Draft, LayoutItem, Layout, SetDetail, SetSummary, toDraft, webCount, webPermissionIds, webOn} from './lib';

// Three text levels, used on every row: department / section (header), sub-department (subheader), permission.
const HEADER = {fontSize: 15, fontWeight: 600};
const SUBHEADER = {fontSize: 14, fontWeight: 600};
const ITEM = {fontSize: 14, fontWeight: 400};
const META = {fontSize: 13, fontWeight: 400, color: 'text.secondary', whiteSpace: 'nowrap'} as const;

const rowSx = (level: 0 | 1 | 2, off = false) => ({
    display: 'grid',
    gridTemplateColumns: '28px 1fr auto 52px',
    alignItems: 'center',
    gap: 1,
    minHeight: 48,
    py: 0.75,
    pl: level * 3 + 1,
    pr: 1.5,
    borderTop: 1,
    borderColor: 'divider',
    bgcolor: level === 0 ? 'grey.100' : 'background.paper',
    opacity: off ? 0.5 : 1,
});

const SetEditor = ({setId, sets, onBack, onSaved, onOpen}: {setId: number; sets: SetSummary[]; onBack: () => void; onSaved: () => void; onOpen: (id: number) => void}) => {
    const [set, setSet] = useState<SetDetail | null>(null);
    const [layout, setLayout] = useState<Layout | null>(null);
    const [draft, setDraft] = useState<Draft | null>(null);
    const [platform, setPlatform] = useState<'web' | 'app'>('web');
    const [closed, setClosed] = useState<Set<number>>(new Set());
    const [confirmOpen, setConfirmOpen] = useState(false);
    const [copyOpen, setCopyOpen] = useState(false);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        let alive = true;
        setSet(null);
        setDraft(null);
        api.get('permission-sets/get', {params: {id: setId}})
            .then((res) => {
                if (!alive) return;
                setSet(res.data.info.set);
                setLayout(res.data.info.layout);
                setDraft(toDraft(res.data.info.set));
            })
            .catch((error) => {
                toast.error(apiMessage(error, 'Could not load the set'));
                onBack();
            });
        return () => {
            alive = false;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [setId]);

    if (!set || !layout || !draft) return <LinearProgress />;

    // Admin set: permissions can be edited; name, default and delete stay fixed.
    const locked = set.is_locked;
    const update = (patch: (d: Draft) => Draft) => setDraft((d) => (d ? patch(d) : d));
    const toggleClosed = (id: number) =>
        setClosed((prev) => {
            const next = new Set(prev);
            next.has(id) ? next.delete(id) : next.add(id);
            return next;
        });
    const groupIds = platform === 'web' ? layout.web.map((d) => d.id) : layout.app.map((s) => s.id);

    const save = async () => {
        if (!draft.name.trim()) {
            toast.error('Enter a set name');
            return;
        }
        setSaving(true);
        try {
            const ids = new Set([...webPermissionIds(layout), ...appPermissionIds(layout)]);
            const res = await api.post('permission-sets/update', {
                id: set.id,
                name: draft.name.trim(),
                description: draft.description.trim() || null,
                is_default: draft.is_default,
                groups: layout.web.flatMap((d) => (d.has_switch ? [d.id, ...d.subs.map((s) => s.id)] : [])).map((id) => ({group_id: id, enabled: draft.groups[id] !== false})),
                items: [...ids].map((id) => ({permission_id: id, web: !!draft.web[id], app: !!draft.app[id]})),
            });
            toast.success(res.data.message || 'Saved');
            setConfirmOpen(false);
            onSaved();
        } catch (error) {
            toast.error(apiMessage(error, 'Could not save the set'));
        } finally {
            setSaving(false);
        }
    };

    const sw = (checked: boolean, onChange: (v: boolean) => void, disabled: boolean, label: string) => (
        <IOSSwitch checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} inputProps={{'aria-label': label}} />
    );

    const permRow = (item: LayoutItem, kind: 'web' | 'app', level: 1 | 2, disabled: boolean, off: boolean) => (
        <Box key={`${kind}-${item.permission_id}`} sx={rowSx(level, off)}>
            <span />
            <Tooltip title={item.description || ''} placement="top-start" disableInteractive>
                <Typography sx={ITEM} noWrap>
                    {item.name}
                </Typography>
            </Tooltip>
            <span />
            {sw(
                kind === 'web' ? !!draft.web[item.permission_id] : !!draft.app[item.permission_id],
                (v) => update((d) => ({...d, [kind]: {...d[kind], [item.permission_id]: v}})),
                disabled,
                item.name,
            )}
        </Box>
    );

    const caret = (id: number, name: string) => (
        <IconButton size="small" onClick={() => toggleClosed(id)} aria-label={`Expand ${name}`}>
            {closed.has(id) ? <IconChevronRight size={18} /> : <IconChevronDown size={18} />}
        </IconButton>
    );

    const webTree = (
        <>
            {layout.web.map((dep) => {
                if (!dep.has_switch) {
                    if (!dep.items.length) return null;
                    return (
                        <Box key={dep.id}>
                            <Box sx={rowSx(0)}>
                                {caret(dep.id, dep.name)}
                                <Typography sx={HEADER}>{dep.name}</Typography>
                                <Typography sx={META}>Always shown</Typography>
                                <span />
                            </Box>
                            {!closed.has(dep.id) && dep.items.map((item) => permRow(item, 'web', 1, false, false))}
                        </Box>
                    );
                }
                const depOn = draft.groups[dep.id] !== false;
                const all = dep.subs.flatMap((s) => s.items);
                // A sub-department without permissions (System Administration > Admin General 1, ...) is one page.
                const pages = dep.subs.filter((s) => !s.items.length);
                const onCount =
                    all.filter((i) => webOn(layout, draft, i.permission_id)).length + pages.filter((s) => depOn && draft.groups[s.id] !== false).length;
                return (
                    <Box key={dep.id}>
                        <Box sx={rowSx(0)}>
                            {caret(dep.id, dep.name)}
                            <Typography sx={HEADER}>{dep.name}</Typography>
                            <Typography sx={META}>{dep.subs.length ? `${onCount}/${all.length + pages.length} on` : 'No permissions yet'}</Typography>
                            {sw(depOn, (v) => update((d) => ({...d, groups: {...d.groups, [dep.id]: v}})), false, dep.name)}
                        </Box>
                        {!closed.has(dep.id) &&
                            dep.subs.map((sub) => {
                                const subOn = draft.groups[sub.id] !== false;
                                const effective = depOn && subOn;
                                return (
                                    <Box key={sub.id}>
                                        <Box sx={rowSx(1, !depOn)}>
                                            <span />
                                            <Typography sx={SUBHEADER}>{sub.name}</Typography>
                                            <Typography sx={META}>
                                                {sub.items.length ? `${sub.items.filter((i) => draft.web[i.permission_id]).length}/${sub.items.length} on` : 'Page only'}
                                            </Typography>
                                            {sw(subOn, (v) => update((d) => ({...d, groups: {...d.groups, [sub.id]: v}})), !depOn, sub.name)}
                                        </Box>
                                        {sub.items.map((item) => permRow(item, 'web', 2, !effective, !effective))}
                                    </Box>
                                );
                            })}
                    </Box>
                );
            })}
        </>
    );

    const appTree = (
        <>
            {layout.app.map((section) => {
                if (!section.items.length) return null;
                const on = section.items.filter((i) => draft.app[i.permission_id]).length;
                return (
                    <Box key={section.id}>
                        <Box sx={rowSx(0)}>
                            {caret(section.id, section.name)}
                            <Typography sx={HEADER}>{section.name}</Typography>
                            <Typography sx={META}>
                                {on}/{section.items.length} on
                            </Typography>
                            {sw(
                                on === section.items.length,
                                (v) => update((d) => ({...d, app: {...d.app, ...Object.fromEntries(section.items.map((i) => [i.permission_id, v]))}})),
                                false,
                                `All in ${section.name}`,
                            )}
                        </Box>
                        {!closed.has(section.id) && section.items.map((item) => permRow(item, 'app', 1, false, false))}
                    </Box>
                );
            })}
        </>
    );

    return (
        // Header, name fields and Web / App tabs stay put; only the permission list scrolls.
        <Box sx={{flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column'}}>
            <Stack direction="row" justifyContent="space-between" alignItems="center" gap={1} flexWrap="wrap" mb={2}>
                <Button color="inherit" startIcon={<IconArrowLeft size={18} />} onClick={onBack}>
                    All sets
                </Button>
                <Stack direction="row" gap={1}>
                    <Button color="inherit" onClick={onBack}>
                        Cancel
                    </Button>
                    <Button variant="contained" disabled={saving} onClick={() => (set.user_count ? setConfirmOpen(true) : save())}>
                        Save changes
                    </Button>
                    <Button variant="outlined" startIcon={<IconCopy size={18} />} onClick={() => setCopyOpen(true)}>
                        Copy set
                    </Button>
                </Stack>
            </Stack>

            {locked ? (
                <Alert severity="info" icon={<IconLock size={20} />} sx={{mb: 2}}>
                    Company admins are on this set{set.user_count ? ` (${set.user_count})` : ''} and get the changes as soon as you save. Permission Access always stays
                    open for admins. This set cannot be renamed, deleted or made the default for new users.
                </Alert>
            ) : set.user_count ? (
                <Alert severity="warning" sx={{mb: 2}}>
                    {set.user_count} user{set.user_count > 1 ? 's' : ''} on this set will get the changes as soon as you save.
                </Alert>
            ) : null}

            <Box sx={{display: 'grid', gap: 2, gridTemplateColumns: {xs: '1fr', md: '1fr 2fr auto'}, alignItems: 'center', mb: 2}}>
                <TextField size="small" label="Set name" value={draft.name} disabled={locked} onChange={(e) => update((d) => ({...d, name: e.target.value}))} />
                <TextField size="small" label="Description" value={draft.description} onChange={(e) => update((d) => ({...d, description: e.target.value}))} />
                <Box>
                    {/* One set is always the default: it is not switched off here, it moves when another set turns it on. */}
                    <FormControlLabel
                        sx={{ml: 0, gap: 1.5, '& .MuiFormControlLabel-label': ITEM}}
                        control={
                            <IOSSwitch
                                checked={draft.is_default}
                                disabled={locked || set.is_default}
                                onChange={(e) => update((d) => ({...d, is_default: e.target.checked}))}
                            />
                        }
                        label="Default for new users"
                    />
                    {!locked && set.is_default && (
                        <Typography variant="caption" color="text.secondary" display="block" mt={0.5}>
                            To change the default, turn it on in another set.
                        </Typography>
                    )}
                    {!locked && !set.is_default && draft.is_default && (
                        <Typography variant="caption" color="text.secondary" display="block" mt={0.5}>
                            On save, this set replaces the current default.
                        </Typography>
                    )}
                </Box>
            </Box>

            <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1} mb={1}>
                <Tabs value={platform} onChange={(_, v) => setPlatform(v)} sx={{'& .MuiTab-root': {textTransform: 'none', ...SUBHEADER}}}>
                    <Tab value="web" label={`Web permissions · ${webCount(layout, draft)}/${webPermissionIds(layout).length}`} />
                    <Tab value="app" label={`App permissions · ${appCount(layout, draft)}/${appPermissionIds(layout).length}`} />
                </Tabs>
                <Stack direction="row" gap={1}>
                    <Button size="small" color="inherit" sx={SUBHEADER} onClick={() => setClosed((prev) => new Set([...prev].filter((id) => !groupIds.includes(id))))}>
                        Expand all
                    </Button>
                    <Button size="small" color="inherit" sx={SUBHEADER} onClick={() => setClosed((prev) => new Set([...prev, ...groupIds]))}>
                        Collapse all
                    </Button>
                </Stack>
            </Stack>

            <Box
                sx={{
                    flex: '1 1 auto',
                    minHeight: 120,
                    overflowY: 'auto',
                    border: 1,
                    borderColor: 'divider',
                    borderRadius: 2,
                    '& > div:first-of-type > div:first-of-type': {borderTop: 0},
                }}
            >
                {platform === 'web' ? webTree : appTree}
            </Box>
            <Typography sx={{...META, whiteSpace: 'normal'}} display="block" mt={1}>
                {platform === 'web'
                    ? 'Turning a department or sub-department off hides it and everything under it on web. The switches underneath keep their value, so turning it back on restores them.'
                    : 'The section switch turns every permission in that section on or off at once.'}
            </Typography>

            <Dialog open={confirmOpen} onClose={() => setConfirmOpen(false)} maxWidth="xs" fullWidth>
                <DialogTitle>
                    Update {set.user_count} user{set.user_count > 1 ? 's' : ''}?
                </DialogTitle>
                <DialogContent>
                    <Typography variant="body2">Everyone on “{set.name}” gets the new Web and App permissions straight away.</Typography>
                </DialogContent>
                <DialogActions sx={{px: 3, pb: 2}}>
                    <Button color="inherit" onClick={() => setConfirmOpen(false)}>
                        Cancel
                    </Button>
                    <Button variant="contained" onClick={save} disabled={saving}>
                        Save and update
                    </Button>
                </DialogActions>
            </Dialog>

            <CopySetDialog
                open={copyOpen}
                source={sets.find((s) => s.id === set.id) ?? set}
                onClose={() => setCopyOpen(false)}
                onCreated={(id) => {
                    setCopyOpen(false);
                    onSaved();
                    onOpen(id);
                }}
            />
        </Box>
    );
};

export default SetEditor;
