"use client";

import React from "react";
import PermissionGuard from "@/app/auth/PermissionGuard";
import FleetTheme from "@/app/components/apps/vehicles/shared/fleet-theme";

// Shared by every Vehicles tab; each screen reads only its own data.
const VehiclesLayout = ({ children }: { children: React.ReactNode }) => (
  <PermissionGuard permission="vehicles">
    <FleetTheme>{children}</FleetTheme>
  </PermissionGuard>
);

export default VehiclesLayout;
