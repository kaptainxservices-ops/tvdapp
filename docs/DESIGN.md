# TVD Business System: design plan

Direction: an app that looks as if Apple built it. Light, glassy, calm, with large confident numbers and one moment of delight on every important action. Everything stays simulated and free (no paid kits, no real APIs).

## What the research says

- Fintech apps that people find easy (Google Pay, Revolut, Monzo, Wise, Apple Wallet) keep the home screen to the essentials: money position, the few actions used every day, and what needs attention. Everything else sits one level down. A dense web-style dashboard does not work on a phone.
- Apple's current design language (Liquid Glass): a floating translucent tab bar, controls as a layer above content, system typeface, generous radii, soft depth. Haptics are short and tied to discrete events, never constant, and the app works without them.
- Trade software for phone and electronics wholesalers is built around purchase orders, proforma invoices, IMEI/serial stock, partial payments, back-to-back deals and per-salesperson tracking. Owners care most about cash position, who owes money, what is waiting for approval, and where stock is.
- Delight works when it is short, tied to a real moment (sending, paying, approving) and never blocks the next action.

## What the owner needs, in order

1. How much money do I have, and where (banks, GBP equivalent).
2. What needs me today (approvals, overdue payments, goods arriving).
3. Do the daily things fast: new proforma, new PO, record a payment, ask the assistant.
4. How is business going (sales, profit, stock, deals), one tap to detail.
5. Everything else, grouped, never more than two levels deep.

## Tap budget (taps from Home)

| Task | Before | Now |
|---|---|---|
| Create a proforma invoice | 3 (Home, Sales, +) | 1 (quick action) |
| Create a purchase order | 3 | 1 |
| Record a payment | 3 to 4 | 1 |
| See bank balances | 2 (Finance tab) | 0 (wallet on Home) |
| Approve a waiting deal | 3 | 1 (Needs you card) |
| Check who is overdue | 3 | 1 |
| Ask the assistant | 1 | 1 (centre button), or voice |
| Open any document | 3 | 2 (search on Documents) |
| Send PI to client finance team | 4 | 2 |

## Navigation

Five tabs on a floating glass bar: Home, Deals, Assistant (centre, owner), Stock, Money. Quick actions live on Home. Banks are the wallet at the top of Money and Home. Documents (files) and Reports (analysis) are separate on purpose: Documents is the filing cabinet (search, filter, bundle, zip); Reports is analysis (charts, totals, comparisons, exports).

## Look

- Type: Inter (the closest free match to the Apple system font), bold large titles, tight tracking, tabular numerals.
- Colour: pastel lavender, peach and mint wash behind frosted white cards; near-black ink for primary buttons and the active tab; one violet accent; green, amber, red only for meaning.
- Shape: 24 px cards, pill buttons and controls, soft shadows, hairline glass borders.
- Dark mode: deep ink background, translucent white cards, same accent.

## Delight (all short, all skippable, haptic on iOS)

- Send a PO, PI or email: the page folds into a paper plane that flies off the screen.
- Payment received or recorded: coins drop into the wallet, balance counts up.
- Approval: a stamp lands on the document.
- Stock confirmed arrived: boxes slide into the warehouse.
- Deal completed: confetti burst.
- Numbers count up on load, cards rise in with a stagger, pull to refresh.
- Empty states with friendly illustrations and one clear action.

## Build order

1. Theme and shared components (everything inherits the new look).
2. Floating tab bar, Home, wallet.
3. Bugs and quick fixes (UK to NL, exact dates, outstanding vs overdue, broadcast, PO/PI filter).
4. Existing screen changes (banks, documents vs reports, delete and undo, finance email, editable VAT and rules, all-POs zip, vendor credit reminders).
5. New features (broadcast groups, team chat, owner Mercer, live-style FX, statement analysis, legal documents, AI news, credit carry-forward).
6. Delight pass, typecheck, verify in the browser.
