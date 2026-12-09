import {
  pgTable,
  uuid,
  varchar,
  boolean,
  date,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

export const workspaceModuleEntitlements = pgTable("workspace_module_entitlements", {
  id: uuid("id").defaultRandom().primaryKey(),
  moduleKey: varchar("module_key", { length: 32 }).unique().notNull(),
  isEnabled: boolean("is_enabled").default(true).notNull(),
  planTier: varchar("plan_tier", { length: 32 }).default("standard").notNull(), // starter | standard | enterprise | custom
  expiresAt: date("expires_at"),
  notes: text("notes"),
  updatedByEmail: varchar("updated_by_email", { length: 255 }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export type WorkspaceModuleEntitlement = typeof workspaceModuleEntitlements.$inferSelect;
export type NewWorkspaceModuleEntitlement = typeof workspaceModuleEntitlements.$inferInsert;
