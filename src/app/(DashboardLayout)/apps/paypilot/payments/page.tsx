"use client";

import React, { Suspense } from "react";
import PageContainer from "@/app/components/container/PageContainer";
import BlankCard from "@/app/components/shared/BlankCard";
import PaymentList from "@/app/components/apps/paypilot/payments";

const Page = () => (
  <PageContainer title="Payments" description="Customer payments and allocations">
    <BlankCard>
      <Suspense>
        <PaymentList />
      </Suspense>
    </BlankCard>
  </PageContainer>
);

export default Page;
