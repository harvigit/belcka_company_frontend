// Permission Access (permission sets) shared types and helpers.
// Every user has one set; a set has a Web part (department → sub-department → permission) and an App part
// (section → permission). The API syncs user_permissions from the set, so the rest of the web is unchanged.

export type LayoutItem = {permission_id: number; slug: string; name: string; description: string};

export type WebDepartment = {
    id: number;
    slug: string;
    name: string;
    has_switch: boolean;
    items: LayoutItem[]; // only for groups without a switch (Top Bar, Other)
    subs: {id: number; slug: string; name: string; items: LayoutItem[]}[];
};

export type AppSection = {id: number; slug: string; name: string; items: LayoutItem[]};

export type Layout = {web: WebDepartment[]; app: AppSection[]};

export type SetSummary = {
    id: number;
    name: string;
    description: string | null;
    type: 'admin' | 'manager' | 'driver' | 'user' | 'custom';
    is_locked: boolean;
    is_default: boolean;
    copied_from: {id: number; name: string} | null;
    user_count: number;
    web_count: number;
    web_total: number;
    app_count: number;
    app_total: number;
};

export type SetDetail = SetSummary & {
    items: {permission_id: number; web: boolean; app: boolean}[];
    groups: {group_id: number; enabled: boolean}[];
};

export type AccessUser = {
    id: number;
    name: string;
    image: string | null;
    trade_name: string | null;
    is_admin: boolean;
    permission_set_id: number | null;
    // What the user really has today (user_permissions). A user with no set keeps the permissions given before sets.
    web_count: number;
    app_count: number;
    web_permission_ids: number[];
    app_permission_ids: number[];
};

// Editable copy of a set: Web / App switch per permission, department / sub-department switches.
export type Draft = {
    name: string;
    description: string;
    is_default: boolean;
    web: Record<number, boolean>;
    app: Record<number, boolean>;
    groups: Record<number, boolean>;
};

export const toDraft = (set: SetDetail): Draft => ({
    name: set.name,
    description: set.description ?? '',
    is_default: set.is_default,
    web: Object.fromEntries(set.items.map((i) => [i.permission_id, i.web])),
    app: Object.fromEntries(set.items.map((i) => [i.permission_id, i.app])),
    groups: Object.fromEntries(set.groups.map((g) => [g.group_id, g.enabled])),
});

const groupOn = (draft: Draft, id: number) => draft.groups[id] !== false;

/** Web access of a permission: its own switch and its department and sub-department switches. */
export const webOn = (layout: Layout, draft: Draft, permissionId: number) => {
    for (const dep of layout.web) {
        if (dep.items.some((i) => i.permission_id === permissionId)) return !!draft.web[permissionId];
        for (const sub of dep.subs) {
            if (sub.items.some((i) => i.permission_id === permissionId)) {
                return groupOn(draft, dep.id) && groupOn(draft, sub.id) && !!draft.web[permissionId];
            }
        }
    }
    return false;
};

export const webPermissionIds = (layout: Layout) =>
    layout.web.flatMap((d) => [...d.items, ...d.subs.flatMap((s) => s.items)]).map((i) => i.permission_id);

export const appPermissionIds = (layout: Layout) => layout.app.flatMap((s) => s.items).map((i) => i.permission_id);

export const webCount = (layout: Layout, draft: Draft) => webPermissionIds(layout).filter((id) => webOn(layout, draft, id)).length;

export const appCount = (layout: Layout, draft: Draft) => appPermissionIds(layout).filter((id) => !!draft.app[id]).length;

export const apiMessage = (error: any, fallback: string) => error?.response?.data?.message || fallback;
