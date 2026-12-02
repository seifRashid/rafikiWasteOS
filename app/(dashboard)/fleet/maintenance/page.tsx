import React from "react";
import { getFleetAndAssets } from "@/server/db/queries";
import { MaintenanceView } from "@/components/fleet/maintenance-view";

export const dynamic = "force-dynamic";

export default async function FleetMaintenancePage() {
  const { vehicles } = await getFleetAndAssets();

  return <MaintenanceView initialVehicles={vehicles} />;
}
