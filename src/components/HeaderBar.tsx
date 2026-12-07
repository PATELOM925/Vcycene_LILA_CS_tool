import { DEFAULT_DATA_DATE, formatShortDate } from '../lib/policy';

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
}

export function HeaderBar({
  dataDate,
  onChangeDate,
  hasLocalChanges,
  onResetDemo,
}: HeaderBarProps) {
  const formattedClock = `${formatShortDate(dataDate, true)}, ${dataDate.slice(0, 4)}`;

  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-base font-semibold tracking-tight text-slate-900">
            LILA Monday Queue
          </h1>
          <span
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-700"
            title="Fixed scenario date"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            {formattedClock}
            {dataDate !== DEFAULT_DATA_DATE && (
              <span className="ml-0.5 rounded bg-amber-100 px-1.5 py-0.2 text-[10px] font-semibold text-amber-800">
                Simulated
              </span>
            )}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5"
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
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
                  }`}
                >
                  {step.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onResetDemo}
            className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
              hasLocalChanges
                ? 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
            }`}
          >
            Reset
          </button>
        </div>
      </div>
    </header>
  );
}
