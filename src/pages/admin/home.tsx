import { ClipboardList, Package } from "lucide-react";
import type { OrderStatus } from "../../../shared/domain";
import { Status } from "../../components/bits";
import { Bars, Empty, LinkButton, Load, Note, PageHead, Panel, Stats, Table } from "../../components/ui";
import { ago, money, shortDate } from "../../lib/format";
import { useApi, useTitle } from "../../lib/hooks";
import { useSession } from "../../lib/session";

interface OverviewData { emailReady: boolean; counts: Record<string, number>; series: { day: number; orders: number; value: number }[]; recent: { id: string; invoiceId: string; status: OrderStatus; total: number; createdAt: number }[]; top: { id: string; name: string; slug: string; orders: number; value: number }[] }
export function Overview() {
  useTitle("Admin");
  const { can } = useSession();
  const data = useApi<OverviewData>("/admin/overview");
  return (
    <div>
      <PageHead title="Overview">The last 30 days</PageHead>
      <Load of={data}>
        {(d) => {
          const n = (k: string) => d.counts[k] ?? 0;
          const todo = [["Listings to review", "productReviews", "/console/products?status=pending_review", "products.view"], ["Open reports", "reports", "/console/reports/moderation", "reports.manage"], ["Support requests", "tickets", "/console/support", "support.manage"], ["Return disputes", "escalatedReturns", "/console/support?category=return_dispute", "support.manage"], ["Failed emails, 7 days", "failedEmails", "/console/activity/email", "notifications.manage"]].filter(([, , , need]) => can(need!));
          return (
            <div className="space-y-6">
              {!d.emailReady && <Note tone="warn" title="Email is not set up" action={can("settings.manage") && <LinkButton size="sm" to="/console/system">Open settings</LinkButton>}>New customers cannot register, and nobody can reset a password.</Note>}
              {todo.length > 0 && <section><h2 className="mb-3 text-lg">Waiting for you</h2><Stats items={todo.map(([label, key, to]) => ({ label: label!, value: n(key!), to, alert: n(key!) > 0 }))} /></section>}
              <section><h2 className="mb-3 text-lg">Sales</h2><Stats items={[{ label: "Order value", value: money(n("orderValue")) }, { label: "Orders", value: n("orders"), note: `${n("delivered")} delivered` }, { label: "Customers", value: n("customers"), note: `${n("newCustomers")} new` }, { label: "Products", value: n("products") }]} /></section>
              <div className="grid gap-6 lg:grid-cols-2"><Panel><Bars label="Order value" data={d.series.map((s) => ({ label: shortDate(s.day), value: s.value }))} format={money} /></Panel><Panel><Bars label="Orders" data={d.series.map((s) => ({ label: shortDate(s.day), value: s.orders }))} format={String} /></Panel></div>
              <div className="grid gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
                <section className="min-w-0"><h2 className="mb-3 text-lg">Latest orders</h2><Table rows={d.recent} rowKey={(o) => o.id} to={can("orders.view") ? (o) => `/console/orders/${o.id}` : undefined} empty={<Empty icon={ClipboardList} title="No orders yet" />} columns={[{ head: "Order", cell: (o) => <span className="font-mono whitespace-nowrap">{o.invoiceId}</span> }, { head: "Status", cell: (o) => <Status kind="order" value={o.status} /> }, { head: "Placed", cell: (o) => <span className="whitespace-nowrap">{ago(o.createdAt)}</span>, wide: true }, { head: "Total", right: true, cell: (o) => money(o.total) }]} /></section>
                <section className="min-w-0"><h2 className="mb-3 text-lg">Best-selling products</h2><Table rows={d.top} rowKey={(s) => s.id} to={can("products.view") ? (s) => `/console/products?q=${encodeURIComponent(s.name)}` : undefined} empty={<Empty icon={Package} title="No sales yet" />} columns={[{ head: "Product", cell: (s) => s.name }, { head: "Orders", right: true, cell: (s) => s.orders }, { head: "Sales", right: true, cell: (s) => money(s.value) }]} /></section>
              </div>
            </div>
          );
        }}
      </Load>
    </div>
  );
}
