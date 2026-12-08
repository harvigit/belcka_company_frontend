"use client";

import React, { Suspense } from "react";
import PageContainer from "@/app/components/container/PageContainer";
import BlankCard from "@/app/components/shared/BlankCard";
import QueryList from "@/app/components/apps/paypilot/queries";

const Page = () => (
  <PageContainer title="Payment queries" description="Payment queries for QS">
    <BlankCard>
      <Suspense>
        <QueryList />
      </Suspense>
    </BlankCard>
  </PageContainer>
);

export default Page;
