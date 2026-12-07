import { useEffect, useRef, useState } from 'react';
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
  visibleCount: number;
  totalCount: number;
  onSelectFilter: (filter: ActiveFilter) => void;
}

export function OpsRadar({
  horizonPills,
  categoryPills,
  activeFilter,
  visibleCount,
  totalCount,
  onSelectFilter,
}: OpsRadarProps) {
  const [open, setOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  const isFiltered =
    !(activeFilter.kind === 'horizon' && activeFilter.id === 'all');

  const activePill =
    activeFilter.kind === 'horizon'
      ? horizonPills.find((p) => p.id === activeFilter.id)
      : categoryPills.find((p) => p.id === activeFilter.id);

  useEffect(() => {
    if (!open) return;

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const handleClickOutside = (e: MouseEvent) => {
      if (
        popoverRef.current &&
        !popoverRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };

    document.addEventListener('keydown', handleKey);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('keydown', handleKey);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [open]);

  const clearFilter = () => {
    onSelectFilter({ kind: 'horizon', id: 'all' });
  };

  return (
    <div className="relative flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap items-center gap-2" ref={popoverRef}>
        <button
          type="button"
          aria-expanded={open}
          aria-haspopup="dialog"
          onClick={() => setOpen((v) => !v)}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
            open || isFiltered
              ? 'border-slate-900 bg-slate-900 text-white'
              : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
          }`}
        >
          <span>Filter</span>
          {isFiltered && (
            <span className="rounded-full bg-white/20 px-1.5 text-[10px] font-semibold">
              1
            </span>
          )}
        </button>

        {/* Show removable active-filter chip ONLY when a filter is applied */}
        {isFiltered && activePill && (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-800">
            <span>
              {activePill.label} ({activePill.count})
            </span>
            <button
              type="button"
              onClick={clearFilter}
              aria-label={`Remove ${activePill.label} filter`}
              className="rounded-full px-1 text-indigo-600 hover:bg-indigo-200/70 hover:text-indigo-900"
            >
              ×
            </button>
          </span>
        )}

        {/* Collapsible Filter Popover */}
        {open && (
          <div
            role="dialog"
            aria-label="Filter queue"
            className="absolute top-full left-0 z-30 mt-1.5 w-[min(92vw,34rem)] rounded-xl border border-slate-200 bg-white p-3.5 shadow-lg"
          >
            <div className="space-y-3">
              <div>
                <p className="mb-1.5 text-[11px] font-semibold tracking-wide text-slate-400 uppercase">
                  Deadline Horizons
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {horizonPills.map((pill) => {
                    const isActive =
                      activeFilter.kind === 'horizon' &&
                      activeFilter.id === pill.id;
                    return (
                      <button
                        key={pill.id}
                        type="button"
                        onClick={() => {
                          onSelectFilter({ kind: 'horizon', id: pill.id });
                          setOpen(false);
                        }}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                          isActive
                            ? 'border-slate-900 bg-slate-900 text-white'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        <span>{pill.label}</span>
                        <span
                          className={`rounded-full px-1.5 text-[11px] ${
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
              </div>

              <div className="border-t border-slate-100 pt-2.5">
                <p className="mb-1.5 text-[11px] font-semibold tracking-wide text-slate-400 uppercase">
                  Categories & Owners
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {categoryPills.map((pill) => {
                    const isActive =
                      activeFilter.kind === 'category' &&
                      activeFilter.id === pill.id;
                    return (
                      <button
                        key={pill.id}
                        type="button"
                        onClick={() => {
                          onSelectFilter({ kind: 'category', id: pill.id });
                          setOpen(false);
                        }}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                          isActive
                            ? 'border-indigo-700 bg-indigo-700 text-white'
                            : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-slate-100'
                        }`}
                      >
                        <span>{pill.label}</span>
                        <span
                          className={`rounded-full px-1.5 text-[11px] ${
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
              </div>
            </div>
          </div>
        )}
      </div>

      <span className="text-xs text-slate-500">
        {visibleCount} of {totalCount} tickets
      </span>

      {/* Compact 1-line context only when a specific filter is active */}
      {isFiltered && activePill && (
        <p className="w-full text-xs text-slate-600">{activePill.context}</p>
      )}
    </div>
  );
}
