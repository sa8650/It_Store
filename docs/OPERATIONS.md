# Run the store

## Every day

**Store Console**, Overview, lists what is waiting. The parts that need a person:

| Work | Where | What to do |
| --- | --- | --- |
| New orders and payments to check | Orders | Check each transaction ID in the wallet app before you mark a payment received. The site cannot confirm a bKash, Nagad or Rocket payment by itself. |
| Return requests | Orders, Returns | Accept or refuse each request. Accepting it refunds only what was paid for the returned items. |
| Cancellation requests | Orders | Accept or refuse. Staff can also cancel an order until it is shipped. |
| Low stock | Stock | Add stock before the product sells out. Out-of-stock items cannot be ordered. |
| Customer messages and questions | Messages, Questions | Answer each one. Private messages can only be read by the two people in them, and by an administrator with an open report. |

**Store Console**, Overview and Support handle site-wide work: disputes between a customer and the store, reports, and failed emails. The email log says why an email failed. Usually a Brevo limit or an unverified sender.

## Money

The site never holds money. The customer pays the store directly: by cash on delivery, or by bKash, Nagad or Rocket to the store's account. The owner marks each payment as received after checking it in the wallet app. Refunds are recorded on the order, not sent. Do the transfer yourself.

### Advance on cash on delivery

The store can ask for money before dispatch on a cash-on-delivery order: the delivery charge, or a fixed amount of at least ৳1. Set it in **Store Console, Payment methods**, under cash on delivery. The customer pays the advance with one of the store's wallet methods at checkout, and the transaction ID is recorded like any other payment. The site never takes more than half of the order total, whatever the amount typed.

The order cannot be accepted or dispatched until the advance is marked as received. A failed advance lets the customer send a corrected transaction ID from the order page.

## Orders

`Placed → Confirmed → Processing → Packed → Ready for dispatch → Shipped → In transit → Out for delivery → Delivered`

Steps can be skipped where the order allows it. A failed delivery can be tried again or recorded as returned. Cancelling an order puts the stock back and frees the coupon.

Every change is written to the order history, which the customer sees on the order page.

## Delivery areas

**Store Console, Delivery areas** sets where the store delivers and what it charges. A product can be limited to some districts. Without a delivery area, customers cannot place an order.

## Website copy and notices

Three areas under **Store Console, Website** change the public site without a deployment:

- **Pages** edits the title and body of About, Contact, Help, FAQ, Shipping, Returns, Warranty, Terms, Privacy and Company. Write a draft, preview it, then publish. Until the first publish, visitors see the built-in copy.
- **Site notices** runs the scrolling bar above the header and the popup dialog: promotion or warning, title, message, image, destination link, and whether a visitor sees the popup once per session or once per period. Both switch off from the same page.
- **Homepage** edits the banner slider and the homepage sections. A banner can link to a category or to a product. A banner's photo is shown on its own unless the title, text or button switch is on.

## Email

**Store Console, Settings, Email configuration** holds the sender address and name. It shows whether Brevo accepts the key and the address, and sends a test email with the saved settings. A change works within seconds, without a new deployment. The Brevo API key is a Cloudflare secret. To replace it, change `BREVO_API_KEY` in the Pages project under Settings, Variables and Secrets, and deploy again.

**Store Console, Email templates** changes the subject, heading and closing note of the eight emails the shop sends. Leave a box empty to use the built-in wording, write `{{siteName}}` to insert the store name, and send yourself a test before you save. Account emails (the sign-in code, password reset and password changed) cannot be switched off, because customers need them. Other emails can be switched off; a switched-off email is not sent.

**Store Console, Newsletter** lists the people who signed up in the footer of the shop, with counts. Sign-ups are collected here; the site does not send newsletters yet.

Every message is sent from the platform address, never from a customer's address. Order mail sets Reply-To to the store's support email (set it in **Store Console, Store settings**), so pressing Reply in a mail client reaches the store. Account codes and other system mail carry no Reply-To.

## Clean-up

There is no cron job. While people use the site, one request every 30 minutes also deletes expired data and refreshes what is due. On a very quiet site, use Run now in **Store Console, Setup status**.

Replaced or deleted images are removed from the bucket once nothing references them. The photo on a past order is never removed. Uploads that were never attached to anything are cleared once they are a week old.

## If something is wrong

| Problem | Likely cause |
| --- | --- |
| A page says the database is not ready | A migration has not been run. `/setup` lists the files that are still missing. |
| No verification emails | The Brevo key or sender. Look at Email configuration in Store Console, Settings, and send a test from there. |
| A product is not in search | It is a draft, waiting for review, or out of stock. Otherwise use Rebuild search index in Store Console, Search words. |
| "This page stopped working" after a release | An old tab. Reloading fixes it. |
