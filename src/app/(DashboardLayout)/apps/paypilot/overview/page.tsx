"use client";

import React, { Suspense } from "react";
import PageContainer from "@/app/components/container/PageContainer";
import BlankCard from "@/app/components/shared/BlankCard";
import PaypilotOverview from "@/app/components/apps/paypilot/overview";

const Page = () => (
  <PageContainer title="PayPilot" description="Customer invoices and payments">
    <BlankCard>
      <Suspense>
        <PaypilotOverview />
      </Suspense>
    </BlankCard>
  </PageContainer>
);

export default Page;
