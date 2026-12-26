import { useEffect, type ComponentType } from "react";
import { createBrowserRouter, Link, Outlet, ScrollRestoration, useRouteError, type RouteObject } from "react-router";
import { ShopLayout } from "./components/shell";
import { AskProvider, Button, buttonClass, Empty, Toaster } from "./components/ui";

/** After a release, old chunk names are gone. One reload picks up the new ones. */
async function fresh<T>(load: () => Promise<T>): Promise<T> {
  try { const m = await load(); sessionStorage.removeItem("iotclub:reloaded"); return m; } catch (err) {
    if (!sessionStorage.getItem("iotclub:reloaded") && navigator.onLine) { sessionStorage.setItem("iotclub:reloaded", "1"); location.reload(); return new Promise<T>(() => undefined); }
    throw err;
  }
}
type Module = Record<string, unknown>;
const page = (load: () => Promise<Module>, name: string) => ({ lazy: async () => ({ Component: (await fresh(load))[name] as ComponentType }) });
const shop = (name: string) => page(() => import("./pages/shop/index"), name);
const buy = (name: string) => page(() => import("./pages/shop/buy"), name);
const auth = (name: string) => page(() => import("./pages/auth"), name);
const info = (name: string) => page(() => import("./pages/info"), name);
const account = (name: string) => page(() => import("./pages/account/index"), name);
const con = (name: string) => page(() => import("./pages/console/index"), name);

function Root() { return <Toaster><AskProvider><ScrollRestoration /><Outlet /></AskProvider></Toaster>; }

function Crash() {
  const error = useRouteError();
  useEffect(() => { console.error(error); }, [error]);
  return <div className="page py-20"><Empty title="This page stopped working" action={<><Button tone="primary" onClick={() => location.reload()}>Reload</Button><a href="/" className={buttonClass("plain")}>Go to the shop</a></>}>{navigator.onLine ? "Reload to try again. Your cart and orders are safe." : "You are offline and this page is not saved on your device yet."}</Empty></div>;
}
export function NotFound() { return <div className="page py-16"><Empty title="Page not found" action={<><Link to="/" className={buttonClass("primary")}>Go to the shop</Link><Link to="/products" className={buttonClass()}>Browse products</Link></>}>The address may be wrong, or the page may have moved.</Empty></div>; }

const routes: RouteObject[] = [{
  element: <Root />, errorElement: <Crash />, hydrateFallbackElement: <div className="page py-20 text-center text-muted" role="status">Loading</div>,
  children: [
    {
      element: <ShopLayout />, errorElement: <Crash />,
      children: [
        { errorElement: <Crash />, children: [
          { path: "/", ...shop("Home") }, { path: "/products", ...shop("Products") }, { path: "/search", ...shop("Products") }, { path: "/product/:slug", ...shop("Product") },
          { path: "/categories", ...shop("Categories") }, { path: "/category/:slug", ...shop("CategoryPage") }, { path: "/brands", ...shop("Brands") }, { path: "/brand/:slug", ...shop("BrandPage") },
          { path: "/cart", ...buy("Cart") }, { path: "/checkout", ...buy("Checkout") }, { path: "/orders/:invoiceId", ...buy("OrderPage") }, { path: "/track-order", ...buy("TrackOrder") },
          { path: "/login", ...auth("Login") }, { path: "/register", ...auth("Register") }, { path: "/verify-email", ...auth("VerifyEmail") }, { path: "/forgot-password", ...auth("ForgotPassword") }, { path: "/setup", ...auth("Setup") },
          { path: "/about", ...info("About") }, { path: "/company", ...info("Company") }, { path: "/contact", ...info("Contact") }, { path: "/help", ...info("Help") }, { path: "/privacy", ...info("Privacy") }, { path: "/terms", ...info("Terms") }, { path: "/shipping-policy", ...info("ShippingPolicy") }, { path: "/return-policy", ...info("ReturnPolicy") }, { path: "/faq", ...info("Faq") }, { path: "/warranty", ...info("Warranty") },
          { path: "/account", ...account("AccountLayout"), children: [
            { index: true, ...account("Overview") }, { path: "orders", ...account("Orders") }, { path: "addresses", ...account("Addresses") }, { path: "wishlist", ...account("Wishlist") }, { path: "reviews", ...account("Reviews") },
            { path: "messages", ...account("Messages") }, { path: "messages/:id", ...account("Messages") }, { path: "notifications", ...account("Notifications") }, { path: "support", ...account("Support") }, { path: "support/:id", ...account("SupportTicket") }, { path: "security", ...account("Security") },
          ] },
          { path: "*", element: <NotFound /> },
        ] },
      ],
    },
    { path: "/console", ...con("ConsoleLayout"), children: [
      { errorElement: <Crash />, children: [
        { index: true, ...con("Overview") }, { path: "setup", ...con("StoreSetup") },
        { path: "orders", ...con("Orders") }, { path: "orders/:id", ...con("OrderDetail") },
        { path: "shipping", ...con("Shipping") }, { path: "payments", ...con("Payments") }, { path: "store", ...con("StoreSettings") },
        { path: "coupons", ...con("Coupons") }, { path: "promotions", ...con("Promotions") },
        { path: "products", ...con("Products") }, { path: "products/new", ...con("ProductEditor") }, { path: "products/:id", ...con("ProductEditor") }, { path: "inventory", ...con("Inventory") },
        { path: "categories", ...con("Categories") }, { path: "brands", ...con("Brands") }, { path: "reports/search", ...con("SearchTerms") },
        { path: "customers", ...con("Customers") }, { path: "customers/:id", ...con("Customer") },
        { path: "messages", ...con("Messages") }, { path: "messages/:id", ...con("Messages") }, { path: "questions", ...con("Questions") },
        { path: "reviews", ...con("Reviews") }, { path: "reviews/moderation", ...con("ReviewModeration") },
        { path: "support", ...con("SupportQueue") }, { path: "support/:id", ...con("SupportDetail") },
        { path: "reports", ...con("Analytics") }, { path: "reports/moderation", ...con("Reports") },
        { path: "homepage", ...con("Homepage") }, { path: "notices", ...con("SiteNotices") }, { path: "pages", ...con("Pages") },
        { path: "email-templates", ...con("EmailTemplates") }, { path: "newsletter", ...con("Newsletter") },
        { path: "activity", ...con("Audit") }, { path: "activity/email", ...con("Announcements") }, { path: "activity/inbox", ...con("Notifications") },
        { path: "system", ...con("SiteSettings") }, { path: "system/setup", ...con("SetupStatus") }, { path: "staff", ...con("Security") },
        { path: "*", element: <NotFound /> },
      ] },
    ] },
    { path: "/seller/*", ...con("LegacyRedirect") },
    { path: "/admin/*", ...con("LegacyRedirect") },
  ],
}];

export const router = createBrowserRouter(routes);
