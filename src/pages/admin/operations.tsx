import { LifeBuoy } from "lucide-react";
import { Link, useParams } from "react-router";
import { TICKET_CATEGORY_LABEL, TICKET_STATUS_LABEL } from "../../../shared/domain";
import { Status } from "../../components/bits";
import { Badge, Button, Crumbs, Empty, Facts, FormError, LinkButton, Load, Note, PageHead, Pager, Panel, Pick, SearchBox, Select, Table, Tabs, Textarea, Tick, useFilters, useForm, useToast } from "../../components/ui";
import { api, query } from "../../lib/api";
import { ago, dateTime } from "../../lib/format";
import { useApi, useTitle } from "../../lib/hooks";
import { useSession } from "../../lib/session";
import type { Page, Tab, Ticket } from "../../lib/types";
import { TicketThread } from "../account/index";

// ------------------------------------------------------------------ orders

const PRIORITY: Record<string, string> = { low: "Low", normal: "Normal", high: "High", urgent: "Urgent" };
const OUTCOME = { none: "Not decided", seller_fault: "Seller at fault", customer_fault: "Customer at fault", no_fault: "Nobody at fault" };
export function SupportQueue() {
  useTitle("Support");
  const { get, set } = useFilters();
  const list = useApi<Page<Ticket> & { tabs: Tab[] }>(`/admin/support${query({ q: get("q"), status: get("status"), category: get("category"), mine: get("mine"), page: get("page") })}`);
  const tabs = list.data?.tabs ?? [];
  const n = (status: string) => tabs.find((t) => t.status === status)?.n ?? 0;
  const active = tabs.filter((t) => t.status !== "resolved" && t.status !== "closed").reduce((sum, t) => sum + t.n, 0);
  return (
    <div>
      <PageHead title="Support" />
      <Tabs label="Status" value={get("status")} onChange={(v) => set({ status: v })} items={[{ value: "", label: "Not finished", count: active }, { value: "open", label: "New", count: n("open") }, { value: "waiting_customer", label: "Waiting for customer", count: n("waiting_customer") }, { value: "waiting_seller", label: "Waiting for seller", count: n("waiting_seller") }, { value: "resolved", label: "Resolved" }, { value: "all", label: "All" }]} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchBox placeholder="Number, subject or email" />
        <Pick label="Topic" placeholder="Any topic" options={TICKET_CATEGORY_LABEL} value={get("category")} onChange={(e) => set({ category: e.target.value })} />
        <Pick label="Assigned" placeholder="Everyone's" options={{ "1": "Assigned to me" }} value={get("mine")} onChange={(e) => set({ mine: e.target.value })} />
      </div>
      <Load of={list}>{(d) => <><Table rows={d.items} rowKey={(x) => x.id} to={(x) => `/console/support/${x.id}`} empty={<Empty icon={LifeBuoy} title="No requests here" />} columns={[
        { head: "Subject", cell: (x) => <>{x.subject}<span className="block text-sm font-normal text-muted"><span className="font-mono">{x.number}</span>, {x.contactName}</span></> },
        { head: "Topic", cell: (x) => TICKET_CATEGORY_LABEL[x.category] },
        { head: "Status", cell: (x) => <Status kind="ticket" value={x.status} /> },
        { head: "Priority", cell: (x) => <Badge tone={x.priority === "urgent" ? "danger" : x.priority === "high" ? "warn" : "neutral"}>{PRIORITY[x.priority]}</Badge> },
        { head: "Store", wide: true, cell: (x) => x.storeName ?? "" },
        { head: "Assigned to", wide: true, cell: (x) => x.assignee ?? "Nobody" },
        { head: "Updated", cell: (x) => <span className="whitespace-nowrap">{ago(x.updatedAt)}</span> },
      ]} /><Pager page={d.page} pages={d.pages} total={d.total} noun="request" /></>}</Load>
    </div>
  );
}

