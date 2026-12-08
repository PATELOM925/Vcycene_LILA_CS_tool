# LILA Monday Queue

- **Live Demo:** https://vcycene-lila-cs-tool.iampatelom.workers.dev/
- **Submission Document (PDF):** [VCycene_LILA_Submission_Om_Patel.pdf](./docs/VCycene_LILA_Submission_Om_Patel.pdf) (LaTeX source: [submission.tex](./docs/submission.tex))
- **Part 2 Voice Recording (Maya Call):** [Maya_Okafor_Voice_Reply_Om_Patel.mp3](./docs/audio/Maya_Okafor_Voice_Reply_Om_Patel.mp3) · [Listen on Google Drive](https://drive.google.com/file/d/1OetI6_zqAPBrye6VZfY--rCTDzf8SSPy/view?usp=sharing)
- **Build History:** [GitHub commit history](https://github.com/PATELOM925/Vcycene_LILA_CS_tool/commits/main)

Internal customer operations queue tool for LILA (VCycene take-home exercise), built with **Vite + React + TypeScript + Tailwind CSS + Vitest** using an SDS (**Simple, Direct, Short**) design.

## Quick Start

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # Vitest suite (policy, CSV, signals, storage, handoffs)
npm run build    # Typecheck + production bundle (dist/)
```

## Core Capabilities

- **Deterministic Policy Engine (`src/lib/policy.ts`):** Fixed scenario clock (`2026-10-05`, timezone-safe date-only math) with live date stepper (`Oct 5`, `+1d Oct 6`, `+2d Oct 7`, `+5d Oct 10`).
- **Browser Persistence (`src/lib/storage.ts`):** Status changes, editable/deletable timestamped notes, confirmed duplicate links, and Gmail-style auto-saved note drafts persist in `localStorage` (`lila_queue_v1`) across hard refreshes, with 1-click `Reset`.
- **Ops Radar & Signals (`src/lib/signals.ts`):** Collapsible Filter popover separating **Deadline Horizons** (`Overdue / Stalled`, `Tomorrow (+1d)`, `Next 2d`, `Next 5d`, `Next 10d`) from **Categories & Owners** (`Urgent — Today`, `Firmware / Wei`, `Warehouse Stalls`, `Needs Manager`, `Duplicate Pair`, `Resolved`).
- **1-Click Copy Handoffs (`src/lib/handoff.ts`):** Deterministic, zero-LLM handoff briefs for Wei (`v2.4.1` halt cluster + `T-102`/`T-103` refund cutoffs + `T-112`/`T-106` exclusions), Warehouse (`T-105`/`T-110`), and Manager (`T-101` exception), incorporating live user notes.
- **Safe-Merge CSV Re-Import:** Upload or paste updated `tickets.csv` in **Keep my edits + re-import** (default) or **Replace all** mode, with strict RFC-4180 validation (`src/lib/csv.ts`).
- **User-Confirmed Duplicate Tuck:** Detects `T-101 ↔ T-109` and lets ops confirm/unmark from either drawer, tucking `T-109` under `T-101` with a Reveal/Hide toggle.

## House Rules & Legend

Exceptions to any house rule require manager approval (UI flags `Needs Manager` and never implies approval):

1. **Reply SLA:** 1 business day (Mon–Fri; weekend replies due Monday). Setting status to `escalated` counts as action taken.
2. **Refund Window:** 30 calendar days from delivery, evaluated on **request date (`opened - delivered <= 30`)** so return transit/warehouse wait never disqualifies an eligible return (`T-105`). After Day 30 = warranty repair/replacement only.
3. **Carrier Damage Claim:** 14 calendar days from delivery (inclusive through deadline date).
4. **Warehouse Receipt Gate:** Refund payout waits until warehouse confirms arrival.

| Priority Tier | Meaning | Progress Bar | Meaning |
| --- | --- | --- | --- |
| **P0 · Act Now** | Expiring ≤2d or repeat escalation past 30d | **Red** | Expiring ≤2d or critical overdue |
| **P1 · High** | Window ≤7d, stall ≥5d, or `v2.4.1` SLA overdue | **Amber** | ≤7d left or stalled ≥5d |
| **P2 · Today** | Due today or non-critical 1d overdue | **Purple** | Past 30d · warranty only |
| **P3 · Low** | Resolved or confirmed duplicate | **Emerald** | On track / action taken |

## UI Evolution (Before & After)

| V2 Baseline | V2 SDS Cleanup |
| --- | --- |
| ![V2 Baseline](./docs/screenshots/v2-baseline-ui.png) | ![V2 SDS Cleanup](./docs/screenshots/v2-sds-cleanup.png) |

| V3 Final (Light — LILA Theme) | V3 Final (Dark — LILA Theme) |
| --- | --- |
| ![V3 Final Light](./docs/screenshots/v3-final-light.png) | ![V3 Final Dark](./docs/screenshots/v3-final-dark.png) |

See [SPEC.md](./SPEC.md) for full policy rules and acceptance criteria.
