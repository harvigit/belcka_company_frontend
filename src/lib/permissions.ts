import api from "@/utils/axios";
import { setAccessToken } from "@/lib/authToken";
import MenuItems from "@/app/(DashboardLayout)/layout/vertical/sidebar/MenuItems";
import { NavGroup } from "@/app/(DashboardLayout)/types/layout/sidebar";
import {
    clearInflightUserPermissionsRequest,
    getInflightUserPermissionsRequest,
    getUserPermissionsCacheKey,
    readUserPermissionsCache,
    setInflightUserPermissionsRequest,
    writeUserPermissionsCache,
} from "@/lib/userPermissionsCache";

export { clearUserPermissionsCache } from "@/lib/userPermissionsCache";

export interface Permission {
    id: number;
    name: string;
    slug?: string;
    is_web: boolean | number;
    status: number;
    // A department / sub-department switch of the user's permission set (added by getUserPermissions).
    // Never a web permission itself, so it does not count as page access anywhere.
    web_group?: boolean;
    enabled?: boolean;
}

export interface UserPermissions {
    permissions: Permission[];
}

type MenuAccessItem = {
    subheader?: string;
    navlabel?: boolean;
    slug?: string;
    title?: string;
    href?: string;
    // Shown by this department / sub-department switch of the user's permission set.
    webGroup?: string;
    children?: MenuAccessItem[];
};

const WEB_GROUP_PREFIX = "web_group:";

// The API's web_groups (the user's set; null when not on a set) kept next to the permissions,
// so they share the cache and every screen that loads permissions.
export function webGroupEntries(webGroups: unknown): Permission[] {
    if (!Array.isArray(webGroups)) return [];
    return webGroups
        .filter((group) => typeof group?.slug === "string")
        .map((group) => ({
            id: 0,
            name: WEB_GROUP_PREFIX + group.slug,
            slug: WEB_GROUP_PREFIX + group.slug,
            is_web: false,
            status: 0,
            web_group: true,
            enabled: Boolean(group.enabled),
        }));
}

/** The user is on a permission set, so its department / sub-department switches apply. */
export function isOnPermissionSet(permissions: Permission[] | null | undefined): boolean {
    return Boolean(permissions?.some((perm) => perm.web_group));
}

/** A department / sub-department switch of the user's set is on (it and its department). */
export function isWebGroupOn(permissions: Permission[] | null | undefined, groupSlug: string): boolean {
    return Boolean(permissions?.some((perm) => perm.web_group && perm.slug === WEB_GROUP_PREFIX + groupSlug && perm.enabled));
}

export async function getUserPermissions(
    userId: number,
    companyId: number
): Promise<Permission[]> {
    const cached = readUserPermissionsCache(userId, companyId);
    if (cached) {
        return cached;
    }

    const cacheKey = getUserPermissionsCacheKey(userId, companyId);
    const inflight = getInflightUserPermissionsRequest(cacheKey);
    if (inflight) {
        return inflight;
    }

    const request = (async () => {
        try {
            const payload = {
                user_id: userId,
                company_id: companyId,
                // Also the department / sub-department switches of the user's permission set (web only).
                include_web_groups: true,
            };

            const response = await api.post("/dashboard/user-permissions", payload);
            const permissions = [...(response.data.permissions || []), ...webGroupEntries(response.data.web_groups)];
            writeUserPermissionsCache(userId, companyId, permissions);
            return permissions;
        } catch (error) {
            console.error("Error fetching permissions:", error);
            return [];
        } finally {
            clearInflightUserPermissionsRequest(cacheKey);
        }
    })();

    setInflightUserPermissionsRequest(cacheKey, request);
    return request;
}

// Permissions kept out of permission lists for now (the Survey module is not launched on live yet).
// Their saved values are untouched; remove a slug here to show it again.
const HIDDEN_PERMISSION_KEYS: string[] = []; // Survey is shown on the survey-module branch

export function isHiddenPermission(perm?: { slug?: string | null; name?: string | null } | null): boolean {
    if (!perm) return false;
    return [perm.slug, perm.name].some(
        (value) => typeof value === 'string' && HIDDEN_PERMISSION_KEYS.includes(value.trim().toLowerCase()),
    );
}

export function isWebPermissionGranted(perm?: Permission | null): boolean {
    if (!perm) return false;

    const isWeb = perm.is_web === true || perm.is_web === 1;
    const status = Number(perm.status);

    return Boolean(isWeb) && (status === 1 || status === 2);
}

function matchesPermission(perm: Permission, identifier: string): boolean {
    if (!identifier) return false;
    return perm.name === identifier || perm.slug === identifier;
}

export function hasPermission(
    permissions: Permission[] | null | undefined,
    permissionName: string
): boolean {
    if (!permissions?.length || !permissionName) return false;

    return permissions.some(
        (perm) => matchesPermission(perm, permissionName) && isWebPermissionGranted(perm)
    );
}

export function hasAnyPermission(
    permissions: Permission[] | null | undefined,
    permissionNames: string[]
): boolean {
    return permissionNames.some((name) => hasPermission(permissions, name));
}

// Menu slugs a company admin always sees, whatever their Admin set says (no lock-out).
// settings / admin_settings: System Administration sections, for admins who are not on a set
// (admins on a set follow its switches, see webGroup below). admin_settings is no permission's slug.
const ADMIN_ALWAYS_SLUGS = ["permission_access", "settings", "admin_settings"];

