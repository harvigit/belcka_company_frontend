import api from '@/utils/axios';
import {
    DriverOption,
    ImportBatch,
    ImportConflict,
    ParkingPermit,
    Vehicle,
    VehicleDocument,
    VehicleEvent,
    VehicleForm,
} from './types';

// Saves used by more than one screen. They throw on failure (the API's message is already shown),
// so callers keep their form open.

export interface EventUploads {
    file?: File | null;
    photo_files?: {file: File; label?: string}[];
}

export type NewEvent = Omit<VehicleEvent, 'id' | 'created_by' | 'created_at'> & EventUploads;
export type NewDocument = Omit<VehicleDocument, 'id' | 'uploaded_by' | 'uploaded_at'>;
export type NewPermit = Pick<ParkingPermit, 'vehicle_id' | 'zone' | 'issuer' | 'reference' | 'valid_from' | 'valid_until'>;

const VEHICLE_API_FIELDS = [
    'registration',
    'make_model',
    'type',
    'fuel_type',
    'mileage',
    'status',
    'driver_id',
    'mot_due',
    'insurance_due',
    'tax_due',
    'gps_tracker',
    'notes',
    'vin',
    'first_registered',
    'v5c_reference',
    'registered_keeper',
    'engine',
    'parking',
    'next_photo_check',
    'weekly_fuel_limit',
    'fuel_use_min',
    'fuel_use_max',
] as const;

const EVENT_API_FIELDS = [
    'date',
    'mileage',
    'litres',
    'cost',
    'supplier',
    'invoice_no',
    'note',
    'station',
    'card',
    'passed',
    'tread',
    'wheels',
    'lowest_tread',
    'claim_miles',
    'claim_rate',
] as const;

export const saveVehicle = async (form: VehicleForm, driver: DriverOption | null): Promise<Vehicle> => {
    const body = {
        registration: form.registration.trim(),
        make_model: form.make_model.trim(),
        // the company's type (Settings); empty for none
        type_id: form.type_id ?? null,
        fuel_type: form.fuel_type,
        mileage: Number(form.mileage || 0),
        status: form.status,
        driver_id: driver?.id ?? null,
        mot_due: form.mot_due,
        insurance_due: form.type === 'private' ? '' : form.insurance_due,
        tax_due: form.type === 'private' ? '' : form.tax_due,
        gps_tracker: form.gps_tracker.trim(),
        notes: form.notes.trim(),
    };
    const res = form.id
        ? await api.post('vehicles/update', {id: form.id, ...body})
        : await api.post('vehicles/create', body);
    return res.data.info;
};

export const updateVehicle = async (id: number, patch: Partial<Vehicle>): Promise<Vehicle | null> => {
    const body = Object.fromEntries(
        Object.entries(patch).filter(([k]) => (VEHICLE_API_FIELDS as readonly string[]).includes(k)),
    );
    if (!Object.keys(body).length) return null;
    const res = await api.post('vehicles/update', {id, ...body});
    return res.data.info;
};

// Files go up after the record is saved; the record stays saved when a file fails.
export const addEvent = async (event: NewEvent) => {
    const body: Record<string, unknown> = Object.fromEntries(
        EVENT_API_FIELDS.filter((k) => event[k] !== undefined).map((k) => [k, event[k]]),
    );
    // photos upload after save; only their state goes with the record
    if (body.wheels) {
        body.wheels = Object.fromEntries(Object.entries(event.wheels ?? {}).map(([w, v]) => [w, {state: v?.state}]));
    }
    const res = await api.post('vehicles/events/create', {...body, vehicle_id: event.vehicle_id, kind: event.kind});
    const saved: VehicleEvent = res.data.info;
    if (event.file) await attachFile(saved.id, event.file);
    if (event.photo_files?.length) {
        const form = new FormData();
        event.photo_files.forEach((p) => form.append('photos', p.file));
        form.append('target', 'event');
        form.append('target_id', String(saved.id));
        form.append('labels', event.photo_files.map((p) => p.label ?? '').join(','));
        await api.post('vehicles/photos/upload', form, {headers: {'Content-Type': 'multipart/form-data'}});
    }
};

export const attachFile = async (eventId: number, file: File) => {
    const form = new FormData();
    form.append('file', file);
    form.append('event_id', String(eventId));
    await api.post('vehicles/events/attach-file', form, {headers: {'Content-Type': 'multipart/form-data'}});
};

// Unplaced rows become conflicts; fuel rows are checked against weekly limits. Returns the API's message.
export const importRows = async (
    batch: Pick<ImportBatch, 'source' | 'file_name'>,
    rows: Omit<NewEvent, 'import_id'>[],
    skipped: Pick<ImportConflict, 'type' | 'detail' | 'vehicle_id' | 'date' | 'amount'>[],
    prefix: 'fuel' | 'charge',
): Promise<string | undefined> => {
    const skippedRows = skipped.map((c) => ({
        type: c.type,
        detail: c.detail,
        vehicle_id: c.vehicle_id,
        date: c.date,
        amount: c.amount,
    }));
    const res =
        prefix === 'fuel'
            ? await api.post('vehicles/imports/fuel', {
                  source: batch.source,
                  file_name: batch.file_name,
                  rows: rows.map((r) => ({
                      vehicle_id: r.vehicle_id,
                      date: r.date,
                      mileage: r.mileage,
                      litres: r.litres,
                      cost: r.cost,
                      supplier: r.supplier,
                      card: r.card,
                  })),
                  skipped: skippedRows,
              })
            : await api.post('vehicles/imports/charges', {
                  source: batch.source,
                  file_name: batch.file_name,
                  // every row of a file is the same kind (the service's charge kind)
                  kind: rows[0]?.kind ?? 'road_charge',
                  rows: rows.map((r) => ({
                      vehicle_id: r.vehicle_id,
                      date: r.date,
                      cost: r.cost,
                      reference: r.invoice_no,
                      place: r.note,
                  })),
                  skipped: skippedRows,
              });
    return res.data.message;
};
