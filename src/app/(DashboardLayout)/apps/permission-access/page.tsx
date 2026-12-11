"use client";

import React from "react";
import PageContainer from "@/app/components/container/PageContainer";
import BlankCard from "@/app/components/shared/BlankCard";
import PermissionGuard from "@/app/auth/PermissionGuard";
import PermissionAccess from "@/app/components/apps/permission-access";

/** Permission Access: company admins only (no permission grants it). */
const PermissionAccessPage = () => (
  <PageContainer title="Permission Access" description="Permission sets and who has them">
    <PermissionGuard permission="permission_access">
      <BlankCard>
        <PermissionAccess />
      </BlankCard>
    </PermissionGuard>
  </PageContainer>
);

export default PermissionAccessPage;
