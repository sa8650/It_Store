import { ArrowDown, ArrowUp, Plus, Ticket, Truck } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { PAYMENT_METHOD_LABEL, type PaymentMethod } from "../../../shared/domain";
import { LOCATIONS } from "../../../shared/locations";
import { areaOptions, districtOptions, OneImage } from "../../components/bits";
import { Badge, Button, Dialog, Empty, FormError, IconButton, Input, Load, PageHead, Panel, Select, Switch, Table, Tabs, Textarea, Tick, useAction, useAsk, useForm, useToast } from "../../components/ui";
import { api, query } from "../../lib/api";
import { count, date, dayToMs, days, fromMinor, money, msToDay, toMinor } from "../../lib/format";
import { useApi, useDebounced, useTitle } from "../../lib/hooks";
import { useSession } from "../../lib/session";
import type { Page } from "../../lib/types";
import { DistrictPicker, type SellerProduct } from "./products";

type Done = () => Promise<void>;
/** Typed taka, or a clear message when it is not a number. */
const taka = (value: string, label: string): number | null => { if (!value.trim()) return null; const n = toMinor(value); if (n === null) throw new Error(`${label} must be a number.`); return n; };
const whole = (value: string, label: string): number | null => { if (!value.trim()) return null; if (!/^\d+$/.test(value.trim())) throw new Error(`${label} must be a whole number.`); return Number(value); };

function ProductPicker({ value, onChange }: { value: { id: string; name: string }[]; onChange: (v: { id: string; name: string }[]) => void }) {
  const [q, setQ] = useState("");
  const term = useDebounced(q, 250);
  const list = useApi<Page<SellerProduct>>(`/seller/products${query({ q: term, status: "published" })}`);
  const has = new Set(value.map((v) => v.id));
  return (
    <div>
      {value.length > 0 && <ul className="mb-2 flex flex-wrap gap-1.5">{value.map((p) => <li key={p.id}><button type="button" onClick={() => onChange(value.filter((x) => x.id !== p.id))} aria-label={`Remove ${p.name}`} className="max-w-64 truncate rounded-ctl border bg-brand-soft px-2.5 py-1 text-sm hover:line-through">{p.name}</button></li>)}</ul>}
      <input type="search" aria-label="Find products" placeholder="Find products" value={q} onChange={(e) => setQ(e.target.value)} className="ctl h-10" />
      <ul className="mt-2 max-h-52 divide-y overflow-y-auto rounded-ctl border">{(list.data?.items ?? []).map((p) => <li key={p.id}><label className="flex min-h-10 items-center gap-3 px-3"><input type="checkbox" className="size-4 accent-brand" checked={has.has(p.id)} onChange={() => onChange(has.has(p.id) ? value.filter((x) => x.id !== p.id) : [...value, { id: p.id, name: p.name }])} /><span className="min-w-0 flex-1 truncate">{p.name}</span><span className="text-sm text-muted">{money(p.price)}</span></label></li>)}{list.data?.items.length === 0 && <li className="p-3 text-muted">No published products match.</li>}</ul>
    </div>
  );
}

// ------------------------------------------------------------------ coupons

