# Eastern Light Photography — private delivery portal

Separate Worker, deployed from branch `client-portal`, project root `portal`. The existing main branch, website Worker, Cal/SignWell workflows, and public contact forms are not modified. Never place credentials, client files, or gallery data in GitHub.

## Deployment (owner)

1. Confirm private R2 bucket `lipc-client-galleries` and D1 database `lipc-client-portal`.
2. Create a **new** Cloudflare Worker named `lipc-client-portal` from the existing GitHub repo. Select production branch **client-portal**, root directory **portal**. Disable preview builds for this private application.
3. Set the build command to `npm run build` (Node 24 recommended; tests use node:sqlite). Deploy command: `npx wrangler d1 migrations apply lipc-client-portal --remote && npx wrangler deploy`. If the build token lacks D1 migration permission, have the owner apply the initial SQL in the D1 console or use an authorized Wrangler session; then deploy with `npx wrangler deploy`.
4. Wrangler config binds DB and GALLERIES, adds the two custom domains and disables workers.dev and previews. Do not attach a domain to R2 itself. No DNS changes on the existing site. Verify both new domains on the Worker Domains tab.
5. Add the following **runtime** variables/secrets in the NEW Worker Settings, not the existing site's worker.

| Name | Type | Value |
|---|---|---|
| PORTAL_ADMIN_EMAIL | Text | The single owner-approved studio email |
| PORTAL_TEST_EMAIL | Text | Legacy local/sandbox test recipient; ignored in production |
| PORTAL_TEST_MODE | Text | no in production; explicit yes only in an isolated sandbox with live delivery disabled |
| PORTAL_AUTH_SECRET | Secret | Random 32-byte / 64-hex string (generate locally with openssl rand -hex 32 or password manager). |
| RESEND_API_KEY | Secret | Sending-only, verified LIPC domain; do not expose |
| NOTION_TOKEN | Secret | Integration with authorized access and update capability for Shoots & Projects |
| STRIPE_PORTAL_READ_KEY | Secret | Restricted LIVE read-only Stripe key: Invoices, Invoice Payments, Payment Intents, Charges (plus dependent read permission if required) |
| PORTAL_DELIVERY_ENABLED | Text | yes in production (Wrangler); no pauses live delivery |

Secret values must never be committed or sent through chat. Existing encrypted values in another Worker are not automatically shared. Use a separate restricted key or securely re-enter an existing authorized key. `keep_vars` preserves dashboard-configured text variables across deploys. Live delivery defaults to off when absent. Production Wrangler config enables live delivery and disables test mode, preserving the existing encrypted secrets. The admin dashboard warns if the live flag or required payment/Notion bindings are missing. Existing isolated tests are retained for archive/deletion only, excluded from client listings and delivery jobs.

6. Add Cloudflare Access protection for **admin.easternlightphoto.com only**, allow only the owner's studio email, use one-time PIN, no bypass policies. The admin Worker independently requires either a fresh app email code or an six-digit PIN on a previously email-verified, trusted browser; client cookies never authorize admin access. Do not put Cloudflare Access in front of the client hostname.
7. Confirm runtime bindings DB, GALLERIES, AUTH_LIMIT and scheduled trigger every 15 minutes. Verify no public development or custom-domain access on the R2 bucket.

## Administrator PIN

- Apply migration `0002_admin_pin.sql` before deploying the new Worker (the documented migrations command does this automatically).
- Sign in with the configured studio email and a fresh six-digit email code; open **PIN settings** and enter a matching six-digit PIN twice within 10 minutes of email verification. No PIN belongs in GitHub, runtime variables, or logs.
- Saving a PIN creates a random-salted HMAC digest protected by the existing Worker auth secret, and a separate random, host-only, HttpOnly trusted-browser token valid for 30 days. The actual PIN is never persisted. PIN login issues a normal 12-hour admin session; sign-out retains the trusted-browser token. New and expired browsers must sign in by email and explicitly opt in to trust.
- Five PIN attempts per owner per hour and an IP rate limit; email verification remains available for recovery. Changing the PIN requires a fresh email code and invalidates old PIN sessions/devices. Use email recovery on a shared browser and do not trust it. Cloudflare Access remains an independent security layer if configured.
- Client logins continue to use email codes only. Both portals submit eligible code requests directly to Resend in the sign-in request, without waiting for a scheduled job. A transient network or server failure retries once with the same idempotency key; explicit delivery or rate-limit errors are shown. The resend button requests a fresh code and retires the prior challenge only after the new send is accepted. Five requests per minute (IP/email) and eight per hour (role/email) protect against abuse. Unknown addresses are not sent codes and receive a generic response. Provider acceptance is not a guarantee of inbox placement; check its delivery event if a user reports a missing code.

