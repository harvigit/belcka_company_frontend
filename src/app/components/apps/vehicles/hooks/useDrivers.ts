'use client';
import {useCallback, useMemo, useRef, useState} from 'react';
import api from '@/utils/axios';
import {DriverOption} from '../lib/types';

// Company members for the driver pickers, read the first time a picker opens (load).
// load(true) reads them again after a driver change, so the busy list stays right.
export function useDrivers() {
    const [drivers, setDrivers] = useState<DriverOption[]>([]);
    const requested = useRef(false);

    const load = useCallback((again = false) => {
        if (requested.current && !again) return;
        requested.current = true;
        api.get('vehicles/get-drivers')
            .then((res) => setDrivers(res.data?.info ?? []))
            .catch(() => {
                requested.current = false; // the API's message is already shown; try again next time
            });
    }, []);

    // A driver drives one vehicle at a time: driver id -> registration of the vehicle they drive.
    const busyDriverIds = useMemo(
        () => new Map(drivers.filter((d) => d.drives).map((d) => [d.id, d.drives as string])),
        [drivers],
    );

    return {drivers, busyDriverIds, load};
}
