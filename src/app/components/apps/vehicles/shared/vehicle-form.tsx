'use client';
import React from 'react';
import dayjs from 'dayjs';
import {Alert, Box, MenuItem, Stack, ToggleButton, ToggleButtonGroup, Typography} from '@mui/material';
import CustomTextField from '@/app/components/forms/theme-elements/CustomTextField';
import FormDrawer from '../../inventory-new/shared/FormDrawer';
import FormField from '../../inventory-new/shared/FormField';
import {
    DriverOption,
    FLEET_TYPES,
    FUEL_TYPES,
    normaliseRegistration,
    VEHICLE_STATUSES,
    VehicleForm,
    VehicleFormErrors,
} from '../lib/types';
import {DriverPicker, SELECT_MENU_PROPS, SelectPlaceholder} from '.';
import DateInput from './date-input';

interface VehicleDrawerProps {
    open: boolean;
    onClose: () => void;
    formData: VehicleForm;
    setFormData: React.Dispatch<React.SetStateAction<VehicleForm>>;
    onSubmit: (e: React.FormEvent) => void;
    isSaving: boolean;
    drivers: DriverOption[];
    busyDriverIds: Map<number, string>;
    errors: VehicleFormErrors;
}

const SectionTitle: React.FC<{children: React.ReactNode}> = ({children}) => (
    <Typography variant="subtitle1" fontWeight={700} sx={{mt: 1}}>
        {children}
    </Typography>
);

