"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  BarChart3,
  Calendar,
  Download,
  Printer,
  TrendingUp,
  TrendingDown,
  DollarSign,
  Percent,
  FolderKanban,
  X,
  ArrowRight,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { StatCard } from "@/components/ui/stat-card";
import { formatCurrency, formatDate } from "@/lib/utils";
import type {
  Invoice,
  Expense,
  Project,
  Client,
  Vehicle,
  RecyclableInventory,
} from "@/server/db/schema";

interface InvoiceWithClient {
  invoice: Invoice;
  client: Client | null;
}

interface ExpenseWithVehicle {
  expense: Expense;
  vehicle: Vehicle | null;
}

interface ReportsViewProps {
  invoices: InvoiceWithClient[];
  expenses: ExpenseWithVehicle[];
  scrapSales: RecyclableInventory[];
  projects: Project[];
}

type PeriodPreset = "all" | "this_month" | "last_30" | "this_quarter" | "ytd" | "custom";

const EXPENSE_LABELS: Record<string, string> = {
  fuel: "Fuel & Diesel",
  salaries_wages: "Salaries & Wages",
  vehicle_maintenance: "Vehicle Maintenance",
  ppe_safety: "PPE & Safety Gear",
  depot_rent_utilities: "Depot Rent & Utilities",
  licences_compliance: "Licences & Compliance",
  spare_parts: "Spare Parts",
  other_operational: "Other Operational",
};

function toDateStr(d: Date): string {
  return d.toISOString().split("T")[0];
}

function getPresetRange(preset: PeriodPreset): { start: string; end: string } {
  const now = new Date();
  const today = toDateStr(now);

  if (preset === "all") return { start: "", end: "" };

  if (preset === "this_month") {
    const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    return { start: toDateStr(start), end: today };
  }

  if (preset === "last_30") {
    const start = new Date(now);
    start.setUTCDate(start.getUTCDate() - 30);
    return { start: toDateStr(start), end: today };
  }

  if (preset === "this_quarter") {
    const qStartMonth = Math.floor(now.getUTCMonth() / 3) * 3;
    const start = new Date(Date.UTC(now.getUTCFullYear(), qStartMonth, 1));
    return { start: toDateStr(start), end: today };
  }

  if (preset === "ytd") {
    const start = new Date(Date.UTC(now.getUTCFullYear(), 0, 1));
    return { start: toDateStr(start), end: today };
  }

  return { start: "", end: "" };
}

function isWithinRange(dateStr: string | null | undefined, start: string, end: string): boolean {
  if (!start && !end) return true;
  if (!dateStr) return false;
  const normalized = dateStr.slice(0, 10);
  if (start && normalized < start) return false;
  if (end && normalized > end) return false;
  return true;
}

