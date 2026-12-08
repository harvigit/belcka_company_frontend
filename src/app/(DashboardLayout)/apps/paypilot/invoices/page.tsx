"use client";

import React, { Suspense } from "react";
import PageContainer from "@/app/components/container/PageContainer";
import BlankCard from "@/app/components/shared/BlankCard";
import InvoiceList from "@/app/components/apps/paypilot/invoices";

const Page = () => (
  <PageContainer title="Invoices" description="Customer invoices">
    <BlankCard>
      <Suspense>
        <InvoiceList />
      </Suspense>
    </BlankCard>
  </PageContainer>
);

export default Page;
