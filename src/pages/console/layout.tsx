import { Bell, BarChart3, Boxes, CircleCheck, CircleHelp, ClipboardList, CreditCard, FileText, Flag, FolderTree, LayoutDashboard, LayoutTemplate, LifeBuoy, Mail, Megaphone, MessageSquare, Newspaper, Package, ScrollText, Search, ServerCog, Settings, ShieldCheck, Star, Store, Tags, Ticket, Truck, Users, Inbox, type LucideIcon } from "lucide-react";
import { Navigate, Outlet, useLocation } from "react-router";
import { WorkLayout, type NavItem } from "../../components/shell";
import { Empty, LinkButton, Loading } from "../../components/ui";
import { useSession } from "../../lib/session";

interface Entry extends NavItem { need: string | null; icon: LucideIcon }
/** One menu for the whole Store Console. `need` is the permission that shows the item; null means any signed-in staff. */
export const MENU: { label?: string; items: Entry[] }[] = [
  { items: [
    { to: "/console", label: "Overview", icon: LayoutDashboard, end: true, need: "overview.view" },
    { to: "/console/setup", label: "Store setup", icon: CircleCheck, need: "overview.view" },
  ] },
  { label: "Sales", items: [
    { to: "/console/orders", label: "Orders", icon: ClipboardList, need: "orders.view" },
    { to: "/console/shipping", label: "Delivery areas", icon: Truck, need: "store.manage" },
    { to: "/console/payments", label: "Payment methods", icon: CreditCard, need: "store.manage" },
    { to: "/console/coupons", label: "Coupons", icon: Ticket, need: "coupons.manage" },
    { to: "/console/promotions", label: "Promotions", icon: Megaphone, need: "content.manage" },
  ] },
  { label: "Catalogue", items: [
    { to: "/console/products", label: "Products", icon: Package, need: "products.view" },
    { to: "/console/inventory", label: "Stock", icon: Boxes, need: "products.view" },
    { to: "/console/categories", label: "Categories", icon: FolderTree, need: "catalog.manage" },
    { to: "/console/brands", label: "Brands", icon: Tags, need: "catalog.manage" },
    { to: "/console/reports/search", label: "Search words", icon: Search, need: "catalog.manage" },
  ] },
  { label: "Customers", items: [
    { to: "/console/customers", label: "Customers", icon: Users, need: "customers.view" },
    { to: "/console/messages", label: "Messages", icon: MessageSquare, need: "messages.manage" },
    { to: "/console/questions", label: "Questions", icon: CircleHelp, need: "reviews.moderate" },
    { to: "/console/reviews", label: "Reviews", icon: Star, need: "reviews.moderate" },
    { to: "/console/reviews/moderation", label: "Review moderation", icon: Star, need: "reviews.moderate" },
    { to: "/console/support", label: "Support", icon: LifeBuoy, need: "support.manage" },
  ] },
  { label: "Insight", items: [
    { to: "/console/reports", label: "Analytics", icon: BarChart3, need: "reports.manage" },
    { to: "/console/reports/moderation", label: "Reports", icon: Flag, need: "reports.manage" },
  ] },
  { label: "Website", items: [
    { to: "/console/store", label: "Store settings", icon: Store, need: "store.manage" },
    { to: "/console/homepage", label: "Homepage", icon: LayoutTemplate, need: "content.manage" },
    { to: "/console/notices", label: "Site notices", icon: Bell, need: "content.manage" },
    { to: "/console/pages", label: "Pages", icon: FileText, need: "content.manage" },
    { to: "/console/email-templates", label: "Email templates", icon: Mail, need: "emails.manage" },
    { to: "/console/newsletter", label: "Newsletter", icon: Newspaper, need: "emails.manage" },
    { to: "/console/activity/email", label: "Announcements", icon: Megaphone, need: "notifications.manage" },
  ] },
  { label: "System", items: [
    { to: "/console/activity/inbox", label: "Notifications", icon: Inbox, need: null },
    { to: "/console/system", label: "Settings", icon: Settings, need: "settings.manage" },
    { to: "/console/system/setup", label: "Setup status", icon: ServerCog, need: "overview.view" },
    { to: "/console/staff", label: "Roles and access", icon: ShieldCheck, need: "roles.manage" },
    { to: "/console/activity", label: "Audit log", icon: ScrollText, need: "audit.view" },
  ] },
];

/** The entry for an address: the longest menu path that matches, so /console/reports/moderation is not "Analytics". */
function entryFor(pathname: string): Entry | undefined {
  return MENU.flatMap((g) => g.items)
    .filter((i) => (i.end ? pathname === i.to : pathname === i.to || pathname.startsWith(`${i.to}/`)))
    .sort((a, b) => b.to.length - a.to.length)[0];
}

export function ConsoleLayout() {
  const { user, session, can, error } = useSession();
  const { pathname, search } = useLocation();
  if (!session) return error ? null : <Loading />;
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(pathname + search)}`} replace />;
  const visible = (i: Entry) => i.need === null || can(i.need);
  const groups = MENU.map((g) => ({ label: g.label, items: g.items.filter(visible) })).filter((g) => g.items.length);
  const all = groups.flatMap((g) => g.items);
  if (!all.length) return <div className="page py-16"><Empty icon={ShieldCheck} title="You do not have access to this area" action={<LinkButton to="/">Back to the shop</LinkButton>} /></div>;
  if (pathname === "/console" && !can("overview.view")) return <Navigate to={all[0]!.to} replace />;
  const here = entryFor(pathname);
  const allowed = !here || visible(here);
  return (
    <WorkLayout title={session.site.siteName} home={all[0]!.to} groups={groups}>
      {allowed ? <Outlet /> : <Empty icon={ShieldCheck} title="Your role does not include this page">Ask a super administrator if you need it.</Empty>}
    </WorkLayout>
  );
}
