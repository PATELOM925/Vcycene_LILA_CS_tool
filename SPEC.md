# SPEC.md - LILA Customer support tool (core rules)

## Product Principle
SDS — Simple, Direct,Short (built for a customer ops coordinator opening Monday morning).
Stack: Vite + React + TypeScript + Tailwind CSS + Vitest. Static hosting on Cloudflare Pages.

## Fixed Clock & Explicit Policy Assumptions
- Scenario date (`DATA_DATE`): `2026-10-05` (Monday, Oct 5, 2026) regardless of system clock.
- Rule 1 (1-business-day reply SLA): Count Mon–Fri business days only (exclude Sat/Sun; statutory holidays noted as future config). Weekend customer replies (Sat Oct 3 / Sun Oct 4) are due Mon Oct 5.
- Rule 2 (30-day refund window): Calendar days from `delivered` to `DATA_DATE`. Past Day 30 = warranty repair/replacement only. Only a manager can grant an exception; UI flags `Needs Manager` and never implies approval.
- Rule 3 (14-day carrier damage claim): Calendar days from `delivered` to `DATA_DATE`.
- Rule 4 (Warehouse receipt gate): Refund payout waits until warehouse confirms arrival (transit time does not void an eligible return, payout stays blocked until confirmed).
- Internal stalls: Tickets with `status` in (`waiting on us`, `waiting on warehouse`) still surface as high priority even when `last_reply_from === "us"` (e.g., T-105 stuck at warehouse since Sep 26; T-110 past Sep 26 replacement promise).
- Issue separation: Separate `Firmware (v2.4.1)` mid-cycle halts from physical/carrier damage (`T-104`), replacement allocation stalls (`T-110`), and non-halting `v2.4.0` LED checks (`T-112`).

## v1 Acceptance Criteria (Engine + Tests Only);
- Load all 12 rows from `src/data/tickets.csv` via RFC-4180 quoted CSV parser (`src/lib/csv.ts`).
- Single-source rules module `src/lib/policy.ts` returning per ticket: priority tier (`P0 · Act Now`, `P1 · High`, `P2 · Today`, `P3 · Low`), numeric score, plain-English "why first" reasons, issue category badge, owner badge (`Support`, `Firmware / Wei`, `Warehouse`, `Needs Manager`), and active policy window progress (`elapsedDays / limitDays`).
- Vitest suite verifying: exact `2026-10-05` ranking (`T-104` carrier claim expires tomorrow Oct 6, `T-101`/`T-109` past 30d refund, `T-105`/`T-110` internal stalls caught, `T-108` 5d left), quoted CSV parsing, and boundary flips on `2026-10-06` and `2026-10-10`.

## Repo Build
- Create repo structure as per the files mentioned above. 
