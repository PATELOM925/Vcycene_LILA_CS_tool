import { DEFAULT_DATA_DATE, formatShortDate } from '../lib/policy';
import { RulesPopover } from './RulesPopover';

interface DateStep {
  date: string;
  label: string;
}

const DATE_STEPS: DateStep[] = [
  { date: '2026-10-05', label: 'Oct 5' },
  { date: '2026-10-06', label: '+1d Oct 6' },
  { date: '2026-10-07', label: '+2d Oct 7' },
  { date: '2026-10-10', label: '+5d Oct 10' },
];

interface HeaderBarProps {
  dataDate: string;
  onChangeDate: (date: string) => void;
  hasLocalChanges: boolean;
  onResetDemo: () => void;
  onOpenImport: () => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
}

export function HeaderBar({
  dataDate,
  onChangeDate,
  hasLocalChanges,
  onResetDemo,
  onOpenImport,
  darkMode,
  onToggleDarkMode,
}: HeaderBarProps) {
  const formattedClock = `${formatShortDate(dataDate, true)}, ${dataDate.slice(0, 4)}`;

  return (
    <header className="relative z-40 border-b border-stone-200 bg-white/95 backdrop-blur-xs dark:border-[#263029] dark:bg-[#161c18]/95">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-4 gap-y-2.5 px-4 py-2.5 sm:px-6">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <span
              className="inline-block h-2.5 w-2.5 rounded-full bg-[#246b45] ring-2 ring-emerald-500/25 dark:bg-emerald-400"
              aria-hidden="true"
            />
            <h1 className="text-base font-semibold tracking-tight text-stone-900 dark:text-stone-100">
              LILA Monday Queue
            </h1>
          </div>
          <span
            className="inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-stone-50 px-2.5 py-0.5 text-xs font-medium text-stone-700 dark:border-[#2c3830] dark:bg-[#1e2621] dark:text-stone-300"
            title="Fixed scenario date"
          >
            {formattedClock}
            {dataDate !== DEFAULT_DATA_DATE && (
              <span className="ml-0.5 rounded bg-amber-100 px-1.5 py-0.2 text-[10px] font-semibold text-amber-800 dark:bg-amber-900/50 dark:text-amber-300">
                Simulated
              </span>
            )}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div
            className="inline-flex items-center rounded-lg border border-stone-200 bg-stone-50 p-0.5 dark:border-[#2c3830] dark:bg-[#1e2621]"
            role="group"
            aria-label="Scenario date stepper"
          >
            {DATE_STEPS.map((step) => {
              const active = dataDate === step.date;
              return (
                <button
                  key={step.date}
                  type="button"
                  onClick={() => onChangeDate(step.date)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                    active
                      ? 'bg-[#1f5a3b] text-white dark:bg-emerald-600'
                      : 'text-stone-600 hover:bg-stone-200/70 hover:text-stone-900 dark:text-stone-300 dark:hover:bg-[#2a352e] dark:hover:text-white'
                  }`}
                >
                  {step.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onOpenImport}
            className="rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-stone-600 transition hover:bg-stone-100 dark:border-[#2c3830] dark:bg-[#1e2621] dark:text-stone-300 dark:hover:bg-[#2a352e]"
          >
            Import CSV
          </button>

          <RulesPopover />

          <button
            type="button"
            onClick={onToggleDarkMode}
            aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            className="rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-stone-600 transition hover:bg-stone-100 dark:border-[#2c3830] dark:bg-[#1e2621] dark:text-stone-300 dark:hover:bg-[#2a352e]"
          >
            {darkMode ? '☀ Light' : '☾ Dark'}
          </button>

          <button
            type="button"
            onClick={onResetDemo}
            className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
              hasLocalChanges
                ? 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300 dark:hover:bg-rose-900/50'
                : 'border-stone-200 bg-white text-stone-600 hover:bg-stone-100 dark:border-[#2c3830] dark:bg-[#1e2621] dark:text-stone-300 dark:hover:bg-[#2a352e]'
            }`}
          >
            Reset
          </button>
        </div>
      </div>
    </header>
  );
}
