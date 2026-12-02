"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Wrench,
  Search,
  Calendar,
  ShieldCheck,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { formatDate } from "@/lib/utils";
import { updateVehicleComplianceAction } from "@/server/actions/fleet";
import type { Vehicle } from "@/server/db/schema";

type VehicleStatus =
  | "active"
  | "in_transit"
  | "maintenance"
  | "idle"
  | "decommissioned";

function getDateAlertState(dateStr: string | null): "expired" | "soon" | "ok" {
  if (!dateStr) return "ok";
  const today = new Date();
  const target = new Date(dateStr);
  const diffDays = Math.ceil((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) return "expired";
  if (diffDays <= 30) return "soon";
  return "ok";
}

interface MaintenanceViewProps {
  initialVehicles: Vehicle[];
}

export function MaintenanceView({ initialVehicles }: MaintenanceViewProps) {
  const router = useRouter();
  const [vehiclesList, setVehiclesList] = useState<Vehicle[]>(initialVehicles);
  const [filter, setFilter] = useState<"all" | "maintenance" | "renewals" | "healthy">("all");
  const [searchTerm, setSearchTerm] = useState("");

  const [selectedVehicle, setSelectedVehicle] = useState<Vehicle | null>(null);
  const [nextStatus, setNextStatus] = useState<VehicleStatus>("active");
  const [insuranceDate, setInsuranceDate] = useState("");
  const [inspectionDate, setInspectionDate] = useState("");
  const [loading, setLoading] = useState(false);

  const renewalCount = useMemo(
    () =>
      vehiclesList.filter(
        (v) =>
          getDateAlertState(v.insuranceExpiryDate) !== "ok" ||
          getDateAlertState(v.inspectionExpiryDate) !== "ok"
      ).length,
    [vehiclesList]
  );

  const inMaintCount = useMemo(
    () => vehiclesList.filter((v) => v.status === "maintenance").length,
    [vehiclesList]
  );

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return vehiclesList.filter((v) => {
      const hasRenewalAlert =
        getDateAlertState(v.insuranceExpiryDate) !== "ok" ||
        getDateAlertState(v.inspectionExpiryDate) !== "ok";

      const matchesFilter =
        filter === "all" ||
        (filter === "maintenance" && v.status === "maintenance") ||
        (filter === "renewals" && hasRenewalAlert) ||
        (filter === "healthy" && v.status !== "maintenance" && !hasRenewalAlert);

      const matchesSearch =
        !q ||
        v.plateNumber.toLowerCase().includes(q) ||
        v.model.toLowerCase().includes(q) ||
        (v.assignedDriverName || "").toLowerCase().includes(q);

      return matchesFilter && matchesSearch;
    });
  }, [vehiclesList, filter, searchTerm]);

  const handleSaveUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedVehicle) return;
    setLoading(true);
    try {
      const res = await updateVehicleComplianceAction({
        vehicleId: selectedVehicle.id,
        status: nextStatus,
        insuranceExpiryDate: insuranceDate || undefined,
        inspectionExpiryDate: inspectionDate || undefined,
      });
      if (res.success && res.data) {
        const saved = res.data as Vehicle;
        setVehiclesList((prev) => prev.map((v) => (v.id === saved.id ? saved : v)));
        setSelectedVehicle(null);
        router.refresh();
      } else {
        alert(res.error || "Failed to update maintenance status.");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-[#E3E9E5]">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
            Fleet Maintenance &amp; Compliance Renewals
          </h1>
          <p className="text-xs text-[#4B5563] mt-0.5">
            Track tuk-tuks, motorbikes, and trucks under repair along with insurance and inspection renewal dates.
          </p>
        </div>

        <Badge variant={inMaintCount > 0 || renewalCount > 0 ? "amber" : "primary"} dot>
          {inMaintCount > 0 || renewalCount > 0
            ? `${inMaintCount} In Maintenance • ${renewalCount} Renewal Alerts`
            : "All Vehicles Ready"}
        </Badge>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
          {[
            { id: "all", label: `All Vehicles (${vehiclesList.length})` },
            { id: "maintenance", label: `In Maintenance (${inMaintCount})` },
            { id: "renewals", label: `Renewals Due (${renewalCount})` },
            { id: "healthy", label: "Ready & Compliant" },
          ].map((pill) => (
            <button
              key={pill.id}
              type="button"
              onClick={() => setFilter(pill.id as typeof filter)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                filter === pill.id
                  ? "bg-[#00993F] text-white shadow-sm"
                  : "bg-white text-[#4B5563] border border-[#E3E9E5] hover:bg-[#F0F4F2]"
              }`}
            >
              {pill.label}
            </button>
          ))}
        </div>

        <div className="relative max-w-xs w-full">
          <Search className="w-4 h-4 text-[#9CA3AF] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search plate, model, or driver..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-4 py-2 text-xs bg-white border border-[#E3E9E5] rounded-full text-[#111827] placeholder-[#9CA3AF] focus:outline-none focus:border-[#00993F]"
          />
        </div>
      </div>

      {/* Vehicle Maintenance Cards */}
      <div className="space-y-4">
        {filtered.length === 0 ? (
          <div className="p-8 rounded-card bg-white border border-[#E3E9E5] text-center text-xs text-[#9CA3AF]">
            No vehicles match this filter.
          </div>
        ) : (
          filtered.map((v) => {
            const insState = getDateAlertState(v.insuranceExpiryDate);
            const inspState = getDateAlertState(v.inspectionExpiryDate);
            const hasExpired = insState === "expired" || inspState === "expired";
            const hasSoon = insState === "soon" || inspState === "soon";

            return (
              <div
                key={v.id}
                className={`p-5 rounded-card bg-white border shadow-card-hoverable ${
                  hasExpired
                    ? "border-red-300 ring-1 ring-red-200"
                    : hasSoon || v.status === "maintenance"
                    ? "border-[#FCE38A] ring-1 ring-[#FECA36]"
                    : "border-[#E3E9E5]"
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#F0F4F2]">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-base font-extrabold text-slate-900">
                      {v.plateNumber}
                    </span>
                    <span className="text-xs text-[#4B5563]">({v.model})</span>
                    <Badge
                      variant={
                        v.status === "maintenance"
                          ? "amber"
                          : v.status === "active"
                          ? "primary"
                          : "neutral"
                      }
                      dot
                    >
                      {v.status.replace("_", " ")}
                    </Badge>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedVehicle(v);
                      setNextStatus(v.status as VehicleStatus);
                      setInsuranceDate(v.insuranceExpiryDate || "");
                      setInspectionDate(v.inspectionExpiryDate || "");
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-nested bg-[#EDF9F1] text-[#00682B] border border-[#ADE4C1] text-xs font-bold hover:bg-[#D3F3DE] transition-colors cursor-pointer shrink-0"
                  >
                    <Wrench className="w-3.5 h-3.5" />
                    <span>Update Status &amp; Renewals</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-4 text-xs">
                  <div className="p-3 rounded-nested bg-[#F6F8F7] border border-[#E3E9E5]">
                    <span className="text-[#6B7280] flex items-center gap-1 font-medium">
                      <Calendar className="w-3.5 h-3.5" /> Insurance Expiry
                    </span>
                    <span
                      className={`font-mono text-sm font-bold block mt-0.5 ${
                        insState === "expired"
                          ? "text-red-600"
                          : insState === "soon"
                          ? "text-[#785608]"
                          : "text-slate-800"
                      }`}
                    >
                      {v.insuranceExpiryDate ? formatDate(v.insuranceExpiryDate) : "Not set"}
                    </span>
                  </div>

                  <div className="p-3 rounded-nested bg-[#F6F8F7] border border-[#E3E9E5]">
                    <span className="text-[#6B7280] flex items-center gap-1 font-medium">
                      <ShieldCheck className="w-3.5 h-3.5" /> Inspection Expiry
                    </span>
                    <span
                      className={`font-mono text-sm font-bold block mt-0.5 ${
                        inspState === "expired"
                          ? "text-red-600"
                          : inspState === "soon"
                          ? "text-[#785608]"
                          : "text-slate-800"
                      }`}
                    >
                      {v.inspectionExpiryDate ? formatDate(v.inspectionExpiryDate) : "Not set"}
                    </span>
                  </div>

                  <div className="p-3 rounded-nested bg-[#F6F8F7] border border-[#E3E9E5]">
                    <span className="text-[#6B7280] block font-medium">Assigned Driver / Rider</span>
                    <span className="text-xs font-bold text-slate-800 block mt-0.5">
                      {v.assignedDriverName || "Unassigned"}
                    </span>
                    <span className="text-[11px] text-[#4B5563] block">
                      {v.assignedDriverPhone || "—"}
                    </span>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Update Status & Renewals Modal */}
      {selectedVehicle && (
        <div
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setSelectedVehicle(null)}
        >
          <div
            className="bg-white rounded-card max-w-md w-full p-6 shadow-modal border border-[#E3E9E5]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#F0F4F2]">
              <h3 className="text-sm font-extrabold text-slate-900">
                Update Maintenance — {selectedVehicle.plateNumber}
              </h3>
              <button
                type="button"
                onClick={() => setSelectedVehicle(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveUpdate} className="mt-4 space-y-3.5 text-xs">
              <div>
                <label className="font-bold text-[#4B5563] block mb-1">Operational Status *</label>
                <select
                  value={nextStatus}
                  onChange={(e) => setNextStatus(e.target.value as VehicleStatus)}
                  className="w-full p-2.5 rounded-nested border border-[#E3E9E5] bg-white focus:outline-none focus:border-[#00993F]"
                >
                  <option value="active">Active (Ready for Dispatch)</option>
                  <option value="in_transit">In Transit</option>
                  <option value="maintenance">In Maintenance / Repair</option>
                  <option value="idle">Idle</option>
                  <option value="decommissioned">Decommissioned</option>
                </select>
              </div>

              <div>
                <label className="font-bold text-[#4B5563] block mb-1">
                  Insurance Expiry Date
                </label>
                <input
                  type="date"
                  value={insuranceDate}
                  onChange={(e) => setInsuranceDate(e.target.value)}
                  className="w-full p-2.5 rounded-nested border border-[#E3E9E5] focus:outline-none focus:border-[#00993F]"
                />
              </div>

              <div>
                <label className="font-bold text-[#4B5563] block mb-1">
                  Statutory Inspection Expiry Date
                </label>
                <input
                  type="date"
                  value={inspectionDate}
                  onChange={(e) => setInspectionDate(e.target.value)}
                  className="w-full p-2.5 rounded-nested border border-[#E3E9E5] focus:outline-none focus:border-[#00993F]"
                />
              </div>

              <div className="pt-3 flex items-center justify-end gap-2 border-t border-[#F0F4F2]">
                <button
                  type="button"
                  onClick={() => setSelectedVehicle(null)}
                  className="px-4 py-2 text-xs font-semibold text-[#4B5563] hover:bg-[#F0F4F2] rounded-nested cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-4 py-2 text-xs font-bold bg-[#00993F] text-white rounded-nested hover:bg-[#008235] transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {loading ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
