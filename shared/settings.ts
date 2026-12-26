/** Defaults for every administrator-editable setting. Rows in platform_settings override them. */

export interface SiteSettings {
  siteName: string;
  tagline: string;
  supportEmail: string;
  supportPhone: string;
  officeAddress: string;
  requireProductReview: boolean;
  allowGuestCheckout: boolean;
  maintenanceMessage: string;
}
/** Who emails come from. The API key itself is a Cloudflare secret and never stored here. */
export interface EmailSettings {
  senderEmail: string;
  /** The site name is used when this is empty. */
  senderName: string;
}
export interface SeoSettings {
  titleSuffix: string;
  homeTitle: string;
  homeDescription: string;
  socialImageUrl: string;
  allowIndexing: boolean;
}
export interface PolicySettings {
  defaultReturnDays: number;
  maxReturnDays: number;
  autoApproveReturns: false;
  notificationRetentionDays: number;
}

/** The narrow scrolling bar above the site header. */
export interface AnnouncementBarSettings {
  enabled: boolean;
  text: string;
  link: string;
}
/** The promotional or warning dialog shown over the site. 0 in the dates means no limit. */
export interface AnnouncementModalSettings {
  enabled: boolean;
  type: "promotion" | "warning";
  title: string;
  message: string;
  /** Set through the admin media picker; the file lives in the public banner folder. */
  imageAssetId: string;
  link: string;
  /** "session" shows it once per browser tab; "period" once per visitor for periodHours. */
  frequency: "session" | "period";
  periodHours: number;
  startsAt: number;
  endsAt: number;
}
export interface AnnouncementsSettings {
  bar: AnnouncementBarSettings;
  modal: AnnouncementModalSettings;
}
/** Editable copy of one public page. An empty published field means "show the built-in default". */
export interface PageSettings {
  title: string;
  content: string;
  publishedTitle: string;
  publishedContent: string;
  updatedAt: number;
}
export type PageKey = "help" | "shipping" | "returns" | "contact" | "company" | "about" | "faq" | "warranty" | "terms" | "privacy";
export type PagesSettings = Record<PageKey, PageSettings>;
/** Every editable public page, in menu order. */
export const PAGE_KEYS: PageKey[] = ["about", "contact", "help", "faq", "shipping", "returns", "warranty", "terms", "privacy", "company"];

export interface RankingSettings {
  seller: {
    rating: number;
    delivery: number;
    cancellations: number;
    complaints: number;
    fulfilment: number;
    returns: number;
    experience: number;
    ratingPriorMean: number;
    ratingPriorWeight: number;
  };
  product: {
    rating: number;
    seller: number;
    sales: number;
    conversion: number;
    price: number;
    shipping: number;
    listing: number;
    freshness: number;
    discount: number;
    ratingPriorMean: number;
    ratingPriorWeight: number;
  };
  search: { relevance: number; quality: number; outOfStockPenalty: number };
  trending: { view: number; cartAdd: number; order: number; halfLifeDays: number; windowDays: number };
  lowSellerPenaltyBelow: number;
}

export interface AllSettings {
  site: SiteSettings;
  email: EmailSettings;
  seo: SeoSettings;
  policy: PolicySettings;
  announcements: AnnouncementsSettings;
  pages: PagesSettings;
  ranking: RankingSettings;
}

