"use server";

import { z } from "zod";
import { db } from "@/server/db";
import {
  projects,
  grantDisbursements,
  grantAuditLogs,
} from "@/server/db/schema";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth/server";

const GrantStatusSchema = z.enum([
  "active",
  "completed",
  "on_hold",
  "pending",
  "planning",
]);

const CreateGrantSchema = z.object({
  projectCode: z.string().trim().max(32).optional(),
  name: z.string().trim().min(3, "Grant title must be at least 3 characters"),
  donorPartner: z.string().trim().min(2, "Donor / NGO name is required"),
  description: z.string().trim().optional(),
  donorContactEmail: z.string().trim().email("Invalid email").or(z.literal("")).optional(),
  donorContactPhone: z.string().trim().max(32).optional(),
  currency: z.enum(["KES", "USD", "EUR", "GBP"]).default("KES"),
  budgetAmount: z.number().positive("Budgeted amount must be greater than zero"),
  initialReceivedAmount: z.number().nonnegative().optional(),
  initialPaymentMethod: z.string().trim().optional(),
  initialPaymentReference: z.string().trim().optional(),
  targetTonnage: z.number().nonnegative().default(0),
  startDate: z.string().min(8, "Start date is required"),
  endDate: z.string().min(8, "Expected end date is required"),
  status: GrantStatusSchema.default("active"),
  beneficiariesCount: z.string().trim().max(64).optional(),
  notes: z.string().trim().optional(),
});

const UpdateGrantSchema = z.object({
  grantId: z.string().uuid(),
  name: z.string().trim().min(3, "Grant title must be at least 3 characters"),
  donorPartner: z.string().trim().min(2, "Donor / NGO name is required"),
  description: z.string().trim().optional(),
  donorContactEmail: z.string().trim().email("Invalid email").or(z.literal("")).optional(),
  donorContactPhone: z.string().trim().max(32).optional(),
  currency: z.enum(["KES", "USD", "EUR", "GBP"]).default("KES"),
  budgetAmount: z.number().positive("Budgeted amount must be greater than zero"),
  targetTonnage: z.number().nonnegative().default(0),
  recoveredTonnage: z.number().nonnegative().default(0),
  startDate: z.string().min(8, "Start date is required"),
  endDate: z.string().min(8, "Expected end date is required"),
  status: GrantStatusSchema,
  beneficiariesCount: z.string().trim().max(64).optional(),
  notes: z.string().trim().optional(),
});

const UpdateGrantStatusSchema = z.object({
  grantId: z.string().uuid(),
  status: GrantStatusSchema,
  reason: z.string().trim().optional(),
});

const RecordDisbursementSchema = z.object({
  grantId: z.string().uuid(),
  amount: z.number().positive("Received amount must be greater than zero"),
  receivedDate: z.string().min(8, "Receipt date is required"),
  paymentMethod: z.string().trim().min(2, "Payment method is required"),
  paymentReference: z.string().trim().max(128).optional(),
  notes: z.string().trim().optional(),
});

const DeleteGrantSchema = z.object({
  grantId: z.string().uuid(),
});

function revalidateGrantPaths(grantId?: string) {
  revalidatePath("/finance");
  revalidatePath("/finance/overview");
  revalidatePath("/finance/grants");
  if (grantId) {
    revalidatePath(`/finance/grants/${grantId}`);
  }
  revalidatePath("/finance/income");
  revalidatePath("/finance/reports");
  revalidatePath("/");
}

async function requireAuthorizedStaff() {
  const user = await getCurrentUser();
  if (!user || user.isClient || user.status !== "active") {
    return null;
  }
  return user;
}

