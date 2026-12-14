# TVD Business System: iOS prototype

A frontend-only, clickable prototype for TVD Services (UK) Ltd and TVD NL, built from the kaptAInx proposal (November 2026). There is no backend: all data is sample data held on the device, and AI, email, payments, Mercer, backups and exports are simulated.

## Run it

```bash
npm install
npx expo start        # scan the QR code with Expo Go on an iPhone (needs the SDK 58 version of Expo Go)
npm run web           # browser preview
npm run typecheck
```

Sign in with **Face ID** (simulated), then type any 6 digits.

Switch role (Owner, Admin, Employee), theme, or **Reset demo data** from the avatar on the Home screen. Reset before each client demo.

## Demo journeys

| # | Journey | Where to tap |
|---|---------|--------------|
| 1 | Owner dashboard | Home → company switcher → Daily briefing → Expand → Business Pulse |
| 2 | Create a deal | Deals → + → complete the steps → Submit → Approve → work down the timeline |
| 3 | Purchase | More → Documents → Buying → Price check (Galaxy A56, £215 → £198) → Create PO |
| 4 | Sales | Home → New proforma → Preview → Submit → Approve → Send (track it in More → Documents → Selling) |
| 5 | Inventory | Inventory → a product → History / Movement → stock actions |
| 6 | Money | More → Money → an account → Record payment |
| 7 | Assistant | Centre button → "Create a PI for ABC Trading for 100 units" → Review / Edit / Confirm; try the mic |
| 8 | Team | Home → Team → a person → Commission sheet → Approve |
| 9 | Chase a late payer | Home → Needs you → a late invoice → Remind → Send (or a client → Send reminder) |
| + | Back-to-back | Home → Back-to-back → TVD-D-2505 (confirm arrival to continue) |
| + | UK ↔ NL | Home → UK ↔ NL → Confirm arrival on IC-0041 |

## Layout

```
src/app         screens (Expo Router)
src/components  design system and shared pieces
src/store       local state, actions and derived figures
src/ai          simulated assistant (keyword matching over live data)
src/data        types, sample data, process guides
src/APP-MAP.md  every screen, the functionality tree, and taps per job
src/theme       colours, type, spacing
```

## What is simulated or limited

- The assistant matches keywords; it is not a language model. Phrasings far from the examples fall back to suggestions.
- Voice uses real speech recognition only in browsers that offer it. In Expo Go on iPhone it plays a sample command (real dictation needs a development build).
- Download makes a real PDF and share sheet on iPhone; on web it is a message only. Excel export, zip, email and sync are messages only.
- The demo date is fixed at 29 November 2026 and the history starts in April 2026.
- Currency rates, commission rules, approval rules and warehouses are placeholders. The proposal lists these as open points to confirm.
- Privacy and role rules are screen-level simulation, not security. The real system enforces them in the database.
- The Mac/Windows web app in the proposal is not designed here; the browser preview shows the phone layout.
