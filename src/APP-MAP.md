# TVD app map

Every screen, what it does, and how many taps the common jobs take.
Taps are counted from the screen named in "Start", including the final confirm.

## 1. How the app is organised

```
Bottom bar   Home · Deals · Stock · Mercer (owner) · More
Top right    Assistant (every screen) · Notifications and Messages (Home)

More         WORK     Documents · Clients · Tasks · Mercer (admin, employee)
             MONEY    Money · UK ↔ NL transfers · Reports            (owner, admin)
             PEOPLE   Team or My performance · Team chat · Compliance · Settings
```

Rules the layout follows:

- **One home per job.** Each action has a single obvious place. Shortcuts elsewhere open that same place.
- **Hubs, then detail.** Money leads to Payments, which leads to the deal. Clients leads to the client page, which leads to the invoice.
- **Context first.** On a client, invoice or deal, the next step for that money (remind, record) sits at the top of the page.
- **Rare things go under More.** Credit limit, reassigning a client, notes and signed copies stay out of the way but are never more than one tap off.

## 2. Functionality tree

```
HOME
├─ Quick actions      New deal · New proforma · Payment · Reports     (employee: New deal · New proforma · Tasks · Clients)
│  └─ See more        Clients · Tasks · Documents · Map clients (admin: Stock)     (employee: Selling · Documents · Stock · Messages)
├─ Team and month     sales, purchases, deals invoiced                 (owner, admin)
├─ Needs you          deals to approve → deal · late invoices → invoice (Remind) · transfers on the way
├─ Accounts           bank cards → Money
└─ Notifications      latest four → the screen each one is about

DEALS
├─ List               status and type filters · search · New deal
└─ Deal page
   ├─ Value, profit, progress · show in GBP / EUR / USD
   ├─ Two sides (back-to-back) · parties, terms, products, bank
   ├─ Buyer payments  instalments · Remind buyer · Record payment
   ├─ Supplier payments  instalments · Record supplier payment
   ├─ Timeline        run each stage: PO, proforma, deposit, arrival, invoice, payment, shipping, AWB, completion
   ├─ Documents (attach, see all) · Compliance · Emails (compose) · Audit trail
   └─ Approve · Reject · Cancel

CLIENTS                                  More → Clients
├─ Clients · Suppliers · Leads           owed, overdue, at risk · Risk / Warning / Healthy · search
├─ Map clients and manage access         managers only
└─ Client page
   ├─ Balance card    owes you · overdue · credit limit used · last reminder
   │                  → Send reminder · Record payment
   ├─ Actions         New deal · Proforma · Email · Statement · More
   │                  More: credit limit · reassign · who can see this client · verify VAT
   ├─ Overview        unpaid invoices · contact · finance mailbox · emails · details · VAT · assistant memory
   ├─ Ledger          all / invoices / payments / credit notes · period · running balance
   ├─ Deals           all / active / completed
   └─ Files           documents by type · send invoices as zip · legal documents (add, send)
   Supplier page: what you owe → Pay supplier · New order · Email · More (verify VAT, payments to them) · same four tabs

DOCUMENTS                                More → Documents
├─ All files          to collect · smart folders · folders by type · recent · search · filters · select → email or zip
├─ Selling            proformas to approve / to invoice · unpaid invoices · paid · New proforma · Payments · By person
├─ Buying             on the way · waiting approval · open orders · all orders · New PO · Price check · Pay suppliers
└─ Document page
   ├─ Actions         Payment · Remind · Email · Share · More
   │                  More: download PDF · credit note · debit note · split by currency · shipping bill · signed copy
   ├─ Approve · Request changes · Reject · Send · Submit · Discard draft
   ├─ Convert proforma to invoice
   ├─ Belongs to      client page · deal page
   └─ Finance mailbox · bank printed on it · attachments · history

MONEY                                    More → Money (owner, admin)
├─ Cash in banks      to collect · overdue · to pay → Payments
├─ Actions            Payment (from a client / to a supplier / other entry) · Transfer · Expense · Analysis
├─ To collect         most overdue clients · Remind all overdue
├─ To pay             next supplier orders due
├─ Accounts           each bank → its ledger (match statement, record, transfer out) · Manage → Settings
├─ Latest transactions
├─ This financial year  advances, refunds, charges, credit balances · carry-forward · UK ↔ NL transfers
├─ Payments           from clients / to suppliers · filters · waiting (Remind overdue) · recent · by party · record
├─ Expenses · Spending analysis (upload statement) · Carry-forward

STOCK                                    tab
├─ Catalogue · Movements · Alerts        low, old, slow-moving, discrepancies · sync
└─ Product page       overview · history · movement · adjust, reserve, transfer, write off, arrival · price check · proforma

MERCER        matches → import as a back-to-back deal
REPORTS       19 reports in 5 groups (now with Sales by employee) · filters · export to Excel or PDF
TEAM          people · operations · client dependency · commission sheet → person: deals, clients, commission, instruction
TASKS · TEAM CHAT (chats, team and buyer broadcast, email a client or supplier) · COMPLIANCE (deals, audit, SOPs)
NOTIFICATIONS categories · mark all read · simulate push
ASSISTANT     ask · drafts to confirm · approvals · Intelligence (and Market news) · memory
SETTINGS      People: users · permissions · client mapping and access
              Business: company · exchange rates · bank accounts · VAT · rules · commission
              Catalogue: 11 master lists
              Communication: email templates · campaigns · notifications
              Platform: security · activity log · backup · compliance settings · SOPs
```

