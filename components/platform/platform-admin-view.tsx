"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  Lock,
  Sparkles,
  Calendar,
  Save,
  Loader2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { formatDateTime } from "@/lib/utils";
import {
  updateModuleEntitlementAction,
  applyModulePresetAction,
} from "@/server/actions/entitlements";
import type { ResolvedModuleEntitlement } from "@/lib/modules/server";
import type { ModuleKey } from "@/lib/modules/registry";

interface PlatformAdminViewProps {
  initialEntitlements: ResolvedModuleEntitlement[];
  ownerEmail: string;
  envConfigured: boolean;
}

const SUBSCRIPTION_PRESETS: {
  id: string;
  name: string;
  description: string;
  planTier: "starter" | "standard" | "enterprise" | "custom";
  modules: ModuleKey[];
}[] = [
  {
    id: "full_suite",
    name: "Full Enterprise Suite",
    description: "All 8 modules enabled",
    planTier: "enterprise",
    modules: [
      "operations",
      "customers",
      "waste",
      "finance",
      "fleet",
      "assets",
      "reports",
      "settings",
    ],
  },
  {
    id: "waste_finance",
    name: "Waste + Finance",
    description: "Recycler / MRF bundle",
    planTier: "standard",
    modules: ["waste", "finance", "reports", "settings"],
  },
  {
    id: "customers_finance",
    name: "Customers + Finance",
    description: "CRM & Billing bundle",
    planTier: "standard",
    modules: ["customers", "finance", "reports", "settings"],
  },
  {
    id: "fleet_assets",
    name: "Fleet + Assets Only",
    description: "Vehicles, maintenance & bins",
    planTier: "starter",
    modules: ["fleet", "assets", "settings"],
  },
  {
    id: "ops_core",
    name: "Operations Core",
    description: "Collections, routes & customers",
    planTier: "starter",
    modules: ["operations", "customers", "settings"],
  },
];

