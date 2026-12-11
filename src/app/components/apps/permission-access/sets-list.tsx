'use client';
import React, {useState} from 'react';
import {
    Alert,
    Box,
    Button,
    Chip,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    LinearProgress,
    MenuItem,
    Stack,
    TextField,
    Tooltip,
    Typography,
} from '@mui/material';
import {IconCopy, IconEdit, IconPlus, IconTrash} from '@tabler/icons-react';
import toast from 'react-hot-toast';
import api from '@/utils/axios';
import {apiMessage, SetSummary} from './lib';

const Meter = ({label, count, total, color}: {label: string; count: number; total: number; color: 'primary' | 'secondary'}) => (
    <Stack direction="row" alignItems="center" gap={1}>
        <Typography variant="caption" color="text.secondary" sx={{width: 30}}>
            {label}
        </Typography>
        <LinearProgress
            variant="determinate"
            color={color}
            value={total ? (count / total) * 100 : 0}
            sx={{flex: 1, height: 6, borderRadius: 3}}
        />
        <Typography variant="caption" fontWeight={600} sx={{width: 44, textAlign: 'right'}}>
            {count}/{total}
        </Typography>
    </Stack>
);

/** New empty set, or copy of one set. Opens the editor when created. */
export const CopySetDialog = ({
    open,
    source,
    onClose,
    onCreated,
}: {
    open: boolean;
    source: SetSummary | null;
    onClose: () => void;
    onCreated: (id: number) => void;
}) => {
    const [name, setName] = useState('');
    const [description, setDescription] = useState('');
    const [saving, setSaving] = useState(false);

    React.useEffect(() => {
        if (open) {
            setName(source ? `${source.name} copy` : '');
            setDescription('');
        }
    }, [open, source]);

    const create = async () => {
        if (!name.trim()) {
            toast.error('Enter a set name');
            return;
        }
        setSaving(true);
        try {
            const copyFrom = source ? source.id : null;
            const res = await api.post('permission-sets/create', {name: name.trim(), description: description.trim() || null, copy_from_id: copyFrom});
            toast.success(res.data.message || 'Set created');
            onCreated(res.data.info.id);
        } catch (error) {
            toast.error(apiMessage(error, 'Could not create the set'));
        } finally {
            setSaving(false);
        }
    };

    return (
        <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
            <DialogTitle>{source ? `Copy “${source.name}”` : 'New permission set'}</DialogTitle>
            <DialogContent>
                <Typography variant="body2" color="text.secondary" mb={2}>
                    {source
                        ? `The new set starts with the same Web (${source.web_count}) and App (${source.app_count}) permissions. You can change them on the next screen.`
                        : 'The new set starts with no permissions. You can turn them on on the next screen.'}
                </Typography>
                <Stack gap={2}>
                    <TextField size="small" label="Set name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Site Supervisor" autoFocus />
                    <TextField size="small" label="Description" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Who is this set for?" />
                </Stack>
            </DialogContent>
            <DialogActions sx={{px: 3, pb: 2}}>
                <Button color="inherit" onClick={onClose}>
                    Cancel
                </Button>
                <Button variant="contained" onClick={create} disabled={saving}>
                    Create and edit
                </Button>
            </DialogActions>
        </Dialog>
    );
};

