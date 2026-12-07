import type {
  CategoryFilterId,
  HorizonFilterId,
  RadarPill,
} from '../lib/signals';

export type ActiveFilter =
  | { kind: 'horizon'; id: HorizonFilterId }
  | { kind: 'category'; id: CategoryFilterId };

interface OpsRadarProps {
  horizonPills: RadarPill<HorizonFilterId>[];
  categoryPills: RadarPill<CategoryFilterId>[];
  activeFilter: ActiveFilter;
  onSelectFilter: (filter: ActiveFilter) => void;
}

export function OpsRadar({
  horizonPills,
  categoryPills,
  activeFilter,
  onSelectFilter,
}: OpsRadarProps) {
  const activeContext =
    activeFilter.kind === 'horizon'
      ? horizonPills.find((p) => p.id === activeFilter.id)?.context
      : categoryPills.find((p) => p.id === activeFilter.id)?.context;

  return (
    <section
      className="border-b border-slate-200 bg-white/90"
      aria-label="Ops Action Radar"
    >
      <div className="mx-auto max-w-7xl space-y-2 px-4 py-3 sm:px-6">
        {/* Row 1: Time Horizons */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-[11px] font-semibold tracking-wide text-slate-400 uppercase">
            Horizons
          </span>
          {horizonPills.map((pill) => {
            const isActive =
              activeFilter.kind === 'horizon' && activeFilter.id === pill.id;
            return (
              <button
                key={pill.id}
                type="button"
                onClick={() => onSelectFilter({ kind: 'horizon', id: pill.id })}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                  isActive
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                }`}
              >
                <span>{pill.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.2 text-[11px] ${
                    isActive
                      ? 'bg-white/20 text-white'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {pill.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Row 2: Categories & Owners */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-[11px] font-semibold tracking-wide text-slate-400 uppercase">
            Categories
          </span>
          {categoryPills.map((pill) => {
            const isActive =
              activeFilter.kind === 'category' && activeFilter.id === pill.id;
            return (
              <button
                key={pill.id}
                type="button"
                onClick={() => onSelectFilter({ kind: 'category', id: pill.id })}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                  isActive
                    ? 'border-indigo-700 bg-indigo-700 text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-slate-100'
                }`}
              >
                <span>{pill.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.2 text-[11px] ${
                    isActive
                      ? 'bg-white/20 text-white'
                      : 'bg-white text-slate-600'
                  }`}
                >
                  {pill.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Short 1-line context bar */}
        {activeContext && (
          <p className="rounded-md bg-slate-100 px-3 py-1.5 text-xs text-slate-700">
            {activeContext}
          </p>
        )}
      </div>
    </section>
  );
}