export async function createGrantAction(rawInput: unknown) {
  try {
    const user = await requireAuthorizedStaff();
    if (!user) {
      return { success: false, error: "Unauthorized: staff access required." };
    }

    const parsed = CreateGrantSchema.safeParse(rawInput);
    if (!parsed.success) {
      const firstErr = Object.values(parsed.error.flatten().fieldErrors).flat()[0];
      return { success: false, error: firstErr || "Validation failed for donor grant." };
    }

    const data = parsed.data;
    if (data.endDate < data.startDate) {
      return { success: false, error: "Expected end date cannot be earlier than start date." };
    }

    const projectCode =
      data.projectCode && data.projectCode.length >= 3
        ? data.projectCode.toUpperCase()
        : `GRT-${new Date().getFullYear()}-${Date.now().toString().slice(-4)}`;

    const initialReceived = data.initialReceivedAmount ?? 0;

    const [created] = await db
      .insert(projects)
      .values({
        projectCode,
        name: data.name,
        donorPartner: data.donorPartner,
        description: data.description || null,
        donorContactEmail: data.donorContactEmail || null,
        donorContactPhone: data.donorContactPhone || null,
        currency: data.currency,
        budgetAmount: data.budgetAmount.toFixed(2),
        receivedAmount: initialReceived.toFixed(2),
        spentAmount: initialReceived.toFixed(2),
        targetTonnage: data.targetTonnage.toFixed(2),
        recoveredTonnage: "0.00",
        startDate: data.startDate,
        endDate: data.endDate,
        status: data.status,
        beneficiariesCount: data.beneficiariesCount || null,
        notes: data.notes || null,
        createdByUserId: user.appUserId || null,
      })
      .returning();

    await db.insert(grantAuditLogs).values({
      projectId: created.id,
      action: "grant_created",
      newStatus: created.status,
      summary: `Registered donor grant "${created.name}" (${created.projectCode}) from ${created.donorPartner} with budget ${created.currency} ${Number(created.budgetAmount).toLocaleString()}.`,
      performedByUserId: user.appUserId || null,
      performedByName: user.fullName,
    });

    if (initialReceived > 0) {
      const receiptNumber = `RCT-${new Date().getFullYear()}-${Date.now().toString().slice(-5)}`;
      await db.insert(grantDisbursements).values({
        projectId: created.id,
        receiptNumber,
        amount: initialReceived.toFixed(2),
        currency: created.currency,
        receivedDate: data.startDate,
        paymentMethod: data.initialPaymentMethod || "Bank Wire / SWIFT",
        paymentReference: data.initialPaymentReference || null,
        notes: "Initial tranche recorded on grant registration",
        recordedByUserId: user.appUserId || null,
        recordedByName: user.fullName,
      });

      await db.insert(grantAuditLogs).values({
        projectId: created.id,
        action: "funds_received",
        amountDelta: initialReceived.toFixed(2),
        summary: `Initial tranche of ${created.currency} ${initialReceived.toLocaleString()} received (${receiptNumber}).`,
        performedByUserId: user.appUserId || null,
        performedByName: user.fullName,
      });
    }

    revalidateGrantPaths(created.id);
    return { success: true, data: created };
  } catch (error) {
    console.error("[ACTION_ERROR: createGrantAction]", error);
    return {
      success: false,
      error: "Failed to register donor grant. Check if the reference code is already in use.",
    };
  }
}

export async function updateGrantAction(rawInput: unknown) {
  try {
    const user = await requireAuthorizedStaff();
    if (!user) {
      return { success: false, error: "Unauthorized: staff access required." };
    }

    const parsed = UpdateGrantSchema.safeParse(rawInput);
    if (!parsed.success) {
      const firstErr = Object.values(parsed.error.flatten().fieldErrors).flat()[0];
      return { success: false, error: firstErr || "Validation failed." };
    }

    const data = parsed.data;
    if (data.endDate < data.startDate) {
      return { success: false, error: "Expected end date cannot be earlier than start date." };
    }

    const [existing] = await db
      .select()
      .from(projects)
      .where(and(eq(projects.id, data.grantId), eq(projects.isDeleted, false)))
      .limit(1);

    if (!existing) {
      return { success: false, error: "Grant record not found." };
    }

    const [updated] = await db
      .update(projects)
      .set({
        name: data.name,
        donorPartner: data.donorPartner,
        description: data.description || null,
        donorContactEmail: data.donorContactEmail || null,
        donorContactPhone: data.donorContactPhone || null,
        currency: data.currency,
        budgetAmount: data.budgetAmount.toFixed(2),
        targetTonnage: data.targetTonnage.toFixed(2),
        recoveredTonnage: data.recoveredTonnage.toFixed(2),
        startDate: data.startDate,
        endDate: data.endDate,
        status: data.status,
        beneficiariesCount: data.beneficiariesCount || null,
        notes: data.notes || null,
        updatedAt: new Date(),
      })
      .where(eq(projects.id, data.grantId))
      .returning();

    const statusChanged = existing.status !== updated.status;
    await db.insert(grantAuditLogs).values({
      projectId: updated.id,
      action: statusChanged ? "status_changed" : "grant_updated",
      previousStatus: statusChanged ? existing.status : null,
      newStatus: statusChanged ? updated.status : null,
      summary: statusChanged
        ? `Updated grant details and changed status from ${existing.status.replace("_", " ")} to ${updated.status.replace("_", " ")}.`
        : `Updated grant details (Budget: ${updated.currency} ${Number(updated.budgetAmount).toLocaleString()}, End Date: ${updated.endDate}).`,
      performedByUserId: user.appUserId || null,
      performedByName: user.fullName,
    });

    revalidateGrantPaths(updated.id);
    return { success: true, data: updated };
  } catch (error) {
    console.error("[ACTION_ERROR: updateGrantAction]", error);
    return { success: false, error: "Failed to update donor grant." };
  }
}