## Historical test workflow (zero-dollar, local/sandbox only)

- Never use this mode in the production Worker. In an independent sandbox set PORTAL_TEST_MODE=yes, use a test recipient and separate storage/credentials, and keep the live flag off. The test never queries Notion or Stripe and never creates a payment.
- Open the admin hostname and sign in with your authorized email/code. Create isolated test gallery, upload a few non-sensitive JPEGs, mark ready. Only the configured test recipient gets a branded TEST delivery message.
- Sign into the client hostname with the test email. Check individual original/web downloads, ZIP archives, favorites, mobile layout, expiration, and sign-out.
- Revoke the test gallery; verify its URLs no longer provide photos. Admin can still inspect private uploaded photos. Do not delete production data.
- Check that client cookies cannot access admin, direct unauthenticated photo paths return 401, wrong client cannot access another gallery, no gallery is indexed.
- A real production verification must use a valid project and an already legitimately paid live invoice. Do not create a charge just to test. Do not activate any production release until payment automation has been verified. Run local tests with `npm run build`.

## Delivery workflow

- Select actual confirmed/rescheduled Notion project (never internal tests), then upload edited JPEGs. Browser makes unwatermarked 2048px web-size copies, preserving original file bytes. Drafts may be removed before readiness. Maximum 50MB per original, 500 photos/2GB per gallery. Large galleries are downloadable in ZIP parts of 40 originals/web copies for Free Worker resource limits.
- Mark ready to write the private portal link and Gallery ready in Notion. This does not approve a balance invoice, alter price, or create a charge. Separate existing invoice automation is still subject to its own approval and configuration.
- Release requires a signed contract/document, correct Notion project/email, digital-only delivery, not canceled/refunded, actual finalized amount fully received, corresponding live Stripe invoice metadata and amount, a successful matching PaymentIntent/charge with no refund or dispute. Manual out-of-band, split or deposit-only payment scenarios are intentionally held for review. Deposit refunds are governed by the existing accounting/Notion reconciliation; the portal verifies the balance charge, not the initial Cal deposit directly.
- Scheduler checks ready/released galleries every 15 min, up to 8 per tick; stale verification blocks access after 60 minutes, including after outages. Revoking blocks immediately. Admin can manually recheck. When released clients get branded delivery email, and the Notion project receives delivery and expiry dates, archive-until date, and Delivered stage if it was Shot/Editing. Access expires 90 days after release; send reminder during final seven days.
- Access uses one-time email code, secure HttpOnly host-only cookies, database-bound authorization, throttling and non-public R2 originals. All media stays private. No signed media link shared with unauthorized users.
- No automated permanent deletions: keep an independent backup of originals/finals, and review archived content at 12 months. No public print store or new taxes/marketing. Costs depend on R2 usage and Cloudflare/Resend allowances.
- This code is a pilot, not a guarantee of production security. Local tests use SQLite and API/bucket mocks; real Cloudflare, Resend, Notion and Stripe must be verified before trusting client work.


## Gallery management and retention

Migration `0003_gallery_management.sql` is additive; leave existing records in place. The admin dashboard shows all galleries (active by default), status filters, photo counts, access deadlines, and per-gallery/total tracked storage for both original and web JPEGs. The storage number includes drafts, archives, and tests; it reflects portal records, not the complete R2 account bill.

