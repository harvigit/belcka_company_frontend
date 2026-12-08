'use client';
import React, {useMemo, useRef, useState} from 'react';
import toast from 'react-hot-toast';
import api from '@/utils/axios';
import VehicleDrawer from '../shared/vehicle-form';
import {
    emptyVehicle,
    FLEET_TYPES,
    FUEL_TYPES,
    Vehicle,
    VEHICLE_STATUSES,
    VehicleForm,
    VehicleFormErrors,
    VehicleFormOptions,
} from '../lib/types';
import {saveVehicle} from '../lib/requests';

interface Options {
    // vehicles on the screen, to warn about a registration already there (the API checks every vehicle)
    vehicles: Pick<Vehicle, 'id' | 'registration' | 'status'>[];
    onSaved: (saved: Vehicle) => void;
}

export const toForm = (v: Vehicle): VehicleForm => ({
    id: v.id,
    registration: v.registration,
    make_model: v.make_model,
    type: v.type,
    type_id: v.type_id ?? null,
    fuel_type: v.fuel_type,
    mileage: String(v.mileage ?? ''),
    status: v.status === 'archived' ? 'inactive' : v.status,
    driver_id: v.driver_id,
    mot_due: v.mot_due,
    insurance_due: v.insurance_due,
    tax_due: v.tax_due,
    service_due: v.service_due,
    gps_tracker: v.gps_tracker,
    notes: v.notes,
});

// The busy list without the vehicle being edited, so its own driver stays selectable.
export const busyExcept = (busy: Map<number, string>, registration?: string) =>
    registration ? new Map([...busy].filter(([, reg]) => reg !== registration)) : busy;

const sameRegistration = (a: string, b: string) => a.replace(/\s/g, '') === b.replace(/\s/g, '');

// Shown until vehicles/form-options/get answers: the types already read and the usual values.
const fallbackOptions = (): VehicleFormOptions => ({
    types: [...FLEET_TYPES],
    fuel_types: FUEL_TYPES,
    statuses: VEHICLE_STATUSES.filter((s) => s.value !== 'archived'),
    drivers: [],
});

export function useVehicleEditor({vehicles, onSaved}: Options) {
    const [open, setOpen] = useState(false);
    const [formData, setFormData] = useState<VehicleForm>(emptyVehicle);
    const [showErrors, setShowErrors] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    // the edited vehicle's registration before changes, so its own driver stays selectable
    const [editing, setEditing] = useState<string | undefined>();
    // the dropdowns: types, fuel types, statuses and drivers, read each time the drawer opens
    const [options, setOptions] = useState<VehicleFormOptions>(fallbackOptions);
    const optionsLoaded = useRef(false);
    const busyDriverIds = useMemo(
        () => new Map(options.drivers.filter((d) => d.drives).map((d) => [d.id, d.drives as string])),
        [options.drivers],
    );

    // Wrong values show while typing; missing required ones after first save
    const validate = (f: VehicleForm, showMissing: boolean): VehicleFormErrors => {
        const e: VehicleFormErrors = {};
        const isPrivate = f.type === 'private';
        const registration = f.registration.trim();
        const other = registration
            ? vehicles.find((v) => v.id !== f.id && sameRegistration(v.registration, registration))
            : undefined;
        if (other) {
            e.registration =
                other.status === 'archived'
                    ? `${other.registration} is in the archive. Restore it instead of adding it again.`
                    : `${other.registration} is already in the list.`;
        } else if (registration && registration.replace(/\s/g, '').length < 2) {
            e.registration = 'A registration has at least 2 characters.';
        } else if (showMissing && !registration) {
            e.registration = 'Enter the registration number.';
        }

        const model = f.make_model.trim();
        if (model && model.length < 2) e.make_model = 'Enter the full make and model.';
        else if (showMissing && !model) e.make_model = 'Enter the make and model.';

        if (f.mileage !== '' && Number(f.mileage) < 0) {
            e.mileage = 'Mileage cannot be negative.';
        } else if (showMissing && f.mileage === '') {
            e.mileage = f.id ? 'Enter the mileage.' : 'Enter the odometer reading today.';
        }

        if (showMissing && isPrivate && !f.driver_id) e.driver_id = 'Choose the employee who owns this car.';

        // if (showMissing && !f.mot_due) e.mot_due = 'Enter the MOT date.';
        // if (showMissing && !f.insurance_due) e.insurance_due = 'Enter the insurance date.';
        // if (showMissing && !isPrivate && !f.tax_due) e.tax_due = 'Enter the road tax date.';
        return e;
    };

    const errors = validate(formData, showErrors);

    const loadOptions = () => {
        api.get('vehicles/form-options/get')
            .then((res) => {
                const info = res.data?.info;
                if (!info) return;
                optionsLoaded.current = true;
                setOptions(info);
            })
            .catch(() => {
                // the API's message is already shown; the drawer keeps the last options
            });
    };

    const openWith = (data: VehicleForm) => {
        if (!optionsLoaded.current) setOptions(fallbackOptions());
        loadOptions();
        setEditing(data.id ? data.registration : undefined);
        setFormData(data);
        setShowErrors(false);
        setOpen(true);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setShowErrors(true);
        const registration = formData.registration.trim();
        const problems = Object.keys(validate(formData, true)).length;
        if (problems > 0) {
            toast.error(
                problems === 1 ? 'Please fix the highlighted field.' : `Please fix the ${problems} highlighted fields.`,
            );
            return;
        }
        setIsSaving(true);
        try {
            const driver = options.drivers.find((d) => d.id === formData.driver_id) ?? null;
            onSaved(await saveVehicle({...formData, registration}, driver));
            toast.success(formData.id ? `${registration} updated.` : `${registration} added.`);
            setOpen(false);
        } catch {
            // the API's message is already shown
        } finally {
            setIsSaving(false);
        }
    };

    const drawer = (
        <VehicleDrawer
            open={open}
            onClose={() => setOpen(false)}
            formData={formData}
            setFormData={setFormData}
            onSubmit={handleSubmit}
            isSaving={isSaving}
            options={options}
            busyDriverIds={busyExcept(busyDriverIds, editing)}
            errors={errors}
        />
    );

    return {
        drawer,
        openCreate: () => openWith(emptyVehicle),
        openEdit: (v: Vehicle) => openWith(toForm(v)),
    };
}
