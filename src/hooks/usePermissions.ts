import { useState, useEffect, useRef } from "react";
import { useSession } from "next-auth/react";
import { getUserPermissions, Permission } from "@/lib/permissions";
import { User } from "next-auth";
import { USER_PERMISSIONS_CHANGED_EVENT } from "@/lib/userPermissionsCache";

export function usePermissions() {
    const [permissions, setPermissions] = useState<Permission[]>([]);
    const [loading, setLoading] = useState(true);
    // Bumped when permissions change (Permission Access saved), so the menu follows without a reload.
    const [version, setVersion] = useState(0);
    // user:company whose permissions are loaded; a refresh for the same one keeps the page as it is.
    const loadedKey = useRef("");
    const { data: session, status } = useSession();

    const user = session?.user as User & {
        company_id?: string | null;
        id: number;
    };

    useEffect(() => {
        const fetchPermissions = async () => {
            if (status === "loading") {
                setLoading(true);
                return;
            }

            if (!user?.id || !user?.company_id) {
                setPermissions([]);
                setLoading(false);
                return;
            }

            const key = `${user.id}:${user.company_id}`;
            if (loadedKey.current !== key) setLoading(true);
            try {
                const perms = await getUserPermissions(
                    Number(user.id),
                    Number(user.company_id)
                );
                setPermissions(perms);
            } catch (error) {
                console.error("Error fetching permissions:", error);
                setPermissions([]);
            } finally {
                loadedKey.current = key;
                setLoading(false);
            }
        };

        fetchPermissions();
    }, [user?.id, user?.company_id, status, version]);

    useEffect(() => {
        const reload = () => setVersion((v) => v + 1);
        window.addEventListener(USER_PERMISSIONS_CHANGED_EVENT, reload);
        return () => window.removeEventListener(USER_PERMISSIONS_CHANGED_EVENT, reload);
    }, []);

    return { permissions, loading };
}
