# 3D PLANET — website

Next.js 16 (App Router) + Tailwind CSS 4 + Supabase. Arabic RTL by default with an English toggle. AED prices include 5% VAT. Payment: Apple Pay / Google Pay / Card, 100% upfront, no COD. One print quality everywhere: **High 0.12mm**.

## Run
```bash
npm install
cp .env.example .env.local   # optional: everything works in demo mode without keys
npm run dev                  # http://localhost:3000
```
Static preview (no server routes): `ASSET_PREFIX=. NEXT_PUBLIC_PREVIEW=1 ./scripts/build-preview.sh` → `out/`.

## Pages
| Route | What |
|---|---|
| `/` | Home: scanner hero, services menu (Filament expanded), categories, featured, You Invent It, WhatsApp |
| `/scan` | Phone camera scan, 360° coverage + guidance, live mesh %, upload → auto pipeline → free preview, holes: fix 30 AED or rescan free, STL downloads, print quote |
| `/printers` | Bambu A1 / P1S / X1C on order, installation radio (0/100/200), free offer, 14-day refund |
| `/ai-image-to-3d` | Lithophane: drag & drop, cube lamp 4 sides × 80mm, rim 4mm, 0.8mm thinnest, lit slider, contrast boost, 8 shapes, 110 AED |
| `/print` | Upload STL/3MF/OBJ (STEP + photo → manual quote), Bambu-style weight/time/price, file-error warning |
| `/custom` | Name products colour option (45 → 65 AED, Two Colors ON by default), idea forms |
| `/filaments`, `/products`, `/services`, `/about`, `/contact` | Shop + info |
| `/cart`, `/checkout` | Delivery zones (25 / 40 / free over 300, Al Ain & Dubai soon), VAT shown, installation shown, payment, tax invoice |
| `/track` | Order timeline + live print status |
| `/admin` | Login (demo: password `1234`; live: Supabase email + password). Products (add with up to 5 photos, edit, delete, show/hide, featured), filament prices + stock, printer prices + delivery time + installation prices, print rates, orders (New → Printing → Ready → Delivered). Changes show on the site instantly. |

## What needs real keys / backends
| Integration | Where | Needed |
|---|---|---|
| Supabase | `src/lib/supabase.ts`, `supabase/schema.sql` | Project URL + anon key + service role key; run schema.sql; add admin user ids to `admins` |
| Payments | `src/lib/payments.ts`, `src/app/api/checkout`, `api/payments/webhook` | A UAE gateway account with Apple Pay + Google Pay (Stripe sample included; Checkout.com / Telr / Network International also fit) |
| Bambu live tracking | `src/lib/bambu.ts`, `src/app/api/bambu/status` | Bambu account + printer serials; a small worker on MQTT that writes `print_jobs` |
| Scan → mesh pipeline | `src/lib/scan.ts` | A photogrammetry backend (e.g. COLMAP/OpenMVS on a GPU box, or a scanning API) exposing `/jobs` |
| Photo → 3D (AI) | `src/app/api/scan3d`, `src/lib/scan3d.ts` | fal.ai key in `FAL_KEY` (server) and `NEXT_PUBLIC_IMAGE_TO_3D=1`. Uses Hunyuan3D v3.1 Pro, shape only. About $0.375 per model (+$0.15 with a back photo). `SCAN3D_DAILY_LIMIT_PER_IP` caps free previews |
| WhatsApp / email | `.env` | Real number and address |

Prices are edited in /admin (Supabase tables `products` + `site_settings`; in demo mode they're kept in the browser). `src/lib/data.ts` and `src/lib/catalog.tsx` hold only the starting defaults.

## Admin login in live mode
1. Supabase → Authentication → Users → Add user (your email + a strong password).
2. SQL editor: `insert into admins (user_id) values ('<that user id>');`
3. Log in at /admin with that email and password. The demo password 1234 is not used once Supabase is connected.