export function ReportsView({
  invoices,
  expenses,
  scrapSales,
  projects,
}: ReportsViewProps) {
  const [preset, setPreset] = useState<PeriodPreset>("all");
  const [startDate, setStartDate] = useState<string>("");
  const [endDate, setEndDate] = useState<string>("");
  const [projectStatusFilter, setProjectStatusFilter] = useState<string>("all");

  const handleSelectPreset = (nextPreset: PeriodPreset) => {
    setPreset(nextPreset);
    if (nextPreset !== "custom") {
      const range = getPresetRange(nextPreset);
      setStartDate(range.start);
      setEndDate(range.end);
    }
  };

  const handleCustomStart = (val: string) => {
    setPreset("custom");
    setStartDate(val);
  };

  const handleCustomEnd = (val: string) => {
    setPreset("custom");
    setEndDate(val);
  };

  const resetPeriod = () => {
    setPreset("all");
    setStartDate("");
    setEndDate("");
  };

  // Period-filtered P&L calculations
  const pnl = useMemo(() => {
    const paidInvoices = invoices.filter(
      ({ invoice }) =>
        invoice.status === "paid" &&
        isWithinRange(invoice.paidDate || invoice.issueDate, startDate, endDate)
    );

    const unpaidInvoices = invoices.filter(
      ({ invoice }) =>
        (invoice.status === "pending" || invoice.status === "overdue") &&
        isWithinRange(invoice.issueDate, startDate, endDate)
    );

    const periodScrap = scrapSales.filter((batch) =>
      isWithinRange(
        typeof batch.updatedAt === "string"
          ? batch.updatedAt
          : new Date(batch.updatedAt).toISOString(),
        startDate,
        endDate
      )
    );

    const periodExpenses = expenses.filter(({ expense }) =>
      isWithinRange(expense.expenseDate, startDate, endDate)
    );

    const invoiceRevenue = paidInvoices.reduce(
      (sum, { invoice }) => sum + parseFloat(invoice.amount || "0"),
      0
    );

    const scrapRevenue = periodScrap.reduce(
      (sum, batch) => sum + parseFloat(batch.totalRevenue || "0"),
      0
    );

    const totalRevenue = invoiceRevenue + scrapRevenue;

    const expenseByCategoryMap = new Map<string, { category: string; amount: number; count: number }>();
    let totalExpenses = 0;

    periodExpenses.forEach(({ expense }) => {
      const amt = parseFloat(expense.amount || "0");
      totalExpenses += amt;
      const existing = expenseByCategoryMap.get(expense.category) || {
        category: expense.category,
        amount: 0,
        count: 0,
      };
      existing.amount += amt;
      existing.count += 1;
      expenseByCategoryMap.set(expense.category, existing);
    });

    const expenseBreakdown = Array.from(expenseByCategoryMap.values()).sort(
      (a, b) => b.amount - a.amount
    );

    const netOperatingProfit = totalRevenue - totalExpenses;
    const operatingMarginPct =
      totalRevenue > 0
        ? Math.round((netOperatingProfit / totalRevenue) * 1000) / 10
        : 0;

    const unpaidReceivables = unpaidInvoices.reduce(
      (sum, { invoice }) => sum + parseFloat(invoice.amount || "0"),
      0
    );

    return {
      paidInvoicesCount: paidInvoices.length,
      scrapSalesCount: periodScrap.length,
      expensesCount: periodExpenses.length,
      unpaidInvoicesCount: unpaidInvoices.length,
      invoiceRevenue,
      scrapRevenue,
      totalRevenue,
      totalExpenses,
      expenseBreakdown,
      netOperatingProfit,
      operatingMarginPct,
      unpaidReceivables,
    };
  }, [invoices, scrapSales, expenses, startDate, endDate]);

  const filteredProjects = useMemo(() => {
    if (projectStatusFilter === "all") return projects;
    return projects.filter((p) => p.status === projectStatusFilter);
  }, [projects, projectStatusFilter]);

  const periodLabel =
    !startDate && !endDate
      ? "All Time"
      : `${startDate ? formatDate(startDate) : "Start"} — ${
          endDate ? formatDate(endDate) : "Present"
        }`;

  const handleExportPnlCsv = () => {
    const rows: string[][] = [
      ["Rafiki WasteOS — Profit & Loss Statement"],
      ["Tracking Period", periodLabel],
      [],
      ["Section", "Line Item", "Records", "Amount (KES)"],
      [
        "Revenue",
        "Client Collection Service Fees (Paid Invoices)",
        String(pnl.paidInvoicesCount),
        pnl.invoiceRevenue.toFixed(2),
      ],
      [
        "Revenue",
        "Recyclable Scrap Sales (Waste Module)",
        String(pnl.scrapSalesCount),
        pnl.scrapRevenue.toFixed(2),
      ],
      ["Revenue", "Total Operating Revenue", "", pnl.totalRevenue.toFixed(2)],
      [],
      ...pnl.expenseBreakdown.map((item) => [
        "Operating Expenses",
        EXPENSE_LABELS[item.category] || item.category.replace(/_/g, " "),
        String(item.count),
        (-item.amount).toFixed(2),
      ]),
      ["Operating Expenses", "Total Operating Expenses (OPEX)", String(pnl.expensesCount), (-pnl.totalExpenses).toFixed(2)],
      [],
      ["Summary", "Net Operating Profit / (Loss)", "", pnl.netOperatingProfit.toFixed(2)],
      ["Summary", "Operating Margin (%)", "", `${pnl.operatingMarginPct}%`],
      ["Memo", "Outstanding Receivables Issued in Period", String(pnl.unpaidInvoicesCount), pnl.unpaidReceivables.toFixed(2)],
    ];

    const csv = rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `rafiki-pnl-${startDate || "all"}-to-${endDate || "present"}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const presetButtons: { id: PeriodPreset; label: string }[] = [
    { id: "all", label: "All Time" },
    { id: "this_month", label: "This Month" },
    { id: "last_30", label: "Last 30 Days" },
    { id: "this_quarter", label: "This Quarter" },
    { id: "ytd", label: "Year to Date" },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-[#E3E9E5]">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
            Financial Statements &amp; Grant Audits
          </h1>
          <p className="text-xs text-[#4B5563] mt-0.5">
            Track Profit &amp; Loss over custom reporting periods, operating margins, and donor grant accountability.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-nested bg-white border border-[#E3E9E5] text-xs font-semibold text-slate-700 hover:bg-[#F0F4F2] transition-colors cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print</span>
          </button>

          <button
            type="button"
            onClick={handleExportPnlCsv}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-nested bg-[#00993F] text-white text-xs font-bold shadow-sm hover:bg-[#008235] transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export P&amp;L CSV</span>
          </button>
        </div>
      </div>

      {/* Period Filter Control Bar */}
      <div className="bg-white rounded-card p-4 border border-[#E3E9E5] shadow-xs space-y-3 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0 scrollbar-none">
            <Calendar className="w-4 h-4 text-[#00993F] shrink-0" />
            {presetButtons.map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => handleSelectPreset(btn.id)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                  preset === btn.id
                    ? "bg-[#00993F] text-white shadow-sm"
                    : "bg-[#F6F8F7] text-[#4B5563] border border-[#E3E9E5] hover:bg-[#EDF9F1]"
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>

          <Badge variant="primary" dot>
            Period: {periodLabel}
          </Badge>
        </div>

        {/* Custom Date Range Pickers */}
        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[#F0F4F2] text-xs">
          <span className="font-bold text-[#4B5563]">Custom Range:</span>
          <div className="flex items-center gap-2">
            <label htmlFor="pnl-start" className="text-[#6B7280] font-medium">
              From
            </label>
            <input
              id="pnl-start"
              type="date"
              value={startDate}
              onChange={(e) => handleCustomStart(e.target.value)}
              className="px-3 py-1.5 rounded-full border border-[#E3E9E5] bg-[#F6F8F7] text-slate-800 font-medium focus:outline-none focus:border-[#00993F]"
            />
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="pnl-end" className="text-[#6B7280] font-medium">
              To
            </label>
            <input
              id="pnl-end"
              type="date"
              value={endDate}
              onChange={(e) => handleCustomEnd(e.target.value)}
              className="px-3 py-1.5 rounded-full border border-[#E3E9E5] bg-[#F6F8F7] text-slate-800 font-medium focus:outline-none focus:border-[#00993F]"
            />
          </div>

          {(startDate || endDate) && (
            <button
              type="button"
              onClick={resetPeriod}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold text-red-600 bg-red-50 hover:bg-red-100 transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>Reset to All Time</span>
            </button>
          )}
        </div>
      </div>

      {/* Period KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Operating Revenue"
          value={formatCurrency(pnl.totalRevenue, "KES", true)}
          subtitle={`${pnl.paidInvoicesCount} invoices + ${pnl.scrapSalesCount} scrap sales`}
          icon={<TrendingUp className="w-5 h-5" />}
          accentColor="primary"
        />

        <StatCard
          title="Operating Expenses"
          value={formatCurrency(pnl.totalExpenses, "KES", true)}
          subtitle={`${pnl.expensesCount} ${pnl.expensesCount === 1 ? "expense" : "expenses"} in period`}
          icon={<TrendingDown className="w-5 h-5" />}
          accentColor="neutral"
        />

        <StatCard
          title="Net Operating Profit"
          value={formatCurrency(pnl.netOperatingProfit, "KES", true)}
          subtitle="Revenue minus OPEX"
          icon={<DollarSign className="w-5 h-5" />}
          accentColor={pnl.netOperatingProfit >= 0 ? "primary" : "amber"}
        />

        <StatCard
          title="Operating Margin"
          value={`${pnl.operatingMarginPct}%`}
          subtitle={pnl.netOperatingProfit >= 0 ? "Profitable period" : "Operating deficit"}
          icon={<Percent className="w-5 h-5" />}
          accentColor={pnl.netOperatingProfit >= 0 ? "cyan" : "amber"}
        />
      </div>

      {/* Detailed Profit & Loss Statement Table */}
      <div className="bg-white rounded-card border border-[#E3E9E5] shadow-card-elevated overflow-hidden">
        <div className="px-6 py-4 border-b border-[#F0F4F2] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[#00993F]" />
            <span>Profit &amp; Loss (P&amp;L) Statement</span>
          </h2>
          <span className="text-xs font-semibold text-[#4B5563]">
            Reporting Period: <strong className="text-slate-900">{periodLabel}</strong>
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F6F8F7] border-b border-[#E3E9E5]">
              <tr className="text-[#4B5563] font-semibold">
                <th className="py-3 px-6">Line Item</th>
                <th className="py-3 px-4 text-center">Records</th>
                <th className="py-3 px-4 text-right">Share</th>
                <th className="py-3 px-6 text-right">Amount (KES)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0F4F2]">
              {/* Revenue Section */}
              <tr className="bg-[#EDF9F1]/40">
                <td colSpan={4} className="py-2 px-6 text-[11px] font-extrabold uppercase tracking-wider text-[#00682B]">
                  Operating Revenue
                </td>
              </tr>
              <tr>
                <td className="py-3 px-6 font-medium text-slate-800">
                  Client Collection Service Fees (Paid Invoices)
                </td>
                <td className="py-3 px-4 text-center font-mono text-[#4B5563]">
                  {pnl.paidInvoicesCount}
                </td>
                <td className="py-3 px-4 text-right font-mono text-[#4B5563]">
                  {pnl.totalRevenue > 0
                    ? `${Math.round((pnl.invoiceRevenue / pnl.totalRevenue) * 100)}%`
                    : "0%"}
                </td>
                <td className="py-3 px-6 text-right font-mono font-bold text-slate-900">
                  {formatCurrency(pnl.invoiceRevenue, "KES")}
                </td>
              </tr>
              <tr>
                <td className="py-3 px-6 font-medium text-slate-800">
                  Recyclable Commodity Scrap Sales
                </td>
                <td className="py-3 px-4 text-center font-mono text-[#4B5563]">
                  {pnl.scrapSalesCount}
                </td>
                <td className="py-3 px-4 text-right font-mono text-[#4B5563]">
                  {pnl.totalRevenue > 0
                    ? `${Math.round((pnl.scrapRevenue / pnl.totalRevenue) * 100)}%`
                    : "0%"}
                </td>
                <td className="py-3 px-6 text-right font-mono font-bold text-slate-900">
                  {formatCurrency(pnl.scrapRevenue, "KES")}
                </td>
              </tr>
              <tr className="bg-[#F6F8F7] font-bold">
                <td className="py-3 px-6 text-slate-900">Total Operating Revenue</td>
                <td className="py-3 px-4 text-center font-mono text-slate-700">
                  {pnl.paidInvoicesCount + pnl.scrapSalesCount}
                </td>
                <td className="py-3 px-4 text-right font-mono text-slate-700">100%</td>
                <td className="py-3 px-6 text-right font-mono font-extrabold text-[#00682B]">
                  {formatCurrency(pnl.totalRevenue, "KES")}
                </td>
              </tr>

              {/* Expenses Section */}
              <tr className="bg-red-50/40">
                <td colSpan={4} className="py-2 px-6 text-[11px] font-extrabold uppercase tracking-wider text-red-700">
                  Operating Expenses (OPEX)
                </td>
              </tr>
              {pnl.expenseBreakdown.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-4 px-6 text-center text-[#9CA3AF]">
                    No operating expenses recorded in this period.
                  </td>
                </tr>
              ) : (
                pnl.expenseBreakdown.map((item) => (
                  <tr key={item.category}>
                    <td className="py-3 px-6 font-medium text-slate-800">
                      {EXPENSE_LABELS[item.category] || item.category.replace(/_/g, " ")}
                    </td>
                    <td className="py-3 px-4 text-center font-mono text-[#4B5563]">
                      {item.count}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-[#4B5563]">
                      {pnl.totalExpenses > 0
                        ? `${Math.round((item.amount / pnl.totalExpenses) * 100)}%`
                        : "0%"}
                    </td>
                    <td className="py-3 px-6 text-right font-mono font-bold text-red-600">
                      -{formatCurrency(item.amount, "KES")}
                    </td>
                  </tr>
                ))
              )}
              <tr className="bg-[#F6F8F7] font-bold">
                <td className="py-3 px-6 text-slate-900">Total Operating Expenses</td>
                <td className="py-3 px-4 text-center font-mono text-slate-700">
                  {pnl.expensesCount}
                </td>
                <td className="py-3 px-4 text-right font-mono text-slate-700">
                  {pnl.totalExpenses > 0 ? "100%" : "0%"}
                </td>
                <td className="py-3 px-6 text-right font-mono font-extrabold text-red-600">
                  -{formatCurrency(pnl.totalExpenses, "KES")}
                </td>
              </tr>

              {/* Net Profit Bottom Line */}
              <tr className={pnl.netOperatingProfit >= 0 ? "bg-[#EDF9F1]" : "bg-[#FFF8D6]"}>
                <td className="py-4 px-6 font-extrabold text-sm text-slate-900">
                  Net Operating Profit / (Loss)
                </td>
                <td className="py-4 px-4 text-center font-mono text-xs text-slate-700">—</td>
                <td className="py-4 px-4 text-right font-mono font-bold text-slate-800">
                  {pnl.operatingMarginPct}% margin
                </td>
                <td
                  className={`py-4 px-6 text-right font-mono text-base font-extrabold ${
                    pnl.netOperatingProfit >= 0 ? "text-[#00682B]" : "text-[#785608]"
                  }`}
                >
                  {formatCurrency(pnl.netOperatingProfit, "KES")}
                </td>
              </tr>

              {/* Memo Row: Unpaid Receivables */}
              <tr className="bg-white text-[#4B5563]">
                <td className="py-3 px-6 italic">
                  Memo: Unpaid Invoices Issued in Period (Pending / Overdue)
                </td>
                <td className="py-3 px-4 text-center font-mono">{pnl.unpaidInvoicesCount}</td>
                <td className="py-3 px-4 text-right font-mono">—</td>
                <td className="py-3 px-6 text-right font-mono font-semibold text-[#785608]">
                  {formatCurrency(pnl.unpaidReceivables, "KES")}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* NGO Donor Grant Audits */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <FolderKanban className="w-4 h-4 text-[#00993F]" />
              <span>NGO Donor Grant Audits ({filteredProjects.length})</span>
            </h2>
            <Link
              href="/finance/grants"
              className="inline-flex items-center gap-1 text-xs font-bold text-[#00993F] hover:underline print:hidden"
            >
              <span>Manage Grants</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 print:hidden">
            {["all", "active", "pending", "on_hold", "completed", "planning"].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setProjectStatusFilter(st)}
                className={`px-3 py-1 rounded-full text-[11px] font-semibold capitalize transition-all cursor-pointer ${
                  projectStatusFilter === st
                    ? "bg-[#00993F] text-white"
                    : "bg-white border border-[#E3E9E5] text-[#4B5563] hover:bg-[#F0F4F2]"
                }`}
              >
                {st.replace("_", " ")}
              </button>
            ))}
          </div>
        </div>

        {filteredProjects.length === 0 ? (
          <div className="p-6 rounded-card bg-white border border-[#E3E9E5] text-center text-xs text-[#9CA3AF]">
            No NGO donor grant projects match the selected status.
          </div>
        ) : (
          filteredProjects.map((prj) => {
            const budget = parseFloat(prj.budgetAmount || "0");
            const receivedVal = parseFloat(prj.receivedAmount || "0");
            const spentVal = parseFloat(prj.spentAmount || "0");
            const received = receivedVal > 0 ? receivedVal : spentVal;
            const utilization = budget > 0 ? Math.min(Math.round((received / budget) * 100), 100) : 0;
            const cur = prj.currency || "KES";

            return (
              <div
                key={prj.id}
                className="p-6 rounded-card bg-white border border-[#E3E9E5] shadow-card-elevated hover:border-[#ADE4C1] transition-colors"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#F0F4F2]">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[#00993F] bg-[#EDF9F1] px-2.5 py-0.5 rounded-full border border-[#ADE4C1]">
                        {prj.projectCode}
                      </span>
                      <Badge variant="primary" dot>
                        {prj.status.replace("_", " ")}
                      </Badge>
                    </div>
                    <Link
                      href={`/finance/grants/${prj.id}`}
                      className="block font-extrabold text-slate-900 hover:text-[#00993F] text-base mt-2 transition-colors"
                    >
                      {prj.name}
                    </Link>
                    <p className="text-xs text-[#08A6BA] font-semibold mt-0.5">
                      Partner: {prj.donorPartner}
                    </p>
                  </div>

                  <div className="sm:text-right space-y-1">
                    <span className="text-xs text-[#9CA3AF] block font-medium">Grant Term</span>
                    <span className="text-xs font-bold text-slate-800 block">
                      {formatDate(prj.startDate)} — {formatDate(prj.endDate)}
                    </span>
                    <Link
                      href={`/finance/grants/${prj.id}`}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-[#00993F] hover:underline print:hidden"
                    >
                      <span>View Audit Trail</span>
                      <ArrowRight className="w-3 h-3" />
                    </Link>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 mt-4 text-xs">
                  <div className="p-3 rounded-nested bg-[#F6F8F7] border border-[#E3E9E5]">
                    <span className="text-[#9CA3AF] block">Grant Budget</span>
                    <span className="font-mono text-base font-bold text-slate-900 mt-1 block">
                      {formatCurrency(budget, cur)}
                    </span>
                  </div>
                  <div className="p-3 rounded-nested bg-[#EDF9F1] border border-[#ADE4C1]">
                    <span className="text-[#00682B] block">Funds Received ({utilization}%)</span>
                    <span className="font-mono text-base font-bold text-[#00682B] mt-1 block">
                      {formatCurrency(received, cur)}
                    </span>
                  </div>
                  <div className="p-3 rounded-nested bg-[#F6F8F7] border border-[#E3E9E5]">
                    <span className="text-[#9CA3AF] block">Outstanding Balance</span>
                    <span className="font-mono text-base font-bold text-slate-800 mt-1 block">
                      {formatCurrency(Math.max(0, budget - received), cur)}
                    </span>
                  </div>
                  <div className="p-3 rounded-nested bg-[#EEFBFD] border border-[#B6EEF5]">
                    <span className="text-[#056E7C] block">Tonnage Recovered</span>
                    <span className="font-mono text-base font-bold text-[#08A6BA] mt-1 block">
                      {prj.recoveredTonnage} t / {prj.targetTonnage} t
                    </span>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