export async function updateGrantStatusAction(rawInput: unknown) {
  try {
    const user = await requireAuthorizedStaff();
    if (!user) {
      return { success: false, error: "Unauthorized: staff access required." };
    }

    const parsed = UpdateGrantStatusSchema.safeParse(rawInput);
    if (!parsed.success) {
      return { success: false, error: "Invalid status update payload." };
    }

    const { grantId, status, reason } = parsed.data;
    const [existing] = await db
      .select()
      .from(projects)
      .where(and(eq(projects.id, grantId), eq(projects.isDeleted, false)))
      .limit(1);

    if (!existing) {
      return { success: false, error: "Grant record not found." };
    }

    if (existing.status === status) {
      return { success: true, data: existing };
    }

    const [updated] = await db
      .update(projects)
      .set({ status, updatedAt: new Date() })
      .where(eq(projects.id, grantId))
      .returning();

    await db.insert(grantAuditLogs).values({
      projectId: grantId,
      action: "status_changed",
      previousStatus: existing.status,
      newStatus: status,
      summary: `Status changed from ${existing.status.replace("_", " ")} to ${status.replace("_", " ")}${
        reason ? ` — ${reason}` : ""
      }.`,
      performedByUserId: user.appUserId || null,
      performedByName: user.fullName,
    });

    revalidateGrantPaths(grantId);
    return { success: true, data: updated };
  } catch (error) {
    console.error("[ACTION_ERROR: updateGrantStatusAction]", error);
    return { success: false, error: "Failed to update grant status." };
  }
}

export async function recordGrantDisbursementAction(rawInput: unknown) {
  try {
    const user = await requireAuthorizedStaff();
    if (!user) {
      return { success: false, error: "Unauthorized: staff access required." };
    }

    const parsed = RecordDisbursementSchema.safeParse(rawInput);
    if (!parsed.success) {
      const firstErr = Object.values(parsed.error.flatten().fieldErrors).flat()[0];
      return { success: false, error: firstErr || "Invalid fund receipt payload." };
    }

    const { grantId, amount, receivedDate, paymentMethod, paymentReference, notes } =
      parsed.data;

    const [grant] = await db
      .select()
      .from(projects)
      .where(and(eq(projects.id, grantId), eq(projects.isDeleted, false)))
      .limit(1);

    if (!grant) {
      return { success: false, error: "Grant record not found." };
    }

    const receiptNumber = `RCT-${new Date().getFullYear()}-${Date.now().toString().slice(-5)}`;

    const [disbursement] = await db
      .insert(grantDisbursements)
      .values({
        projectId: grantId,
        receiptNumber,
        amount: amount.toFixed(2),
        currency: grant.currency || "KES",
        receivedDate,
        paymentMethod,
        paymentReference: paymentReference || null,
        notes: notes || null,
        recordedByUserId: user.appUserId || null,
        recordedByName: user.fullName,
      })
      .returning();

    // Recompute cumulative received amount from historical records (preserving full history)
    const allDisbursements = await db
      .select({ amount: grantDisbursements.amount })
      .from(grantDisbursements)
      .where(
        and(
          eq(grantDisbursements.projectId, grantId),
          eq(grantDisbursements.isDeleted, false)
        )
      );

    const cumulativeReceived = allDisbursements.reduce(
      (sum, row) => sum + parseFloat(row.amount || "0"),
      0
    );

    const [updatedGrant] = await db
      .update(projects)
      .set({
        receivedAmount: cumulativeReceived.toFixed(2),
        spentAmount: cumulativeReceived.toFixed(2),
        updatedAt: new Date(),
      })
      .where(eq(projects.id, grantId))
      .returning();

    await db.insert(grantAuditLogs).values({
      projectId: grantId,
      action: "funds_received",
      amountDelta: amount.toFixed(2),
      summary: `Recorded fund receipt ${receiptNumber} of ${grant.currency} ${amount.toLocaleString()} via ${paymentMethod}${
        paymentReference ? ` (Ref: ${paymentReference})` : ""
      }. Cumulative received: ${grant.currency} ${cumulativeReceived.toLocaleString()}.`,
      performedByUserId: user.appUserId || null,
      performedByName: user.fullName,
    });

    revalidateGrantPaths(grantId);
    return {
      success: true,
      data: { disbursement, grant: updatedGrant },
    };
  } catch (error) {
    console.error("[ACTION_ERROR: recordGrantDisbursementAction]", error);
    return { success: false, error: "Failed to record fund receipt." };
  }
}

export async function deleteGrantAction(rawInput: unknown) {
  try {
    const user = await requireAuthorizedStaff();
    if (!user) {
      return { success: false, error: "Unauthorized: staff access required." };
    }

    const parsed = DeleteGrantSchema.safeParse(rawInput);
    if (!parsed.success) {
      return { success: false, error: "Invalid grant ID." };
    }

    await db
      .update(projects)
      .set({
        isDeleted: true,
        deletedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(projects.id, parsed.data.grantId));

    await db.insert(grantAuditLogs).values({
      projectId: parsed.data.grantId,
      action: "grant_deleted",
      summary: `Archived / soft-deleted donor grant record.`,
      performedByUserId: user.appUserId || null,
      performedByName: user.fullName,
    });

    revalidateGrantPaths(parsed.data.grantId);
    return { success: true };
  } catch (error) {
    console.error("[ACTION_ERROR: deleteGrantAction]", error);
    return { success: false, error: "Failed to delete grant." };
  }
}