- **Archive gallery:** pauses client access, scheduled release checks, and expiry reminders; does not remove R2 objects or change the underlying release state. The Archived filter is available in the dashboard. **Restore gallery:** returns to normal verification; expired galleries remain unavailable until access is extended. Reversing revocation also requires fresh payment checks. No repeat delivery notification for already-notified galleries.
- **Extend access:** add 1–365 days to the later of the current deadline or now. A previously released, non-archived gallery is required. Payment verification is cleared and rechecked; the Notion expiry date and reminder are updated after verification. No new automatic charge.
- **Permanent deletion:** open Manage access & retention from any gallery, type DELETE and confirm you have an independent backup. Delivered real galleries within 365 days of initial release or delivery notification require an additional explicit early-deletion acknowledgment; the studio remains responsible for applicable client commitments. No separate archive step is required. A deletion locks access, clears only the matching Gallery link and Gallery ready checkbox in Notion (no contract/payment/history changes), removes both R2 image variants and orphaned objects in the gallery's own prefix, and deletes photo/favorite/gallery records. If cleanup fails, access stays locked until the owner retries manually. No scheduled deletion, no auto-purge, no change to R2 lifecycle policies.

## Client preparation & optional proofing (production)

Every 15 minutes, on the separate offset preparation/proofing cron, the portal checks confirmed or rescheduled new bookings created on or after PORTAL_PREPARATION_LIVE_FROM. Paid services require the deposit to be recorded as received in Notion; free consultations are eligible without payment. Internal/test, canceled, closed, past, and unpaid bookings are excluded. The invitation is once per project, sent via branded Resend email, with a short service-specific checklist and secure link. The client uses the same booking email and one-time code; no gallery is required for preparation. The portal writes only Preparation sent, Preparation submitted and Session questionnaire in Notion. Questionnaire answers never change negotiated terms; the client can explicitly replace answers before the session.

In the studio portal, create the gallery for a confirmed project. In **Client selections**, upload preview JPEGs (up to 200). The browser reduces them to 1,200 pixels and adds a repeated watermark; it uploads only that preview, not the original. Set a selection limit and click **Open proofing & email client**. Proofs require a signed agreement and recorded deposit, and remain separate from the final photo objects. Clients can select up to the limit, submit once per round, and cannot access originals, web-size final photos, or ZIP downloads until the existing verified payment and delivery gates pass. The studio sees filenames, can copy them and may deliberately reopen selections. Notion tracks Proofing status, Proof selections and Proof submitted. The studio can upload final edited JPEGs independently; ready is blocked while proofing is open or submitted selections have not synced. Proofing is optional; skip it for projects that do not require client selections. Archiving and permanent deletion preserve the portal's existing access/retention safeguards.

The D1 migration 0004 is additive. Existing gallery delivery cron remains unchanged. The extra offset cron avoids consuming delivery's existing subrequest budget. Preparation and proofing invitation sends are idempotent, and ambiguous provider failures older than 23 hours require review rather than risking duplicate email. No new credentials or paid service required.

## Discount codes

Sign into the studio portal and select **Discount codes**. Create a unique 3–32 character code, choose percentage or fixed-dollar savings, optionally restrict the service, set an expiration date (Eastern time) and choose a usage cap (0 = unlimited). Issued terms are immutable; disable a code to prevent future reservations. Existing valid reservations retain their original offer. No active codes are seeded by deployment.

Clients sign in with the same email used for their confirmed, deposit-paid booking and open **Session preparation → Have a discount code?** before approving the contract. A successful reservation is synced to Notion and blocks contract distribution until resolved. The cap includes reserved requests; one active code per project and one use per client per code. Pending requests can be declined to release the reservation. In the studio manager, enter the negotiated **price before discount** and apply the code. Notion receives the original price, code, terms, discount amount, status and discounted Final project price. The studio then reviews/approves the contract as usual. The booking deposit and total received are never changed by a discount; the resulting price must leave a positive balance after recorded payments. No discount changes are allowed once approval or contract/invoice processing starts. No charges or refunds are initiated by this feature.

Migration 0005 creates the coupon and reservation tables. Deploy the main website contract guard before this portal. The portal requires the project database's five Discount/Price before discount fields and the existing Notion connection. A failed sync remains reserved and can be retried using the same code. The contract describes the before/after amounts, and existing balance invoicing uses the discounted Final project price.

