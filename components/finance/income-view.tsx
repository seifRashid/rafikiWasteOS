"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Search,
  Download,
  FileText,
  Recycle,
  FolderKanban,
  Layers,
  X,
  ExternalLink,
  TrendingUp,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { formatCurrency, formatDate } from "@/lib/utils";

export type IncomeStreamType = "collection_fees" | "scrap_sales" | "donor_grants";

export interface IncomeLedgerEntry {
  id: string;
  reference: string;
  stream: IncomeStreamType;
  sourceName: string;
  details: string;
  date: string;
  amount: number;
  currency: string;
  href?: string;
}

interface IncomeViewProps {
  entries: IncomeLedgerEntry[];
  streamSummary: {
    paidInvoicesTotal: number;
    paidInvoicesCount: number;
    scrapSalesTotal: number;
    scrapSalesCount: number;
    grantsDisbursedTotal: number;
    grantsCount: number;
  };
}

const STREAM_META: Record<
  IncomeStreamType,
  {
    label: string;
    category: string;
    title: string;
    barColor: string;
    badgeVariant: "primary" | "cyan" | "amber";
    icon: React.ComponentType<{ className?: string }>;
  }
> = {
  collection_fees: {
    label: "Collection Fees",
    category: "Contract Subscriptions",
    title: "Client Collection Service Fees (Paid Invoices)",
    barColor: "bg-[#00993F]",
    badgeVariant: "primary",
    icon: FileText,
  },
  scrap_sales: {
    label: "Scrap Sales",
    category: "Commodity Offtake",
    title: "Recyclable Scrap Sales (Waste Module)",
    barColor: "bg-[#08A6BA]",
    badgeVariant: "cyan",
    icon: Recycle,
  },
  donor_grants: {
    label: "Donor Grants",
    category: "Donor Funding",
    title: "NGO Donor Environmental Grants (Disbursed)",
    barColor: "bg-[#FECA36]",
    badgeVariant: "amber",
    icon: FolderKanban,
  },
};