interface Coupon { id: string; code: string; description: string; kind: "percent" | "fixed"; percentOff: number | null; amountOff: number | null; minOrder: number; maxDiscount: number | null; startsAt: number | null; endsAt: number | null; usageLimit: number | null; perCustomerLimit: number | null; usedCount: number; isActive: number; disabledByAdmin: number; disabledReason: string; totalDiscount: number; products: { productId: string; mode: "include" | "exclude"; name: string }[] }
const worth = (k: Coupon) => (k.kind === "percent" ? `${k.percentOff}% off${k.maxDiscount ? `, up to ${money(k.maxDiscount)}` : ""}` : `${money(k.amountOff ?? 0)} off`);
export function couponState(k: Pick<Coupon, "disabledByAdmin" | "isActive" | "startsAt" | "endsAt" | "usageLimit" | "usedCount">): [string, "good" | "neutral" | "warn" | "danger"] {
  if (k.disabledByAdmin) return ["Stopped by our team", "danger"];
  if (!k.isActive) return ["Off", "neutral"];
  if (k.startsAt && k.startsAt > Date.now()) return ["Starts later", "warn"];
  if (k.endsAt && k.endsAt < Date.now()) return ["Ended", "neutral"];
  return k.usageLimit && k.usedCount >= k.usageLimit ? ["Used up", "neutral"] : ["Active", "good"];
}
function CouponDialog({ coupon, onClose, done }: { coupon: Coupon | null; onClose: () => void; done: Done }) {
  const k = coupon;
  const form = useForm({ code: k?.code ?? "", description: k?.description ?? "", kind: k?.kind ?? ("percent" as "percent" | "fixed"), percentOff: String(k?.percentOff ?? ""), amountOff: fromMinor(k?.amountOff), minOrder: k?.minOrder ? fromMinor(k.minOrder) : "", maxDiscount: fromMinor(k?.maxDiscount), startsAt: msToDay(k?.startsAt), endsAt: msToDay(k?.endsAt), usageLimit: String(k?.usageLimit ?? ""), perCustomerLimit: String(k?.perCustomerLimit ?? (k ? "" : 1)), isActive: k ? Boolean(k.isActive) : true, productMode: (k?.products[0]?.mode ?? "all") as "all" | "include" | "exclude", products: (k?.products ?? []).map((p) => ({ id: p.productId, name: p.name })) });
  const v = form.values;
  return (
    <Dialog open onClose={onClose} title={k ? `Edit ${k.code}` : "New coupon"} wide>
      <form className="space-y-4" onSubmit={form.submit(async (x) => {
        const body = { code: x.code, description: x.description, kind: x.kind, percentOff: x.kind === "percent" ? whole(x.percentOff, "The discount") : null, amountOff: x.kind === "fixed" ? taka(x.amountOff, "The discount") : null, minOrder: taka(x.minOrder, "The minimum order") ?? 0, maxDiscount: x.kind === "percent" ? taka(x.maxDiscount, "The largest discount") : null, startsAt: dayToMs(x.startsAt), endsAt: dayToMs(x.endsAt, true), usageLimit: whole(x.usageLimit, "Total uses"), perCustomerLimit: whole(x.perCustomerLimit, "Uses per customer"), isActive: x.isActive, productMode: x.productMode, productIds: x.products.map((p) => p.id) };
        await (k ? api.put(`/seller/coupons/${k.id}`, body) : api.post("/seller/coupons", body)); await done(); onClose();
      })}>
        <FormError message={form.message} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Code" placeholder="MAKER10" className="font-mono uppercase" {...form.text("code")} /><Select label="Discount type" options={{ percent: "Percent", fixed: "Fixed amount" }} {...form.text("kind")} />
          {v.kind === "percent" ? <><Input label="Discount" suffix="%" inputMode="numeric" {...form.text("percentOff")} /><Input label="Largest discount" optional prefix="৳" inputMode="decimal" {...form.text("maxDiscount")} /></> : <Input label="Discount" prefix="৳" inputMode="decimal" {...form.text("amountOff")} error={form.error("amountOff") ?? form.error("percentOff")} />}
          <Input label="Minimum order" optional prefix="৳" inputMode="decimal" {...form.text("minOrder")} /><Input label="Starts" optional type="date" {...form.text("startsAt")} /><Input label="Ends" optional type="date" hint="Works until the end of this day." {...form.text("endsAt")} /><Input label="Total uses" optional inputMode="numeric" placeholder="No limit" {...form.text("usageLimit")} /><Input label="Uses per customer" optional inputMode="numeric" placeholder="No limit" {...form.text("perCustomerLimit")} />
        </div>
        <Input label="Note for you" optional {...form.text("description")} />
        <Select wrap="max-w-sm" label="Products" options={{ all: "All products", include: "Only these products", exclude: "All except these products" }} {...form.text("productMode")} />
        {v.productMode !== "all" && <><ProductPicker value={v.products} onChange={(p) => form.patch({ products: p })} />{form.error("productIds") && <p className="text-sm text-danger">{form.error("productIds")}</p>}</>}
        <Switch label="Active" checked={v.isActive} onChange={(x) => form.set("isActive", x)} />
        <div className="flex justify-end gap-2"><Button tone="quiet" onClick={onClose}>Cancel</Button><Button type="submit" tone="primary" busy={form.busy}>Save coupon</Button></div>
      </form>
    </Dialog>
  );
}
function Redemptions({ coupon, onClose }: { coupon: Coupon; onClose: () => void }) {
  const list = useApi<{ id: string; discount: number; releasedAt: number | null; createdAt: number; invoiceId: string; orderId: string; customerName: string }[]>(`/seller/coupons/${coupon.id}/redemptions`);
  return <Dialog open onClose={onClose} title={`${coupon.code}: uses`} wide><Load of={list}>{(d) => d.length ? <ul className="divide-y">{d.map((r) => <li key={r.id} className="flex flex-wrap justify-between gap-x-4 py-2.5"><span><Link to={`/console/orders/${r.orderId}`} className="font-mono underline">{r.invoiceId}</Link> {r.customerName}</span><span className="text-muted">{date(r.createdAt)}, {money(r.discount)}{r.releasedAt && ", order cancelled"}</span></li>)}</ul> : <p className="text-muted">Nobody used this coupon yet.</p>}</Load></Dialog>;
}
export function Coupons() {
  useTitle("Coupons");
  const list = useApi<Coupon[]>("/seller/coupons");
  const [edit, setEdit] = useState<Coupon | "new" | null>(null);
  const [uses, setUses] = useState<Coupon | null>(null);
  const [busy, run] = useAction();
  const ask = useAsk();
  const create = <Button tone="primary" icon={Plus} onClick={() => setEdit("new")}>New coupon</Button>;
  return (
    <div>
      <PageHead title="Coupons" action={create}>Customers enter the code in the cart. You pay for the discount.</PageHead>
      <Load of={list}>{(rows) => <Table rows={rows} rowKey={(k) => k.id} empty={<Empty icon={Ticket} title="No coupons yet" action={create} />} columns={[
        { head: "Code", cell: (k) => <span className="font-mono">{k.code}</span> },
        { head: "Discount", cell: (k) => <>{worth(k)}{k.minOrder > 0 && <span className="block text-muted">From {money(k.minOrder)}</span>}</> },
        { head: "Status", cell: (k) => { const [label, tone] = couponState(k); return <><Badge tone={tone}>{label}</Badge>{k.disabledReason && <span className="mt-1 block text-sm text-danger">{k.disabledReason}</span>}</>; } },
        { head: "Dates", cell: (k) => k.startsAt || k.endsAt ? [k.startsAt && `From ${date(k.startsAt)}`, k.endsAt && `until ${date(k.endsAt)}`].filter(Boolean).join(" ") : "Always", wide: true },
        { head: "Used", right: true, cell: (k) => <button type="button" className="underline" onClick={() => setUses(k)}>{k.usedCount}{k.usageLimit ? ` of ${k.usageLimit}` : ""}</button> }, { head: "Given away", right: true, cell: (k) => money(k.totalDiscount) },
        { head: "", right: true, cell: (k) => <span className="flex justify-end gap-1"><Button size="sm" onClick={() => setEdit(k)}>Edit</Button>{k.usedCount === 0 && <Button size="sm" tone="quiet" disabled={busy} onClick={async () => { if ((await ask({ title: `Delete ${k.code}?`, confirm: "Delete", danger: true })) !== null) { await run(() => api.delete(`/seller/coupons/${k.id}`)); await list.reload(); } }}>Delete</Button>}</span> },
      ]} />}</Load>
      {edit && <CouponDialog coupon={edit === "new" ? null : edit} onClose={() => setEdit(null)} done={list.reload} />}
      {uses && <Redemptions coupon={uses} onClose={() => setUses(null)} />}
    </div>
  );
}

