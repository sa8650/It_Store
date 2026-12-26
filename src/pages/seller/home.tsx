import { CircleCheck, CircleDashed, ClipboardList } from "lucide-react";
import { Link } from "react-router";
import { Status } from "../../components/bits";
import { Empty, LinkButton, Load, PageHead, Panel, Stats, Table } from "../../components/ui";
import { ago, count, money } from "../../lib/format";
import { useApi, useTitle } from "../../lib/hooks";
import type { OrderStatus } from "../../../shared/domain";

interface OverviewData {
  orders: Record<string, number>; setup: Record<string, number>;
  recent: { id: string; invoiceId: string; status: OrderStatus; customerName: string; total: number; createdAt: number; paymentMethod: string }[];
}
export function Dashboard() {
  useTitle("Store Console");
  const data = useApi<OverviewData>("/seller/overview");
  return (
    <Load of={data}>
      {(d) => {
        const o = d.orders, s = d.setup;
        const steps: [boolean, string, string, string][] = [[Boolean(s.zones), "Add a delivery area", "Customers can only order where you deliver.", "/console/shipping"], [Boolean(s.published), "Publish your first product", "Add photos, a price and stock.", "/console/products/new"], [Boolean(s.hasLogo), "Add a store logo", "It shows next to your products.", "/console/store"], [Boolean(s.hasReturnPolicy), "Write your return rules", "Tell customers what you accept.", "/console/store"], [(s.paymentMethods ?? 0) > 0, "Add a mobile wallet", "Cash on delivery is already on.", "/console/payments"]];
        const left = steps.filter(([done]) => !done);
        return (
          <div className="space-y-6">
            <PageHead title="Overview" action={<LinkButton to="/console/products/new" tone="primary">Add product</LinkButton>} />
            <Stats items={[
              { label: "New orders", value: o.newOrders ?? 0, to: "/console/orders?group=new", alert: Boolean(o.newOrders) }, { label: "To send", value: o.toShip ?? 0, to: "/console/orders?group=preparing" },
              { label: "Payments to check", value: o.paymentsToCheck ?? 0, to: "/console/orders?group=payment", alert: Boolean(o.paymentsToCheck) }, { label: "Open returns", value: o.openReturns ?? 0, to: "/console/orders?group=returns", alert: Boolean(o.openReturns) },
              { label: "Cancellation requests", value: o.cancelRequests ?? 0, to: "/console/orders?group=cancel_requests", alert: Boolean(o.cancelRequests) }, { label: "Low stock", value: s.lowStock ?? 0, to: "/console/inventory?level=low", alert: Boolean(s.lowStock) },
              { label: "Unread messages", value: s.unreadMessages ?? 0, to: "/console/messages" }, { label: "Unanswered questions", value: s.unansweredQuestions ?? 0, to: "/console/questions" },
            ]} />
            {left.length > 0 && <Panel title="Set up your store"><ul className="divide-y">{steps.map(([done, title, text, to]) => <li key={title} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">{done ? <CircleCheck className="size-5 shrink-0 text-brand" aria-label="Done" /> : <CircleDashed className="size-5 shrink-0 text-muted" aria-label="Not done" />}<div className="min-w-0 flex-1"><p className={done ? "text-muted" : "font-medium"}>{title}</p>{!done && <p className="text-sm text-muted">{text}</p>}</div>{!done && <LinkButton size="sm" to={to}>Open</LinkButton>}</li>)}</ul></Panel>}
            <div className="grid gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
              <section className="min-w-0"><div className="mb-3 flex items-baseline justify-between"><h2 className="text-lg">Recent orders</h2><Link to="/console/orders" className="font-medium text-brand hover:underline">See all</Link></div>
                <Table rows={d.recent} rowKey={(r) => r.id} to={(r) => `/console/orders/${r.id}`} empty={<Empty icon={ClipboardList} title="No orders yet">New orders show up here and in your notifications.</Empty>} columns={[{ head: "Order", cell: (r) => <span className="font-mono whitespace-nowrap">{r.invoiceId}</span> }, { head: "Customer", cell: (r) => r.customerName }, { head: "Status", cell: (r) => <Status kind="order" value={r.status} /> }, { head: "Placed", cell: (r) => <span className="whitespace-nowrap">{ago(r.createdAt)}</span>, wide: true }, { head: "Total", cell: (r) => money(r.total), right: true }]} /></section>
            </div>
            {o.orders ? <p className="text-sm text-muted">{count(o.orders, "order")} in total, {money(o.deliveredRevenue ?? 0)} delivered.</p> : null}
          </div>
        );
      }}
    </Load>
  );
}
