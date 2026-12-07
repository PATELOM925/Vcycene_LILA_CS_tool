# LILA Monday Queue

Internal customer operations queue tool for LILA (VCycene take-home exercise).

## Quick Start

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # Vitest policy, CSV, signals & storage suite
npm run build    # Typecheck + production bundle (dist/)
```

## Current Status

- **Paused here (~1 hour completed):** V1 deterministic policy engine + RFC-4180 CSV loader + V2 2-pane SDS UI, collapsible filter popover, live date stepper, `localStorage` persistence with Gmail-style draft recovery, editable/deletable notes, and user-confirmed duplicate tuck are implemented and tested.
- **Next (resuming later):** Remaining polish, Cloudflare Pages deploy, and Part 2/3 written deliverables.
- See [SPEC.md](./SPEC.md) for policy rules and acceptance criteria, and `docs/screenshots/v2-baseline-ui.png` for the pre-cleanup baseline.