interface FullTicket extends Ticket { contactEmail: string; storeId: string | null; userId: string | null; returnId?: string | null; assignedTo: string | null; resolution: string; staff: { id: string; name: string }[] }
function Reply({ t, done }: { t: FullTicket; done: () => Promise<void> }) {
  const form = useForm({ body: "", isInternal: false, nextStatus: "waiting_customer" });
  const internal = form.values.isInternal;
  return (
    <form className="mt-6 space-y-3" onSubmit={form.submit(async (v) => { await api.post(`/admin/support/${t.id}/messages`, v); form.reset({ ...v, body: "" }); await done(); })}>
      <FormError message={form.message} />
      <Textarea label={internal ? "Internal note" : "Reply"} rows={5} className={internal ? "bg-warn-soft!" : undefined} {...form.text("body")} />
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <Tick checked={internal} onChange={(e) => form.set("isInternal", e.target.checked)}>Only for the team</Tick>
        {!internal && <Pick label="Status after sending" options={{ waiting_customer: "Then wait for the customer", ...(t.storeId ? { waiting_seller: "Then wait for the seller" } : {}), in_progress: "Keep working on it" }} value={form.values.nextStatus} onChange={(e) => form.set("nextStatus", e.target.value)} />}
        <Button type="submit" tone="primary" busy={form.busy} disabled={form.values.body.trim().length < 2}>{internal ? "Save note" : "Send reply"}</Button>
      </div>
    </form>
  );
}
function Handling({ t, done }: { t: FullTicket; done: () => Promise<void> }) {
  const form = useForm({ status: t.status as string, priority: t.priority, assignedTo: t.assignedTo ?? "", outcome: t.outcome, resolution: t.resolution });
  const toast = useToast();
  const v = form.values;
  const dispute = t.category === "return_dispute";
  const closing = v.status === "resolved" || v.status === "closed";
  return (
    <Panel title="Handling">
      <form className="space-y-4" onSubmit={form.submit(async (x) => {
        await api.patch(`/admin/support/${t.id}`, { status: x.status, priority: x.priority, assignedTo: x.assignedTo || null, outcome: x.outcome, resolution: x.resolution === t.resolution ? "" : x.resolution });
        toast("Request updated");
        await done();
      })}>
        <FormError message={form.message} />
        <Select label="Status" options={TICKET_STATUS_LABEL} {...form.text("status")} />
        <Select label="Priority" options={PRIORITY} {...form.text("priority")} />
        <Select label="Assigned to" optional placeholder="Nobody" options={t.staff.map((s) => ({ value: s.id, label: s.name }))} {...form.text("assignedTo")} />
        {t.storeId && <Select label="Outcome" options={OUTCOME} hint={dispute ? "Decides the return when you resolve the request. Seller at fault accepts the return, anything else refuses it." : "Seller at fault lowers the store score."} {...form.text("outcome")} />}
        {closing && <Textarea label="Resolution" optional hint="Sent to the customer." {...form.text("resolution")} />}
        <Button type="submit" busy={form.busy} disabled={dispute && closing && v.outcome === "none"}>Save</Button>
      </form>
    </Panel>
  );
}
export function SupportDetail() {
  const { id = "" } = useParams();
  const ticket = useApi<FullTicket>(`/admin/support/${id}`);
  const { can } = useSession();
  useTitle(ticket.data?.subject ?? "Support");
  return (
    <Load of={{ ...ticket, data: ticket.data?.id === id ? ticket.data : undefined }}>
      {(t) => (
        <div className="max-w-6xl">
          <Crumbs items={[{ label: "Support", to: "/console/support" }, { label: t.number }]} />
          <PageHead title={t.subject}><Status kind="ticket" value={t.status} /></PageHead>
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
            <div className="min-w-0">
              {t.resolution && <Note tone="good" className="mb-5" title="Resolution">{t.resolution}</Note>}
              <TicketThread messages={t.messages ?? []} />
              <Reply t={t} done={ticket.reload} />
            </div>
            <div className="min-w-0 space-y-6">
              <Panel title="About">
                <Facts className="sm:grid-cols-1!" items={[
                  ["From", t.userId && can("customers.view") ? <Link key="c" to={`/console/customers/${t.userId}`} className="underline">{t.contactName}</Link> : `${t.contactName}${t.userId ? "" : " (guest)"}`],
                  ["Email", <a key="e" href={`mailto:${t.contactEmail}`} className="underline">{t.contactEmail}</a>],
                  ["Topic", TICKET_CATEGORY_LABEL[t.category]],
                  ["Order", t.orderId && <Link key="o" to={`/console/orders/${t.orderId}`} className="font-mono underline">{t.invoiceId}</Link>],
                  ["Sent", dateTime(t.createdAt)],
                ]} />
                {t.category === "return_dispute" && t.orderId && <LinkButton size="sm" className="mt-4" to={`/console/orders/${t.orderId}`}>See the return and its files</LinkButton>}
              </Panel>
              <Handling key={t.updatedAt} t={t} done={ticket.reload} />
            </div>
          </div>
        </div>
      )}
    </Load>
  );
}
