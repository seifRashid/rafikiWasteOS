/**
 * Rafiki WasteOS — Modular SaaS Module Registry & Entitlements
 *
 * Designed so any tenant can subscribe to individual modules independently
 * (Customers, Waste Management, Finance, Fleet Management, Asset Management)
 * or combine any subset seamlessly without broken dependencies.
 */

export type ModuleKey =
  | "operations"
  | "customers"
  | "waste"
  | "finance"
  | "fleet"
  | "assets"
  | "reports"
  | "settings";

export interface SaasModuleDefinition {
  key: ModuleKey;
  name: string;
  description: string;
  routePrefixes: string[];
  /**
   * Whether this module can operate completely standalone without other paid modules.
   */
  standaloneCapable: boolean;
  /**
   * Optional companion modules that unlock richer cross-module workflows when subscribed together.
   */
  optionalIntegrations: ModuleKey[];
}

export const SAAS_MODULES: Record<ModuleKey, SaasModuleDefinition> = {
  operations: {
    key: "operations",
    name: "Operations & Dispatch",
    description: "Collection jobs, route manifests, schedules, maps, and driver portal.",
    routePrefixes: ["/operations", "/collections", "/routes", "/driver"],
    standaloneCapable: true,
    optionalIntegrations: ["customers", "fleet", "waste"],
  },
  customers: {
    key: "customers",
    name: "Customers & Contracts",
    description: "Client CRM, contracts, self-service portal, service requests, and complaints.",
    routePrefixes: ["/customers", "/clients", "/portal"],
    standaloneCapable: true,
    optionalIntegrations: ["operations", "finance", "assets"],
  },
  waste: {
    key: "waste",
    name: "Waste Management",
    description: "Waste records, recyclable materials catalog, sorting inventory, and scrap sales.",
    routePrefixes: ["/waste", "/inventory"],
    standaloneCapable: true,
    optionalIntegrations: ["operations", "finance"],
  },
  finance: {
    key: "finance",
    name: "Finance & Donor Grants",
    description: "Invoices with QR/PDF, payments, OPEX expenses, income streams, donor grants, and P&L reports.",
    routePrefixes: ["/finance"],
    standaloneCapable: true,
    optionalIntegrations: ["customers", "waste", "fleet"],
  },
  fleet: {
    key: "fleet",
    name: "Fleet Management",
    description: "Light & heavy fleet registry (tuk-tuks, motorbikes, trucks), driver assignments, and compliance renewals.",
    routePrefixes: ["/fleet/vehicles", "/fleet/maintenance", "/fleet/fuel"],
    standaloneCapable: true,
    optionalIntegrations: ["operations", "finance"],
  },
  assets: {
    key: "assets",
    name: "Asset Management",
    description: "Container types, bin allocations, weighbridges, baling presses, and depot equipment.",
    routePrefixes: ["/fleet/assets"],
    standaloneCapable: true,
    optionalIntegrations: ["customers", "waste"],
  },
  reports: {
    key: "reports",
    name: "Analytics & Impact Reports",
    description: "Cross-module operational, environmental diversion, and sustainability reports.",
    routePrefixes: ["/reports", "/impact"],
    standaloneCapable: true,
    optionalIntegrations: ["operations", "waste", "finance"],
  },
  settings: {
    key: "settings",
    name: "Workspace Settings",
    description: "Users, RBAC roles, company profile, waste types, and tenant configuration.",
    routePrefixes: ["/settings"],
    standaloneCapable: true,
    optionalIntegrations: [],
  },
};

export const ALL_MODULE_KEYS: ModuleKey[] = [
  "operations",
  "customers",
  "waste",
  "finance",
  "fleet",
  "assets",
  "reports",
  "settings",
];

/**
 * Resolves enabled modules for the current tenant/workspace.
 * Supports optional NEXT_PUBLIC_ENABLED_MODULES="customers,finance,waste" override
 * and is structured to plug directly into a future `tenant_module_subscriptions` table.
 */
export function resolveEnabledModules(
  tenantModules?: ModuleKey[] | null
): Set<ModuleKey> {
  if (tenantModules && tenantModules.length > 0) {
    return new Set<ModuleKey>([...tenantModules, "settings"]);
  }

  const envOverride = process.env.NEXT_PUBLIC_ENABLED_MODULES;
  if (envOverride && envOverride.trim().length > 0) {
    const parsed = envOverride
      .split(",")
      .map((s) => s.trim().toLowerCase() as ModuleKey)
      .filter((k) => k in SAAS_MODULES);
    if (parsed.length > 0) {
      return new Set<ModuleKey>([...parsed, "settings"]);
    }
  }

  return new Set<ModuleKey>(ALL_MODULE_KEYS);
}

export function isModuleEnabled(
  enabledModules: Set<ModuleKey>,
  moduleKey?: ModuleKey
): boolean {
  if (!moduleKey) return true;
  return enabledModules.has(moduleKey);
}

export function getModuleForPath(pathname: string): ModuleKey | null {
  // Check more specific prefixes first (e.g. /fleet/assets before /fleet)
  if (pathname.startsWith("/fleet/assets")) return "assets";
  if (pathname.startsWith("/fleet")) return "fleet";

  for (const mod of Object.values(SAAS_MODULES)) {
    if (
      mod.routePrefixes.some(
        (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
      )
    ) {
      return mod.key;
    }
  }
  return null;
}
