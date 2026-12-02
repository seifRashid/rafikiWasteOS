import React from "react";
import { notFound } from "next/navigation";
import { getGrantById } from "@/server/db/queries";
import { GrantDetailView } from "@/components/finance/grant-detail-view";

export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function FinanceGrantDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  if (!UUID_REGEX.test(id)) {
    notFound();
  }

  const record = await getGrantById(id);

  if (!record) {
    notFound();
  }

  return (
    <GrantDetailView
      grant={record.grant}
      disbursements={record.disbursements}
      auditLogs={record.auditLogs}
      linkedExpenses={record.linkedExpenses}
      receivedTotal={record.receivedTotal}
      budgetTotal={record.budgetTotal}
      outstandingTotal={record.outstandingTotal}
      receivedPct={record.receivedPct}
    />
  );
}