export const DEFAULT_SETTINGS: AllSettings = {
  site: {
    siteName: "IoT Store",
    tagline: "Electronics, robotics and IoT components for makers and engineers",
    supportEmail: "",
    supportPhone: "",
    officeAddress: "",
    requireProductReview: false,
    allowGuestCheckout: true,
    maintenanceMessage: "",
  },
  email: { senderEmail: "", senderName: "" },
  seo: {
    titleSuffix: "IoT Store",
    homeTitle: "IoT Store: microcontrollers, sensors, robotics and electronics",
    homeDescription:
      "Buy ESP32, Raspberry Pi, Arduino, sensors, modules, robotics kits and development tools. Cash on delivery and secure mobile payments available.",
    socialImageUrl: "",
    allowIndexing: true,
  },
  policy: {
    defaultReturnDays: 7,
    maxReturnDays: 30,
    autoApproveReturns: false,
    notificationRetentionDays: 180,
  },
  announcements: {
    bar: { enabled: false, text: "", link: "" },
    modal: { enabled: false, type: "promotion", title: "", message: "", imageAssetId: "", link: "", frequency: "session", periodHours: 24, startsAt: 0, endsAt: 0 },
  },
  // The draft starts as the site's current copy; published* stays empty until an admin publishes.
  pages: {
    help: {
      title: "Help", publishedTitle: "", updatedAt: 0, publishedContent: "",
      content: `## Ordering

**Do I need an account?** No. You can order as a guest with your name, mobile number and address. An account lets you review products, message our team and see all your orders in one place.

**How do I cancel an order?** Open the order. Before we confirm it, you can cancel at once. After that, you can ask us to stop it until it is sent.

## Payment

**Which payment methods can I use?** We take cash on delivery, bKash, Nagad and Rocket, plus bank transfer on request. The number is shown at checkout and on the order.

**What do I do with the transaction ID?** Enter it at checkout or later on the order page. We compare it with our account and then confirm the payment. Until then the order says that the payment awaits checking.

**Will anyone ask for my PIN?** Never. Do not share a PIN or a one-time code with anyone, including our team.

## Delivery and returns

**Where is my order?** Open it from your account, or use [Track an order](/track-order) with the invoice number and your mobile number.

**How do I return something?** Open the delivered order and choose Return next to the item. Say what is wrong and add a photo if you can. We answer there.

Still stuck? [Contact support](/contact).`,
    },
    shipping: {
      title: "Shipping policy", publishedTitle: "", updatedAt: 0, publishedContent: "",
      content: `We deliver across Bangladesh with couriers we choose. Delivery areas, fees and times are shown on each product page.

## Fees and times

Choose your district on a product page to see the fee and the expected time. The final fee is shown at checkout before you order. We offer free delivery above a certain amount.

## Following a parcel

The order page shows each step from confirmation to delivery, with the courier and tracking number when we add them.

## When the parcel arrives

Check the outside of the box before you pay the courier. If it is open or damaged, take a photo and refuse it, or accept it and request a return the same day.

## Failed delivery

If the courier cannot reach you, we try again or take the parcel back. Keep your phone reachable on the delivery day.`,
    },
    returns: {
      title: "Return policy", publishedTitle: "", updatedAt: 0, publishedContent: "",
      content: `The return period starts on the delivery day. Most items can be returned for {{returnDays}} days. The exact period is on the product page.

## What you can return

- Items that do not work, arrived damaged, or are not what was described.
- Unused items you no longer need, when the product page allows it.

Some items cannot be returned. The product page says so before you buy.

## How it works

- Open the order, choose Return next to the item and explain the problem.
- We approve the request and tell you where to send the item, or explain why not.
- After checking the item, we refund you by the method you agree on.

## If you disagree

Open the return on the order page and contact us. Our team looks at the photos, your messages and the order history, then decides.`,
    },
    contact: {
      title: "Contact support", publishedTitle: "", updatedAt: 0, publishedContent: "",
      content: `Questions about a product or order? Our team usually answers fastest through the order page or the contact form below. Use the form for anything we should handle directly - order problems, account questions and requests.`,
    },
    company: {
      title: "Company", publishedTitle: "", updatedAt: 0, publishedContent: "",
      content: `{{siteName}} is run from Bangladesh for makers, students and engineers.

## What we do

We curate and sell microcontrollers, sensors, modules, robotics kits and tools. We list our own stock, set our own prices and send our own parcels; we run the website, the search, the reviews and the support desk.

## How we are paid

We do not hold customer money for third parties. You pay us directly, and we pass on nothing to outside sellers.

## Contact

Write to us through the [contact page](/contact) and keep the request number we give you.`,
    },
    about: {
      title: "About {{siteName}}", publishedTitle: "", updatedAt: 0, publishedContent: "",
      content: `{{siteName}} is a specialist shop for microcontrollers, sensors, modules, components and tools in Bangladesh. We list our own stock, set our own prices and send our own parcels.

## How we choose what to carry

We pick parts that makers, students and engineers actually use, and we keep them in stock so you are not waiting on a back-order.

## How products are ordered

Results depend on how well a product matches your search, on verified reviews and on whether the item is in stock. We do not let advertising buy a better place.

## Reviews

Only a customer who received a product can review it, once per order. We hide a review only when it breaks the rules, and we cannot remove honest criticism.

Questions? [Contact us](/contact).`,
    },
    faq: {
      title: "Frequently asked questions", publishedTitle: "", updatedAt: 0, publishedContent: "",
      content: `## Ordering

**Can I order without an account?** Yes. Guest checkout is available; an account just makes it easier to track orders and reorder.

**How do I know the price is right?** The price, delivery fee and total are calculated on our server at checkout. We never trust a total sent by the browser.

## Payment

**Is my payment safe?** Mobile wallet payments are checked by our team against the transaction reference you provide. A submitted reference is never shown as paid until we verify it.

**Do you store my card?** No. We do not process card payments directly in this build; manual methods and, where configured, real gateways are used.

## Products

**Are the components genuine?** We source from known suppliers and describe condition honestly. Counterfeit or unsafe goods are not listed.

**Can I get a datasheet?** Where available, a datasheet or documentation link is on the product page.`,
    },
    warranty: {
      title: "Warranty policy", publishedTitle: "", updatedAt: 0, publishedContent: "",
      content: `Most items carry the manufacturer's or our own warranty as noted on the product page.

## What is covered

Defects that appear in normal use within the warranty period. The product page states the period where one applies.

## What is not covered

Damage from misuse, water, wrong voltage, or modifications. Always check the operating voltage and pinout before powering a board.

## How to claim

Open the delivered order, choose Return or contact us with the order number and a photo or video of the fault. We will arrange a replacement, repair or refund.`,
    },
    terms: {
      title: "Terms of use", publishedTitle: "", updatedAt: 0, publishedContent: "",
      content: `## The store

{{siteName}} is a single online shop run by one operator. When you place an order, the sale is between you and us. We are responsible for the product, the invoice and the delivery.

## Your account

Give correct information and keep your password private. You are responsible for what happens in your account. We may suspend accounts used for fraud, abuse or fake orders.

## Orders and prices

The price and delivery fee shown when you place the order are final. We may cancel an order we cannot supply. If you already paid, we return the full amount.

## Payment

Cash on delivery is paid to the courier. Mobile wallet payments go to our account, which we check by hand. {{siteName}} does not hold your money beyond the order.

## Returns

The return period is normally {{returnDays}} days from delivery. Your rights under the Consumer Rights Protection Act 2009 are not affected. See the [return policy](/return-policy).

## Problems

[Contact us](/contact). These terms follow the laws of Bangladesh.`,
    },
    privacy: {
      title: "Privacy policy", publishedTitle: "", updatedAt: 0, publishedContent: "",
      content: `This page says what {{siteName}} keeps about you, why, who can see it and for how long.

## What we keep

- **Account:** name, email, optional mobile number and district, and a one-way hash of your password. We cannot read your password.
- **Orders:** what you bought, the delivery address, the payment method and, for mobile wallets, the transaction ID and the number you paid from.
- **Messages, reviews, questions and support requests** that you write.
- **Security records:** sign-in times, browser type and a scrambled form of your IP address, used to stop abuse.

## Who can see it

- Our staff see only what their role allows.
- We use Cloudflare to run the site and store files, and Brevo to send email. We do not sell your data and we show no advertising.

## Cookies and storage on your device

We use one cookie to keep you signed in and one to remember a guest cart. Your browser also stores your theme, chosen district, recently viewed products and access to guest orders. None of it follows you to other websites.

## Your choices

You can change your details and addresses in your account at any time. To get a copy of your data or to delete your account, [contact support](/contact). We keep invoices as long as accounting rules require.`,
    },
  },
  ranking: {
    seller: { rating: 35, delivery: 20, cancellations: 15, complaints: 12, fulfilment: 8, returns: 5, experience: 5, ratingPriorMean: 3.8, ratingPriorWeight: 6 },
    product: { rating: 24, seller: 22, sales: 16, conversion: 8, price: 7, shipping: 5, listing: 8, freshness: 6, discount: 4, ratingPriorMean: 3.8, ratingPriorWeight: 5 },
    search: { relevance: 65, quality: 35, outOfStockPenalty: 25 },
    trending: { view: 1, cartAdd: 4, order: 10, halfLifeDays: 4, windowDays: 14 },
    lowSellerPenaltyBelow: 45,
  },
};
