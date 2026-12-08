# SPEC.md - LILA Customer support tool (core rules)

## Product Principle & Stack
 - **Design principle:** SDS — Simple, Direct, Short (built for a customer ops coordinator opening Monday morning).
- **Stack:** Vite + React + TypeScript + Tailwind CSS + Vitest. Deployed statically on Cloudflare Pages.
- **SDD Cadence:** This spec covers **v1 (Data + Deterministic Policy Engine + Unit Tests)**. Slices 2–4 will add the Queue UI + `localStorage` persistence, Ops Radar pills + duplicate tuck, and Safe-Merge CSV re-import.

## Fixed Clock & Explicit Policy Assumptions
- **Scenario date (`DATA_DATE`):** `2026-10-05` (Monday, Oct 5, 2026), date-only strings (`YYYY-MM-DD`, timezone-safe, independent of system clock).
- **1. Reply SLA Clock (Rule 1 — 1 business day):** Applies when `last_reply_from === "customer"`. Due date = next Mon–Fri business day after `last_reply_date` (exclude Sat/Sun; holidays noted as future config):
  - Thu Oct 1 or earlier -> **Overdue** on Mon Oct 5 (count overdue business days).
  - Fri Oct 2, Sat Oct 3, or Sun Oct 4 -> **Due Today (Mon Oct 5)** (not yet overdue during Monday).
- **2. Policy Window Clocks (Rules 2 & 3 — Calendar days, inclusive through deadline date `<=`):**
  - **Refund Eligibility (Rule 2 — 30 calendar days):** Evaluated on **request date (`opened - delivered <= 30`)**, NOT `DATA_DATE`, so return transit/warehouse wait never disqualifies an eligible return (`T-105` Grace: delivered Sep 1, opened Sep 18 = Day 17 -> **Eligible; warehouse receipt confirmation pending**; `T-101` Maya: delivered Aug 25, opened Sep 28 = Day 34 -> **Past 30d · Warranty Only**, manager approval required for any exception).
  - **Active Deadline Countdown (inclusive `<=`):**
    - `T-104` carrier damage claim (Rule 3, 14 calendar days from Sep 22 = **Oct 6**): on `2026-10-05` -> `1 day left (Expires Tomorrow)`; on `2026-10-06` -> `Due Today (Last Day)`; on `2026-10-07` -> `Expired`.
    - `T-108` return window (Rule 2, 30 calendar days from Sep 10 = **Oct 10**): on `2026-10-05` -> `5 days left`; on `2026-10-10` -> `Due Today (Last Day)`; on `2026-10-11` -> `Window Closed`.
- **3. Internal Stall Clock (Rule 4 & Missed Commitments):** Separate **calendar-day elapsed clock** for tickets where `last_reply_from === "us"` and `status` is `waiting on us` or `waiting on warehouse`:
  - `T-105` (Grace): tracking reached warehouse Sep 26 -> **Receipt confirmation pending (9 calendar days since Sep 26)**; refund payout blocked under Rule 4.
  - `T-110` (Hannah): replacement promised Sep 26 -> **Replacement unallocated (9 calendar days overdue)**.

## Issue Separation & Multi-Owner Badges
- Separate `Firmware v2.4.1` mid-cycle halt cluster (`T-101/T-109`, `T-102`, `T-103`) from `Carrier Damage` (`T-104`), `Fulfillment Stall` (`T-105`, `T-110`), `Diagnostic Check` (`T-112` on `v2.4.0`, blinking amber only while running normally), `Setup / Onboarding` (`T-106`, `T-107`), and `Sales / Delight` (`T-111`).
- Support **multiple owner/action badges** (`owners: OwnerBadge[]`, e.g. `T-101` carries both `Needs Manager` and `Firmware / Wei`), with deterministic precedence for primary grouping: `Needs Manager > Firmware / Wei > Warehouse > Support`.

## Deterministic Priority Tiers & Tie-Breakers
- **P0 · Act Now (score >= 90):** Expiring policy deadline <= 2 calendar days (`T-104`), OR repeat/escalated customer past window with duplicate + firmware impact (`T-101`, `T-109`).
- **P1 · High (score 60–89):** Active refund deadline <= 7 calendar days (`T-108`), internal stall >= 5 calendar days (`T-110`, `T-105`), OR `v2.4.1` firmware halt overdue on SLA (`T-102`).
- **P2 · Today (score 30–59):** `v2.4.1` halt due today (`T-103`), non-critical overdue reply (`T-112`), OR customer replies due today Mon Oct 5 (`T-106`, `T-107`, `T-111`).
- **P3 · Low (score < 30):** Resolved / duplicate-archived tickets.
- **Deterministic tie-breaker:** `score DESC` -> `slaOverdueBizDays DESC` -> `opened ASC` -> `ticket_id ASC`.

