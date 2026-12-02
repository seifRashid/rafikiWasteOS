"use client";

import React, { useMemo, useState } from "react";
import {
  Search,
  Plus,
  TrendingDown,
  Fuel,
  Wrench,
  Users,
  Shield,
  Building2,
  FileCheck,
  Cog,
  MoreHorizontal,
  X,
  Calendar,
  Download,
  Trash2,
  SlidersHorizontal,
  Layers,
  Loader2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { StatCard } from "@/components/ui/stat-card";
import { formatCurrency, formatDate } from "@/lib/utils";
import { createExpenseAction, deleteExpenseAction } from "@/server/actions/finance";
import type { Expense, Vehicle, Project } from "@/server/db/schema";

export interface ExpenseWithVehicle {
  expense: Expense;
  vehicle: Vehicle | null;
}

type ExpenseCategory =
  | "fuel"
  | "salaries_wages"
  | "vehicle_maintenance"
  | "ppe_safety"
  | "depot_rent_utilities"
  | "licences_compliance"
  | "spare_parts"
  | "other_operational";

const CATEGORY_META: Record<
  ExpenseCategory,
  { label: string; icon: React.ComponentType<{ className?: string }> }
> = {
  fuel: { label: "Fuel & Diesel", icon: Fuel },
  salaries_wages: { label: "Salaries & Wages", icon: Users },
  vehicle_maintenance: { label: "Maintenance", icon: Wrench },
  ppe_safety: { label: "PPE & Safety", icon: Shield },
  depot_rent_utilities: { label: "Depot & Utilities", icon: Building2 },
  licences_compliance: { label: "Licences", icon: FileCheck },
  spare_parts: { label: "Spare Parts", icon: Cog },
  other_operational: { label: "Other OPEX", icon: MoreHorizontal },
};

interface ExpensesViewProps {
  initialExpenses: ExpenseWithVehicle[];
  projects: Project[];
}

export function ExpensesView({ initialExpenses, projects }: ExpensesViewProps) {
  const [expensesList, setExpensesList] = useState<ExpenseWithVehicle[]>(initialExpenses);
  const [searchTerm, setSearchTerm] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [monthFilter, setMonthFilter] = useState<string>("all");

  // Record Expense Modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [expCategory, setExpCategory] = useState<ExpenseCategory>("fuel");
  const [expAmount, setExpAmount] = useState("");
  const [expDate, setExpDate] = useState(() => new Date().toISOString().split("T")[0]);
  const [expPaidTo, setExpPaidTo] = useState("");
  const [expProjectId, setExpProjectId] = useState("");
  const [expDesc, setExpDesc] = useState("");
  const [expLoading, setExpLoading] = useState(false);
  const [expError, setExpError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const uniqueMonths = useMemo(() => {
    const set = new Set<string>();
    expensesList.forEach(({ expense }) => {
      if (expense.expenseDate && expense.expenseDate.length >= 7) {
        set.add(expense.expenseDate.slice(0, 7));
      }
    });
    return Array.from(set).sort().reverse();
  }, [expensesList]);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { all: expensesList.length };
    expensesList.forEach(({ expense }) => {
      counts[expense.category] = (counts[expense.category] || 0) + 1;
    });
    return counts;
  }, [expensesList]);

  const filteredExpenses = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return expensesList.filter(({ expense, vehicle }) => {
      const matchesCategory =
        categoryFilter === "all" || expense.category === categoryFilter;
      const matchesMonth =
        monthFilter === "all" || (expense.expenseDate || "").startsWith(monthFilter);
      const matchesSearch =
        !q ||
        expense.expenseCode.toLowerCase().includes(q) ||
        expense.description.toLowerCase().includes(q) ||
        (expense.paidTo || "").toLowerCase().includes(q) ||
        (vehicle?.plateNumber || "").toLowerCase().includes(q) ||
        expense.category.replace(/_/g, " ").toLowerCase().includes(q);

      return matchesCategory && matchesMonth && matchesSearch;
    });
  }, [expensesList, searchTerm, categoryFilter, monthFilter]);

  // Live KPIs
  const totalSpend = useMemo(
    () => expensesList.reduce((sum, { expense }) => sum + parseFloat(expense.amount || "0"), 0),
    [expensesList]
  );

  const filteredSpend = useMemo(
    () =>
      filteredExpenses.reduce((sum, { expense }) => sum + parseFloat(expense.amount || "0"), 0),
    [filteredExpenses]
  );

  const currentMonthKey = new Date().toISOString().slice(0, 7);
  const currentMonthStats = useMemo(() => {
    let amount = 0;
    let count = 0;
    expensesList.forEach(({ expense }) => {
      if ((expense.expenseDate || "").startsWith(currentMonthKey)) {
        amount += parseFloat(expense.amount || "0");
        count++;
      }
    });
    return { amount, count };
  }, [expensesList, currentMonthKey]);

  const topCategory = useMemo(() => {
    const totals = new Map<ExpenseCategory, number>();
    expensesList.forEach(({ expense }) => {
      const cat = expense.category as ExpenseCategory;
      totals.set(cat, (totals.get(cat) || 0) + parseFloat(expense.amount || "0"));
    });
    let bestCat: ExpenseCategory | null = null;
    let bestAmt = 0;
    for (const [cat, amt] of totals.entries()) {
      if (amt > bestAmt) {
        bestAmt = amt;
        bestCat = cat;
      }
    }
    return bestCat ? { label: CATEGORY_META[bestCat].label, amount: bestAmt } : null;
  }, [expensesList]);

  const hasActiveFilters =
    searchTerm.trim() !== "" || categoryFilter !== "all" || monthFilter !== "all";

  const clearFilters = () => {
    setSearchTerm("");
    setCategoryFilter("all");
    setMonthFilter("all");
  };

  const handleCreateExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    setExpError(null);

    const amt = parseFloat(expAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setExpError("Please enter a valid positive amount.");
      return;
    }

    setExpLoading(true);
    try {
      const res = await createExpenseAction({
        category: expCategory,
        amount: amt,
        description: expDesc.trim(),
        paidTo: expPaidTo.trim() || undefined,
        projectId: expProjectId || undefined,
        expenseDate: expDate,
      });

      if (res.success && res.data) {
        setExpensesList((prev) => [{ expense: res.data as Expense, vehicle: null }, ...prev]);
        setIsModalOpen(false);
        setExpAmount("");
        setExpDesc("");
        setExpPaidTo("");
        setExpProjectId("");
        setExpDate(new Date().toISOString().split("T")[0]);
      } else {
        setExpError(res.error || "Failed to log expense.");
      }
    } catch {
      setExpError("An unexpected error occurred while saving the expense.");
    } finally {
      setExpLoading(false);
    }
  };

  const handleDeleteExpense = async (expenseId: string, expenseCode: string) => {
    if (!window.confirm(`Remove expense ${expenseCode} from the ledger?`)) {
      return;
    }
    setDeletingId(expenseId);
    try {
      const res = await deleteExpenseAction({ expenseId });
      if (res.success) {
        setExpensesList((prev) => prev.filter((item) => item.expense.id !== expenseId));
      } else {
        alert(res.error || "Failed to delete expense.");
      }
    } catch {
      alert("Error deleting expense.");
    } finally {
      setDeletingId(null);
    }
  };

  const handleExportCsv = () => {
    const headers = [
      "Expense Code",
      "Category",
      "Description",
      "Paid To",
      "Date",
      "Allocation",
      "Currency",
      "Amount",
    ];
    const rows = filteredExpenses.map(({ expense, vehicle }) => [
      expense.expenseCode,
      CATEGORY_META[expense.category as ExpenseCategory]?.label || expense.category,
      `"${(expense.description || "").replace(/"/g, '""')}"`,
      `"${(expense.paidTo || "").replace(/"/g, '""')}"`,
      expense.expenseDate,
      vehicle?.plateNumber || "Depot Ops",
      expense.currency || "KES",
      expense.amount,
    ]);

    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `rafiki-expenses-${new Date().toISOString().split("T")[0]}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const categoryPills: { id: string; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: "all", label: "All Expenses", icon: Layers },
    ...Object.entries(CATEGORY_META).map(([id, meta]) => ({
      id,
      label: meta.label,
      icon: meta.icon,
    })),
  ];

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-[#E3E9E5]">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
            Operating Expenditures (OPEX)
          </h1>
          <p className="text-xs text-[#4B5563] mt-0.5">
            Track fuel, vehicle servicing, crew wages, safety PPE, compliance licences, and depot utilities.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredExpenses.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-nested bg-white border border-[#E3E9E5] text-xs font-semibold text-slate-700 hover:bg-[#F0F4F2] transition-colors disabled:opacity-50 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#00993F]" />
            <span>Export CSV</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setExpError(null);
              setIsModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-nested bg-[#00993F] text-white text-xs font-bold shadow-sm hover:bg-[#008235] transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Record Expense</span>
          </button>
        </div>
      </div>

      {/* Live Expense KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Total Operating Spend"
          value={formatCurrency(totalSpend, "KES", true)}
          subtitle={`${expensesList.length} logged ${expensesList.length === 1 ? "expense" : "expenses"}`}
          icon={<TrendingDown className="w-5 h-5" />}
          accentColor="neutral"
        />

        <StatCard
          title="Top Cost Category"
          value={topCategory ? topCategory.label : "—"}
          subtitle={
            topCategory
              ? `${formatCurrency(topCategory.amount, "KES", true)} total spend`
              : "No expenses recorded"
          }
          icon={<Layers className="w-5 h-5" />}
          accentColor="amber"
        />

        <StatCard
          title="This Month's OPEX"
          value={formatCurrency(currentMonthStats.amount, "KES", true)}
          subtitle={`${currentMonthStats.count} ${
            currentMonthStats.count === 1 ? "entry" : "entries"
          } in ${currentMonthKey}`}
          icon={<Calendar className="w-5 h-5" />}
          accentColor="cyan"
        />

        <StatCard
          title="Filtered Total"
          value={formatCurrency(filteredSpend, "KES", true)}
          subtitle={`Showing ${filteredExpenses.length} of ${expensesList.length} records`}
          icon={<SlidersHorizontal className="w-5 h-5" />}
          accentColor="primary"
        />
      </div>

      {/* Category Filter Pills */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
        {categoryPills.map((pill) => {
          const Icon = pill.icon;
          const isSelected = categoryFilter === pill.id;
          const count = categoryCounts[pill.id] || 0;
          if (pill.id !== "all" && count === 0 && !isSelected) {
            return null;
          }
          return (
            <button
              key={pill.id}
              type="button"
              onClick={() => setCategoryFilter(pill.id)}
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

      {/* Search & Month Filter Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-[#9CA3AF] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search code, description, vendor, or vehicle..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-4 py-2 text-xs bg-white border border-[#E3E9E5] rounded-full text-[#111827] placeholder-[#9CA3AF] focus:outline-none focus:border-[#00993F]"
            />
          </div>

          <div className="flex items-center gap-2">
            <select
              aria-label="Filter by month"
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              className="px-3 py-2 text-xs bg-white border border-[#E3E9E5] rounded-full text-slate-700 font-medium focus:outline-none focus:border-[#00993F]"
            >
              <option value="all">All Months</option>
              {uniqueMonths.map((month) => (
                <option key={month} value={month}>
                  {month}
                </option>
              ))}
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-full text-xs font-semibold text-red-600 bg-red-50 hover:bg-red-100 transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Clear</span>
              </button>
            )}
          </div>
        </div>

        <div className="text-xs font-medium text-[#4B5563] shrink-0">
          Showing <strong>{filteredExpenses.length}</strong> of {expensesList.length} expenses
        </div>
      </div>

      {/* Expenses Ledger Table */}
      <div className="bg-white rounded-card border border-[#E3E9E5] shadow-card-elevated overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F6F8F7] border-b border-[#E3E9E5]">
              <tr className="text-[#4B5563] font-semibold">
                <th className="py-3 px-4">Code</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Description</th>
                <th className="py-3 px-4">Paid To</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Allocation</th>
                <th className="py-3 px-4 text-right">Amount</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0F4F2]">
              {filteredExpenses.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-[#9CA3AF]">
                    {expensesList.length === 0
                      ? "No operational expenses recorded yet. Click 'Record Expense' to add one."
                      : "No expenses match your current filters."}
                  </td>
                </tr>
              ) : (
                filteredExpenses.map(({ expense, vehicle }) => {
                  const meta = CATEGORY_META[expense.category as ExpenseCategory];
                  return (
                    <tr key={expense.id} className="hover:bg-[#F6F8F7] transition-colors">
                      <td className="py-3.5 px-4 font-mono font-bold text-slate-900">
                        {expense.expenseCode}
                      </td>
                      <td className="py-3.5 px-4">
                        <Badge variant="neutral">
                          {meta ? meta.label : expense.category.replace(/_/g, " ")}
                        </Badge>
                      </td>
                      <td className="py-3.5 px-4 text-[#4B5563] max-w-sm">
                        <span className="line-clamp-2">{expense.description}</span>
                      </td>
                      <td className="py-3.5 px-4 font-medium text-slate-800">
                        {expense.paidTo || "—"}
                      </td>
                      <td className="py-3.5 px-4 text-[#4B5563] whitespace-nowrap">
                        {formatDate(expense.expenseDate)}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-[11px] font-semibold text-slate-700">
                        {vehicle?.plateNumber || "Depot Ops"}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono font-bold text-red-600 whitespace-nowrap">
                        -{formatCurrency(expense.amount, expense.currency || "KES")}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            handleDeleteExpense(expense.id, expense.expenseCode)
                          }
                          disabled={deletingId === expense.id}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors disabled:opacity-50 cursor-pointer"
                          title="Delete expense"
                          aria-label={`Delete expense ${expense.expenseCode}`}
                        >
                          {deletingId === expense.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Record Expense Modal */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setIsModalOpen(false)}
        >
          <div
            className="bg-white rounded-card max-w-md w-full p-6 shadow-modal border border-[#E3E9E5] animate-in fade-in zoom-in-95"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#F0F4F2]">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <TrendingDown className="w-4 h-4 text-red-600" />
                Record Operational Expenditure
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {expError && (
              <div className="mt-3 p-2.5 rounded-nested bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
                {expError}
              </div>
            )}

            <form onSubmit={handleCreateExpense} className="mt-4 space-y-3.5 text-xs">
              <div>
                <label className="font-bold text-[#4B5563] block mb-1">
                  Expense Category *
                </label>
                <select
                  value={expCategory}
                  onChange={(e) => setExpCategory(e.target.value as ExpenseCategory)}
                  className="w-full p-2.5 rounded-nested border border-[#E3E9E5] bg-white focus:outline-none focus:border-[#00993F]"
                >
                  {Object.entries(CATEGORY_META).map(([key, meta]) => (
                    <option key={key} value={key}>
                      {meta.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-[#4B5563] block mb-1">
                    Amount (KES) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="1"
                    required
                    placeholder="25000"
                    value={expAmount}
                    onChange={(e) => setExpAmount(e.target.value)}
                    className="w-full p-2.5 rounded-nested border border-[#E3E9E5] font-mono focus:outline-none focus:border-[#00993F]"
                  />
                </div>

                <div>
                  <label className="font-bold text-[#4B5563] block mb-1">
                    Expense Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={expDate}
                    onChange={(e) => setExpDate(e.target.value)}
                    className="w-full p-2.5 rounded-nested border border-[#E3E9E5] focus:outline-none focus:border-[#00993F]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-[#4B5563] block mb-1">
                    Paid To / Vendor
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. TotalEnergies Kenya"
                    value={expPaidTo}
                    onChange={(e) => setExpPaidTo(e.target.value)}
                    className="w-full p-2.5 rounded-nested border border-[#E3E9E5] focus:outline-none focus:border-[#00993F]"
                  />
                </div>

                {projects.length > 0 && (
                  <div>
                    <label className="font-bold text-[#4B5563] block mb-1">
                      Grant Project (Optional)
                    </label>
                    <select
                      value={expProjectId}
                      onChange={(e) => setExpProjectId(e.target.value)}
                      className="w-full p-2.5 rounded-nested border border-[#E3E9E5] bg-white focus:outline-none focus:border-[#00993F]"
                    >
                      <option value="">General Operations</option>
                      {projects.map((prj) => (
                        <option key={prj.id} value={prj.id}>
                          {prj.projectCode} — {prj.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div>
                <label className="font-bold text-[#4B5563] block mb-1">
                  Description *
                </label>
                <textarea
                  rows={2}
                  required
                  minLength={3}
                  placeholder="e.g. Diesel refill for Westlands route collection"
                  value={expDesc}
                  onChange={(e) => setExpDesc(e.target.value)}
                  className="w-full p-2.5 rounded-nested border border-[#E3E9E5] focus:outline-none focus:border-[#00993F]"
                />
              </div>

              <div className="pt-3 flex items-center justify-end gap-2 border-t border-[#F0F4F2]">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-[#4B5563] hover:bg-[#F0F4F2] rounded-nested cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={expLoading}
                  className="px-4 py-2 text-xs font-bold bg-[#00993F] text-white rounded-nested hover:bg-[#008235] transition-colors disabled:opacity-50 cursor-pointer"
                >
                  {expLoading ? "Saving..." : "Save Expense"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
