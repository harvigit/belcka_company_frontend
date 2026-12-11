'use client';

import React from 'react';
import { useParams } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { User } from 'next-auth';
import PageContainer from '@/app/components/container/PageContainer';
import BlankCard from '@/app/components/shared/BlankCard';
import PermissionGuard from '@/app/auth/PermissionGuard';
import AdminSettings from '@/app/components/apps/admin-settings';

/** System Administration > a section (Admin General 1, Bookkeeper General 1, ...): its settings as tabs. */
const AdminSettingsSectionPage = () => {
    const params = useParams();
    const sectionPath = typeof params?.section === 'string' ? params.section : undefined;
    const session = useSession();
    const user = session.data?.user as User & { user_role_id?: number };

    const content = (
        <BlankCard>
            <AdminSettings sectionPath={sectionPath} />
        </BlankCard>
    );

    return (
        <PageContainer title="Account Setting" description="System Administration settings">
            {/* Same access as the Admin Panel had: company admins, or the Settings permission. */}
            {user?.user_role_id === 1 ? content : <PermissionGuard permission="Settings">{content}</PermissionGuard>}
        </PageContainer>
    );
};

export default AdminSettingsSectionPage;
