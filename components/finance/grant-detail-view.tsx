"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Banknote,
  Calendar,
  CheckCircle2,
  Clock,
  DollarSign,
  FolderKanban,
  History,
  Mail,
  Phone,
  Recycle,
  Trash2,
  TrendingDown,
  Users,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { formatCurrency, formatDate, formatDateTime } from "@/lib/utils";
import {
  recordGrantDisbursementAction,
  updateGrantStatusAction,
  deleteGrantAction,
} from "@/server/actions/grants";
import type {
  Project,
  GrantDisbursement,
  GrantAuditLog,
  Expense,
} from "@/server/db/schema";

type GrantStatus = "active" | "completed" | "on_hold" | "pending" | "planning";

interface GrantDetailViewProps {
  grant: Project;
  disbursements: GrantDisbursement[];
  auditLogs: GrantAuditLog[];
  linkedExpenses: Expense[];
  receivedTotal: number;
  budgetTotal: number;
  outstandingTotal: number;
  receivedPct: number;
}

export function GrantDetailView({
  grant,
  disbursements,
  auditLogs,
  linkedExpenses,
  receivedTotal,
  budgetTotal,
  outstandingTotal,
  receivedPct,
}: GrantDetailViewProps) {
  const router = useRouter();
  const cur = grant.currency || "KES";

  const [statusLoading, setStatusLoading] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Record Fund Receipt Modal
  const [isFundModalOpen, setIsFundModalOpen] = useState(false);
  const [fundAmount, setFundAmount] = useState("");
  const [fundDate, setFundDate] = useState(() => new Date().toISOString().split("T")[0]);
  const [fundMethod, setFundMethod] = useState("Bank Wire / SWIFT");
  const [fundRef, setFundRef] = useState("");
  const [fundNotes, setFundNotes] = useState("");
  const [fundLoading, setFundLoading] = useState(false);
  const [fundError, setFundError] = useState<string | null>(null);

  const targetTon = parseFloat(grant.targetTonnage || "0");
  const recoveredTon = parseFloat(grant.recoveredTonnage || "0");
  const recoveryPct =
    targetTon > 0 ? Math.min(Math.round((recoveredTon / targetTon) * 100), 100) : 0;

  const totalLinkedExpenses = linkedExpenses.reduce(
    (sum, e) => sum + parseFloat(e.amount || "0"),
    0
  );

  const handleStatusChange = async (nextStatus: GrantStatus) => {
    setStatusLoading(true);
    try {
      const res = await updateGrantStatusAction({
        grantId: grant.id,
        status: nextStatus,
      });
      if (res.success) {
        router.refresh();
      } else {
        alert(res.error || "Failed to update status.");
      }
    } finally {
      setStatusLoading(false);
    }
  };

  const handleRecordFunds = async (e: React.FormEvent) => {
    e.preventDefault();
    setFundError(null);
    const amt = parseFloat(fundAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setFundError("Enter a valid positive amount.");
      return;
    }

    setFundLoading(true);
    try {
      const res = await recordGrantDisbursementAction({
        grantId: grant.id,
        amount: amt,
        receivedDate: fundDate,
        paymentMethod: fundMethod,
        paymentReference: fundRef.trim() || undefined,
        notes: fundNotes.trim() || undefined,
      });

      if (res.success) {
        setIsFundModalOpen(false);
        setFundAmount("");
        setFundRef("");
        setFundNotes("");
        router.refresh();
      } else {
        setFundError(res.error || "Failed to record funds.");
      }
    } finally {
      setFundLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!window.confirm(`Archive donor grant ${grant.projectCode} (${grant.name})?`)) {
      return;
    }
    setDeleting(true);
    try {
      const res = await deleteGrantAction({ grantId: grant.id });
      if (res.success) {
        router.push("/finance/grants");
        router.refresh();
      } else {
        alert(res.error || "Failed to archive grant.");
      }
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Back Navigation */}
      <div>
        <Link
          href="/finance/grants"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#4B5563] hover:text-[#00993F] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Donor Grants</span>
        </Link>
      </div>

      {/* Header */}
      <div className="bg-white rounded-card p-6 border border-[#E3E9E5] shadow-card-elevated">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 pb-5 border-b border-[#F0F4F2]">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-bold text-[#00993F] bg-[#EDF9F1] px-2.5 py-0.5 rounded-full border border-[#ADE4C1]">
                {grant.projectCode}
              </span>
              <Badge
                variant={
                  grant.status === "active"
                    ? "primary"
                    : grant.status === "completed"
                    ? "cyan"
                    : "amber"
                }
                dot
              >
                {grant.status.replace("_", " ")}
              </Badge>
              <span className="text-xs text-[#6B7280] flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5" />
                {formatDate(grant.startDate)} — {formatDate(grant.endDate)}
              </span>
            </div>

            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
              {grant.name}
            </h1>
            <p className="text-xs font-semibold text-[#08A6BA]">
              Donor / NGO Partner: {grant.donorPartner}
            </p>
            {grant.description && (
              <p className="text-xs text-[#4B5563] max-w-2xl leading-relaxed">
                {grant.description}
              </p>
            )}
          </div>

          {/* Controls */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <select
              aria-label="Update grant status"
              value={grant.status}
              disabled={statusLoading}
              onChange={(e) => handleStatusChange(e.target.value as GrantStatus)}
              className="px-3 py-2 rounded-nested border border-[#E3E9E5] bg-[#F6F8F7] text-xs font-bold text-slate-800 focus:outline-none focus:border-[#00993F]"
            >
              <option value="active">Status: Active</option>
              <option value="pending">Status: Pending</option>
              <option value="on_hold">Status: On Hold</option>
              <option value="completed">Status: Completed</option>
              <option value="planning">Status: Planning</option>
            </select>

            <button
              type="button"
              onClick={() => {
                setFundError(null);
                setIsFundModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-nested bg-[#00993F] text-white text-xs font-bold shadow-sm hover:bg-[#008235] transition-colors cursor-pointer"
            >
              <Banknote className="w-4 h-4" />
              <span>Record Funds Received</span>
            </button>

            <button
              type="button"
              onClick={handleDelete}
              disabled={deleting}
              className="p-2 rounded-nested border border-red-200 text-red-600 hover:bg-red-50 transition-colors disabled:opacity-50 cursor-pointer"
              title="Archive grant"
              aria-label="Archive grant"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Financial Summary Tiles */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-5 text-xs">
          <div className="p-4 rounded-nested bg-[#F6F8F7] border border-[#E3E9E5]">
            <span className="text-[#6B7280] flex items-center gap-1.5 font-medium">
              <DollarSign className="w-3.5 h-3.5" /> Budgeted Grant
            </span>
            <span className="font-mono text-lg font-extrabold text-slate-900 mt-1 block">
              {formatCurrency(budgetTotal, cur)}
            </span>
          </div>

          <div className="p-4 rounded-nested bg-[#EDF9F1] border border-[#ADE4C1]">
            <span className="text-[#00682B] flex items-center gap-1.5 font-medium">
              <CheckCircle2 className="w-3.5 h-3.5" /> Received ({receivedPct}%)
            </span>
            <span className="font-mono text-lg font-extrabold text-[#00682B] mt-1 block">
              {formatCurrency(receivedTotal, cur)}
            </span>
          </div>

          <div className="p-4 rounded-nested bg-[#FFF8D6]/60 border border-[#FCE38A]">
            <span className="text-[#785608] flex items-center gap-1.5 font-medium">
              <Clock className="w-3.5 h-3.5" /> Outstanding Balance
            </span>
            <span className="font-mono text-lg font-extrabold text-[#785608] mt-1 block">
              {formatCurrency(outstandingTotal, cur)}
            </span>
          </div>

          <div className="p-4 rounded-nested bg-[#EEFBFD] border border-[#B6EEF5]">
            <span className="text-[#056E7C] flex items-center gap-1.5 font-medium">
              <TrendingDown className="w-3.5 h-3.5" /> Linked Project OPEX
            </span>
            <span className="font-mono text-lg font-extrabold text-[#056E7C] mt-1 block">
              {formatCurrency(totalLinkedExpenses, cur)}
            </span>
          </div>
        </div>

        {/* Progress Bars & Metadata */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mt-5">
          <div className="p-4 rounded-nested bg-[#F6F8F7] border border-[#E3E9E5] text-xs">
            <div className="flex justify-between font-bold mb-1.5">
              <span className="text-slate-800">Funding Receipt Progress</span>
              <span className="font-mono text-[#00993F]">{receivedPct}%</span>
            </div>
            <div className="w-full bg-[#E3E9E5] h-2.5 rounded-full overflow-hidden">
              <div
                className="bg-[#00993F] h-full rounded-full transition-all"
                style={{ width: `${receivedPct}%` }}
              />
            </div>
            <p className="text-[11px] text-[#6B7280] mt-1.5">
              {disbursements.length} historical{" "}
              {disbursements.length === 1 ? "tranche" : "tranches"} recorded in ledger.
            </p>
          </div>

          <div className="p-4 rounded-nested bg-[#F6F8F7] border border-[#E3E9E5] text-xs">
            <div className="flex justify-between font-bold mb-1.5">
              <span className="text-slate-800 flex items-center gap-1.5">
                <Recycle className="w-3.5 h-3.5 text-[#08A6BA]" /> Recovery Impact Milestone
              </span>
              <span className="font-mono text-[#08A6BA]">
                {recoveredTon} t / {targetTon} t ({recoveryPct}%)
              </span>
            </div>
            <div className="w-full bg-[#E3E9E5] h-2.5 rounded-full overflow-hidden">
              <div
                className="bg-[#08A6BA] h-full rounded-full transition-all"
                style={{ width: `${recoveryPct}%` }}
              />
            </div>
            <div className="flex flex-wrap gap-4 text-[11px] text-[#4B5563] mt-2">
              {grant.beneficiariesCount && (
                <span className="inline-flex items-center gap-1">
                  <Users className="w-3 h-3 text-[#00993F]" /> {grant.beneficiariesCount}
                </span>
              )}
              {grant.donorContactEmail && (
                <span className="inline-flex items-center gap-1">
                  <Mail className="w-3 h-3 text-[#00993F]" /> {grant.donorContactEmail}
                </span>
              )}
              {grant.donorContactPhone && (
                <span className="inline-flex items-center gap-1">
                  <Phone className="w-3 h-3 text-[#00993F]" /> {grant.donorContactPhone}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Historical Fund Receipts Table */}
      <div className="bg-white rounded-card border border-[#E3E9E5] shadow-card-elevated overflow-hidden">
        <div className="px-6 py-4 border-b border-[#F0F4F2] flex items-center justify-between">
          <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
            <Banknote className="w-4 h-4 text-[#00993F]" />
            <span>Fund Receipts &amp; Disbursement History ({disbursements.length})</span>
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F6F8F7] border-b border-[#E3E9E5]">
              <tr className="text-[#4B5563] font-semibold">
                <th className="py-3 px-4">Receipt #</th>
                <th className="py-3 px-4">Date Received</th>
                <th className="py-3 px-4">Payment Channel</th>
                <th className="py-3 px-4">Reference</th>
                <th className="py-3 px-4">Recorded By</th>
                <th className="py-3 px-4">Notes</th>
                <th className="py-3 px-4 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0F4F2]">
              {disbursements.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-[#9CA3AF]">
                    No individual tranche receipts recorded yet. Click &quot;Record Funds Received&quot; to log the first receipt.
                  </td>
                </tr>
              ) : (
                disbursements.map((d) => (
                  <tr key={d.id} className="hover:bg-[#F6F8F7] transition-colors">
                    <td className="py-3.5 px-4 font-mono font-bold text-slate-900">
                      {d.receiptNumber}
                    </td>
                    <td className="py-3.5 px-4 text-[#4B5563]">{formatDate(d.receivedDate)}</td>
                    <td className="py-3.5 px-4 font-medium text-slate-800">{d.paymentMethod}</td>
                    <td className="py-3.5 px-4 font-mono text-[11px] text-[#4B5563]">
                      {d.paymentReference || "—"}
                    </td>
                    <td className="py-3.5 px-4 text-[#4B5563]">{d.recordedByName || "Staff"}</td>
                    <td className="py-3.5 px-4 text-[#4B5563] max-w-xs truncate">
                      {d.notes || "—"}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono font-extrabold text-[#00993F]">
                      +{formatCurrency(d.amount, d.currency || cur)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Audit & Status History Timeline */}
      <div className="bg-white rounded-card p-6 border border-[#E3E9E5] shadow-card-elevated">
        <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2 pb-3 border-b border-[#F0F4F2]">
          <History className="w-4 h-4 text-[#00993F]" />
          <span>Audit &amp; Status Change History ({auditLogs.length})</span>
        </h2>

        <div className="mt-4 space-y-3">
          {auditLogs.length === 0 ? (
            <p className="text-xs text-[#9CA3AF] py-2">
              Audit events will appear here whenever funds are received, details are edited, or grant status changes.
            </p>
          ) : (
            auditLogs.map((log) => (
              <div
                key={log.id}
                className="p-3.5 rounded-nested bg-[#F6F8F7] border border-[#E3E9E5] text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge
                      variant={
                        log.action === "funds_received"
                          ? "primary"
                          : log.action === "status_changed"
                          ? "cyan"
                          : "neutral"
                      }
                    >
                      {log.action.replace(/_/g, " ")}
                    </Badge>
                    <span className="font-semibold text-slate-700">
                      by {log.performedByName || "System"}
                    </span>
                  </div>
                  <p className="text-slate-800">{log.summary}</p>
                </div>

                <span className="text-[11px] font-mono text-[#6B7280] shrink-0">
                  {formatDateTime(log.createdAt)}
                </span>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Record Funds Modal */}
      {isFundModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setIsFundModalOpen(false)}
        >
          <div
            className="bg-white rounded-card max-w-md w-full p-6 shadow-modal border border-[#E3E9E5]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#F0F4F2]">
              <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                <Banknote className="w-4 h-4 text-[#00993F]" />
                Record Grant Funds Received
              </h3>
              <button
                type="button"
                onClick={() => setIsFundModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {fundError && (
              <div className="mt-3 p-2.5 rounded-nested bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
                {fundError}
              </div>
            )}

            <form onSubmit={handleRecordFunds} className="mt-4 space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-[#4B5563] block mb-1">
                    Amount ({cur}) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="1"
                    required
                    placeholder="500000"
                    value={fundAmount}
                    onChange={(e) => setFundAmount(e.target.value)}
                    className="w-full p-2.5 rounded-nested border border-[#E3E9E5] font-mono focus:outline-none focus:border-[#00993F]"
                  />
                </div>
                <div>
                  <label className="font-bold text-[#4B5563] block mb-1">Date Received *</label>
                  <input
                    type="date"
                    required
                    value={fundDate}
                    onChange={(e) => setFundDate(e.target.value)}
                    className="w-full p-2.5 rounded-nested border border-[#E3E9E5] focus:outline-none focus:border-[#00993F]"
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-[#4B5563] block mb-1">Payment Channel *</label>
                <select
                  value={fundMethod}
                  onChange={(e) => setFundMethod(e.target.value)}
                  className="w-full p-2.5 rounded-nested border border-[#E3E9E5] bg-white focus:outline-none focus:border-[#00993F]"
                >
                  <option value="Bank Wire / SWIFT">Bank Wire / SWIFT</option>
                  <option value="Donor Treasury Transfer">Donor Treasury Transfer</option>
                  <option value="M-Pesa Business Till">M-Pesa Business Till</option>
                  <option value="Cheque Deposit">Cheque Deposit</option>
                </select>
              </div>

              <div>
                <label className="font-bold text-[#4B5563] block mb-1">Reference Code</label>
                <input
                  type="text"
                  placeholder="e.g. SWIFT-2026-TR02"
                  value={fundRef}
                  onChange={(e) => setFundRef(e.target.value)}
                  className="w-full p-2.5 rounded-nested border border-[#E3E9E5] font-mono focus:outline-none focus:border-[#00993F]"
                />
              </div>

              <div>
                <label className="font-bold text-[#4B5563] block mb-1">Notes</label>
                <textarea
                  rows={2}
                  placeholder="Tranche details or milestone notes"
                  value={fundNotes}
                  onChange={(e) => setFundNotes(e.target.value)}
                  className="w-full p-2.5 rounded-nested border border-[#E3E9E5] focus:outline-none focus:border-[#00993F]"
                />
              </div>

              <div className="pt-3 flex items-center justify-end gap-2 border-t border-[#F0F4F2]">
                <button
                  type="button"
                  onClick={() => setIsFundModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-[#4B5563] hover:bg-[#F0F4F2] rounded-nested cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={fundLoading}
                  className="px-4 py-2 text-xs font-bold bg-[#00993F] text-white rounded-nested hover:bg-[#008235] transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {fundLoading ? "Saving..." : "Save Fund Receipt"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