// ----------------------------------------------------------------- shipping

interface Rate { service: "standard" | "express"; fee: number; freeOver: number | null; minDays: number; maxDays: number }
interface Zone { id: string; name: string; isActive: number; areas: { district: string; area: string }[]; rates: Rate[] }
const isEverywhere = (z: Zone) => z.areas.some((a) => a.district === "");
function covers(z: Zone): string {
  if (isEverywhere(z)) return "All other districts";
  const whole = z.areas.filter((a) => !a.area).map((a) => a.district);
  const parts = z.areas.filter((a) => a.area).map((a) => `${a.area} (${a.district})`);
  const all = [...whole, ...parts];
  return all.slice(0, 6).join(", ") + (all.length > 6 ? ` and ${all.length - 6} more` : "");
}
const blankRate = { on: false, fee: "", freeOver: "", minDays: "1", maxDays: "3" };
function ZoneDialog({ zone, zones, onClose, done }: { zone: Zone | null; zones: Zone[]; onClose: () => void; done: Done }) {
  const others = zones.filter((z) => z.id !== zone?.id);
  const taken = new Map(others.flatMap((z) => z.areas.filter((a) => a.district && !a.area).map((a) => [a.district, z.name] as const)));
  const everywhereTaken = others.some(isEverywhere);
  const one = zone && !isEverywhere(zone) && zone.areas.every((a) => a.area) ? zone.areas[0]!.district : "";
  const [mode, setMode] = useState<"districts" | "areas" | "all">(!zone ? "districts" : isEverywhere(zone) ? "all" : one ? "areas" : "districts");
  const [district, setDistrict] = useState(one);
  const rate = (s: Rate["service"], fallback: Partial<typeof blankRate>) => { const r = zone?.rates.find((x) => x.service === s); return r ? { on: true, fee: fromMinor(r.fee), freeOver: fromMinor(r.freeOver), minDays: String(r.minDays), maxDays: String(r.maxDays) } : { ...blankRate, ...fallback }; };
  const form = useForm({ name: zone?.name ?? "", isActive: zone ? Boolean(zone.isActive) : true, districts: zone?.areas.filter((a) => a.district && !a.area).map((a) => a.district) ?? [], areas: zone?.areas.filter((a) => a.area).map((a) => a.area) ?? [], standard: rate("standard", { on: !zone }), express: rate("express", { minDays: "0", maxDays: "1" }) });
  const v = form.values;
  const areaTaken = new Map(others.flatMap((z) => z.areas.filter((a) => a.area && a.district === district).map((a) => [a.area, z.name] as const)));
  return (
    <Dialog open onClose={onClose} title={zone ? `Edit ${zone.name}` : "New delivery area"} wide>
      <form className="space-y-5" onSubmit={form.submit(async (x) => {
        const areas = mode === "all" ? [{ district: "", area: "" }] : mode === "areas" ? x.areas.map((area) => ({ district, area })) : x.districts.map((d) => ({ district: d, area: "" }));
        const rates = (["standard", "express"] as const).filter((s) => x[s].on).map((service) => ({ service, fee: taka(x[service].fee, "The fee") ?? 0, freeOver: taka(x[service].freeOver, "Free delivery from"), minDays: whole(x[service].minDays, "Days") ?? 0, maxDays: whole(x[service].maxDays, "Days") ?? 0 }));
        if (!rates.length) throw new Error("Turn on at least one delivery speed.");
        const body = { name: x.name, isActive: x.isActive, areas, rates };
        await (zone ? api.put(`/seller/shipping/${zone.id}`, body) : api.post("/seller/shipping", body)); await done(); onClose();
      })}>
        <FormError message={form.message} />
        <Input wrap="max-w-sm" label="Name" placeholder="Inside Dhaka" {...form.text("name")} />
        <div><Tabs label="Coverage" value={mode} onChange={(m) => setMode(m as typeof mode)} items={[{ value: "districts", label: "Districts" }, { value: "areas", label: "Parts of one district" }, ...(everywhereTaken ? [] : [{ value: "all", label: "Everywhere else" }])]} />
          {mode === "districts" && <DistrictPicker value={v.districts} onChange={(d) => form.patch({ districts: d })} blocked={(d) => (taken.has(d) ? `Already in ${taken.get(d)}` : null)} error={form.error("areas")} />}
          {mode === "areas" && <div className="space-y-3"><Select wrap="max-w-sm" label="District" placeholder="Choose a district" options={districtOptions} value={district} onChange={(e) => { setDistrict(e.target.value); form.patch({ areas: [] }); }} />{district && <fieldset><legend className="mb-1.5 text-sm font-medium">Cities and upazilas</legend><div className="grid max-h-56 grid-cols-2 gap-x-4 overflow-y-auto rounded-ctl border p-3 sm:grid-cols-3">{areaOptions(district).map(({ value: a }) => <label key={a} title={areaTaken.has(a) ? `Already in ${areaTaken.get(a)}` : undefined} className="flex min-h-8 items-center gap-2"><input type="checkbox" className="size-4 accent-brand" disabled={areaTaken.has(a)} checked={v.areas.includes(a)} onChange={() => form.patch({ areas: v.areas.includes(a) ? v.areas.filter((x) => x !== a) : [...v.areas, a] })} />{a}</label>)}</div></fieldset>}<p className="text-sm text-muted">These rates win over a rate for the whole district.</p></div>}
          {mode === "all" && <p className="text-muted">Used for every district that is not in another delivery area. {count(Object.keys(LOCATIONS).length - taken.size, "district")} at the moment.</p>}
        </div>
        {(["standard", "express"] as const).map((s) => { const r = v[s]; const put = (c: Partial<typeof blankRate>) => form.patch({ [s]: { ...r, ...c } }); return <div key={s} className="border-t pt-4"><Tick checked={r.on} onChange={(e) => put({ on: e.target.checked })}><span className="font-medium">{s === "standard" ? "Standard delivery" : "Express delivery"}</span></Tick>{r.on && <div className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-4"><Input label="Fee" prefix="৳" inputMode="decimal" placeholder="0" value={r.fee} onChange={(e) => put({ fee: e.target.value })} /><Input label="Free from" optional prefix="৳" inputMode="decimal" value={r.freeOver} onChange={(e) => put({ freeOver: e.target.value })} /><Input label="Fastest" suffix="days" inputMode="numeric" value={r.minDays} onChange={(e) => put({ minDays: e.target.value })} /><Input label="Longest" suffix="days" inputMode="numeric" value={r.maxDays} onChange={(e) => put({ maxDays: e.target.value })} /></div>}</div>; })}
        <div className="border-t pt-4"><Switch label="Active" hint="Turn off to stop deliveries here for a while." checked={v.isActive} onChange={(x) => form.set("isActive", x)} /></div>
        <div className="flex justify-end gap-2"><Button tone="quiet" onClick={onClose}>Cancel</Button><Button type="submit" tone="primary" busy={form.busy}>Save area</Button></div>
      </form>
    </Dialog>
  );
}
export function Shipping() {
  useTitle("Delivery areas");
  const list = useApi<Zone[]>("/seller/shipping");
  const [edit, setEdit] = useState<Zone | "new" | null>(null);
  const [busy, run] = useAction();
  const ask = useAsk();
  const create = <Button tone="primary" icon={Plus} onClick={() => setEdit("new")}>Add area</Button>;
  return (
    <div className="max-w-4xl">
      <PageHead title="Delivery areas" action={create}>Set where you deliver, what it costs and how long it takes. Most stores need two: inside Dhaka and everywhere else.</PageHead>
      <Load of={list}>{(zones) => zones.length ? <ul className="space-y-3">{zones.map((z) => <li key={z.id} className="box p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><h2 className="flex items-center gap-2 text-base">{z.name}{!z.isActive && <Badge>Off</Badge>}</h2><p className="text-muted">{covers(z)}</p></div><div className="flex gap-1"><Button size="sm" onClick={() => setEdit(z)}>Edit</Button><Button size="sm" tone="quiet" disabled={busy} onClick={async () => { if ((await ask({ title: `Delete ${z.name}?`, body: "Customers there can no longer order from you.", confirm: "Delete", danger: true })) !== null) { await run(() => api.delete(`/seller/shipping/${z.id}`)); await list.reload(); } }}>Delete</Button></div></div><ul className="mt-3 flex flex-wrap gap-x-8 gap-y-1 border-t pt-3">{z.rates.map((r) => <li key={r.service}><span className="font-medium">{r.service === "standard" ? "Standard" : "Express"}</span> {r.fee ? money(r.fee) : "Free"}, {days(r.minDays, r.maxDays)}{r.freeOver ? `, free from ${money(r.freeOver)}` : ""}</li>)}</ul></li>)}</ul> : <Empty icon={Truck} title="No delivery areas yet" action={create}>Customers cannot order until you add one.</Empty>}</Load>
      {edit && list.data && <ZoneDialog zone={edit === "new" ? null : edit} zones={list.data} onClose={() => setEdit(null)} done={list.reload} />}
    </div>
  );
}

// ----------------------------------------------------------------- payments

interface Method { method: PaymentMethod; accountType: string; accountName: string; accountNumber: string; instructions: string; requiresReference: number; isEnabled: number }
interface CodAdvance { mode: string; minor: number }
function MethodForm({ method, saved, codAdvance, done }: { method: PaymentMethod; saved?: Method; codAdvance?: CodAdvance; done: Done }) {
  const { user } = useSession();
  const toast = useToast();
  const cod = method === "cod";
  const form = useForm({ accountType: saved?.accountType && saved.accountType !== "none" ? saved.accountType : "personal", accountName: saved?.accountName ?? user?.store?.name ?? "", accountNumber: saved?.accountNumber ?? "", instructions: saved?.instructions ?? "", requiresReference: saved ? Boolean(saved.requiresReference) : true, isEnabled: saved ? Boolean(saved.isEnabled) : true, advanceMode: codAdvance?.mode ?? "none", advanceTaka: String(Math.round((codAdvance?.minor ?? 0) / 100)) });
  const v = form.values;
  return (
    <Panel title={PAYMENT_METHOD_LABEL[method]} action={cod ? <Badge tone="good">Always on</Badge> : <Badge tone={saved?.isEnabled ? "good" : "neutral"}>{!saved ? "Not set up" : saved.isEnabled ? "On" : "Off"}</Badge>}>
      <form className="space-y-4" onSubmit={form.submit(async (x) => {
        await api.put(`/seller/payment-methods/${method}`, cod
          ? { instructions: x.instructions, isEnabled: true, advanceMode: x.advanceMode, advanceMinor: (whole(x.advanceTaka, "The advance amount") ?? 0) * 100 }
          : x);
        toast(`${PAYMENT_METHOD_LABEL[method]} saved`); await done();
      })}>
        <FormError message={form.message} />
        {!cod && <><div className="grid gap-4 sm:grid-cols-3"><Select label="Account type" options={{ personal: "Personal", merchant: "Merchant", agent: "Agent" }} {...form.text("accountType")} /><Input label="Account name" {...form.text("accountName")} /><Input label="Number" type="tel" inputMode="tel" placeholder="01XXXXXXXXX" {...form.text("accountNumber")} /></div>
          <Tick checked={v.requiresReference} onChange={(e) => form.set("requiresReference", e.target.checked)} hint="Otherwise customers can send it later from the order page.">Ask for the transaction ID at checkout</Tick></>}
        <Textarea label="Instructions" optional rows={2} placeholder={cod ? "Please keep the exact amount ready." : "Use Send Money, not Payment."} {...form.text("instructions")} />
        {cod && (
          <div className="space-y-3 border-t pt-4">
            <div>
              <p className="text-sm font-medium">Advance on cash-on-delivery orders</p>
              <p className="mt-0.5 text-sm text-muted">The buyer pays the advance with one of your wallet methods below and you confirm it before accepting the order.</p>
            </div>
            <Select label="Customers pay up front" options={{ none: "No advance", delivery: "The delivery charge in advance", custom: "A fixed amount I choose" }} {...form.text("advanceMode")} />
            {v.advanceMode === "custom" && <Input label="Advance amount" suffix="৳" inputMode="numeric" hint="At least ৳1. The checkout never takes more than half of the order total." {...form.text("advanceTaka")} />}
          </div>
        )}
        {!cod && <Switch label="Offer this at checkout" checked={v.isEnabled} onChange={(x) => form.set("isEnabled", x)} />}
        <Button type="submit" busy={form.busy}>Save</Button>
      </form>
    </Panel>
  );
}
export function Payments() {
  useTitle("Payment methods");
  const list = useApi<{ methods: Method[]; custom: CustomMethod[]; codAdvance: CodAdvance }>("/seller/payment-methods");
  return <div className="max-w-3xl"><PageHead title="Payment methods">Customers pay you directly. Check each transaction ID in your wallet app before you confirm the payment.</PageHead><Load of={list}>{(d) => <div className="space-y-5">{(["cod", "bkash", "nagad", "rocket"] as const).map((m) => <MethodForm key={m} method={m} saved={d.methods.find((x) => x.method === m)} codAdvance={d.codAdvance} done={list.reload} />)}<CustomMethods methods={d.custom} done={list.reload} /></div>}</Load></div>;
}

/** A store's own payment method (a wallet or bank account that is not one of the four above). */
interface CustomMethod { id: string; name: string; accountType: string; accountName: string; accountNumber: string; instructions: string; requiresReference: boolean; isEnabled: boolean; position: number }
const MAX_CUSTOM_METHODS = 10;
const customBody = (m: CustomMethod, change: Partial<CustomMethod> = {}) => ({ name: m.name, accountType: m.accountType, accountName: m.accountName, accountNumber: m.accountNumber, instructions: m.instructions, requiresReference: m.requiresReference, isEnabled: m.isEnabled, ...change });

function CustomMethodDialog({ item, onClose, done }: { item: CustomMethod | null; onClose: () => void; done: Done }) {
  const toast = useToast();
  const form = useForm({ name: item?.name ?? "", accountType: item?.accountType ?? "personal", accountName: item?.accountName ?? "", accountNumber: item?.accountNumber ?? "", instructions: item?.instructions ?? "", requiresReference: item ? item.requiresReference : true, isEnabled: item ? item.isEnabled : true });
  const v = form.values;
  return (
    <Dialog open onClose={onClose} title={item ? `Edit ${item.name}` : "Add Payment Method"} wide>
      <form className="space-y-4" onSubmit={form.submit(async (x) => {
        const body = { name: x.name, accountType: x.accountType, accountName: x.accountName, accountNumber: x.accountNumber, instructions: x.instructions, requiresReference: x.requiresReference, isEnabled: x.isEnabled };
        await (item ? api.put(`/seller/payment-methods/custom/${item.id}`, body) : api.post("/seller/payment-methods/custom", body));
        toast(`${x.name} saved`); await done(); onClose();
      })}>
        <FormError message={form.message} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Method name" placeholder="Upay" hint="Shown to customers at checkout." {...form.text("name")} />
          <Select label="Account type" options={{ personal: "Personal", merchant: "Merchant", agent: "Agent" }} {...form.text("accountType")} />
          <Input label="Account name" {...form.text("accountName")} />
          <Input label="Account number" type="tel" inputMode="tel" {...form.text("accountNumber")} />
        </div>
        <Textarea label="Instructions" optional rows={2} placeholder="Use Send Money, not Payment." {...form.text("instructions")} />
        <Tick checked={v.requiresReference} onChange={(e) => form.set("requiresReference", e.target.checked)} hint="Otherwise customers can send it later from the order page.">Ask for the transaction ID at checkout</Tick>
        <Switch label="Offer at checkout" checked={v.isEnabled} onChange={(x) => form.set("isEnabled", x)} />
        <div className="flex justify-end gap-2"><Button tone="quiet" onClick={onClose}>Cancel</Button><Button type="submit" tone="primary" busy={form.busy}>Save payment method</Button></div>
      </form>
    </Dialog>
  );
}
function CustomMethods({ methods, done }: { methods: CustomMethod[]; done: Done }) {
  const [edit, setEdit] = useState<CustomMethod | "new" | null>(null);
  const [busy, run] = useAction();
  const ask = useAsk();
  const toast = useToast();
  const move = (index: number, dir: -1 | 1) => {
    const j = index + dir;
    if (j < 0 || j >= methods.length) return;
    const order = methods.map((m) => m.id);
    [order[index], order[j]] = [order[j]!, order[index]!];
    void run(async () => { await api.put("/seller/payment-methods/reorder", { ids: order }); await done(); });
  };
  const toggle = (m: CustomMethod) => void run(async () => { await api.put(`/seller/payment-methods/custom/${m.id}`, customBody(m, { isEnabled: !m.isEnabled })); toast(m.isEnabled ? `${m.name} is off` : `${m.name} is on`); await done(); });
  const remove = async (m: CustomMethod) => {
    if ((await ask({ title: `Delete ${m.name}?`, body: "Orders already placed keep their payment details. A method that orders use cannot be deleted; turn it off instead.", confirm: "Delete", danger: true })) === null) return;
    await run(async () => { await api.delete(`/seller/payment-methods/custom/${m.id}`); await done(); }, `${m.name} deleted`);
  };
  return (
    <>
      <Panel title="Other payment methods" action={<Button size="sm" tone="primary" icon={Plus} disabled={methods.length >= MAX_CUSTOM_METHODS} onClick={() => setEdit("new")}>Add Payment Method</Button>}>
        {methods.length ? (
          <ul className="divide-y">{methods.map((m, i) => (
            <li key={m.id} className="flex flex-wrap items-center gap-3 py-3 first:pt-0 last:pb-0">
              <div className="min-w-0 flex-1 basis-56">
                <p className="font-medium">{m.name} {!m.isEnabled && <Badge tone="neutral">Off</Badge>}</p>
                <p className="truncate text-sm text-muted">{m.accountName}, {m.accountNumber}{m.requiresReference ? " · asks for the transaction ID" : ""}</p>
              </div>
              <IconButton label={`Move ${m.name} up`} icon={ArrowUp} disabled={busy || i === 0} onClick={() => move(i, -1)} />
              <IconButton label={`Move ${m.name} down`} icon={ArrowDown} disabled={busy || i === methods.length - 1} onClick={() => move(i, 1)} />
              <Button size="sm" onClick={() => setEdit(m)}>Edit</Button>
              <Button size="sm" tone="quiet" disabled={busy} onClick={() => toggle(m)}>{m.isEnabled ? "Turn off" : "Turn on"}</Button>
              <Button size="sm" tone="quiet" disabled={busy} onClick={() => void remove(m)}>Delete</Button>
            </li>
          ))}</ul>
        ) : <p className="text-muted">Add a wallet or bank account that is not listed above. Customers see it at checkout next to the other methods.</p>}
      </Panel>
      {edit && <CustomMethodDialog item={edit === "new" ? null : edit} onClose={() => setEdit(null)} done={done} />}
    </>
  );
}

// --------------------------------------------------------------- store page

interface StoreData { id: string; name: string; slug: string; description: string; announcement: string; isOpen: number; closedMessage: string; returnPolicy: string; returnWindowDays: number; shippingPolicy: string; handlingDays: number; businessAddress: string; supportPhone: string; supportEmail: string; showSupportContact: number; logoAssetId: string | null; logo: string | null; followers: number; maxReturnDays: number; seo: { homeTitle: string; homeDescription: string } | null; collections: { id: string; name: string; items: string[] }[] }
function StoreForm({ s, done }: { s: StoreData; done: Done }) {
  const toast = useToast();
  const { refresh } = useSession();
  const [logo, setLogo] = useState(s.logoAssetId && s.logo ? { id: s.logoAssetId, url: s.logo } : null);
  const form = useForm({ name: s.name, description: s.description, announcement: s.announcement, isOpen: Boolean(s.isOpen), closedMessage: s.closedMessage, businessAddress: s.businessAddress, supportPhone: s.supportPhone, supportEmail: s.supportEmail, showSupportContact: Boolean(s.showSupportContact), returnPolicy: s.returnPolicy, returnWindowDays: String(s.returnWindowDays), shippingPolicy: s.shippingPolicy, handlingDays: String(s.handlingDays) });
  const v = form.values;
  return (
    <form className="space-y-5" onSubmit={form.submit(async (x) => {
      await api.patch("/seller/store", { ...x, returnWindowDays: whole(x.returnWindowDays, "The return period") ?? 0, handlingDays: whole(x.handlingDays, "Packing time") ?? 0, logoAssetId: logo?.id ?? null });
      toast("Store settings saved");
      await refresh(); // the header and footer show the new logo and name at once
      await done();
    })}>
      <FormError message={form.message} />
      <Panel title="Brand identity"><div className="space-y-5"><OneImage purpose="store" label="Logo" hint="Square, at least 200 by 200 pixels. Until you add one, the default mark is shown." value={logo} onChange={setLogo} /><Input label="Store name" hint="Shown in the header, the footer and on search results." {...form.text("name")} /></div></Panel>
      <Panel title="About"><div className="space-y-5"><Textarea label="About the store" {...form.text("description")} /><Input label="Announcement" optional placeholder="Parcels go out again on Saturday" hint="Shown at the top of your store page." {...form.text("announcement")} /></div></Panel>
      <Panel title="Business details"><div className="space-y-4"><Input label="Office address" optional {...form.text("businessAddress")} /><div className="grid gap-4 sm:grid-cols-2"><Input label="Support phone" optional type="tel" {...form.text("supportPhone")} /><Input label="Support email" optional type="email" {...form.text("supportEmail")} /></div><Tick checked={v.showSupportContact} onChange={(e) => form.set("showSupportContact", e.target.checked)} hint="Customers with an order always see them on the order page.">Show these on my store page</Tick></div></Panel>
      <Panel title="Opening"><Switch label={v.isOpen ? "The store is open" : "The store is closed"} hint="While closed, customers see your products but cannot order." checked={v.isOpen} onChange={(x) => form.set("isOpen", x)} />{!v.isOpen && <div className="mt-4"><Input label="Message to customers" optional placeholder="Back on Sunday" {...form.text("closedMessage")} /></div>}</Panel>
      <Panel title="Policies and periods"><div className="space-y-4"><div className="grid gap-4 sm:grid-cols-2"><Input label="Return period" suffix="days" inputMode="numeric" hint={`0 to ${s.maxReturnDays} days after delivery.`} {...form.text("returnWindowDays")} /><Input label="Packing time" suffix="days" inputMode="numeric" hint="Orders you send later count as late." {...form.text("handlingDays")} /></div><Textarea label="Return rules" optional {...form.text("returnPolicy")} /><Textarea label="Delivery information" optional {...form.text("shippingPolicy")} /></div></Panel>
      <Button type="submit" tone="primary" size="lg" busy={form.busy}>Save store settings</Button>
    </form>
  );
}
function SearchForm({ seo, done }: { seo: StoreData["seo"]; done: Done }) {
  const toast = useToast();
  const form = useForm({ homeTitle: seo?.homeTitle ?? "", homeDescription: seo?.homeDescription ?? "" });
  if (!seo) return <Panel title="Search results"><p className="text-muted">Only the owner, or someone with settings access, can change the homepage title and description that search engines show.</p></Panel>;
  return (
    <form className="space-y-4" onSubmit={form.submit(async (x) => { await api.put("/seller/store/seo", x); toast("Search results saved"); await done(); })}>
      <FormError message={form.message} />
      <Panel title="Search results"><div className="space-y-4"><Input label="Homepage title" hint={`${form.values.homeTitle.length} characters. About 60 are shown.`} {...form.text("homeTitle")} /><Textarea label="Homepage description" rows={2} hint={`${form.values.homeDescription.length} characters. About 155 are shown.`} {...form.text("homeDescription")} /><Button type="submit" tone="primary" busy={form.busy}>Save search results</Button></div></Panel>
    </form>
  );
}
function CollectionDialog({ item, onClose, done }: { item: StoreData["collections"][number] | null; onClose: () => void; done: Done }) {
  const known = useApi<{ id: string; name: string }[]>(item?.items.length ? `/products/by-ids?ids=${item.items.join(",")}` : null);
  const names = new Map((known.data ?? []).map((p) => [p.id, p.name]));
  const form = useForm({ name: item?.name ?? "", products: (item?.items ?? []).map((id) => ({ id, name: "" })) });
  return <Dialog open onClose={onClose} title={item ? "Edit collection" : "New collection"} wide><form className="space-y-4" onSubmit={form.submit(async (v) => { const body = { name: v.name, items: v.products.map((p) => p.id) }; await (item ? api.put(`/seller/collections/${item.id}`, body) : api.post("/seller/collections", body)); await done(); onClose(); })}><FormError message={form.message} /><Input label="Name" placeholder="Starter kits" {...form.text("name")} /><ProductPicker value={form.values.products.map((p) => ({ id: p.id, name: p.name || names.get(p.id) || "Hidden product" }))} onChange={(p) => form.patch({ products: p })} /><div className="flex justify-end gap-2"><Button tone="quiet" onClick={onClose}>Cancel</Button><Button type="submit" tone="primary" busy={form.busy}>Save collection</Button></div></form></Dialog>;
}
export function StoreSettings() {
  useTitle("Store settings");
  const data = useApi<StoreData>("/seller/store");
  const [edit, setEdit] = useState<StoreData["collections"][number] | "new" | null>(null);
  const [busy, run] = useAction();
  const ask = useAsk();
  if (data.loading && !data.data) return <Load of={data}>{() => null}</Load>;
  return (
    <div className="max-w-3xl">
      <PageHead title="Store settings">Your store's name, logo, contact details, policies and search results. Changes show across the site straight away.</PageHead>
      <Load of={data}>{(s) => <div className="space-y-8"><StoreForm s={s} done={data.reload} /><SearchForm seo={s.seo} done={data.reload} />
        <Panel title="Collections" action={s.collections.length < 12 && <Button size="sm" icon={Plus} onClick={() => setEdit("new")}>New collection</Button>}>{s.collections.length ? <ul className="divide-y">{s.collections.map((c) => <li key={c.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0"><span className="flex-1 font-medium">{c.name} <span className="font-normal text-muted">({count(c.items.length, "product")})</span></span><Button size="sm" onClick={() => setEdit(c)}>Edit</Button><Button size="sm" tone="quiet" disabled={busy} onClick={async () => { if ((await ask({ title: `Delete ${c.name}?`, body: "The products stay in your store.", confirm: "Delete", danger: true })) !== null) { await run(() => api.delete(`/seller/collections/${c.id}`)); await data.reload(); } }}>Delete</Button></li>)}</ul> : <p className="text-muted">Group products on your store page, for example starter kits or new arrivals.</p>}</Panel>
</div>}</Load>
      {edit && <CollectionDialog item={edit === "new" ? null : edit} onClose={() => setEdit(null)} done={data.reload} />}
    </div>
  );
}
