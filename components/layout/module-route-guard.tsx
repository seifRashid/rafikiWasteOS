"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Lock, ArrowLeft } from "lucide-react";
import {
  getModuleForPath,
  isModuleEnabled,
  resolveEnabledModules,
  SAAS_MODULES,
  type ModuleKey,
} from "@/lib/modules/registry";

interface ModuleRouteGuardProps {
  enabledModules?: ModuleKey[];
  children: React.ReactNode;
}

export function ModuleRouteGuard({ enabledModules, children }: ModuleRouteGuardProps) {
  const pathname = usePathname();
  const activeSet = resolveEnabledModules(enabledModules);
  const matchedModule = getModuleForPath(pathname);

  if (matchedModule && !isModuleEnabled(activeSet, matchedModule)) {
    const modDef = SAAS_MODULES[matchedModule];
    return (
      <div className="max-w-lg mx-auto my-12 bg-white rounded-card border border-[#E3E9E5] shadow-card-elevated p-8 text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-[#FFF8D6] border border-[#FCE38A] text-[#785608] flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6" />
        </div>
        <div className="space-y-1.5">
          <h2 className="text-lg font-extrabold text-slate-900">
            {modDef.name} Module Not Activated
          </h2>
          <p className="text-xs text-[#4B5563] leading-relaxed">
            This module is not included in your current Rafiki WasteOS subscription. Contact your
            Rafiki WasteOS account manager to activate{" "}
            <strong className="text-slate-800">{modDef.name}</strong> for your workspace.
          </p>
        </div>
        <div className="pt-2">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-nested bg-[#00993F] text-white text-xs font-bold hover:bg-[#008235] transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Return to Dashboard</span>
          </Link>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
