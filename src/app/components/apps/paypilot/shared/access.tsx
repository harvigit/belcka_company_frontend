'use client';
import React, {createContext, useCallback, useContext, useEffect, useState} from 'react';
import {Box, CircularProgress} from '@mui/material';
import api from '@/utils/axios';
import {Access} from './lib';

type Ctx = {access: Access | null; reload: () => void};
const AccessContext = createContext<Ctx>({access: null, reload: () => undefined});

// What the signed-in user may do in PayPilot (the API checks every action too).
export const PaypilotAccessProvider = ({children}: {children: React.ReactNode}) => {
    const [access, setAccess] = useState<Access | null>(null);
    const [failed, setFailed] = useState(false);

    const reload = useCallback(() => {
        api.get('paypilot/access/get')
            .then((res) => setAccess(res.data.info))
            .catch(() => setFailed(true));
    }, []);

    useEffect(reload, [reload]);

    if (!access && !failed) {
        return (
            <Box sx={{display: 'flex', justifyContent: 'center', py: 10}}>
                <CircularProgress />
            </Box>
        );
    }
    return <AccessContext.Provider value={{access, reload}}>{children}</AccessContext.Provider>;
};

export const usePaypilotAccess = () => useContext(AccessContext);

export const useCan = () => {
    const {access} = usePaypilotAccess();
    const p = access?.permissions;
    return {
        access,
        view: !!p?.view,
        customers: !!p?.customers,
        create: !!p?.create,
        send: !!p?.send,
        recordPayment: !!p?.record_payment,
        answerQueries: !!p?.answer_queries,
        settings: !!p?.settings,
        approve: !!p?.approve,
        approvalOn: access?.approval_route === 'single',
    };
};
