import React from "react";
import { Sidebar } from "./sidebar";
import { Header } from "./header";
import { MobileNav } from "./mobile-nav";
import { MobileDrawer } from "./mobile-drawer";
import { MobileNavProvider } from "./mobile-nav-context";
import { ModuleRouteGuard } from "./module-route-guard";

import type { FullUserProfile } from "@/lib/auth/server";
import type { HeaderTelemetry } from "@/server/db/queries";
import type { ModuleKey } from "@/lib/modules/registry";

interface AppShellProps {
  children: React.ReactNode;
  currentUser?: FullUserProfile;
  telemetry?: HeaderTelemetry;
  enabledModules?: ModuleKey[];
}

export function AppShell({
  children,
  currentUser,
  telemetry,
  enabledModules,
}: AppShellProps) {
  return (
    <MobileNavProvider>
      <div className="min-h-screen bg-[#F6F8F7] flex flex-col md:flex-row antialiased">
        {/* Desktop Sidebar (hidden on mobile) */}
        <Sidebar
          className="hidden md:flex"
          currentUser={currentUser}
          enabledModules={enabledModules}
        />

        {/* Mobile Slide-over Drawer */}
        <MobileDrawer currentUser={currentUser} enabledModules={enabledModules} />

        {/* Main Content Area */}
        <div className="flex-1 flex flex-col min-w-0 pb-16 md:pb-0">
          <Header currentUser={currentUser} telemetry={telemetry} />
          <main className="flex-1 p-4 md:p-6 lg:p-8 max-w-7xl w-full mx-auto">
            <ModuleRouteGuard enabledModules={enabledModules}>{children}</ModuleRouteGuard>
          </main>
        </div>

        {/* Mobile Bottom Navigation */}
        <MobileNav />
      </div>
    </MobileNavProvider>
  );
}
