// Vehicle details: /apps/vehicles/list/3, like the project and case details; it reads GET vehicles/get?id=3.
export const vehicleDetailUrl = (vehicleId: number, tab?: string | null) =>
    `/apps/vehicles/list/${vehicleId}${tab && tab !== 'overview' ? `?tab=${tab}` : ''}`;
