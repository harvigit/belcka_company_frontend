// Action Centre rows come from vehicles/actions/get, worked out by the API.
import {Vehicle} from './types';

export type Priority = 'critical' | 'high' | 'normal';
export type ActionCategory =
    'defect' | 'accident' | 'due' | 'permit' | 'expense' | 'onboarding' | 'licence' | 'conflict' | 'fuel';

export const PRIORITY: Record<Priority, {label: string; color: 'error' | 'warning' | 'default'; order: number}> = {
    critical: {label: 'Critical', color: 'error', order: 0},
    high: {label: 'High', color: 'warning', order: 1},
    normal: {label: 'Normal', color: 'default', order: 2},
};

export const ACTION_CATEGORY: Record<ActionCategory, string> = {
    defect: 'Defects',
    accident: 'Accidents',
    due: 'Due dates',
    permit: 'Permits',
    expense: 'Approvals',
    onboarding: 'Start lists',
    licence: 'Driving licences',
    conflict: 'Import conflicts',
    fuel: 'Fuel use',
};

export interface ActionRow {
    id: string;
    priority: Priority;
    category: ActionCategory;
    title: string;
    detail: string;
    vehicle: Vehicle | null;
    date: string;
    status: string;
    // where "Open" goes
    target:
        | {kind: 'vehicle'; vehicleId: number; tab: string}
        | {kind: 'defect'; defectId: number}
        | {kind: 'expenses'}
        | {kind: 'drivers'}
        | {kind: 'conflicts'};
}