export function IncomeView({ entries, streamSummary }: IncomeViewProps) {
  const [streamFilter, setStreamFilter] = useState<string>("all");
  const [searchTerm, setSearchTerm] = useState("");

  const grandTotal =
    streamSummary.paidInvoicesTotal +
    streamSummary.scrapSalesTotal +
    streamSummary.grantsDisbursedTotal;

  const pct = (value: number) =>
    grandTotal > 0 ? Math.round((value / grandTotal) * 100) : 0;

  const streamCards: {
    id: IncomeStreamType;
    amount: number;
    count: number;
    unit: string;
  }[] = [
    {
      id: "collection_fees",
      amount: streamSummary.paidInvoicesTotal,
      count: streamSummary.paidInvoicesCount,
      unit: streamSummary.paidInvoicesCount === 1 ? "paid invoice" : "paid invoices",
    },
    {
      id: "scrap_sales",
      amount: streamSummary.scrapSalesTotal,
      count: streamSummary.scrapSalesCount,
      unit: streamSummary.scrapSalesCount === 1 ? "scrap batch" : "scrap batches",
    },
    {
      id: "donor_grants",
      amount: streamSummary.grantsDisbursedTotal,
      count: streamSummary.grantsCount,
      unit: streamSummary.grantsCount === 1 ? "grant project" : "grant projects",
    },
  ];

  const filteredEntries = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return entries.filter((entry) => {
      const matchesStream = streamFilter === "all" || entry.stream === streamFilter;
      const matchesSearch =
        !q ||
        entry.reference.toLowerCase().includes(q) ||
        entry.sourceName.toLowerCase().includes(q) ||
        entry.details.toLowerCase().includes(q) ||
        STREAM_META[entry.stream].label.toLowerCase().includes(q);
      return matchesStream && matchesSearch;
    });
  }, [entries, streamFilter, searchTerm]);

  const filteredTotal = useMemo(
    () => filteredEntries.reduce((sum, e) => sum + e.amount, 0),
    [filteredEntries]
  );

  const hasActiveFilters = streamFilter !== "all" || searchTerm.trim() !== "";

  const handleExportCsv = () => {
    const headers = ["Reference", "Stream", "Source / Payer", "Details", "Date", "Currency", "Amount"];
    const rows = filteredEntries.map((e) => [
      e.reference,
      STREAM_META[e.stream].label,
      `"${e.sourceName.replace(/"/g, '""')}"`,
      `"${e.details.replace(/"/g, '""')}"`,
      e.date,
      e.currency,
      e.amount.toFixed(2),
    ]);
    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `rafiki-income-ledger-${new Date().toISOString().split("T")[0]}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const pills: {
    id: string;
    label: string;
    count: number;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: "all", label: "All Streams", count: entries.length, icon: Layers },
    {
      id: "collection_fees",
      label: "Collection Fees",
      count: streamSummary.paidInvoicesCount,
      icon: FileText,
    },
    {
      id: "scrap_sales",
      label: "Scrap Sales",
      count: streamSummary.scrapSalesCount,
      icon: Recycle,
    },
    {
      id: "donor_grants",
      label: "Donor Grants",
      count: streamSummary.grantsCount,
      icon: FolderKanban,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-[#E3E9E5]">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
            Revenue &amp; Income Streams
          </h1>
          <p className="text-xs text-[#4B5563] mt-0.5">
            Live breakdown across paid client invoices, recyclable scrap sales, and donor grants.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="primary" dot>
            Total Inflow: {formatCurrency(grandTotal, "KES", true)}
          </Badge>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredEntries.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-nested bg-white border border-[#E3E9E5] text-xs font-semibold text-slate-700 hover:bg-[#F0F4F2] transition-colors disabled:opacity-50 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#00993F]" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* 3 Clickable Revenue Stream Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {streamCards.map((card) => {
          const meta = STREAM_META[card.id];
          const sharePct = `${pct(card.amount)}%`;
          const isSelected = streamFilter === card.id;
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => setStreamFilter(isSelected ? "all" : card.id)}
              className={`text-left p-5 rounded-card bg-white border transition-all cursor-pointer ${
                isSelected
                  ? "border-[#00993F] ring-2 ring-[#00993F]/15 shadow-card-elevated"
                  : "border-[#E3E9E5] shadow-card-hoverable hover:border-[#ADE4C1]"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#00993F] uppercase tracking-wider">
                  {meta.category}
                </span>
                <TrendingUp className="w-4 h-4 text-[#00993F]" />
              </div>
              <h3 className="font-bold text-slate-900 text-sm mt-1">{meta.title}</h3>
              <div className="font-mono text-2xl font-extrabold text-slate-900 mt-3">
                {formatCurrency(card.amount, "KES")}
              </div>
              <div className="mt-3 w-full bg-[#E3E9E5] h-2 rounded-full overflow-hidden">
                <div
                  className={`${meta.barColor} h-full rounded-full transition-all`}
                  style={{ width: sharePct }}
                />
              </div>
              <div className="text-[11px] text-[#4B5563] mt-1.5 flex items-center justify-between">
                <span>Contributes {sharePct} of inflow</span>
                <span className="font-semibold text-slate-700">
                  {card.count} {card.unit}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Stream Filter Pills */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
        {pills.map((pill) => {
          const Icon = pill.icon;
          const isSelected = streamFilter === pill.id;
          return (
            <button
              key={pill.id}
              type="button"
              onClick={() => setStreamFilter(pill.id)}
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
                {pill.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Search & Filtered Subtotal */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-1 max-w-md">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#9CA3AF] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search reference, client, buyer, or grant partner..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-4 py-2 text-xs bg-white border border-[#E3E9E5] rounded-full text-[#111827] placeholder-[#9CA3AF] focus:outline-none focus:border-[#00993F]"
            />
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setStreamFilter("all");
                setSearchTerm("");
              }}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-full text-xs font-semibold text-red-600 bg-red-50 hover:bg-red-100 transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>
          )}
        </div>

        <div className="text-xs font-medium text-[#4B5563] flex items-center gap-3">
          <span>
            Showing <strong>{filteredEntries.length}</strong> of {entries.length} inflows
          </span>
          <span className="font-mono font-bold text-[#00682B]">
            Subtotal: {formatCurrency(filteredTotal, "KES")}
          </span>
        </div>
      </div>

      {/* Unified Income Ledger Table */}
      <div className="bg-white rounded-card border border-[#E3E9E5] shadow-card-elevated overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F6F8F7] border-b border-[#E3E9E5]">
              <tr className="text-[#4B5563] font-semibold">
                <th className="py-3 px-4">Reference</th>
                <th className="py-3 px-4">Stream</th>
                <th className="py-3 px-4">Source / Payer</th>
                <th className="py-3 px-4">Details</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4 text-right">Amount</th>
                <th className="py-3 px-4 text-right">Link</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0F4F2]">
              {filteredEntries.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-[#9CA3AF]">
                    {entries.length === 0
                      ? "No revenue inflows recorded yet."
                      : "No income records match your current filters."}
                  </td>
                </tr>
              ) : (
                filteredEntries.map((entry) => {
                  const meta = STREAM_META[entry.stream];
                  return (
                    <tr key={entry.id} className="hover:bg-[#F6F8F7] transition-colors">
                      <td className="py-3.5 px-4 font-mono font-bold text-slate-900">
                        {entry.reference}
                      </td>
                      <td className="py-3.5 px-4">
                        <Badge variant={meta.badgeVariant} dot>
                          {meta.label}
                        </Badge>
                      </td>
                      <td className="py-3.5 px-4 font-bold text-slate-900">
                        {entry.sourceName}
                      </td>
                      <td className="py-3.5 px-4 text-[#4B5563] max-w-xs truncate">
                        {entry.details}
                      </td>
                      <td className="py-3.5 px-4 text-[#4B5563] whitespace-nowrap">
                        {entry.date ? formatDate(entry.date) : "—"}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono font-extrabold text-[#00993F] whitespace-nowrap">
                        +{formatCurrency(entry.amount, entry.currency)}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        {entry.href ? (
                          <Link
                            href={entry.href}
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-[#00993F] hover:underline"
                          >
                            <span>View</span>
                            <ExternalLink className="w-3 h-3" />
                          </Link>
                        ) : (
                          "—"
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
