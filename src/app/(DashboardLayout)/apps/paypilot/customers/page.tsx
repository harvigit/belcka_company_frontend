"use client";

import React, { Suspense } from "react";
import PageContainer from "@/app/components/container/PageContainer";
import BlankCard from "@/app/components/shared/BlankCard";
import CustomerList from "@/app/components/apps/paypilot/customers";

const Page = () => (
  <PageContainer title="Customers" description="Customer profiles">
    <BlankCard>
      <Suspense>
        <CustomerList />
      </Suspense>
    </BlankCard>
  </PageContainer>
);

export default Page;