## Manual gallery access status
In the studio gallery, Delivery → Access status offers Automatic (normal verified payment), Hold (blocks client downloads), and Release (explicit admin payment-verification override). A reason is required; the latest choice, administrator and timestamp are retained. Release requires final images, a valid assigned client and project, live delivery enabled, and unexpired access. Manual release does not depend on payment or Notion workflow status or provider availability; automatic mode retains all original verification requirements. Archival, revocation, and expiry still block access. No financial or contract fields are changed. Existing delivery emails are not resent. Migration 0006 is additive and defaults all existing galleries to Automatic.

Deletion no longer depends on a successful Notion API call. Migration 0007 stores pending old gallery links in a durable cleanup queue; the scheduled worker retries only the matching old URL, never an unrelated or replacement gallery link. Storage/database failures lock access and report the failed stage.


### Delivery evidence (migration 0008)

Apply `0008_delivery_audit.sql` before deploying. Existing galleries remain intact. New individual attachment requests and ZIP parts require an authenticated client with existing gallery access. Inline previews do not count as downloads. Each transfer has signed start and terminal events; completed means the Worker exhausted the stream with the expected byte count, not that a browser saved or a person viewed the file. Interrupted or failed streams are distinct. An unmatched start is an unknown outcome (never infer completion). Receipt acknowledgment is optional and idempotent. New uploads have SHA-256 file hashes; older files have only existing CRC/size and, where available, R2 ETag; no historical download events are fabricated.

Evidence is stored in D1 without a gallery foreign key and guarded against ordinary UPDATE/DELETE. HMAC records and linked terminal/start signatures make changes detectable while the signing secret remains available; R2 copies are stored under a separate audit prefix outside gallery deletion. This is defense in depth, not immutable external notarization. Keep the signing secret securely backed up; rotation invalidates old verification unless old keys are retained separately. Do not log codes, cookies, payment-card data or original image contents. The admin-only Delivery evidence list and per-gallery panel offer a signed JSON export, including available current Notion references (not provider-verified documents); manually add actual signed agreement, receipts and relevant correspondence for Stripe disputes. Never submit automatically.

Four system-managed fields in the existing Shoots & Projects data source: First download (date), Latest download (date), Receipt acknowledged (date), Delivery evidence (text). The preparation scheduler retries pending summaries after the existing jobs, without touching payment or contract state. Retention is independent of gallery deletion; no automatic evidence purge is enabled. Establish a documented retention schedule and privacy notice, restrict access and review aged evidence before introducing any disposal process.


## Eastern Light portal domains and business inbox

Canonical hosts: https://clients.easternlightphoto.com and https://admin.easternlightphoto.com. The old hosts are not required by the deployment configuration. Existing test galleries and records are preserved; new links use the canonical client host. Old hostname support in the Worker is transitional only and old DNS may expire after production smoke tests.

The authenticated studio portal's Email screen lists Resend emails addressed to inquiry, help, kevin and scheduling @easternlightphoto.com (scheduling uses domain-wide API reception rather than a fourth paid inbox), shows plain text and attachment names, and supports explicit threaded replies. Configure a separate RESEND_INBOX_API_KEY secret if the existing send-only key rejects GET requests. No additional subscription is required within provider quota. The inbox is provider-backed and limited by Resend retention; it is not yet a durable archive or automatic Notion ingestion system. Never put credentials or incoming message contents in logs. Verify receiving MX and sending DNS before cutting over Gmail. The canonical studio login email is kevin@easternlightphoto.com. New browsers require a fresh email code before PIN use.


### Studio mail workspace
The private admin Email section uses the four Eastern Light addresses (all accounts or individual mailboxes). The provider remains authoritative for sent/received message content and delivery state. Migration 0009 stores mailbox organization (read/starred, labels, archive/trash/spam) and draft text in the existing D1 database. Moves are non-destructive local views and do not delete provider mail. Search covers synced sender, recipients, subject and labels; load older provider pages to widen the indexed history. Message bodies are read on demand; linked conversations use provider Message-ID references only. Compose supports To/Cc/Bcc, replies, forwarding and up to 4 MB of attachments. Saved drafts retain text and addressing; reattach files when reopening. The provider may retain mail for a limited period; this is not an archival or IMAP service. No HTML execution or remote tracking pixels. Sending uses an explicit confirmation and a stable per-draft idempotency key. Keep RESEND_INBOX_API_KEY as a Worker secret; no provider credential is sent to the browser.
