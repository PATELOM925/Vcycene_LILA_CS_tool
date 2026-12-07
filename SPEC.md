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

