import React from "react";
import { getFinanceLedger } from "@/server/db/queries";
import { ReportsView } from "@/components/finance/reports-view";

export const dynamic = "force-dynamic";

export default async function FinanceReportsPage() {
  const { invoices, expenses, projects, scrapSales } = await getFinanceLedger();

  return (
    <ReportsView
      invoices={invoices}
      expenses={expenses}
      scrapSales={scrapSales}
      projects={projects}
    />
  );
}