## V1 Acceptance Criteria (Engine + Tests)
1. Bundle exact verbatim 12-row dataset in `src/data/tickets.csv` and parse cleanly with RFC-4180 quoted CSV parser `src/lib/csv.ts` (handles quoted commas, empty trailing notes, and deduplicates identical `ticket_id`s).
2. Pure rules module `src/lib/policy.ts` exports `DEFAULT_DATA_DATE`, `evaluateTicket(ticket, dataDate)`, and `rankTickets(tickets, dataDate)` returning tier, score, plain-English `reasons[]`, `issueCategory`, `owners[]`, `slaState`, and `policyWindow` (`elapsedDays`, `limitDays`, `daysRemaining`, `statusLabel`).
3. Vitest suite (`npm test`) passes covering:
   - All 12 tickets load cleanly from `tickets.csv`.
   - `2026-10-05` tier assignments: `P0` = `T-104`, `T-101`, `T-109`; `P1` = `T-108`, `T-110`, `T-105`, `T-102`; `P2` = `T-103`, `T-112`, `T-106`, `T-107`, `T-111`.
   - `T-105` evaluates as **refund-eligible (opened Day 17 <= 30) · warehouse receipt confirmation pending** (not out of window).
   - Inclusive deadline boundaries: `T-104` shows `1 day left` on `Oct 5`, `Due Today (Last Day)` on `Oct 6`, and `Expired` on `Oct 7`; `T-108` shows `Due Today (Last Day)` on `Oct 10` and `Window Closed` on `Oct 11`.
   - `T-112` (`v2.4.0`) and `T-106` (`v2.4.1` Wi-Fi) are NOT flagged as `v2.4.1` mid-cycle halts.

## V2- Queue UI, Browser Persistence & Ops Action Radar

### UI Layout (SDS — Simple, Direct, Short)
- 2-pane layout (responsive on smaller screens):
  - **Header:** App title (`LILA Monday Queue`), active scenario clock badge (`DATA_DATE: Mon, Oct 5, 2026`), clickable date stepper (`Oct 5 [Default]`, `+1d Oct 6`, `+5d Oct 10`) that recalculates priorities/deadlines live, and `Reset Demo Data` button.
  - **Ops Action Radar (2 separate clickable filter rows — keep time horizons and categories distinct):**
    - **Deadline Horizons (calendar days from `DATA_DATE`):** `All (12)` · `Overdue / Today` · `Tomorrow (+1d)` · `Next 2d` · `Next 5d` · `Next 10d` (includes `T-102` via `refundWindowEndDate`).
    - **Category / Owner Pills:** `Urgent — Today` · `Firmware / Wei` · `Warehouse Stalls` · `Needs Manager` · `Duplicate Pair` · `Resolved` (count badge on every pill + short 1-line context bar when active).
  - **Left Pane (Prioritized Queue):** Each ticket card shows `ticket_id`, customer, country, firmware, priority tier badge (`P0 · Act Now`, `P1 · High`, `P2 · Today`, `P3 · Low`), status badge, multi-owner badges, issue category badge, plain-English "why first" reasons, and a **short color-coded severity progress bar** (`red` = expiring <=2d or critical overdue, `amber` = <=7d left or stalled >=5d, `purple` = past 30d warranty-only, `emerald` = on track).
  - **Right Pane (Ticket Drawer):** Ticket details (`opened`, `delivered`, `firmware`, `last_reply_from/date`, original `notes`), policy & refund-window breakdown, related ticket links, status dropdown (`open`, `waiting on us`, `waiting on warehouse`, `waiting on customer`, `escalated`, `duplicate`, `resolved`), timestamped notes list, and note input.

### Persistence & Draft Recovery (`src/lib/storage.ts`)
- Save edits in `localStorage` under `lila_queue_v1` (per-browser persistence; PostgreSQL/D1 noted as future scale step):
  - Status changes and added timestamped notes persist immediately and survive hard refresh.
  - **Gmail-style unsaved draft recovery:** typing in the note box auto-saves per `ticket_id`; refreshing restores unsaved text with an `Unsaved Draft` badge + `Save Note` / `Discard` buttons.
  - `Reset Demo Data` clears `lila_queue_v1` back to the clean 12-row CSV baseline.