export function PlatformAdminView({
  initialEntitlements,
  ownerEmail,
  envConfigured,
}: PlatformAdminViewProps) {
  const router = useRouter();
  const [items, setItems] = useState<ResolvedModuleEntitlement[]>(initialEntitlements);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [presetLoading, setPresetLoading] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const handleFieldChange = (
    key: ModuleKey,
    patch: Partial<ResolvedModuleEntitlement>
  ) => {
    setItems((prev) =>
      prev.map((item) => (item.moduleKey === key ? { ...item, ...patch } : item))
    );
  };

  const handleSaveModule = async (item: ResolvedModuleEntitlement) => {
    setSavingKey(item.moduleKey);
    try {
      const res = await updateModuleEntitlementAction({
        moduleKey: item.moduleKey,
        isEnabled: item.isEnabled,
        planTier: item.planTier as "starter" | "standard" | "enterprise" | "custom",
        expiresAt: item.expiresAt || null,
        notes: item.notes || null,
      });

      if (res.success) {
        showToast(`Saved ${item.name} (${item.isEnabled ? "Enabled" : "Disabled"}).`);
        router.refresh();
      } else {
        alert(res.error || "Failed to save entitlement.");
      }
    } finally {
      setSavingKey(null);
    }
  };

  const handleQuickToggle = async (item: ResolvedModuleEntitlement) => {
    if (item.moduleKey === "settings") return;
    const nextEnabled = !item.isEnabled;
    handleFieldChange(item.moduleKey, {
      isEnabled: nextEnabled,
      effectivelyEnabled: nextEnabled && !item.isExpired,
    });

    setSavingKey(item.moduleKey);
    try {
      const res = await updateModuleEntitlementAction({
        moduleKey: item.moduleKey,
        isEnabled: nextEnabled,
        planTier: item.planTier as "starter" | "standard" | "enterprise" | "custom",
        expiresAt: item.expiresAt || null,
        notes: item.notes || null,
      });

      if (res.success) {
        showToast(`${item.name} ${nextEnabled ? "activated" : "deactivated"} immediately.`);
        router.refresh();
      } else {
        // Revert on failure
        handleFieldChange(item.moduleKey, {
          isEnabled: item.isEnabled,
          effectivelyEnabled: item.effectivelyEnabled,
        });
        alert(res.error || "Failed to toggle module.");
      }
    } finally {
      setSavingKey(null);
    }
  };

  const handleApplyPreset = async (preset: (typeof SUBSCRIPTION_PRESETS)[number]) => {
    if (
      !window.confirm(
        `Apply "${preset.name}" preset? This will immediately enable ${preset.modules.length} modules and disable all others for this client workspace.`
      )
    ) {
      return;
    }

    setPresetLoading(preset.id);
    try {
      const res = await applyModulePresetAction({
        enabledModules: preset.modules,
        planTier: preset.planTier,
        notes: `Preset applied: ${preset.name}`,
      });

      if (res.success) {
        const set = new Set(preset.modules);
        setItems((prev) =>
          prev.map((item) => {
            const enabled = item.moduleKey === "settings" ? true : set.has(item.moduleKey);
            return {
              ...item,
              isEnabled: enabled,
              effectivelyEnabled: enabled && !item.isExpired,
              planTier: preset.planTier,
            };
          })
        );
        showToast(`Applied "${preset.name}" subscription bundle.`);
        router.refresh();
      } else {
        alert(res.error || "Failed to apply preset.");
      }
    } finally {
      setPresetLoading(null);
    }
  };

  const activeCount = items.filter((i) => i.effectivelyEnabled).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-[#E3E9E5]">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
              Platform Owner — Module Entitlements
            </h1>
            <Badge variant="primary" dot>
              Owner Only
            </Badge>
          </div>
          <p className="text-xs text-[#4B5563] mt-0.5">
            Privately assign, toggle, or schedule expiration for SaaS modules on this client deployment.
            Changes take effect immediately without redeploying.
          </p>
        </div>

        <div className="text-xs font-semibold text-slate-700 bg-white px-3.5 py-2 rounded-nested border border-[#E3E9E5]">
          Signed in as Owner: <span className="font-mono text-[#00993F]">{ownerEmail}</span>
        </div>
      </div>

      {/* Toast */}
      {toast && (
        <div className="p-3 rounded-nested bg-[#EDF9F1] border border-[#ADE4C1] text-xs font-bold text-[#00682B] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-[#00993F] shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* Security Configuration Notice */}
      {!envConfigured ? (
        <div className="p-4 rounded-card bg-[#FFF8D6] border border-[#FCE38A] text-xs flex items-start gap-3">
          <AlertTriangle className="w-4 h-4 text-[#785608] shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-extrabold text-[#785608]">
              Set RAFIKI_PLATFORM_OWNER_EMAILS in Vercel Before Client Deployment
            </p>
            <p className="text-[#4B5563]">
              You are viewing this console in local development fallback mode. In production,{" "}
              <code className="font-mono bg-white px-1.5 py-0.5 rounded border border-[#FCE38A]">
                /platform-admin
              </code>{" "}
              is <strong>locked by default</strong> unless{" "}
              <code className="font-mono bg-white px-1.5 py-0.5 rounded border border-[#FCE38A]">
                RAFIKI_PLATFORM_OWNER_EMAILS=you@rafikiwaste.co.ke
              </code>{" "}
              is set in the client&apos;s Vercel Environment Variables.
            </p>
          </div>
        </div>
      ) : (
        <div className="p-3.5 rounded-card bg-[#EDF9F1] border border-[#ADE4C1] text-xs flex items-center gap-2.5 text-[#00682B] font-semibold">
          <ShieldCheck className="w-4 h-4 text-[#00993F] shrink-0" />
          <span>
            Protected by server-side <code className="font-mono">RAFIKI_PLATFORM_OWNER_EMAILS</code>{" "}
            allowlist. Client admins cannot access this page. ({activeCount} of {items.length}{" "}
            modules currently active)
          </span>
        </div>
      )}

      {/* One-Click Subscription Presets */}
      <div className="bg-white rounded-card p-5 border border-[#E3E9E5] shadow-card-elevated space-y-3">
        <div className="flex items-center gap-2 text-xs font-extrabold text-slate-900">
          <Sparkles className="w-4 h-4 text-[#00993F]" />
          <span>Quick Client Subscription Bundles</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {SUBSCRIPTION_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              disabled={presetLoading !== null}
              onClick={() => handleApplyPreset(preset)}
              className="text-left p-3 rounded-nested bg-[#F6F8F7] hover:bg-[#EDF9F1] border border-[#E3E9E5] hover:border-[#ADE4C1] transition-all cursor-pointer disabled:opacity-50"
            >
              <div className="text-xs font-extrabold text-slate-900 flex items-center justify-between gap-1">
                <span>{preset.name}</span>
                {presetLoading === preset.id && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#00993F]" />
                )}
              </div>
              <p className="text-[11px] text-[#4B5563] mt-0.5">{preset.description}</p>
            </button>
          ))}
        </div>
      </div>

      {/* Individual Module Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {items.map((item) => {
          const isSettings = item.moduleKey === "settings";
          const isSaving = savingKey === item.moduleKey;

          return (
            <div
              key={item.moduleKey}
              className={`bg-white rounded-card p-5 border shadow-card-elevated transition-all ${
                item.effectivelyEnabled
                  ? "border-[#ADE4C1]"
                  : "border-[#E3E9E5] opacity-85"
              }`}
            >
              {/* Top Row */}
              <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#F0F4F2]">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-extrabold text-slate-900">{item.name}</h3>
                    <Badge
                      variant={
                        item.isExpired
                          ? "danger"
                          : item.effectivelyEnabled
                          ? "primary"
                          : "neutral"
                      }
                      dot
                    >
                      {item.isExpired
                        ? "Expired"
                        : item.effectivelyEnabled
                        ? "Active"
                        : "Disabled"}
                    </Badge>
                  </div>
                  <p className="text-[11px] text-[#4B5563] mt-1">{item.description}</p>
                </div>

                {/* Instant Toggle Switch */}
                {isSettings ? (
                  <span
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#F0F4F2] text-[10px] font-bold text-slate-600 shrink-0"
                    title="Workspace Settings is always required"
                  >
                    <Lock className="w-3 h-3" /> Required
                  </span>
                ) : (
                  <button
                    type="button"
                    role="switch"
                    aria-checked={item.isEnabled}
                    disabled={isSaving}
                    onClick={() => handleQuickToggle(item)}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus:outline-none ${
                      item.isEnabled ? "bg-[#00993F]" : "bg-slate-300"
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
                        item.isEnabled ? "translate-x-5" : "translate-x-0"
                      }`}
                    />
                  </button>
                )}
              </div>

              {/* Config Fields */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4 text-xs">
                <div>
                  <label className="font-bold text-[#4B5563] block mb-1">Plan Tier</label>
                  <select
                    value={item.planTier}
                    onChange={(e) =>
                      handleFieldChange(item.moduleKey, { planTier: e.target.value })
                    }
                    className="w-full p-2 rounded-nested border border-[#E3E9E5] bg-white focus:outline-none focus:border-[#00993F]"
                  >
                    <option value="starter">Starter</option>
                    <option value="standard">Standard</option>
                    <option value="enterprise">Enterprise</option>
                    <option value="custom">Custom</option>
                  </select>
                </div>

                <div>
                  <label className="font-bold text-[#4B5563] flex items-center gap-1 mb-1">
                    <Calendar className="w-3 h-3" /> Expiry Date (Optional)
                  </label>
                  <input
                    type="date"
                    value={item.expiresAt || ""}
                    onChange={(e) =>
                      handleFieldChange(item.moduleKey, {
                        expiresAt: e.target.value || null,
                      })
                    }
                    className="w-full p-2 rounded-nested border border-[#E3E9E5] focus:outline-none focus:border-[#00993F]"
                  />
                </div>
              </div>

              <div className="mt-3 text-xs">
                <label className="font-bold text-[#4B5563] block mb-1">
                  Internal Licensing Notes
                </label>
                <input
                  type="text"
                  placeholder="e.g. Annual contract — paid via Invoice #2026-01"
                  value={item.notes || ""}
                  onChange={(e) =>
                    handleFieldChange(item.moduleKey, { notes: e.target.value })
                  }
                  className="w-full p-2 rounded-nested border border-[#E3E9E5] focus:outline-none focus:border-[#00993F]"
                />
              </div>

              {/* Footer */}
              <div className="mt-4 pt-3 border-t border-[#F0F4F2] flex items-center justify-between gap-2">
                <span className="text-[10px] text-[#6B7280] truncate">
                  {item.updatedAt
                    ? `Updated ${formatDateTime(item.updatedAt)}${
                        item.updatedByEmail ? ` by ${item.updatedByEmail}` : ""
                      }`
                    : "Default workspace state"}
                </span>

                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => handleSaveModule(item)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-nested bg-[#EDF9F1] hover:bg-[#D3F3DE] border border-[#ADE4C1] text-[11px] font-bold text-[#00682B] transition-colors cursor-pointer disabled:opacity-50 shrink-0"
                >
                  {isSaving ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Save className="w-3 h-3" />
                  )}
                  <span>Save</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
