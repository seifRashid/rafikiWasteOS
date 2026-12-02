"use server";

import { z } from "zod";
import { db } from "@/server/db";
import { vehicles } from "@/server/db/schema";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth/server";

const VehicleTypeSchema = z.enum([
  "tuk_tuk_cargo",
  "motorbike",
  "pickup_utility",
  "handcart_crew",
  "flatbed_truck",
  "compactor_truck",
  "skip_loader",
]);

const VehicleStatusSchema = z.enum([
  "active",
  "in_transit",
  "maintenance",
  "idle",
  "decommissioned",
]);

const CreateVehicleSchema = z.object({
  plateNumber: z.string().trim().min(2, "Plate / registration tag is required").max(32),
  model: z.string().trim().min(2, "Vehicle model is required").max(64),
  type: VehicleTypeSchema,
  capacityKg: z.number().positive("Capacity must be greater than zero"),
  assignedDriverName: z.string().trim().max(128).optional(),
  assignedDriverPhone: z.string().trim().max(32).optional(),
  status: VehicleStatusSchema.default("active"),
  insuranceExpiryDate: z.string().optional(),
  inspectionExpiryDate: z.string().optional(),
  depotLocation: z.string().trim().max(128).optional(),
});

const UpdateVehicleSchema = CreateVehicleSchema.extend({
  vehicleId: z.string().uuid(),
});

const UpdateVehicleComplianceSchema = z.object({
  vehicleId: z.string().uuid(),
  status: VehicleStatusSchema,
  insuranceExpiryDate: z.string().optional(),
  inspectionExpiryDate: z.string().optional(),
});

const DeleteVehicleSchema = z.object({
  vehicleId: z.string().uuid(),
});

function revalidateFleetPaths() {
  revalidatePath("/fleet");
  revalidatePath("/fleet/vehicles");
  revalidatePath("/fleet/maintenance");
  revalidatePath("/fleet/assets");
  revalidatePath("/");
}

async function requireAuthorizedStaff() {
  const user = await getCurrentUser();
  if (!user || user.isClient || user.status !== "active") {
    return null;
  }
  return user;
}

export async function createVehicleAction(rawInput: unknown) {
  try {
    const user = await requireAuthorizedStaff();
    if (!user) {
      return { success: false, error: "Unauthorized: staff access required." };
    }

    const parsed = CreateVehicleSchema.safeParse(rawInput);
    if (!parsed.success) {
      const firstErr = Object.values(parsed.error.flatten().fieldErrors).flat()[0];
      return { success: false, error: firstErr || "Validation failed for vehicle." };
    }

    const data = parsed.data;
    const [created] = await db
      .insert(vehicles)
      .values({
        plateNumber: data.plateNumber.toUpperCase(),
        model: data.model,
        type: data.type,
        capacityKg: data.capacityKg.toFixed(2),
        currentMileageKm: 0,
        nextServiceKm: 0,
        assignedDriverName: data.assignedDriverName || null,
        assignedDriverPhone: data.assignedDriverPhone || null,
        fuelLevelPercent: 100,
        status: data.status,
        insuranceExpiryDate: data.insuranceExpiryDate || null,
        inspectionExpiryDate: data.inspectionExpiryDate || null,
        depotLocation: data.depotLocation || "Central Transfer Station",
      })
      .returning();

    revalidateFleetPaths();
    return { success: true, data: created };
  } catch (error) {
    console.error("[ACTION_ERROR: createVehicleAction]", error);
    return {
      success: false,
      error: "Failed to register vehicle. Ensure the plate number is unique.",
    };
  }
}

export async function updateVehicleAction(rawInput: unknown) {
  try {
    const user = await requireAuthorizedStaff();
    if (!user) {
      return { success: false, error: "Unauthorized: staff access required." };
    }

    const parsed = UpdateVehicleSchema.safeParse(rawInput);
    if (!parsed.success) {
      const firstErr = Object.values(parsed.error.flatten().fieldErrors).flat()[0];
      return { success: false, error: firstErr || "Validation failed." };
    }

    const data = parsed.data;
    const [updated] = await db
      .update(vehicles)
      .set({
        plateNumber: data.plateNumber.toUpperCase(),
        model: data.model,
        type: data.type,
        capacityKg: data.capacityKg.toFixed(2),
        assignedDriverName: data.assignedDriverName || null,
        assignedDriverPhone: data.assignedDriverPhone || null,
        status: data.status,
        insuranceExpiryDate: data.insuranceExpiryDate || null,
        inspectionExpiryDate: data.inspectionExpiryDate || null,
        depotLocation: data.depotLocation || "Central Transfer Station",
        updatedAt: new Date(),
      })
      .where(eq(vehicles.id, data.vehicleId))
      .returning();

    if (!updated) {
      return { success: false, error: "Vehicle not found." };
    }

    revalidateFleetPaths();
    return { success: true, data: updated };
  } catch (error) {
    console.error("[ACTION_ERROR: updateVehicleAction]", error);
    return { success: false, error: "Failed to update vehicle details." };
  }
}

export async function updateVehicleComplianceAction(rawInput: unknown) {
  try {
    const user = await requireAuthorizedStaff();
    if (!user) {
      return { success: false, error: "Unauthorized: staff access required." };
    }

    const parsed = UpdateVehicleComplianceSchema.safeParse(rawInput);
    if (!parsed.success) {
      return { success: false, error: "Invalid vehicle maintenance update payload." };
    }

    const { vehicleId, status, insuranceExpiryDate, inspectionExpiryDate } = parsed.data;

    const [updated] = await db
      .update(vehicles)
      .set({
        status,
        insuranceExpiryDate: insuranceExpiryDate || null,
        inspectionExpiryDate: inspectionExpiryDate || null,
        updatedAt: new Date(),
      })
      .where(eq(vehicles.id, vehicleId))
      .returning();

    if (!updated) {
      return { success: false, error: "Vehicle not found." };
    }

    revalidateFleetPaths();
    return { success: true, data: updated };
  } catch (error) {
    console.error("[ACTION_ERROR: updateVehicleComplianceAction]", error);
    return { success: false, error: "Failed to update vehicle maintenance status." };
  }
}

export async function deleteVehicleAction(rawInput: unknown) {
  try {
    const user = await requireAuthorizedStaff();
    if (!user) {
      return { success: false, error: "Unauthorized: staff access required." };
    }

    const parsed = DeleteVehicleSchema.safeParse(rawInput);
    if (!parsed.success) {
      return { success: false, error: "Invalid vehicle ID." };
    }

    await db
      .update(vehicles)
      .set({
        isDeleted: true,
        deletedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(vehicles.id, parsed.data.vehicleId));

    revalidateFleetPaths();
    return { success: true };
  } catch (error) {
    console.error("[ACTION_ERROR: deleteVehicleAction]", error);
    return { success: false, error: "Failed to archive vehicle." };
  }
}
