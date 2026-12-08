import { useEffect, useRef, useState } from 'react';
import type {
  CategoryFilterId,
  HorizonFilterId,
  RadarPill,
} from '../lib/signals';
import type { HandoffAudience } from '../lib/handoff';
import { CopyHandoffButton } from './CopyHandoffButton';

export type ActiveFilter =
  | { kind: 'horizon'; id: HorizonFilterId }
  | { kind: 'category'; id: CategoryFilterId };

interface OpsRadarProps {
  horizonPills: RadarPill<HorizonFilterId>[];
  categoryPills: RadarPill<CategoryFilterId>[];
  activeFilter: ActiveFilter;
  activeCount: number;
  duplicateCount: number;
  resolvedCount: number;
  visibleCount: number;
  onSelectFilter: (filter: ActiveFilter) => void;
  getHandoffText: (audience: HandoffAudience) => string;
}

export function OpsRadar({
  horizonPills,
  categoryPills,
  activeFilter,
  activeCount,
  duplicateCount,
  resolvedCount,
  visibleCount,
  onSelectFilter,
  getHandoffText,
}: OpsRadarProps) {
  const [open, setOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  const handoffLabelFor = (audience: HandoffAudience): string => {
    switch (audience) {
      case 'firmware_wei':
        return 'Copy Wei handoff';
      case 'warehouse_stalls':
        return 'Copy Warehouse handoff';
      case 'needs_manager':
        return 'Copy Manager handoff';
    }
  };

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

  const summaryParts = [`${activeCount} active`];
  if (duplicateCount > 0) summaryParts.push(`${duplicateCount} duplicate`);
  if (resolvedCount > 0) summaryParts.push(`${resolvedCount} resolved`);

  return (
    <div className="relative z-30 flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap items-center gap-2" ref={popoverRef}>
        <button
          type="button"
          aria-expanded={open}
          aria-haspopup="dialog"
          onClick={() => setOpen((v) => !v)}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
            open || isFiltered
              ? 'border-[#1f5a3b] bg-[#1f5a3b] text-white dark:border-emerald-600 dark:bg-emerald-600'
              : 'border-stone-200 bg-white text-stone-700 hover:border-stone-300 hover:bg-stone-50 dark:border-[#2c3830] dark:bg-[#1a211d] dark:text-stone-200 dark:hover:bg-[#232d27]'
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
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-200">
            <span>
              {activePill.label} ({activePill.count})
            </span>
            <button
              type="button"
              onClick={clearFilter}
              aria-label={`Remove ${activePill.label} filter`}
              className="rounded-full px-1 text-emerald-700 hover:bg-emerald-200/70 hover:text-emerald-950 dark:text-emerald-300 dark:hover:bg-emerald-800/60"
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
            className="absolute top-full left-0 z-30 mt-1.5 w-[min(92vw,34rem)] rounded-xl border border-stone-200 bg-white p-3.5 shadow-lg dark:border-[#2c3830] dark:bg-[#181e1a]"
          >
            <div className="space-y-3">
              <div>
                <p className="mb-1.5 text-[11px] font-semibold tracking-wide text-stone-400 uppercase dark:text-stone-500">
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
                            ? 'border-[#1f5a3b] bg-[#1f5a3b] text-white dark:border-emerald-600 dark:bg-emerald-600'
                            : 'border-stone-200 bg-white text-stone-700 hover:border-stone-300 hover:bg-stone-50 dark:border-[#2c3830] dark:bg-[#1f2722] dark:text-stone-200 dark:hover:bg-[#28332c]'
                        }`}
                      >
                        <span>{pill.label}</span>
                        <span
                          className={`rounded-full px-1.5 text-[11px] ${
                            isActive
                              ? 'bg-white/20 text-white'
                              : 'bg-stone-100 text-stone-600 dark:bg-[#141a16] dark:text-stone-300'
                          }`}
                        >
                          {pill.count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="border-t border-stone-100 pt-2.5 dark:border-[#263029]">
                <p className="mb-1.5 text-[11px] font-semibold tracking-wide text-stone-400 uppercase dark:text-stone-500">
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
                            ? 'border-[#1f5a3b] bg-[#1f5a3b] text-white dark:border-emerald-600 dark:bg-emerald-600'
                            : 'border-stone-200 bg-stone-50 text-stone-700 hover:border-stone-300 hover:bg-stone-100 dark:border-[#2c3830] dark:bg-[#1f2722] dark:text-stone-200 dark:hover:bg-[#28332c]'
                        }`}
                      >
                        <span>{pill.label}</span>
                        <span
                          className={`rounded-full px-1.5 text-[11px] ${
                            isActive
                              ? 'bg-white/20 text-white'
                              : 'bg-white text-stone-600 dark:bg-[#141a16] dark:text-stone-300'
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

      <span className="text-xs text-stone-500 dark:text-stone-400">
        {isFiltered ? `${visibleCount} shown · ` : ''}
        {summaryParts.join(' · ')}
      </span>

      {/* Compact 1-line context + Copy Handoff icon for team filters */}
      {isFiltered && activePill && (
        <div className="flex w-full items-center justify-between gap-2 text-xs text-stone-600 dark:text-stone-400">
          <p className="min-w-0 flex-1">{activePill.context}</p>
          {activeFilter.kind === 'category' &&
            (activeFilter.id === 'firmware_wei' ||
              activeFilter.id === 'warehouse_stalls' ||
              activeFilter.id === 'needs_manager') && (
              <CopyHandoffButton
                getText={() =>
                  getHandoffText(activeFilter.id as HandoffAudience)
                }
                ariaLabel={handoffLabelFor(activeFilter.id as HandoffAudience)}
                tooltip={`${handoffLabelFor(activeFilter.id as HandoffAudience)} with notes`}
              />
            )}
        </div>
      )}
    </div>
  );
}
