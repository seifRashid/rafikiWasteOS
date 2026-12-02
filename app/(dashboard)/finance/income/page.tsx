import React from "react";
import { getFinanceLedger } from "@/server/db/queries";
import { IncomeView, type IncomeLedgerEntry } from "@/components/finance/income-view";

export const dynamic = "force-dynamic";

export default async function FinanceIncomePage() {
  const { invoices, scrapSales, projects } = await getFinanceLedger();

  const paidInvoices = invoices.filter((i) => i.invoice.status === "paid");

  const paidInvoicesTotal = paidInvoices.reduce(
    (sum, i) => sum + parseFloat(i.invoice.amount || "0"),
    0
  );

  const scrapSalesTotal = scrapSales.reduce(
    (sum, batch) => sum + parseFloat(batch.totalRevenue || "0"),
    0
  );

  const getGrantReceived = (prj: (typeof projects)[number]) => {
    const rec = parseFloat(prj.receivedAmount || "0");
    return rec > 0 ? rec : parseFloat(prj.spentAmount || "0");
  };

  const activeProjectsWithSpend = projects.filter((prj) => getGrantReceived(prj) > 0);

  const grantsDisbursedTotal = activeProjectsWithSpend.reduce(
    (sum, prj) => sum + getGrantReceived(prj),
    0
  );

  const entries: IncomeLedgerEntry[] = [
    ...paidInvoices.map(({ invoice, client }) => ({
      id: `inv-${invoice.id}`,
      reference: invoice.invoiceNumber,
      stream: "collection_fees" as const,
      sourceName: client?.name || "Client",
      details: `${invoice.billingPeriod}${
        invoice.paymentMethod ? ` • ${invoice.paymentMethod}` : ""
      }`,
      date: invoice.paidDate || invoice.issueDate,
      amount: parseFloat(invoice.amount || "0"),
      currency: invoice.currency || "KES",
      href: `/finance/invoices/${invoice.id}`,
    })),
    ...scrapSales.map((batch) => ({
      id: `scrap-${batch.id}`,
      reference: batch.batchNumber,
      stream: "scrap_sales" as const,
      sourceName: batch.buyerName || "Recyclable Offtaker",
      details: `${batch.materialType} (${batch.gradeQuality}) — ${
        batch.sortedWeightKg || batch.collectedWeightKg
      } kg`,
      date: batch.updatedAt.toISOString().split("T")[0],
      amount: parseFloat(batch.totalRevenue || "0"),
      currency: "KES",
      href: "/waste/sales",
    })),
    ...activeProjectsWithSpend.map((prj) => ({
      id: `prj-${prj.id}`,
      reference: prj.projectCode,
      stream: "donor_grants" as const,
      sourceName: prj.donorPartner,
      details: prj.name,
      date: prj.startDate,
      amount: getGrantReceived(prj),
      currency: prj.currency || "KES",
      href: `/finance/grants/${prj.id}`,
    })),
  ].sort((a, b) => (b.date || "").localeCompare(a.date || ""));

  return (
    <IncomeView
      entries={entries}
      streamSummary={{
        paidInvoicesTotal,
        paidInvoicesCount: paidInvoices.length,
        scrapSalesTotal,
        scrapSalesCount: scrapSales.length,
        grantsDisbursedTotal,
        grantsCount: activeProjectsWithSpend.length,
      }}
    />
  );
}
