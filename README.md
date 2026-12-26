# IoT Store

A single-vendor online shop for microcontrollers, sensors, robotics parts, modules and electronics. One store owns the catalogue, orders, payments and delivery. Customers can order without an account and pay by cash on delivery, bKash, Nagad or Rocket. Staff check every manual payment before an order moves on.

**[Put it online](docs/DEPLOYMENT.md)** in a web browser: GitHub, Cloudflare and Brevo. Nothing is installed on your computer.

## How it is built

| Part | Technology |
| --- | --- |
| Website | React 19, Vite, Tailwind CSS |
| API | Hono, in one Cloudflare Pages Function |
| Database | One Cloudflare D1 database, binding `DB` |
| Files | One Cloudflare R2 bucket, binding `STORAGE` |
| Email | Brevo |
| Deployment | Cloudflare Pages, connected to this repository |

Product, brand, banner and store photos are public at `/media/`. Delivery proofs and customer evidence photos are private and are sent only after a permission check. [How it works](docs/ARCHITECTURE.md) has the details.

## Two areas

- **The shop** (`/`): homepage with managed sections, catalogue with variants, specifications, datasheets, reviews and questions, search, cart, checkout, order tracking and an account with messages.
- **Store Console** (`/console`): one menu for the owner and staff. Each item shows only when the signed-in person's role allows it: overview, orders, delivery areas, payment methods, coupons, promotions, products, stock, categories, brands, customers, messages, reviews, support, reports, homepage, notices, pages, email templates, newsletter, announcements, store page, settings, roles and the audit log. Old `/seller` and `/admin` addresses redirect here.

## GitHub and Cloudflare

This repository holds source code, migrations and documentation. It holds no production settings: no database ID, bucket name, account ID or key. Keep it that way, because it is public.

| Kind | Where | What |
| --- | --- | --- |
| Bindings | Cloudflare Pages, Settings, Bindings | `DB` (D1 database), `STORAGE` (R2 bucket) |
| Secrets | Cloudflare Pages, Settings, Variables and Secrets | `SESSION_SECRET`, `BREVO_API_KEY`, and `ADMIN_SETUP_TOKEN` until the first administrator exists |
| Everything else | Admin, Settings | Sender name and address, tagline, guest checkout, product review |

The code only knows the names `DB` and `STORAGE`. `wrangler.toml` gives local development and the tests an empty database and bucket with these names, and Cloudflare Pages skips it.

## Deployment

Cloudflare Pages is connected to this repository. It builds and deploys every change on `main` by itself. GitHub Actions only runs the build, the migration check and the tests. It has no deployment step and no deployment credentials.

**A successful deployment does not update the database.** New files in `migrations` are run in the D1 Console of the Cloudflare dashboard, before the change is merged. `/setup` names every file that the connected database still needs. [The guide](docs/DEPLOYMENT.md#7-create-the-database-tables) shows how.

## First administrator and email

Open `/setup` on the new site and enter `ADMIN_SETUP_TOKEN` to create the first administrator. The store is created at the same time, approved and ready. This works once, and it does not need email. Afterwards, remove the token from Cloudflare.

The sender name and address are set in **Admin, Settings, Email configuration**, which also checks the connection to Brevo and sends a test email. Customer and order emails are sent from that address and set Reply-To to the store's support email, never to the customer's own address.

## More

- [Put it online](docs/DEPLOYMENT.md), step by step
- [Run the store](docs/OPERATIONS.md)
- [How it works](docs/ARCHITECTURE.md)

## For developers

This part is only for changing the code. You need Node.js 22 (the version CI uses; the package requires 20.19 or newer), but no Cloudflare account.

```sh
npm ci
cp .dev.vars.example .dev.vars   # then replace the "replace-with" values
npm run db:migrate:local
npm run dev                      # http://localhost:8788
```

Without a Brevo key, verification codes are printed in the terminal.

| Command | What it does |
| --- | --- |
| `npm run dev:web` | Client with hot reload; sends `/api` and `/media` to port 8788 |
| `npm run build` | Type check and production build into `dist` |
| `npm test` | API tests against a real local D1 and R2 |
| `npm run check:migrations` | Applies every migration to an empty database and checks that each file can be pasted into the D1 Console |

| Path | Contents |
| --- | --- |
| `src` | React client: shop, account, Store Console, admin |
| `server` | API: `routes` per area, `services` for shared rules, `lib` for security and storage |
| `shared` | Types, statuses, districts and default settings used by both |
| `migrations` | Database schema, in order. `0008` makes the store single-vendor. `0009` adds custom payment methods and drops the duplicate store contact columns |
| `tests` | API tests and their harness |
| `seeds`, `scripts` | Demo data and check scripts |