## 3. Steps for everyday jobs

| Job | Start | Taps now | Before | Path now |
|---|---|---|---|---|
| Chase one late client | Home | **3** | 7, and only for the 3 clients listed on Money | Needs you → late invoice → Remind → Send |
| Chase a client from their page | Client | **2** | not possible | Send reminder → Send |
| Chase every late client at once | Home | **4** | one at a time | More → Money → Remind all → Send |
| Send a statement | Client | **2** | 3 | Statement → Send |
| See what a client owes | Home | **3** | 4 | More → Clients → client |
| Record a client payment | Client | **6** | 6 | Record payment → deal → Full → Record → Confirm |
| Record any payment | Home | **7** | 7 (single form) | Payment → from client / to supplier / other → deal → amount → Record → Confirm |
| Pay a supplier from an invoice | Invoice | **4** | 4 | Payment → Full → Record → Confirm |
| Approve a deal | Home | **3** | 3 | Needs you → Approve deal → Confirm |
| Proformas waiting for approval | Home | **3** | 3 (Sales screen) | More → Documents → Selling |
| Raise a purchase order | Supplier | **1** + form | 2 | New order |
| Check a bank balance | Home | **0** | 0 | Accounts cards on Home |
| A bank's transactions | Home | **1** | 3 | tap the card |
| Add an expense | Home | **4** + form | 4 | More → Money → Expense → Add |
| Send invoices to the accountant | Client | **4** | 4 | Files → Send as zip → Send → Confirm |
| Credit note on an invoice | Invoice | **2** + form | 1 + scrolling | More → Credit note |
| Give an employee temporary access | Home | **5** | 5 | More → Clients → Map clients → Access → Give access |
| Export a report | Home | **6** | 6 | More → Reports → report → Export → Excel → Export |
| Sales by person | Home | **4** | 4 (Sales screen) | More → Documents → Selling → By person |

## 4. What was merged or moved, and where it went

| Was | Now |
|---|---|
| Sales screen | Documents → Selling |
| Purchases screen | Documents → Buying (Price check keeps its own page) |
| Client credit screen | Clients list (Risk / Warning / Healthy) and each client's balance card |
| Banks screen | Money → Accounts; adding banks in Settings → Bank accounts |
| Money "Credit watch" | Clients list, sorted by risk |
| Money "Automatic reminders" (sample rows) | Real reminders on the client, invoice, deal, Money and Payments |
| Client page: 4 buttons, 5 scrolling tabs, Record payment twice | Balance card with Remind and Record; one row of circles; 4 tabs |
| Client Messages tab | Overview → Emails (See all) |
| Invoice page: 4 rows of buttons | Payment · Remind · Email · Share · More; client and deal as links |
| Settings shortcuts to Clients, Suppliers, Products, Broadcast, Market news | Clients, Clients → Suppliers, Stock, Messages, Assistant → Intelligence |
| Notifications: Compose email, Broadcast stock | Messages → New message, Messages → Buyer broadcast |
| Home "See more → Payments" (second payment tile) | Removed: Home → Payment records; the Payments list is Money → To collect → See all. Slot now Tasks |
| Home "New Invoice", "Add Payment" | New proforma (that is what it makes); Payment (asks which kind) |

## UK ↔ NL stock transfers (intercompany)
- Where: phone quick actions ("UK ↔ NL", owner and admin), website sidebar "UK ↔ NL", and New → Stock transfer on the website. Staff don't see it.
- A transfer is stock one TVD company sells to the other, to put it where it sells best. Prices start at cost (editable), so neither company books a profit on the move.
- Paperwork, all linked by the transfer reference (IC-…): the sender issues a proforma and a sales invoice; the receiver gets a purchase order and the supplier bill. The stock leaves the sender's warehouse into "on the way" (counted in neither company) and joins the receiver's warehouse at "Confirm arrival". "Settle" pays it between the two banks and marks the invoice, bill and order paid.
- Showing or hiding it: the combined view always leaves transfer paperwork and settlements out of documents, sales, purchases and money, because across the group they cancel out. In TVD UK or TVD NL on its own, the "Transfers hidden / shown" switch beside the company switch (website) or "TVD NL with transfers" in the company picker (phone) adds them back. Search always finds a transfer document by its number. Rule lives in `hideIntercompany` / `listedDocs` in `store/selectors.ts`.

