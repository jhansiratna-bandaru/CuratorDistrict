
## Android and iOS apps
- [x] Initialize Capacitor 8, generate Android/iOS projects, apply CD display names/icons, separate preview/release configuration, and document local build instructions
- [x] Sync both development projects and pass two packaging configuration tests
- [ ] Generate signed store packages and verify on devices (requires Android SDK/Java, macOS/Xcode, developer signing accounts; native OAuth/external-link and store-policy readiness require follow-up before submission)

## Mobile layout audit
- [x] Fix shared navigation, safe-area spacing, support chat, forms, dialogs, studio assistant, and dashboard overflow
- [x] Browser-check public routes at seven phone/tablet/landscape sizes, all 33 admin sections at 320/390px, available signed-in shop tabs, eight storefronts, product/brand/group pages, and shop editor; 13 regression tests pass. Physical iOS/Android hardware and real virtual keyboards remain unverified.

## Daily Printify discovery
- [x] Add per-shop daily automatic incremental checks at 03:00 UTC and a manual Check for new products button
- [x] Verify real connected-shop check (54 missing options), repeat check (0 duplicates), grouped variants, shop-isolation tests, and scheduled dispatch

## Checkout shipping and tax
- [x] Share server-side Printify/Printful quotes between cart and checkout; verified real Printify shipping ($5.69) for New York/California and Stripe redirect without payment
- [x] Add location-aware Stripe tax estimation; show unavailable estimates explicitly instead of zero
- [ ] Activate Stripe Tax for the actual checkout account and configure applicable tax registrations (checkout API reports stripe_tax_inactive; connected Stripe tool account has no registrations)
- [ ] Live Lulu shipping quotes (requires stored book page counts; books currently require configured shop delivery rates)

## Grouped Printify products
- [x] Group new and existing Printify imports without changing historical order options (70 variants grouped into 10 products)
- [x] Add variant selection and verify exact selected option and price in the cart (17 tests; live selections at $17.53 and $38.23)

## Live Lulu book fulfillment
- [x] Connect production Lulu credentials and verify production API access without creating a print order
- [x] Implement private book file setup, paid-order fulfillment and order tracking; register automatic Lulu notifications
- [ ] Verify a real book order and shipment readback (requires book PDFs/package ID, order contact email, and an actual paid order; no chargeable test order created)

## Screenshot UI update (Oct 12)
- [x] Match homepage typography, margins, image sizing, product cards and spotlight composition
- [x] Match admin grouped navigation, header and dashboard styling
- [x] Generate automatic AI spotlight captions and verify pages

## Stripe own-shop checkout
- [x] Fix missing-design checkout path, offer artwork upload in the cart and preserve actual server errors; verified Stripe redirect without payment
- [x] Connect the user's existing Stripe account securely (live key supplied)
- [x] Replace own-shop checkout with Stripe and prohibit COD throughout settings/order creation
- [x] Verify invalid-payment return and paid-only print fulfillment rules (17 tests passed)
- [ ] Complete a paid checkout end-to-end (needs test-mode Stripe key; do not charge live credentials for testing)
- [x] Check Stripe Tax configuration: checkout API reports inactive tax calculation; connected tool account has active settings but no registrations

## Analytics
- [x] Admin "Page Analytics" tab: live + historical page views, country and region breakdown
- [x] Curator form responses shown inside Page Analytics

## Product cards
- [x] Per-product Try On / View in Room switch (Admin → Products)
- [x] Admin → Card Design: global tile visibility + style settings
- [x] Expired deals: never expire on failed/blocked price checks

## Home tiles + AI post (Sep 10)
- [x] Home: match product grid UI to the Replit reference site
- [x] Admin: featured spotlight settings (Merchandising tab + spotlight product)
- [x] AI Post & Publish: switch between Master Skill and custom prompt
- [x] Fix own-music upload error (store owners can now upload)
- [x] Fix publish error when music is tagged (video engine build fixed)

## Homepage recommendations (Sep 16)
- [x] Remove the Inspired tab from Everyone’s obsessed
- [x] Restrict Wellness to fitness-related products
- [x] Require sign-in before showing For You products
- [x] Personalize signed-in For You results from saved and viewed products

## AI product discovery (Sep 16)
- [x] Use AI ranking and grouping for storefront searches
- [x] Give seasonal cards detailed category-aware search briefs
- [x] Preserve filters, sorting, and a catalog fallback

