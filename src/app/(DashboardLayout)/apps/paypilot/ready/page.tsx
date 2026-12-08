"use client";

import React, { Suspense } from "react";
import PageContainer from "@/app/components/container/PageContainer";
import BlankCard from "@/app/components/shared/BlankCard";
import ReadyToInvoice from "@/app/components/apps/paypilot/ready";

const Page = () => (
  <PageContainer title="Ready to invoice" description="Flats ready to invoice">
    <BlankCard>
      <Suspense>
        <ReadyToInvoice />
      </Suspense>
    </BlankCard>
  </PageContainer>
);

export default Page;
