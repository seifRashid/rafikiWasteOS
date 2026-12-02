"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  FolderKanban,
  Plus,
  Search,
  DollarSign,
  TrendingUp,
  Clock,
  CheckCircle2,
  PauseCircle,
  Calendar,
  ArrowRight,
  Banknote,
  Edit3,
  Download,
  X,
  Layers,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { StatCard } from "@/components/ui/stat-card";
import { formatCurrency, formatDate } from "@/lib/utils";
import {
  createGrantAction,
  updateGrantAction,
  recordGrantDisbursementAction,
} from "@/server/actions/grants";
import type { GrantWithDisbursements } from "@/server/db/queries";

type GrantStatus = "active" | "completed" | "on_hold" | "pending" | "planning";

const STATUS_META: Record<
  GrantStatus,
  { label: string; badge: "primary" | "cyan" | "amber" | "neutral" }
> = {
  active: { label: "Active", badge: "primary" },
  completed: { label: "Completed", badge: "cyan" },
  on_hold: { label: "On Hold", badge: "amber" },
  pending: { label: "Pending", badge: "amber" },
  planning: { label: "Planning", badge: "neutral" },
};

interface GrantsViewProps {
  initialGrants: GrantWithDisbursements[];
}

export function GrantsView({ initialGrants }: GrantsViewProps) {
  const router = useRouter();
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [searchTerm, setSearchTerm] = useState("");

  // Create / Edit Grant Modal
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingGrant, setEditingGrant] = useState<GrantWithDisbursements | null>(null);
  const [formLoading, setFormLoading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [projectCode, setProjectCode] = useState("");
  const [name, setName] = useState("");
  const [donorPartner, setDonorPartner] = useState("");
  const [description, setDescription] = useState("");
  const [donorEmail, setDonorEmail] = useState("");
  const [donorPhone, setDonorPhone] = useState("");
  const [currency, setCurrency] = useState<"KES" | "USD" | "EUR" | "GBP">("KES");
  const [budgetAmount, setBudgetAmount] = useState("");
  const [initialReceived, setInitialReceived] = useState("");
  const [targetTonnage, setTargetTonnage] = useState("0");
  const [recoveredTonnage, setRecoveredTonnage] = useState("0");
  const [startDate, setStartDate] = useState(() => new Date().toISOString().split("T")[0]);
  const [endDate, setEndDate] = useState(() => {
    const d = new Date();
    d.setFullYear(d.getFullYear() + 1);
    return d.toISOString().split("T")[0];
  });
  const [status, setStatus] = useState<GrantStatus>("active");
  const [beneficiariesCount, setBeneficiariesCount] = useState("");
  const [notes, setNotes] = useState("");

  // Record Fund Receipt Modal
  const [fundingGrant, setFundingGrant] = useState<GrantWithDisbursements | null>(null);
  const [fundAmount, setFundAmount] = useState("");
  const [fundDate, setFundDate] = useState(() => new Date().toISOString().split("T")[0]);
  const [fundMethod, setFundMethod] = useState("Bank Wire / SWIFT");
  const [fundRef, setFundRef] = useState("");
  const [fundNotes, setFundNotes] = useState("");
  const [fundLoading, setFundLoading] = useState(false);
  const [fundError, setFundError] = useState<string | null>(null);

  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = {
      all: initialGrants.length,
      active: 0,
      completed: 0,
      on_hold: 0,
      pending: 0,
      planning: 0,
    };
    initialGrants.forEach(({ grant }) => {
      counts[grant.status] = (counts[grant.status] || 0) + 1;
    });
    return counts;
  }, [initialGrants]);

  const overviewStats = useMemo(() => {
    let totalBudget = 0;
    let totalReceived = 0;
    let totalOutstanding = 0;
    initialGrants.forEach((item) => {
      totalBudget += item.budgetTotal;
      totalReceived += item.receivedTotal;
      totalOutstanding += item.outstandingTotal;
    });
    const overallPct =
      totalBudget > 0 ? Math.min(Math.round((totalReceived / totalBudget) * 1000) / 10, 100) : 0;
    return { totalBudget, totalReceived, totalOutstanding, overallPct };
  }, [initialGrants]);

  const filteredGrants = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return initialGrants.filter(({ grant }) => {
      const matchesStatus = statusFilter === "all" || grant.status === statusFilter;
      const matchesSearch =
        !q ||
        grant.name.toLowerCase().includes(q) ||
        grant.projectCode.toLowerCase().includes(q) ||
        grant.donorPartner.toLowerCase().includes(q) ||
        (grant.description || "").toLowerCase().includes(q);
      return matchesStatus && matchesSearch;
    });
  }, [initialGrants, statusFilter, searchTerm]);

  const openCreateModal = () => {
    setEditingGrant(null);
    setFormError(null);
    setProjectCode("");
    setName("");
    setDonorPartner("");
    setDescription("");
    setDonorEmail("");
    setDonorPhone("");
    setCurrency("KES");
    setBudgetAmount("");
    setInitialReceived("");
    setTargetTonnage("0");
    setRecoveredTonnage("0");
    setStartDate(new Date().toISOString().split("T")[0]);
    const nextYear = new Date();
    nextYear.setFullYear(nextYear.getFullYear() + 1);
    setEndDate(nextYear.toISOString().split("T")[0]);
    setStatus("active");
    setBeneficiariesCount("");
    setNotes("");
    setIsFormOpen(true);
  };

  const openEditModal = (item: GrantWithDisbursements) => {
    setEditingGrant(item);
    setFormError(null);
    setProjectCode(item.grant.projectCode);
    setName(item.grant.name);
    setDonorPartner(item.grant.donorPartner);
    setDescription(item.grant.description || "");
    setDonorEmail(item.grant.donorContactEmail || "");
    setDonorPhone(item.grant.donorContactPhone || "");
    setCurrency((item.grant.currency as "KES" | "USD" | "EUR" | "GBP") || "KES");
    setBudgetAmount(item.grant.budgetAmount);
    setInitialReceived("");
    setTargetTonnage(item.grant.targetTonnage || "0");
    setRecoveredTonnage(item.grant.recoveredTonnage || "0");
    setStartDate(item.grant.startDate);
    setEndDate(item.grant.endDate);
    setStatus(item.grant.status as GrantStatus);
    setBeneficiariesCount(item.grant.beneficiariesCount || "");
    setNotes(item.grant.notes || "");
    setIsFormOpen(true);
  };

  const handleSaveGrant = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const parsedBudget = parseFloat(budgetAmount);
    if (!Number.isFinite(parsedBudget) || parsedBudget <= 0) {
      setFormError("Budgeted amount must be greater than zero.");
      return;
    }

    setFormLoading(true);
    try {
      const res = editingGrant
        ? await updateGrantAction({
            grantId: editingGrant.grant.id,
            name,
            donorPartner,
            description,
            donorContactEmail: donorEmail,
            donorContactPhone: donorPhone,
            currency,
            budgetAmount: parsedBudget,
            targetTonnage: parseFloat(targetTonnage) || 0,
            recoveredTonnage: parseFloat(recoveredTonnage) || 0,
            startDate,
            endDate,
            status,
            beneficiariesCount,
            notes,
          })
        : await createGrantAction({
            projectCode: projectCode.trim() || undefined,
            name,
            donorPartner,
            description,
            donorContactEmail: donorEmail,
            donorContactPhone: donorPhone,
            currency,
            budgetAmount: parsedBudget,
            initialReceivedAmount: initialReceived ? parseFloat(initialReceived) || 0 : 0,
            targetTonnage: parseFloat(targetTonnage) || 0,
            startDate,
            endDate,
            status,
            beneficiariesCount,
            notes,
          });

      if (res.success) {
        setIsFormOpen(false);
        router.refresh();
      } else {
        setFormError(res.error || "Failed to save donor grant.");
      }
    } catch {
      setFormError("Unexpected error while saving donor grant.");
    } finally {
      setFormLoading(false);
    }
  };

  const handleRecordFunds = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fundingGrant) return;
    setFundError(null);

    const amt = parseFloat(fundAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setFundError("Please enter a valid positive receipt amount.");
      return;
    }

    setFundLoading(true);
    try {
      const res = await recordGrantDisbursementAction({
        grantId: fundingGrant.grant.id,
        amount: amt,
        receivedDate: fundDate,
        paymentMethod: fundMethod,
        paymentReference: fundRef.trim() || undefined,
        notes: fundNotes.trim() || undefined,
      });

      if (res.success) {
        setFundingGrant(null);
        setFundAmount("");
        setFundRef("");
        setFundNotes("");
        router.refresh();
      } else {
        setFundError(res.error || "Failed to record funds received.");
      }
    } catch {
      setFundError("Unexpected error while recording fund receipt.");
    } finally {
      setFundLoading(false);
    }
  };

  const handleExportCsv = () => {
    const headers = [
      "Reference Code",
      "Grant Title",
      "Donor / NGO",
      "Status",
      "Currency",
      "Budgeted Amount",
      "Funds Received",
      "Outstanding Balance",
      "% Received",
      "Start Date",
      "End Date",
    ];
    const rows = filteredGrants.map((item) => [
      item.grant.projectCode,
      `"${item.grant.name.replace(/"/g, '""')}"`,
      `"${item.grant.donorPartner.replace(/"/g, '""')}"`,
      item.grant.status,
      item.grant.currency || "KES",
      item.budgetTotal.toFixed(2),
      item.receivedTotal.toFixed(2),
      item.outstandingTotal.toFixed(2),
      `${item.receivedPct}%`,
      item.grant.startDate,
      item.grant.endDate,
    ]);
    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `rafiki-donor-grants-${new Date().toISOString().split("T")[0]}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const pills = [
    { id: "all", label: "All Grants", icon: Layers },
    { id: "active", label: "Active", icon: CheckCircle2 },
    { id: "completed", label: "Completed", icon: FolderKanban },
    { id: "on_hold", label: "On Hold", icon: PauseCircle },
    { id: "pending", label: "Pending", icon: Clock },
    { id: "planning", label: "Planning", icon: Calendar },
  ];

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-[#E3E9E5]">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
            NGO Donor Grant Management
          </h1>
          <p className="text-xs text-[#4B5563] mt-0.5">
            Register donor grants, track cumulative fund receipts, manage lifecycle statuses, and audit disbursements.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredGrants.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-nested bg-white border border-[#E3E9E5] text-xs font-semibold text-slate-700 hover:bg-[#F0F4F2] transition-colors disabled:opacity-50 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#00993F]" />
            <span>Export CSV</span>
          </button>

          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-nested bg-[#00993F] text-white text-xs font-bold shadow-sm hover:bg-[#008235] transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Register Grant</span>
          </button>
        </div>
      </div>

      {/* Overview KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Total Donor Grants"
          value={`${initialGrants.length}`}
          subtitle={`${statusCounts.active} active • ${statusCounts.completed} completed • ${
            statusCounts.on_hold + statusCounts.pending
          } hold/pending`}
          icon={<FolderKanban className="w-5 h-5" />}
          accentColor="primary"
        />

        <StatCard
          title="Total Budgeted Funds"
          value={formatCurrency(overviewStats.totalBudget, "KES", true)}
          subtitle="Committed across all grants"
          icon={<DollarSign className="w-5 h-5" />}
          accentColor="neutral"
        />

        <StatCard
          title="Total Funds Received"
          value={formatCurrency(overviewStats.totalReceived, "KES", true)}
          subtitle={`${overviewStats.overallPct}% of budgeted total`}
          icon={<TrendingUp className="w-5 h-5" />}
          accentColor="cyan"
        />

        <StatCard
          title="Outstanding Balance"
          value={formatCurrency(overviewStats.totalOutstanding, "KES", true)}
          subtitle="Remaining donor disbursements"
          icon={<Clock className="w-5 h-5" />}
          accentColor="amber"
        />
      </div>

      {/* Status Filter Pills */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
        {pills.map((pill) => {
          const Icon = pill.icon;
          const isSelected = statusFilter === pill.id;
          const count = statusCounts[pill.id] || 0;
          return (
            <button
              key={pill.id}
              type="button"
              onClick={() => setStatusFilter(pill.id)}
              className={`flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                isSelected
                  ? "bg-[#00993F] text-white shadow-sm"
                  : "bg-white text-[#4B5563] border border-[#E3E9E5] hover:bg-[#F0F4F2]"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{pill.label}</span>
              <span
                className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                  isSelected
                    ? "bg-white/20 text-white"
                    : "bg-[#F0F4F2] text-slate-700"
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative max-w-md w-full">
          <Search className="w-4 h-4 text-[#9CA3AF] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search by grant title, reference code, or donor / NGO..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-4 py-2 text-xs bg-white border border-[#E3E9E5] rounded-full text-[#111827] placeholder-[#9CA3AF] focus:outline-none focus:border-[#00993F]"
          />
        </div>
        <div className="text-xs font-medium text-[#4B5563]">
          Showing <strong>{filteredGrants.length}</strong> of {initialGrants.length} grants
        </div>
      </div>

      {/* Grants List */}
      <div className="space-y-4">
        {filteredGrants.length === 0 ? (
          <div className="p-10 rounded-card bg-white border border-[#E3E9E5] text-center text-xs text-[#9CA3AF]">
            {initialGrants.length === 0
              ? "No donor grants registered yet. Click 'Register Grant' to add your first grant."
              : "No donor grants match your current filters."}
          </div>
        ) : (
          filteredGrants.map((item) => {
            const { grant, disbursements, budgetTotal, receivedTotal, outstandingTotal, receivedPct } =
              item;
            const cur = grant.currency || "KES";
            const statusInfo = STATUS_META[(grant.status as GrantStatus) || "active"];

            return (
              <div
                key={grant.id}
                className="bg-white rounded-card p-5 sm:p-6 border border-[#E3E9E5] shadow-card-elevated hover:border-[#ADE4C1] transition-all"
              >
                {/* Top Row */}
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 pb-4 border-b border-[#F0F4F2]">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[#00993F] bg-[#EDF9F1] px-2.5 py-0.5 rounded-full border border-[#ADE4C1]">
                        {grant.projectCode}
                      </span>
                      <Badge variant={statusInfo.badge} dot>
                        {statusInfo.label}
                      </Badge>
                      <span className="text-[11px] text-[#6B7280] font-medium">
                        {formatDate(grant.startDate)} — {formatDate(grant.endDate)}
                      </span>
                    </div>
                    <Link
                      href={`/finance/grants/${grant.id}`}
                      className="block text-base font-extrabold text-slate-900 hover:text-[#00993F] transition-colors"
                    >
                      {grant.name}
                    </Link>
                    <p className="text-xs text-[#08A6BA] font-semibold">
                      Donor / NGO Partner: {grant.donorPartner}
                    </p>
                    {grant.description && (
                      <p className="text-xs text-[#4B5563] line-clamp-2 max-w-2xl">
                        {grant.description}
                      </p>
                    )}
                  </div>

                  {/* Quick Actions */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setFundError(null);
                        setFundAmount("");
                        setFundDate(new Date().toISOString().split("T")[0]);
                        setFundMethod("Bank Wire / SWIFT");
                        setFundRef("");
                        setFundNotes("");
                        setFundingGrant(item);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-nested bg-[#EDF9F1] text-[#00682B] border border-[#ADE4C1] text-xs font-bold hover:bg-[#D3F3DE] transition-colors cursor-pointer"
                    >
                      <Banknote className="w-3.5 h-3.5" />
                      <span>Record Funds</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => openEditModal(item)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-nested bg-white text-slate-700 border border-[#E3E9E5] text-xs font-semibold hover:bg-[#F0F4F2] transition-colors cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>

                    <Link
                      href={`/finance/grants/${grant.id}`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-nested bg-[#00993F] text-white text-xs font-bold hover:bg-[#008235] transition-colors"
                    >
                      <span>Details &amp; Audit</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>

                {/* Financial Progress Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-4 text-xs">
                  <div className="p-3.5 rounded-nested bg-[#F6F8F7] border border-[#E3E9E5]">
                    <span className="text-[#6B7280] block font-medium">Budgeted Amount</span>
                    <span className="font-mono text-base font-extrabold text-slate-900 mt-0.5 block">
                      {formatCurrency(budgetTotal, cur)}
                    </span>
                  </div>

                  <div className="p-3.5 rounded-nested bg-[#EDF9F1] border border-[#ADE4C1]">
                    <span className="text-[#00682B] block font-medium">
                      Funds Received ({disbursements.length}{" "}
                      {disbursements.length === 1 ? "receipt" : "receipts"})
                    </span>
                    <span className="font-mono text-base font-extrabold text-[#00682B] mt-0.5 block">
                      {formatCurrency(receivedTotal, cur)}
                    </span>
                  </div>

                  <div className="p-3.5 rounded-nested bg-[#FFF8D6]/60 border border-[#FCE38A]">
                    <span className="text-[#785608] block font-medium">Outstanding Balance</span>
                    <span className="font-mono text-base font-extrabold text-[#785608] mt-0.5 block">
                      {formatCurrency(outstandingTotal, cur)}
                    </span>
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="mt-4">
                  <div className="flex items-center justify-between text-[11px] font-bold mb-1">
                    <span className="text-slate-700">Disbursement Progress</span>
                    <span className="font-mono text-[#00993F]">{receivedPct}% Received</span>
                  </div>
                  <div className="w-full bg-[#E3E9E5] h-2.5 rounded-full overflow-hidden">
                    <div
                      className="bg-[#00993F] h-full rounded-full transition-all"
                      style={{ width: `${receivedPct}%` }}
                    />
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Create / Edit Grant Modal */}
      {isFormOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setIsFormOpen(false)}
        >
          <div
            className="bg-white rounded-card max-w-xl w-full p-6 shadow-modal border border-[#E3E9E5] my-8"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#F0F4F2]">
              <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                <FolderKanban className="w-4 h-4 text-[#00993F]" />
                {editingGrant ? `Edit Grant — ${editingGrant.grant.projectCode}` : "Register New Donor Grant"}
              </h3>
              <button
                type="button"
                onClick={() => setIsFormOpen(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {formError && (
              <div className="mt-3 p-2.5 rounded-nested bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
                {formError}
              </div>
            )}

            <form onSubmit={handleSaveGrant} className="mt-4 space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="font-bold text-[#4B5563] block mb-1">Grant Title *</label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    placeholder="e.g. Nairobi Circular Plastics Recovery Grant"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full p-2.5 rounded-nested border border-[#E3E9E5] focus:outline-none focus:border-[#00993F]"
                  />
                </div>

                <div>
                  <label className="font-bold text-[#4B5563] block mb-1">
                    Reference Code {editingGrant ? "" : "(Auto)"}
                  </label>
                  <input
                    type="text"
                    disabled={Boolean(editingGrant)}
                    placeholder="GRT-2026-001"
                    value={projectCode}
                    onChange={(e) => setProjectCode(e.target.value)}
                    className="w-full p-2.5 rounded-nested border border-[#E3E9E5] font-mono disabled:bg-[#F6F8F7] focus:outline-none focus:border-[#00993F]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-[#4B5563] block mb-1">
                    Donor / NGO Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. UNEP / USAID Clean Oceans"
                    value={donorPartner}
                    onChange={(e) => setDonorPartner(e.target.value)}
                    className="w-full p-2.5 rounded-nested border border-[#E3E9E5] focus:outline-none focus:border-[#00993F]"
                  />
                </div>

                <div>
                  <label className="font-bold text-[#4B5563] block mb-1">Grant Status *</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as GrantStatus)}
                    className="w-full p-2.5 rounded-nested border border-[#E3E9E5] bg-white focus:outline-none focus:border-[#00993F]"
                  >
                    <option value="active">Active</option>
                    <option value="pending">Pending</option>
                    <option value="on_hold">On Hold</option>
                    <option value="completed">Completed</option>
                    <option value="planning">Planning</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="font-bold text-[#4B5563] block mb-1">Currency *</label>
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value as "KES" | "USD" | "EUR" | "GBP")}
                    className="w-full p-2.5 rounded-nested border border-[#E3E9E5] bg-white focus:outline-none focus:border-[#00993F]"
                  >
                    <option value="KES">KES</option>
                    <option value="USD">USD</option>
                    <option value="EUR">EUR</option>
                    <option value="GBP">GBP</option>
                  </select>
                </div>

                <div>
                  <label className="font-bold text-[#4B5563] block mb-1">Budgeted Amount *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="1"
                    required
                    placeholder="2500000"
                    value={budgetAmount}
                    onChange={(e) => setBudgetAmount(e.target.value)}
                    className="w-full p-2.5 rounded-nested border border-[#E3E9E5] font-mono focus:outline-none focus:border-[#00993F]"
                  />
                </div>

                {!editingGrant ? (
                  <div>
                    <label className="font-bold text-[#4B5563] block mb-1">
                      Initial Tranche (Opt.)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      placeholder="0"
                      value={initialReceived}
                      onChange={(e) => setInitialReceived(e.target.value)}
                      className="w-full p-2.5 rounded-nested border border-[#E3E9E5] font-mono focus:outline-none focus:border-[#00993F]"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="font-bold text-[#4B5563] block mb-1">
                      Recovered Tonnage (t)
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      value={recoveredTonnage}
                      onChange={(e) => setRecoveredTonnage(e.target.value)}
                      className="w-full p-2.5 rounded-nested border border-[#E3E9E5] font-mono focus:outline-none focus:border-[#00993F]"
                    />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="font-bold text-[#4B5563] block mb-1">Start Date *</label>
                  <input
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full p-2.5 rounded-nested border border-[#E3E9E5] focus:outline-none focus:border-[#00993F]"
                  />
                </div>

                <div>
                  <label className="font-bold text-[#4B5563] block mb-1">
                    Expected End Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full p-2.5 rounded-nested border border-[#E3E9E5] focus:outline-none focus:border-[#00993F]"
                  />
                </div>

                <div>
                  <label className="font-bold text-[#4B5563] block mb-1">Target Tonnage (t)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    value={targetTonnage}
                    onChange={(e) => setTargetTonnage(e.target.value)}
                    className="w-full p-2.5 rounded-nested border border-[#E3E9E5] font-mono focus:outline-none focus:border-[#00993F]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-[#4B5563] block mb-1">Donor Contact Email</label>
                  <input
                    type="email"
                    placeholder="grants@donor.org"
                    value={donorEmail}
                    onChange={(e) => setDonorEmail(e.target.value)}
                    className="w-full p-2.5 rounded-nested border border-[#E3E9E5] focus:outline-none focus:border-[#00993F]"
                  />
                </div>

                <div>
                  <label className="font-bold text-[#4B5563] block mb-1">
                    Beneficiaries / Target Group
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 200 Community Waste Collectors"
                    value={beneficiariesCount}
                    onChange={(e) => setBeneficiariesCount(e.target.value)}
                    className="w-full p-2.5 rounded-nested border border-[#E3E9E5] focus:outline-none focus:border-[#00993F]"
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-[#4B5563] block mb-1">
                  Grant Description &amp; Objectives
                </label>
                <textarea
                  rows={2}
                  placeholder="Scope of environmental impact, milestones, and reporting requirements..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full p-2.5 rounded-nested border border-[#E3E9E5] focus:outline-none focus:border-[#00993F]"
                />
              </div>

              <div className="pt-3 flex items-center justify-end gap-2 border-t border-[#F0F4F2]">
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-[#4B5563] hover:bg-[#F0F4F2] rounded-nested cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={formLoading}
                  className="px-4 py-2 text-xs font-bold bg-[#00993F] text-white rounded-nested hover:bg-[#008235] transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {formLoading
                    ? "Saving..."
                    : editingGrant
                    ? "Save Changes"
                    : "Register Donor Grant"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Record Funds Received Modal */}
      {fundingGrant && (
        <div
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setFundingGrant(null)}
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
                onClick={() => setFundingGrant(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-3 p-3 rounded-nested bg-[#F6F8F7] border border-[#E3E9E5] text-xs space-y-1">
              <div className="font-bold text-slate-900">{fundingGrant.grant.name}</div>
              <div className="flex justify-between text-[#4B5563]">
                <span>Received so far:</span>
                <span className="font-mono font-bold text-[#00682B]">
                  {formatCurrency(fundingGrant.receivedTotal, fundingGrant.grant.currency || "KES")}
                </span>
              </div>
              <div className="flex justify-between text-[#4B5563]">
                <span>Outstanding balance:</span>
                <span className="font-mono font-bold text-[#785608]">
                  {formatCurrency(
                    fundingGrant.outstandingTotal,
                    fundingGrant.grant.currency || "KES"
                  )}
                </span>
              </div>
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
                    Amount Received ({fundingGrant.grant.currency || "KES"}) *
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
                <label className="font-bold text-[#4B5563] block mb-1">
                  Transaction / Wire Reference
                </label>
                <input
                  type="text"
                  placeholder="e.g. SWIFT-TRANCHE-02"
                  value={fundRef}
                  onChange={(e) => setFundRef(e.target.value)}
                  className="w-full p-2.5 rounded-nested border border-[#E3E9E5] font-mono focus:outline-none focus:border-[#00993F]"
                />
              </div>

              <div>
                <label className="font-bold text-[#4B5563] block mb-1">Tranche Notes</label>
                <textarea
                  rows={2}
                  placeholder="e.g. Q2 milestone disbursement"
                  value={fundNotes}
                  onChange={(e) => setFundNotes(e.target.value)}
                  className="w-full p-2.5 rounded-nested border border-[#E3E9E5] focus:outline-none focus:border-[#00993F]"
                />
              </div>

              <div className="pt-3 flex items-center justify-end gap-2 border-t border-[#F0F4F2]">
                <button
                  type="button"
                  onClick={() => setFundingGrant(null)}
                  className="px-4 py-2 text-xs font-semibold text-[#4B5563] hover:bg-[#F0F4F2] rounded-nested cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={fundLoading}
                  className="px-4 py-2 text-xs font-bold bg-[#00993F] text-white rounded-nested hover:bg-[#008235] transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {fundLoading ? "Recording..." : "Save Fund Receipt"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
