import { Users } from "lucide-react";
import { useParams } from "react-router";
import type { OrderStatus, TicketStatus } from "../../../shared/domain";
import { Status } from "../../components/bits";
import { Badge, Button, Crumbs, Empty, Facts, Load, Note, PageHead, Pager, Panel, Pick, SearchBox, Table, useAction, useAsk, useFilters } from "../../components/ui";
import { api, query } from "../../lib/api";
import { ago, date, dateTime, money } from "../../lib/format";
import { useApi, useTitle } from "../../lib/hooks";
import { useSession } from "../../lib/session";
import type { Page } from "../../lib/types";

// --------------------------------------------------------------- customers

interface CustomerRow { id: string; fullName: string; email: string; phone: string | null; status: string; verifiedAt: number | null; createdAt: number; lastLoginAt: number | null; role: string | null; orders: number }
export function Customers() {
  useTitle("Customers");
  const { get, set } = useFilters();
  const list = useApi<Page<CustomerRow>>(`/admin/customers${query({ q: get("q"), status: get("status"), page: get("page") })}`);
  return (
    <div>
      <PageHead title="Customers" />
      <div className="mb-4 flex flex-wrap gap-2"><SearchBox placeholder="Name, email or phone" /><Pick label="Status" placeholder="Any status" options={{ active: "Active", suspended: "Suspended", unverified: "Email not confirmed" }} value={get("status")} onChange={(e) => set({ status: e.target.value })} /></div>
      <Load of={list}>{(d) => <><Table rows={d.items} rowKey={(u) => u.id} to={(u) => `/console/customers/${u.id}`} empty={<Empty icon={Users} title="Nobody matches" />} columns={[
        { head: "Name", cell: (u) => <>{u.fullName}<span className="block text-sm font-normal text-muted">{u.email}</span></> },
        { head: "Status", cell: (u) => <span className="flex flex-wrap gap-1.5">{!u.verifiedAt ? <Badge tone="warn">Email not confirmed</Badge> : <Status value={u.status} />}{u.role && <Badge tone="copper">{u.role}</Badge>}</span> },
        { head: "Orders", right: true, cell: (u) => u.orders }, { head: "Joined", cell: (u) => date(u.createdAt) }, { head: "Last sign-in", wide: true, cell: (u) => u.lastLoginAt ? ago(u.lastLoginAt) : "Never" },
      ]} /><Pager page={d.page} pages={d.pages} total={d.total} noun="customer" /></>}</Load>
    </div>
  );
}
type CustomerView = Omit<CustomerRow, "orders" | "role"> & { statusReason: string; preferredDistrict: string | null; reviews: number; sessions: number; orders: { id: string; invoiceId: string; status: OrderStatus; total: number; createdAt: number }[]; tickets: { id: string; number: string; subject: string; status: TicketStatus; createdAt: number }[] };
export function Customer() {
  const { id = "" } = useParams();
  const data = useApi<CustomerView>(`/admin/customers/${id}`);
  const { can, user } = useSession();
  const [busy, run] = useAction();
  const ask = useAsk();
  useTitle(data.data?.fullName ?? "Customer");
  const toggle = async (u: CustomerView) => {
    const suspend = u.status === "active";
    const reason = await ask({ title: suspend ? `Suspend ${u.fullName}?` : `Reactivate ${u.fullName}?`, body: suspend ? "The person is signed out everywhere and cannot sign in. Open orders continue." : undefined, confirm: suspend ? "Suspend" : "Reactivate", danger: suspend, input: { label: suspend ? "Reason" : "Note (optional)", required: suspend, min: suspend ? 5 : undefined } });
    if (reason !== null && (await run(() => api.post(`/admin/customers/${id}/status`, { status: suspend ? "suspended" : "active", reason })))) await data.reload();
  };
  return (
    <Load of={data}>
      {(u) => (
        <div className="max-w-5xl space-y-6">
          <div><Crumbs items={[{ label: "Customers", to: "/console/customers" }, { label: u.fullName }]} /><PageHead title={u.fullName} action={can("customers.manage") && u.id !== user?.id && <Button tone={u.status === "active" ? "danger" : "plain"} busy={busy} onClick={() => void toggle(u)}>{u.status === "active" ? "Suspend account" : "Reactivate account"}</Button>}><Status value={u.status} /></PageHead></div>
          {u.status === "suspended" && <Note tone="danger" title="Suspended">{u.statusReason}</Note>}
          <Panel><Facts className="lg:grid-cols-3!" items={[["Email", <a key="m" href={`mailto:${u.email}`} className="underline">{u.email}</a>], ["Mobile", u.phone], ["District", u.preferredDistrict], ["Email confirmed", date(u.verifiedAt) || "No"], ["Joined", date(u.createdAt)], ["Last sign-in", dateTime(u.lastLoginAt) || "Never"], ["Signed-in devices", String(u.sessions)], ["Reviews", String(u.reviews)]]} /></Panel>
          <section><h2 className="mb-3 text-lg">Orders</h2><Table rows={u.orders} rowKey={(o) => o.id} to={can("orders.view") ? (o) => `/console/orders/${o.id}` : undefined} empty={<Empty icon={Users} title="No orders" />} columns={[{ head: "Order", cell: (o) => <span className="font-mono whitespace-nowrap">{o.invoiceId}</span> }, { head: "Status", cell: (o) => <Status kind="order" value={o.status} /> }, { head: "Placed", cell: (o) => date(o.createdAt) }, { head: "Total", right: true, cell: (o) => money(o.total) }]} /></section>
          {u.tickets.length > 0 && <section><h2 className="mb-3 text-lg">Support requests</h2><Table rows={u.tickets} rowKey={(t) => t.id} to={can("support.manage") ? (t) => `/console/support/${t.id}` : undefined} empty={null} columns={[{ head: "Subject", cell: (t) => t.subject }, { head: "Number", cell: (t) => <span className="font-mono">{t.number}</span> }, { head: "Status", cell: (t) => <Status kind="ticket" value={t.status} /> }, { head: "Sent", cell: (t) => date(t.createdAt) }]} /></section>}
        </div>
      )}
    </Load>
  );
}