const DeleteSetDialog = ({set, sets, onClose, onDeleted}: {set: SetSummary | null; sets: SetSummary[]; onClose: () => void; onDeleted: () => void}) => {
    const targets = sets.filter((s) => s.id !== set?.id && s.type !== 'admin');
    // 0 = no set: the users keep the permissions they have now
    const [moveTo, setMoveTo] = useState<number>(0);
    const [saving, setSaving] = useState(false);

    React.useEffect(() => {
        setMoveTo(targets.find((s) => s.is_default)?.id ?? 0);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [set?.id]);

    const remove = async () => {
        if (!set) return;
        setSaving(true);
        try {
            const res = await api.post('permission-sets/delete', {id: set.id, move_to_set_id: set.user_count && moveTo ? moveTo : null});
            toast.success(res.data.message || 'Set deleted');
            onDeleted();
        } catch (error) {
            toast.error(apiMessage(error, 'Could not delete the set'));
        } finally {
            setSaving(false);
        }
    };

    return (
        <Dialog open={!!set} onClose={onClose} maxWidth="xs" fullWidth>
            <DialogTitle>Delete “{set?.name}”?</DialogTitle>
            <DialogContent>
                {set?.user_count ? (
                    <Stack gap={2}>
                        <Alert severity="warning">
                            {set.user_count} user{set.user_count > 1 ? 's are' : ' is'} on this set. Choose where to move them.
                        </Alert>
                        <TextField select size="small" label="Move users to" value={moveTo} onChange={(e) => setMoveTo(Number(e.target.value))}>
                            <MenuItem value={0}>No set (keep their current permissions)</MenuItem>
                            {targets.map((s) => (
                                <MenuItem key={s.id} value={s.id}>
                                    {s.name}
                                </MenuItem>
                            ))}
                        </TextField>
                    </Stack>
                ) : (
                    <Typography variant="body2">No users are on this set.</Typography>
                )}
            </DialogContent>
            <DialogActions sx={{px: 3, pb: 2}}>
                <Button color="inherit" onClick={onClose}>
                    Cancel
                </Button>
                <Button color="error" variant="contained" onClick={remove} disabled={saving}>
                    Delete set
                </Button>
            </DialogActions>
        </Dialog>
    );
};

const SetsList = ({sets, loading, onOpen, onChanged}: {sets: SetSummary[]; loading: boolean; onOpen: (id: number) => void; onChanged: () => void}) => {
    const [copyOpen, setCopyOpen] = useState(false);
    const [copySource, setCopySource] = useState<SetSummary | null>(null);
    const [deleting, setDeleting] = useState<SetSummary | null>(null);

    const openCopy = (source: SetSummary | null) => {
        setCopySource(source);
        setCopyOpen(true);
    };

    return (
        <Box>
            <Stack direction={{xs: 'column', sm: 'row'}} justifyContent="space-between" alignItems={{xs: 'flex-start', sm: 'center'}} gap={2} mb={2.5}>
                <Box>
                    <Typography variant="h5">Permission Sets</Typography>
                    <Typography variant="body2" color="text.secondary" mt={0.5}>
                        Each user has one set. Edit a set to change Web and App access for everyone in it.
                    </Typography>
                </Box>
                <Button variant="contained" startIcon={<IconPlus size={18} />} onClick={() => openCopy(null)}>
                    New set
                </Button>
            </Stack>

            {loading && !sets.length ? (
                <LinearProgress />
            ) : (
                <Box sx={{display: 'grid', gap: 2, gridTemplateColumns: {xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(3, 1fr)', xl: 'repeat(4, 1fr)'}}}>
                    {sets.map((s) => (
                        <Box
                            key={s.id}
                            sx={{p: 2, border: 1, borderColor: 'divider', borderRadius: 2, bgcolor: 'background.paper', display: 'flex', flexDirection: 'column', gap: 1.25}}
                        >
                            <Stack direction="row" justifyContent="space-between" alignItems="flex-start" gap={1}>
                                <Typography variant="h6" sx={{wordBreak: 'break-word'}}>
                                    {s.name}
                                </Typography>
                                <Stack direction="row" gap={0.5} flexWrap="wrap" justifyContent="flex-end">
                                    {s.is_locked && <Chip size="small" color="error" variant="outlined" label="Admins" />}
                                    {s.is_default && <Chip size="small" color="success" label="Default" />}
                                </Stack>
                            </Stack>
                            <Typography variant="body2" color="text.secondary" sx={{minHeight: 40}}>
                                {s.description || '—'}
                                {s.copied_from && (
                                    <>
                                        <br />
                                        <i>Copied from {s.copied_from.name}</i>
                                    </>
                                )}
                            </Typography>
                            <Typography variant="body2">
                                <b>{s.user_count}</b> user{s.user_count === 1 ? '' : 's'}
                            </Typography>
                            <Meter label="Web" count={s.web_count} total={s.web_total} color="primary" />
                            <Meter label="App" count={s.app_count} total={s.app_total} color="secondary" />
                            <Stack direction="row" gap={1} mt={0.5}>
                                <Button size="small" variant="outlined" startIcon={<IconEdit size={16} />} onClick={() => onOpen(s.id)}>
                                    Edit
                                </Button>
                                <Button size="small" variant="outlined" startIcon={<IconCopy size={16} />} onClick={() => openCopy(s)}>
                                    Copy
                                </Button>
                                {/* The default set stays: another set has to be made the default before it can go. */}
                                <Tooltip title={!s.is_locked && s.is_default ? 'This set is the default for new users. Make another set the default first.' : ''}>
                                    <span>
                                        <Button
                                            size="small"
                                            variant="outlined"
                                            color="error"
                                            startIcon={<IconTrash size={16} />}
                                            disabled={s.is_locked || s.is_default}
                                            onClick={() => setDeleting(s)}
                                        >
                                            Delete
                                        </Button>
                                    </span>
                                </Tooltip>
                            </Stack>
                        </Box>
                    ))}
                </Box>
            )}

            <CopySetDialog
                open={copyOpen}
                source={copySource}
                onClose={() => setCopyOpen(false)}
                onCreated={(id) => {
                    setCopyOpen(false);
                    onChanged();
                    onOpen(id);
                }}
            />
            <DeleteSetDialog
                set={deleting}
                sets={sets}
                onClose={() => setDeleting(null)}
                onDeleted={() => {
                    setDeleting(null);
                    onChanged();
                }}
            />
        </Box>
    );
};

export default SetsList;
