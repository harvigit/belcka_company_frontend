"use client";

import React from "react";
import PermissionGuard from "@/app/auth/PermissionGuard";
import { PaypilotAccessProvider } from "@/app/components/apps/paypilot/shared/access";
import { PAYPILOT_SLUGS } from "@/app/components/apps/paypilot/shared/lib";

// Any PayPilot permission opens PayPilot; each tab and action checks its own permission.
const PaypilotLayout = ({ children }: { children: React.ReactNode }) => (
  <PermissionGuard permissions={PAYPILOT_SLUGS}>
    <PaypilotAccessProvider>{children}</PaypilotAccessProvider>
  </PermissionGuard>
);

export default PaypilotLayout;
