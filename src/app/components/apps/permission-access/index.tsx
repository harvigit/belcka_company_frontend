'use client';
import React, {useCallback, useEffect, useState} from 'react';
import {Box, Tab, Tabs} from '@mui/material';
import {IconShieldLock, IconUsers} from '@tabler/icons-react';
import toast from 'react-hot-toast';
import api from '@/utils/axios';
import {notifyUserPermissionsChanged} from '@/lib/userPermissionsCache';
import SetsList from './sets-list';
import SetEditor from './set-editor';
import UsersTab from './users-tab';
import {apiMessage, SetSummary} from './lib';

// Permission Access: the company's permission sets (list and editor with Web / App tabs) and which set each user has.
const PermissionAccess = () => {
    const [tab, setTab] = useState<'sets' | 'users'>('sets');
    const [editId, setEditId] = useState<number | null>(null);
    const [sets, setSets] = useState<SetSummary[]>([]);
    const [loading, setLoading] = useState(true);

    const loadSets = useCallback(() => {
        setLoading(true);
        api.get('permission-sets/get')
            .then((res) => setSets(res.data.info || []))
            .catch((error) => toast.error(apiMessage(error, 'Could not load permission sets')))
            .finally(() => setLoading(false));
    }, []);

    useEffect(loadSets, [loadSets]);

    // A set or an assignment changed: load the menu permissions again (the sidebar follows at once).
    const changed = () => {
        notifyUserPermissionsChanged();
        loadSets();
    };

    const openSet = (id: number) => {
        setTab('sets');
        setEditId(id);
    };

    return (
        // Fixed to the screen like the Users list: tabs stay, the content scrolls inside.
        <Box sx={{height: 'calc(100vh - 100px)', display: 'flex', flexDirection: 'column'}}>
            <Tabs
                value={tab}
                onChange={(_, v) => {
                    setTab(v);
                    setEditId(null);
                }}
                sx={{
                    flexShrink: 0,
                    px: 2,
                    borderBottom: 1,
                    borderColor: 'divider',
                    '& .MuiTab-root': {textTransform: 'none', fontWeight: 500, minHeight: 64},
                    '& .Mui-selected': {fontWeight: 700},
                }}
            >
                <Tab value="sets" icon={<IconShieldLock size={20} />} iconPosition="top" label="Permission Sets" disableRipple />
                <Tab value="users" icon={<IconUsers size={20} />} iconPosition="top" label="Users" disableRipple />
            </Tabs>
            <Box sx={{p: {xs: 2, md: 3}, flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', overflowY: tab === 'users' || editId ? 'hidden' : 'auto'}}>
                {tab === 'users' ? (
                    <UsersTab sets={sets} onChanged={changed} onEditSet={openSet} />
                ) : editId ? (
                    <SetEditor
                        key={editId}
                        setId={editId}
                        sets={sets}
                        onBack={() => setEditId(null)}
                        onSaved={() => {
                            setEditId(null);
                            changed();
                        }}
                        onOpen={openSet}
                    />
                ) : (
                    <SetsList sets={sets} loading={loading} onOpen={openSet} onChanged={changed} />
                )}
            </Box>
        </Box>
    );
};

export default PermissionAccess;
