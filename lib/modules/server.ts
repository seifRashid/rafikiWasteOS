import { db } from "@/server/db";
import { workspaceModuleEntitlements } from "@/server/db/schema";
import {
  ALL_MODULE_KEYS,
  SAAS_MODULES,
  type ModuleKey,
} from "@/lib/modules/registry";

export interface ResolvedModuleEntitlement {
  moduleKey: ModuleKey;
  name: string;
  description: string;
  optionalIntegrations: ModuleKey[];
  isEnabled: boolean;
  isExpired: boolean;
  effectivelyEnabled: boolean;
  planTier: string;
  expiresAt: string | null;
  notes: string | null;
  updatedByEmail: string | null;
  updatedAt: string | null;
}

/**
 * Checks whether RAFIKI_PLATFORM_OWNER_EMAILS is configured in server environment variables.
 */
export function isPlatformOwnerEnvConfigured(): boolean {
  const raw = process.env.RAFIKI_PLATFORM_OWNER_EMAILS || "";
  return raw
    .split(",")
    .map((e) => e.trim())
    .filter(Boolean).length > 0;
}

/**
 * Determines if the given user is a Rafiki WasteOS Platform Owner (NOT a client admin).
 * - When RAFIKI_PLATFORM_OWNER_EMAILS is set: strictly enforces exact email allowlist.
 * - In production, if RAFIKI_PLATFORM_OWNER_EMAILS is NOT set: fails closed (returns false).
 * - In local development only, falls back to super_admin so you can configure & test locally.
 */
export function isPlatformOwner(
  email: string | null | undefined,
  isSuperAdmin = false
): boolean {
  if (!email) return false;
  const raw = process.env.RAFIKI_PLATFORM_OWNER_EMAILS || "";
  const allowed = raw
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

  if (allowed.length > 0) {
    return allowed.includes(email.toLowerCase());
  }

  // Fail closed in production if owner allowlist is not explicitly configured
  if (process.env.NODE_ENV === "production") {
    return false;
  }

  return isSuperAdmin;
}

/**
 * Fetches live module entitlements from Neon PostgreSQL and merges with SAAS_MODULES.
 * Any module without an explicit DB row defaults to enabled so existing deployments work seamlessly.
 */
export async function getWorkspaceEntitlements(): Promise<{
  entitlements: ResolvedModuleEntitlement[];
  enabledModuleKeys: ModuleKey[];
}> {
  const todayStr = new Date().toISOString().split("T")[0];

  let dbRows: (typeof workspaceModuleEntitlements.$inferSelect)[] = [];
  try {
    dbRows = await db.select().from(workspaceModuleEntitlements);
  } catch (error) {
    console.warn("[ENTITLEMENTS_FALLBACK]:", error);
  }

  const rowMap = new Map(dbRows.map((row) => [row.moduleKey, row]));

  const entitlements: ResolvedModuleEntitlement[] = ALL_MODULE_KEYS.map((key) => {
    const def = SAAS_MODULES[key];
    const row = rowMap.get(key);
    const isEnabled = key === "settings" ? true : row ? row.isEnabled : true;
    const expiresAt = row?.expiresAt || null;
    const isExpired = Boolean(expiresAt && expiresAt < todayStr);
    const effectivelyEnabled = key === "settings" ? true : isEnabled && !isExpired;

    return {
      moduleKey: key,
      name: def.name,
      description: def.description,
      optionalIntegrations: def.optionalIntegrations,
      isEnabled,
      isExpired,
      effectivelyEnabled,
      planTier: row?.planTier || "standard",
      expiresAt,
      notes: row?.notes || null,
      updatedByEmail: row?.updatedByEmail || null,
      updatedAt: row?.updatedAt ? row.updatedAt.toISOString() : null,
    };
  });

  const enabledModuleKeys = entitlements
    .filter((e) => e.effectivelyEnabled)
    .map((e) => e.moduleKey);

  return { entitlements, enabledModuleKeys };
}