### Duplicate Handling & Pattern Signals (`src/lib/signals.ts`)
- Keep all 12 tickets loaded; never auto-hide or auto-merge.
- Detect same-customer + same-delivery pairs (`T-101 ↔ T-109`) and show `Duplicate Pair` badge + cross-link in both drawers.
- 1-click **"Mark as Duplicate of T-101"** button sets `T-109` status -> `duplicate`, sets `duplicateOf: "T-101"`, logs a cross-reference note, and tucks `T-109` under `T-101` with a toggle to reveal/unmark anytime (still visible under `Duplicate Pair`).
- Surface the `v2.4.1` mid-cycle halt cluster (`T-101/T-109`, `T-102`, `T-103`) while clearly contrasting `T-112` (`v2.4.0`, blinking amber only) and `T-106` (`v2.4.1`, Wi-Fi setup).

## V2 Acceptance Criteria
1. `npm test` (including new tests for `signals.ts` and `storage.ts`), `npm run typecheck`, and `npm run build` all pass.
2. On dev server, status changes, saved notes, unsaved note drafts, and confirmed duplicate tuck all survive a hard page refresh.
3. Clicking +1d Oct 6,+2d Oct 7,  and `+5d Oct 10` updates `T-104` and `T-108` labels and horizon filter counts live.

## V3 — Extra Features (Handoffs, Safe-Merge CSV, Rules Popover & Polish)

### 1. Single-Click Copy Handoff (`src/lib/handoff.ts`)
- Deterministic, zero-LLM handoff generator built live from current ticket state, policy windows, and user-added notes:
  - **Firmware / Wei:** Summarizes active `v2.4.1` mid-cycle halt tickets (`T-101/T-109`, `T-102`, `T-103`), contrasts excluded tickets (`T-112` on `v2.4.0` blinking amber only; `T-106` on `v2.4.1` Wi-Fi setup), includes `T-102` and `T-103` 30-day refund cutoff dates, and appends any user-added notes.
  - **Warehouse Stalls:** Summarizes `T-105` (Rule 4 receipt confirmation pending) and `T-110` (replacement unallocated) with elapsed stall days and user-added notes.
  - **Needs Manager:** Summarizes policy-exception decisions needed (e.g., Maya `T-101` past 30-day refund window, repeat 3rd contact) with user-added notes.
- UI trigger: compact **Copy icon** (switches to checkmark/`Copied` state on click) paired with a `?` tooltip explaining its function in < 7 words (`"Copy live team handoff with notes"`).

### 2. Safe-Merge CSV Re-Import (`src/lib/storage.ts` + Import Modal)
- Two explicit import modes:
  - **Keep my edits + re-import (Default):** Updates base CSV rows by `ticket_id`, appends new `ticket_id`s, and preserves all local status overrides, user notes, unsaved drafts, and confirmed duplicate links.
  - **Replace all:** Replaces the queue with the imported CSV and clears local edits.
- Displays a 1-line summary (`12 updated · 3 new · 4 local edits kept`) and surfaces strict RFC-4180 parse errors cleanly from `src/lib/csv.ts`.

### 3. Compact Rules & Legend Popover (Header)
- Single `? Rules` button in the header opens a compact popover showing:
  - The 4 House Rules
  - Priority Tier definitions (`P0`–`P3`)
  - Severity progress bar color legend (`red`, `amber`, `purple`, `emerald`)

### 4. Drawer & Escalation Polish
- Policy Breakdown in the drawer is collapsible and deduplicated (never repeats the same line across status rows and reason bullets).
- Rename `"Original CSV Note · Read-only"` to `"Original Note"`.
- Setting status to `escalated` counts as **action taken** (clears overdue SLA breach while keeping the ticket active for owner tracking).

## V3 Acceptance Criteria
1. `src/lib/handoff.ts` and Safe-Merge CSV re-import are covered by Vitest (`npm test`), `npm run typecheck`, and `npm run build` all pass.
2. User-added notes appear in generated handoffs and survive CSV re-import in `Keep my edits + re-import` mode without corrupting policy evaluation.
3. Setting a ticket to `escalated` clears its SLA-overdue state while keeping it active (not `P3 · Low`).




