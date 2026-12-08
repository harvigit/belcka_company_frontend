"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useCan } from "@/app/components/apps/paypilot/shared/access";

// Opens the first PayPilot tab the user may see.
const PaypilotHome = () => {
  const router = useRouter();
  const can = useCan();

  useEffect(() => {
    const tab = can.view ? "overview" : can.create ? "ready" : can.send ? "invoices" : can.recordPayment || can.answerQueries ? "payments" : "customers";
    router.replace(`/apps/paypilot/${tab}`);
  }, [can.view, can.create, can.send, can.recordPayment, can.answerQueries, router]);

  return null;
};

export default PaypilotHome;
