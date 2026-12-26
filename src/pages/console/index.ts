/** Every page in the Store Console. Pages come from the seller and admin folders; routes.tsx maps them to /console addresses. */
export { Dashboard as StoreSetup } from "../seller/home";
export { Overview } from "../admin/home";
export { Products, ProductEditor, Inventory } from "../seller/products";
export { Orders, OrderDetail } from "../seller/orders";
export { Messages, Questions, Reviews, Notifications, Analytics } from "../seller/customers";
export { Coupons, Shipping, Payments, StoreSettings } from "../seller/settings";
export { Promotions } from "../seller/promotions";
export { Customers, Customer } from "../admin/people";
export { Categories, Brands, SearchTerms, Reviews as ReviewModeration, Reports } from "../admin/catalog";
export { SupportQueue, SupportDetail } from "../admin/operations";
export { Homepage, Notifications as Announcements, Settings as SiteSettings, Security, Audit, SetupStatus } from "../admin/platform";
export { SiteNotices } from "../admin/notices";
export { Pages } from "../admin/pages";
export { EmailTemplates, Newsletter } from "./email";
export { ConsoleLayout } from "./layout";
export { LegacyRedirect } from "./legacy";