const VehicleDrawer: React.FC<VehicleDrawerProps> = ({
    open,
    onClose,
    formData,
    setFormData,
    onSubmit,
    isSaving,
    drivers,
    busyDriverIds,
    errors,
}) => {
    const set = <K extends keyof VehicleForm>(name: K, value: VehicleForm[K]) =>
        setFormData((prev) => ({...prev, [name]: value}));
    const isEdit = !!formData.id;
    const isPrivate = formData.type === 'private';
    // the company's types (Settings)
    const typeHint =
        FLEET_TYPES.find((t) => t.id === formData.type_id)?.hint ||
        (FLEET_TYPES.length ? undefined : 'Add vehicle types in Settings.');
    const statusHint = VEHICLE_STATUSES.find((s) => s.value === formData.status)?.hint;
    const inService = formData.status === 'in_service' && !isPrivate;

    // Optional dates. Past dates are allowed (shown overdue) but flagged in case of a typo.
    const dateField = (name: 'mot_due' | 'insurance_due' | 'tax_due', label: string, hint: string) => {
        const expired = !!formData[name] && formData[name] < dayjs().format('YYYY-MM-DD');
        return (
            <Box flex={1}>
                <FormField label={label}>
                    <DateInput
                        value={formData[name]}
                        onChange={(v) => set(name, v)}
                        fullWidth
                        error={!!errors[name]}
                        helperText={errors[name] ?? (expired ? 'This date has passed: it will show as overdue.' : hint)}
                        sx={
                            expired && !errors[name]
                                ? {'& .MuiFormHelperText-root': {color: 'warning.dark'}}
                                : undefined
                        }
                    />
                </FormField>
            </Box>
        );
    };

    return (
        <FormDrawer
            open={open}
            title={isEdit ? 'Edit Vehicle' : 'Add Vehicle'}
            onClose={onClose}
            onSubmit={onSubmit}
            isSaving={isSaving}
            submitLabel={isEdit ? 'Save changes' : 'Add vehicle'}
            width={560}
        >
            <SectionTitle>Vehicle</SectionTitle>

            <Stack direction="row" spacing={2}>
                <Box flex={1}>
                    <FormField label="Registration *">
                        <CustomTextField
                            autoFocus={!isEdit}
                            value={formData.registration}
                            onChange={(e: any) =>
                                set('registration', normaliseRegistration(e.target.value).slice(0, 10))
                            }
                            placeholder="AB12 CDE"
                            fullWidth
                            error={!!errors.registration}
                            helperText={errors.registration ?? 'As on the number plate'}
                            slotProps={{htmlInput: {style: {textTransform: 'uppercase', fontWeight: 600}}}}
                        />
                    </FormField>
                </Box>
                <Box flex={1}>
                    <FormField label="Make and model *">
                        <CustomTextField
                            value={formData.make_model}
                            onChange={(e: any) => set('make_model', e.target.value.slice(0, 80))}
                            placeholder="Ford Transit Custom"
                            fullWidth
                            error={!!errors.make_model}
                            helperText={errors.make_model}
                        />
                    </FormField>
                </Box>
            </Stack>

            <FormField label="Type" hint={typeHint}>
                <CustomTextField
                    select
                    fullWidth
                    size="small"
                    value={formData.type_id ?? ''}
                    onChange={(e: any) => {
                        const t = FLEET_TYPES.find((x) => x.id === Number(e.target.value));
                        // the type says if it is a private car (only the MOT, the owner drives it)
                        setFormData((prev) => ({
                            ...prev,
                            type_id: t?.id ?? null,
                            type: t?.is_private ? 'private' : 'company',
                        }));
                    }}
                    slotProps={{
                        select: {
                            displayEmpty: true,
                            MenuProps: SELECT_MENU_PROPS,
                            // empty shows the placeholder; "No type" stays in the list to clear it
                            renderValue: (v: any) =>
                                v === '' ? (
                                    <SelectPlaceholder text="Select type" />
                                ) : (
                                    FLEET_TYPES.find((t) => t.id === Number(v))?.name
                                ),
                        },
                    }}
                >
                    <MenuItem value="">
                        <Typography color="textSecondary">No type</Typography>
                    </MenuItem>
                    {FLEET_TYPES.map((t) => (
                        <MenuItem key={t.id} value={t.id}>
                            {t.name}
                        </MenuItem>
                    ))}
                </CustomTextField>
            </FormField>

            <Stack direction="row" spacing={2}>
                <Box flex={1}>
                    <FormField label="Fuel">
                        <CustomTextField
                            select
                            slotProps={{select: {MenuProps: SELECT_MENU_PROPS}}}
                            value={formData.fuel_type}
                            onChange={(e: any) => set('fuel_type', e.target.value)}
                            fullWidth
                            size="small"
                        >
                            {FUEL_TYPES.map((f) => (
                                <MenuItem key={f.value} value={f.value}>
                                    {f.label}
                                </MenuItem>
                            ))}
                        </CustomTextField>
                    </FormField>
                </Box>
                <Box flex={1}>
                    <FormField label="Mileage (miles) *">
                        <CustomTextField
                            value={formData.mileage}
                            onChange={(e: any) => {
                                const value = e.target.value.replace(/,/g, '');
                                if (!/^\d{0,7}$/.test(value)) return;
                                set('mileage', value);
                            }}
                            placeholder="e.g. 48210"
                            fullWidth
                            error={!!errors.mileage}
                            helperText={errors.mileage ?? (isEdit ? undefined : 'Odometer today')}
                            slotProps={{htmlInput: {inputMode: 'numeric'}}}
                        />
                    </FormField>
                </Box>
                <Box flex={1}>
                    <FormField label="Status" hint={statusHint}>
                        <CustomTextField
                            select
                            slotProps={{select: {MenuProps: SELECT_MENU_PROPS}}}
                            value={formData.status}
                            onChange={(e: any) => {
                                set('status', e.target.value);
                                // a company vehicle in service has no driver
                                if (e.target.value === 'in_service' && !isPrivate) set('driver_id', null);
                            }}
                            fullWidth
                            size="small"
                        >
                            {VEHICLE_STATUSES.filter((s) => s.value !== 'archived').map((s) => (
                                <MenuItem key={s.value} value={s.value}>
                                    {s.label}
                                </MenuItem>
                            ))}
                        </CustomTextField>
                    </FormField>
                </Box>
            </Stack>

            <SectionTitle>{isPrivate ? 'Owner' : 'Driver'}</SectionTitle>
            <FormField
                label={isPrivate ? 'Employee who owns the car *' : 'Assigned to'}
                hint={
                    errors.driver_id
                        ? undefined
                        : inService
                          ? 'A vehicle in service has no driver. Set it to Active to assign one.'
                          : isPrivate
                            ? 'They claim business mileage for this car in their Belcka app.'
                            : 'The employee sees this vehicle in their Belcka app. Leave empty if nobody drives it yet.'
                }
            >
                <DriverPicker
                    drivers={drivers}
                    value={formData.driver_id}
                    onChange={(driver) => {
                        set('driver_id', driver?.id ?? null);
                        // an inactive vehicle given a driver is back in use; an active one left without a driver is not
                        if (driver && formData.status === 'inactive') set('status', 'active');
                        if (!driver && formData.driver_id && formData.status === 'active') set('status', 'inactive');
                    }}
                    busyDriverIds={busyDriverIds}
                    error={errors.driver_id}
                    disabled={inService}
                />
            </FormField>

            <SectionTitle>Due dates</SectionTitle>
            {isPrivate && (
                <Alert severity="info">
                    Private cars only need a valid MOT. Insurance, road tax and service are not tracked.
                </Alert>
            )}
            <Stack direction="row" spacing={2}>
                {dateField('mot_due', 'MOT until', 'New car: when its first MOT is due')}
                {isPrivate ? <Box flex={1} /> : dateField('insurance_due', 'Insurance until', 'End date on the certificate')}
            </Stack>
            {!isPrivate && (
                <Stack direction="row" spacing={2}>
                    {dateField('tax_due', 'Road tax until', 'From the DVLA tax reminder')}
                    <Box flex={1} />
                </Stack>
            )}
            {!isPrivate && (
                <Typography variant="caption" color="textSecondary">
                    The next service is worked out from the last service and the fleet service rule.
                </Typography>
            )}

            <SectionTitle>Other</SectionTitle>
            <FormField label="GPS tracker number" hint="Optional">
                <CustomTextField
                    value={formData.gps_tracker}
                    onChange={(e: any) => set('gps_tracker', e.target.value.slice(0, 40))}
                    fullWidth
                />
            </FormField>
            <FormField label="Notes" hint="Optional">
                <CustomTextField
                    value={formData.notes}
                    onChange={(e: any) => set('notes', e.target.value.slice(0, 300))}
                    multiline
                    minRows={2}
                    fullWidth
                />
            </FormField>
        </FormDrawer>
    );
};

export default VehicleDrawer;
