import { useEffect, useRef, useState } from 'react';

export function RulesPopover() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onClick);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onClick);
    };
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((v) => !v)}
        className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
          open
            ? 'border-[#1f5a3b] bg-[#1f5a3b] text-white dark:border-emerald-600 dark:bg-emerald-600'
            : 'border-stone-200 bg-white text-stone-600 hover:bg-stone-100 dark:border-[#2c3830] dark:bg-[#1e2621] dark:text-stone-300 dark:hover:bg-[#2a352e]'
        }`}
      >
        ? Rules
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="House rules and legend"
          className="fixed inset-x-3 top-24 z-50 space-y-3 rounded-xl border border-stone-200 bg-white p-4 text-xs shadow-xl sm:absolute sm:inset-x-auto sm:top-full sm:right-0 sm:mt-2 sm:w-[28rem] dark:border-[#2c3830] dark:bg-[#181e1a]"
        >
          <div>
            <p className="mb-1.5 text-[10px] font-bold tracking-wider text-stone-400 uppercase dark:text-stone-500">
              House Rules (Exceptions Need Manager)
            </p>
            <ul className="space-y-1 text-stone-700 dark:text-stone-300">
              <li>
                <strong className="text-[#1f5a3b] dark:text-emerald-400">1.</strong>{' '}
                <strong>1-business-day reply SLA</strong> (Mon–Fri; weekend replies due Monday).
              </li>
              <li>
                <strong className="text-[#1f5a3b] dark:text-emerald-400">2.</strong>{' '}
                <strong>30-day refund window</strong> from delivery (on request date); after that, warranty repair/replacement only.
              </li>
              <li>
                <strong className="text-[#1f5a3b] dark:text-emerald-400">3.</strong>{' '}
                <strong>14-day carrier damage claim</strong> window from delivery (inclusive).
              </li>
              <li>
                <strong className="text-[#1f5a3b] dark:text-emerald-400">4.</strong>{' '}
                <strong>Warehouse receipt gate:</strong> refund pays out only after warehouse confirms arrival.
              </li>
            </ul>
          </div>

          <div className="border-t border-stone-100 pt-2.5 dark:border-[#263029]">
            <p className="mb-1.5 text-[10px] font-bold tracking-wider text-stone-400 uppercase dark:text-stone-500">
              Priority Tiers
            </p>
            <div className="grid grid-cols-2 gap-1.5 text-[11px]">
              <div className="flex items-center gap-1.5">
                <span className="rounded-full bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700 dark:bg-rose-950/70 dark:text-rose-300">
                  P0 · Act Now
                </span>
                <span className="text-stone-500 dark:text-stone-400">
                  ≤2d / repeat &gt;30d
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="rounded-full bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:bg-amber-950/70 dark:text-amber-300">
                  P1 · High
                </span>
                <span className="text-stone-500 dark:text-stone-400">
                  ≤7d, stall ≥5d
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="rounded-full bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300">
                  P2 · Today
                </span>
                <span className="text-stone-500 dark:text-stone-400">
                  Due today / 1d SLA
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="rounded-full bg-stone-100 px-1.5 py-0.5 text-[10px] font-semibold text-stone-600 dark:bg-stone-800 dark:text-stone-400">
                  P3 · Low
                </span>
                <span className="text-stone-500 dark:text-stone-400">
                  Resolved / duplicate
                </span>
              </div>
            </div>
          </div>

          <div className="border-t border-stone-100 pt-2.5 dark:border-[#263029]">
            <p className="mb-1.5 text-[10px] font-bold tracking-wider text-stone-400 uppercase dark:text-stone-500">
              Progress Bar Legend
            </p>
            <div className="grid grid-cols-2 gap-1.5 text-[11px] text-stone-600 dark:text-stone-300">
              <div className="flex items-center gap-2">
                <span className="h-1.5 w-5 shrink-0 rounded-full bg-rose-500" />
                <span>Expiring ≤2d / critical</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="h-1.5 w-5 shrink-0 rounded-full bg-amber-500" />
                <span>≤7d left / stalled ≥5d</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="h-1.5 w-5 shrink-0 rounded-full bg-purple-600" />
                <span>Past 30d · warranty only</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="h-1.5 w-5 shrink-0 rounded-full bg-emerald-600" />
                <span>On track / action taken</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
