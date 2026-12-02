import React from "react";
import { getGrantsOverview } from "@/server/db/queries";
import { GrantsView } from "@/components/finance/grants-view";

export const dynamic = "force-dynamic";

export default async function FinanceGrantsPage() {
  const grants = await getGrantsOverview();

  return <GrantsView initialGrants={grants} />;
}