## Printify print-on-demand (Sep 22)
- [x] Add shop-owned Printify/Printful connections and paginated product import (USD-priced sellable variants)
- [x] Route imported-product fulfillment to originating account and test isolation/import rules
- [ ] Verify live partner connect → import → checkout → fulfillment (needs an eligible shop's real Printify/Printful account)
- [x] Per-shop approved/all catalogue choice with secure provider access
- [x] Homepage customizable product ribbon
- [x] Admin → Integrations: Printify token, shop picker, draft vs automatic submission
- [x] Own products: made-to-order settings + shopper design uploads
- [x] Product page: design upload with live preview, required before Buy Now
- [x] Orders: customer artwork, Printify status, manual "Send to Printify"
- [x] Paid orders auto-submit when automatic mode is on

## Live Shopping + Curator Community (Sep 23)
- [x] /live browse page: live now, upcoming, replays, curator filter
- [x] /live/:slug show page: stream embed, shoppable shelf, live chat, reminders
- [x] Curator dashboard "Live Shows" tab: schedule, go live/end, pin products, on-air
- [x] Live Shows enabled for every curator store (all 7) and new stores by default
- [x] Admin dashboard "Live Shows" page: schedule Curator District shows from the whole catalogue
- [x] /community group directory with open and approval-based groups
- [x] Group page: feed with images/products/collab posts, chat, members, about, moderation
- [x] Navigation links in header, side menu and dashboard permissions

## Security maintenance mode (Sep 24)
- [x] Central maintenance state and database-wide access restriction
- [x] Full-screen security notice on every public and sign-in route
- [x] Administrator Settings control, preview, and authorized recovery path
- [x] Protected server actions return HTTP 503 during maintenance
- [x] Verify desktop and mobile previews before enabling for live visitors

## Curator growth
- [x] Open Your Shop for Free page, ambassador program, free guides, outreach pipeline with follow-ups
- [x] Sub-shop registered email shown/editable
- [ ] Fully automatic follow-up emails (needs an email sending domain)

## Nov 2026
- [x] AI Post & Publish: master skill uses real product details
- [x] Use GPT-6 Astra for post prompting
- [ ] Connect Instagram sign-in for sub-shops (built; waits on Meta app ID/secret + redirect URL in Meta)
- [x] Admin page to configure Meta App ID/Secret with steps

## Admin audit, redesign & emails (Nov 22)
- [x] Audit every admin page (all 39 open without errors); removed fixed main shop, fixed Linktree link, unused Pinterest code, duplicate curator list in Page Analytics
- [x] Redesign admin navigation and page headers for desktop and mobile
- [x] Rebuild Dashboard and Click Analytics on accurate server-side numbers (visits no longer inflated by live pings)
- [x] Emails & Alerts page: compose one-to-one emails, design templates, sent history, alerts (built-in email, one recipient per send)
- [x] Email Setup page with configuration and status
- [x] Email Setup page: removed domain steps and platform mentions
- [x] Automatic alert emails (instant summary to the saved alert address; starts when sending is active)
- [ ] Activate email delivery (blocked: needs the user's sender domain connected once)

## Full admin review & redesign (Nov 22)
- [x] Open every admin page on desktop and phone (39 pages x 2 sizes, no errors or overflow); fix silent save/delete failures, wrong edit button, date shifts and stale data
- [x] One consistent page look (headings match menu, shared fields/buttons/sections, phone-sized inputs)
- [x] Speed up very long lists (Products: search, filters, 30 at a time; Add products: 8 recent)
- [x] List unused/duplicated pages and fields for the user to decide (kept everything)
- [x] Make saved AI/API keys write-only (shown as "saved ••••1234", replace or clear only); CD API keys shown once on creation
- [x] Combine duplicate admin pages into sections: shops (Shops/Shop access/Managed shops), analytics, Amazon, AI keys, Reel studio, Linktree; old links keep working

## Deal watchdog (Nov 28)
- [x] Record significant Amazon price drops and real stock changes without treating failed checks as stockouts
- [x] Add admin review, hot-deal featuring, AI post handoff, manual checks, and alert preferences
- [x] Test trigger rules, permissions, admin desktop/mobile flow, and automatic alert selection

## Shop the Look bundles (Nov 28)
- [x] Reuse curator collections for admin-managed 2–5 product looks with cover, description, ordering, and product selection
- [x] Add shopper-facing look cards that open the complete filtered product set on each curator storefront
- [x] Test selection rules and verify admin and shopper flows on desktop/mobile
- [x] Add a global Shop the Look page with all-store discovery, search, filters, curator attribution, and complete shopping view
- [x] Add a homepage Trending Looks section and global navigation links
- [x] Verify global looks and homepage discovery on desktop/mobile with real data, affiliate tracking, and own-shop Add to Bag (103 tests)

## Shopper page fixes (Nov 22)
- [x] Fit header on 1280px laptops; show account button on tablets
- [x] Add mobile bottom menu to cart, saved, profile, curator shop, apply and referral pages
- [x] Make Track Price work (saves to Saved with 30-day price trends)
- [x] Make product cards real links (open in new tab, crawlable)
- [x] Promo codes at checkout, verified and charged server-side
- [x] Flash sale prices and countdowns on cards/detail, charged server-side
- [x] Remove "cannot be given refs" console warnings (remaining ones come from the preview-only editing helper, not the live site)
- [ ] Complete a paid checkout with a promo code (needs a Stripe test key; live key not charged for testing)