export function canAccessMenuItem(
    item: MenuAccessItem | null | undefined,
    permissions: Permission[],
    isAdmin: boolean
): boolean {
    if (!item || item.subheader || item.navlabel) return false;
    // Users on a permission set: a department / sub-department switched off on Permission Access hides
    // it, for admins too. Pages without a permission of their own (System Administration > Admin
    // General 1, ...) are shown by their switch alone. Users not on a set keep the rules below.
    if (item.webGroup && isOnPermissionSet(permissions)) {
        if (!isWebGroupOn(permissions, item.webGroup)) return false;
        // A page of its own; a sub-department still needs one of its pages (checked below).
        if (!item.children) return true;
    }
    // Admins follow their Admin set too; these pages stay theirs so they can always fix their access.
    if (isAdmin && ADMIN_ALWAYS_SLUGS.includes(item.slug || "")) return true;
    // Users on a set get Health & Safety when the set has it on; others keep the old rule (admins only).
    if (!isAdmin && item.slug === "health_safety" && !isOnPermissionSet(permissions)) return false;
    // Group Report opens on the Bookkeeper page, so it needs Bookkeeper access, then the page's own
    // rule: admins, or users with the Group Report permission.
    if (item.slug === "group-report") {
        return hasPermission(permissions, "bookkeeper")
            && (isAdmin || hasPermission(permissions, "group-report"));
    }

    if (item.children && item.children.length > 0) {
        return item.children.some((child) => canAccessMenuItem(child, permissions, isAdmin))
            || hasPermission(permissions, item.slug || "")
            || hasPermission(permissions, item.title || "");
    }

    return hasPermission(permissions, item.slug || "")
        || hasPermission(permissions, item.title || "");
}

export function filterSidebarMenuItems<T extends MenuAccessItem>(
    items: T[],
    permissions: Permission[],
    isAdmin: boolean
): T[] {
    const withVisibleChildren = items.map((item) => {
        if (item.children && item.children.length > 0) {
            return {
                ...item,
                children: item.children.filter((child) =>
                    canAccessMenuItem(child, permissions, isAdmin)
                ),
            };
        }
        return item;
    });

    const visibleItems = withVisibleChildren.filter((item) => {
        if (item.subheader || item.navlabel) return true;
        return canAccessMenuItem(item, permissions, isAdmin);
    });

    return visibleItems.filter((item, index, arr) => {
        if (!item.subheader && !item.navlabel) return true;

        for (let i = index + 1; i < arr.length; i++) {
            const next = arr[i];
            if (next.subheader || next.navlabel) return false;
            return true;
        }

        return false;
    });
}

// Where users land after login: the first of these pages they can open. This is the order the
// sidebar had before it was grouped by department, so regrouping the menu does not move anyone's
// landing page. Pages not listed here follow, in sidebar order.
const LANDING_PAGE_ORDER = [
    "/apps/users/list",
    "/apps/permission-access",
    "/apps/teams/list",
    "/apps/time-clock/list",
    "/apps/time-tracking/list",
    "/apps/project/list",
    "/apps/surveys/list",
    "/apps/map",
    "/apps/expenses/list",
    "/apps/priceworks/list",
    "/apps/health-safety/index",
    "/apps/certificates",
    "/apps/contracts",
    "/apps/contract-approvals",
    "/dashboard/buyer",
    "/apps/products/list",
    "/apps/stocks/list",
    "/apps/tools/list",
    "/apps/stores/list",
    "/apps/categories/list",
    "/apps/suppliers/list",
    "/apps/collect/list",
    "/apps/vehicles/list",
    "/apps/paypilot",
    "/admin-settings/admin-general",
];

export function getFirstAccessibleWebPath(
    permissions: Permission[],
    isAdmin: boolean
): string {
    // Sub-departments ("Commercial 1", ...) hold their pages as children.
    const pages = (MenuItems as NavGroup[])
        // A sub-department switched off on Permission Access takes its pages with it.
        .flatMap((item) => (item.subDepartment ? (canAccessMenuItem(item, permissions, isAdmin) ? item.children ?? [] : []) : [item]))
        // Panel links (href with "?") open inside another page; never land on them.
        .filter((item) => !item.subheader && !item.navlabel && item.href && !item.href.includes("?"));
    const rank = (href = "") => {
        const index = LANDING_PAGE_ORDER.indexOf(href);
        return index === -1 ? LANDING_PAGE_ORDER.length : index;
    };
    // Array.prototype.sort is stable, so unlisted pages keep their sidebar order.
    pages.sort((a, b) => rank(a.href) - rank(b.href));

    for (const item of pages) {
        if (canAccessMenuItem(item, permissions, isAdmin)) {
            return item.href as string;
        }
    }

    return isAdmin ? "/apps/permission-access" : "/dashboard";
}

export async function resolvePostLoginPath(user?: {
    id?: number | string;
    company_id?: number | string | null;
    user_role_id?: number | string | null;
    token?: string | null;
} | null, accessToken?: string | null): Promise<string> {
    if (!user) return "/dashboard";

    const token = accessToken || user.token || null;
    if (token) {
        setAccessToken(token);
    }

    const isAdmin = Number(user.user_role_id) === 1;

    if (!user.id || user.company_id === undefined || user.company_id === null) {
        return isAdmin ? "/apps/users/list" : "/dashboard";
    }

    try {
        const permissions = await getUserPermissions(
            Number(user.id),
            Number(user.company_id)
        );
        return getFirstAccessibleWebPath(permissions, isAdmin);
    } catch (error) {
        console.error("Error resolving post-login path:", error);
        return isAdmin ? "/apps/users/list" : "/dashboard";
    }
}
