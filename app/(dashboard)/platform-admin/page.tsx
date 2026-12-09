import React from "react";
import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/server";
import {
  getWorkspaceEntitlements,
  isPlatformOwner,
  isPlatformOwnerEnvConfigured,
} from "@/lib/modules/server";
import { PlatformAdminView } from "@/components/platform/platform-admin-view";

export const dynamic = "force-dynamic";

export default async function PlatformAdminPage() {
  const user = await getCurrentUser();

  if (!user) {
    notFound();
  }

  if (!isPlatformOwner(user.email, user.isAdmin)) {
    // In production, return 404 so client users & client admins cannot discover this route
    if (process.env.NODE_ENV === "production") {
      notFound();
    }

    // In local development, show a helpful setup notice instead of a blank-looking 404
    return (
      <div className="max-w-xl mx-auto my-10 bg-white rounded-card border border-[#FCE38A] shadow-card-elevated p-6 space-y-3">
        <h1 className="text-base font-extrabold text-[#785608]">
          Platform Owner Access Required (Local Dev Notice)
        </h1>
        <p className="text-xs text-[#4B5563] leading-relaxed">
          You are currently signed in as{" "}
          <strong className="text-slate-900">{user.fullName}</strong> (
          <code className="font-mono text-[#00993F]">{user.email}</code>, role:{" "}
          <code className="font-mono">{user.role}</code>), which is not authorized as a
          Platform Owner.
        </p>
        <div className="p-3 rounded-nested bg-[#F6F8F7] border border-[#E3E9E5] text-xs space-y-1.5">
          <p className="font-bold text-slate-800">To unlock /platform-admin:</p>
          <p className="text-[#4B5563]">
            1. Add your owner email to <code className="font-mono">.env.local</code> (and to
            each client&apos;s Vercel Environment Variables):
          </p>
          <pre className="p-2 rounded bg-slate-900 text-emerald-300 font-mono text-[11px] overflow-x-auto">
            RAFIKI_PLATFORM_OWNER_EMAILS={user.email}
          </pre>
          <p className="text-[#4B5563]">
            2. Restart <code className="font-mono">npm run dev</code> (or sign in as a{" "}
            <code className="font-mono">super_admin</code> account locally).
          </p>
        </div>
      </div>
    );
  }

  const { entitlements } = await getWorkspaceEntitlements();

  return (
    <PlatformAdminView
      initialEntitlements={entitlements}
      ownerEmail={user.email}
      envConfigured={isPlatformOwnerEnvConfigured()}
    />
  );
}
