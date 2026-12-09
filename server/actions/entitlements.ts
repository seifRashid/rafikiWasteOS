"use server";

import { z } from "zod";
import { db } from "@/server/db";
import { workspaceModuleEntitlements } from "@/server/db/schema";
import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth/server";
import { isPlatformOwner } from "@/lib/modules/server";
import { ALL_MODULE_KEYS, type ModuleKey } from "@/lib/modules/registry";

const ModuleKeySchema = z.enum([
  "operations",
  "customers",
  "waste",
  "finance",
  "fleet",
  "assets",
  "reports",
  "settings",
]);

const UpdateEntitlementSchema = z.object({
  moduleKey: ModuleKeySchema,
  isEnabled: z.boolean(),
  planTier: z.enum(["starter", "standard", "enterprise", "custom"]).default("standard"),
  expiresAt: z.string().nullable().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
});

const ApplyPresetSchema = z.object({
  enabledModules: z.array(ModuleKeySchema),
  planTier: z.enum(["starter", "standard", "enterprise", "custom"]).default("standard"),
  notes: z.string().trim().max(500).optional(),
});

async function requirePlatformOwner() {
  const user = await getCurrentUser();
  if (!user || user.isClient || user.status !== "active") {
    return null;
  }
  if (!isPlatformOwner(user.email, user.isAdmin)) {
    return null;
  }
  return user;
}

function revalidateAllLayoutPaths() {
  revalidatePath("/", "layout");
  revalidatePath("/platform-admin");
}

export async function updateModuleEntitlementAction(rawInput: unknown) {
  try {
    const owner = await requirePlatformOwner();
    if (!owner) {
      return { success: false, error: "Forbidden: Platform Owner authorization required." };
    }

    const parsed = UpdateEntitlementSchema.safeParse(rawInput);
    if (!parsed.success) {
      return { success: false, error: "Invalid entitlement configuration." };
    }

    const { moduleKey, isEnabled, planTier, expiresAt, notes } = parsed.data;
    const finalEnabled = moduleKey === "settings" ? true : isEnabled;

    await db
      .insert(workspaceModuleEntitlements)
      .values({
        moduleKey,
        isEnabled: finalEnabled,
        planTier,
        expiresAt: expiresAt || null,
        notes: notes || null,
        updatedByEmail: owner.email,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: workspaceModuleEntitlements.moduleKey,
        set: {
          isEnabled: finalEnabled,
          planTier,
          expiresAt: expiresAt || null,
          notes: notes || null,
          updatedByEmail: owner.email,
          updatedAt: new Date(),
        },
      });

    revalidateAllLayoutPaths();
    return { success: true };
  } catch (error) {
    console.error("[ACTION_ERROR: updateModuleEntitlementAction]", error);
    return { success: false, error: "Failed to save module entitlement." };
  }
}

export async function applyModulePresetAction(rawInput: unknown) {
  try {
    const owner = await requirePlatformOwner();
    if (!owner) {
      return { success: false, error: "Forbidden: Platform Owner authorization required." };
    }

    const parsed = ApplyPresetSchema.safeParse(rawInput);
    if (!parsed.success) {
      return { success: false, error: "Invalid preset payload." };
    }

    const enabledSet = new Set<ModuleKey>([...parsed.data.enabledModules, "settings"]);

    for (const key of ALL_MODULE_KEYS) {
      await db
        .insert(workspaceModuleEntitlements)
        .values({
          moduleKey: key,
          isEnabled: enabledSet.has(key),
          planTier: parsed.data.planTier,
          notes: parsed.data.notes || null,
          updatedByEmail: owner.email,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: workspaceModuleEntitlements.moduleKey,
          set: {
            isEnabled: enabledSet.has(key),
            planTier: parsed.data.planTier,
            notes: parsed.data.notes || null,
            updatedByEmail: owner.email,
            updatedAt: new Date(),
          },
        });
    }

    revalidateAllLayoutPaths();
    return { success: true };
  } catch (error) {
    console.error("[ACTION_ERROR: applyModulePresetAction]", error);
    return { success: false, error: "Failed to apply subscription preset." };
  }
}