## Desktop website (web, window ≥ 1024 px)
The website has the phone app's look (Inter, the same colours, white squircle cards with grain, gradient hero cards, pill buttons, the Assistant orb) but its own page layouts. Code lives in `src/web/`. The older airport-style frame is kept, unused, in `src/components/desktop/` in case it is wanted again.

**Frame** (`web/shell.tsx`)
- Left glass sidebar: Home, Deals, Mercer, Clients, Stock, UK ↔ NL (owner and admin; badge = transfers on the way), Documents, Money (Payments for staff), Reports, Team (My results for staff), then Tasks and Messages, then Settings and the account menu (view as owner/admin/staff, light/dark/system, lock).
- Top bar: search (Ctrl K), company switch (Combined, TVD UK, TVD NL), **New** (deal, proforma, purchase order, payment, client, supplier, stock transfer UK ↔ NL, task) and notifications. **New** is the one place to start new records; pages don't repeat "New X" buttons, except ones that fill in details from the page (for example "New deal" on a client).
- Assistant panel on the right: docked from 1480 px wide; on smaller screens it slides in from the orb in the top bar (Ctrl J). It has two tabs. **For you** shows at most five suggestions for the page you are on, each with its own buttons; **Ask** is the same chat as the phone. When the panel is hidden, page-specific money-saving or risk advice shows once as a small note under the orb.

**What the Assistant watches** (`web/assist.ts`, simulated rules over the sample data)
- Building a deal: a cheaper supplier offer, or a lower price you paid before (one click switches supplier and price). Also: the buyer paid more last time, not enough free stock (suggests back-to-back), a Mercer buyer for what you are buying, margin below the floor, the buyer is late or over their credit limit, and the supplier is often late.
- Home and other pages: approvals waiting, late payments, cheap stock offers, top Mercer match, quiet clients, low or slow stock, bills to pay, UK/NL balance, and staff who rely on one client.
- A document: the client is late (and owes on other invoices too), the deal's margin is under the floor, the client is over their credit limit, or another supplier offers a line cheaper than this order.
- A product: a cheaper offer than you usually pay, how many days of stock are left, a Mercer buyer for it, and past buyers to offer old stock to.
- Tasks: how many are late and whose they are.

**Pages with their own website layout** (`web/pages/`)
- Home: assistant briefing, cash, four key numbers, sales/profit trend, Needs you, deals in motion, best clients.
- Deals: list (filters, search, sortable columns) or board by phase. Deal page: value and progress, products, steps with the next action, documents, money in/out, people, compliance.
- New deal: one page with four steps (kind, parties, products and prices, terms) and a live summary. Each step shows its Assistant tip in one line, and the full tip with its buttons is in the panel.
- Mercer, in full: matches with a detail panel ("why it's a good match", "Turn into a deal", "Not now"), supplier offers compared with your usual price, buyer demand for the next 30 days, and matches already turned into deals.
- Clients and suppliers (filters: owe money, paying late, quiet 60 days) and the account page (numbers, trend, unpaid invoices, deals, documents, credit, contact, legal documents, emails).
- Stock, Documents, Money (cash, bank cards, to collect, to pay, movements, links to expenses/analysis/credit/transfers/year end), Reports (list on the left, report on the right) and Team.
- Tasks: grouped into Late, Today, This week and Later. On the right, who is carrying what; click a person to see only their tasks, or + to give them one. New → Task in the top bar opens the same form.
- Messages: a two-pane messenger. Conversations (team broadcast, buyer broadcast, people) are on the left, the open chat on the right. For a lead, the chat header shows that person's open deals, with a link to them.
- Document: the paper large on the left. On the right: what it is waiting for (approve, send, submit, convert to invoice), money paid and owed, the account and deal it belongs to, details (bank shown, finance email), attachments and history. Pay, remind, email and download sit in the header; less common actions (credit or debit note, split by currency, shipping bill, signed copy, discard draft) are under More.
- Product: stock hero (free, reserved, on the way, oldest), price trend, bought from and sold to, every movement. On the right: details, warehouses and IMEI sample. Stock changes (arrival, reserve, move, adjust, write off) are under "Change stock".
- Settings: every setting on the left, the chosen one on the right. The right pane is the phone's own settings panel, shown without its back button (`ScreenEmbed` in `components/screen.tsx`), so each setting lives in one place.
- Every other page (proforma and order forms, payments, notes, collections, client mapping, broadcasts and so on) shows the phone screen inside the website frame.
- Each route picks the website page or the phone screen with `withWeb()` (`web/route.tsx`). Sheets open centred.
