import React from "react";
import { getFinanceLedger } from "@/server/db/queries";
import { ExpensesView } from "@/components/finance/expenses-view";

export const dynamic = "force-dynamic";

export default async function FinanceExpensesPage() {
  const { expenses, projects } = await getFinanceLedger();

  return <ExpensesView initialExpenses={expenses} projects={projects} />;
}
