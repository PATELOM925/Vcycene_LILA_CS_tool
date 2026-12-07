import type { EvaluatedTicket, OwnerBadge, PriorityTier } from '../types/ticket';
import { getSeverityBar, type SeverityColor } from '../lib/signals';

const TIER_STYLES: Record<PriorityTier, string> = {
  'P0 · Act Now': 'border-rose-200 bg-rose-50 text-rose-800',
  'P1 · High': 'border-amber-200 bg-amber-50 text-amber-800',
  'P2 · Today': 'border-sky-200 bg-sky-50 text-sky-800',
  'P3 · Low': 'border-slate-200 bg-slate-100 text-slate-600',
};

const OWNER_STYLES: Record<OwnerBadge, string> = {
  'Needs Manager': 'bg-purple-50 text-purple-800 border-purple-200',
  'Firmware / Wei': 'bg-indigo-50 text-indigo-800 border-indigo-200',
  Warehouse: 'bg-amber-50 text-amber-800 border-amber-200',
  Support: 'bg-slate-50 text-slate-700 border-slate-200',
};

const BAR_COLORS: Record<SeverityColor, string> = {
  red: 'bg-rose-500',
  amber: 'bg-amber-500',
  purple: 'bg-purple-600',
  emerald: 'bg-emerald-500',
};

const BAR_TEXT_COLORS: Record<SeverityColor, string> = {
  red: 'text-rose-700',
  amber: 'text-amber-700',
  purple: 'text-purple-700',
  emerald: 'text-emerald-700',
};

interface CompactBadge {
  key: string;
  label: string;
  className: string;
}

function buildCompactBadges(
  evaluated: EvaluatedTicket,
  hasDraft: boolean,
  isDuplicatePair: boolean,
): CompactBadge[] {
  const badges: CompactBadge[] = [];

  if (hasDraft) {
    badges.push({
      key: 'draft',
      label: 'Unsaved Draft',
      className: 'border-amber-300 bg-amber-100 text-amber-900',
    });
  }

  for (const owner of evaluated.owners) {
    if (badges.length >= 3) break;
    badges.push({
      key: `owner-${owner}`,
      label: owner,
      className: OWNER_STYLES[owner],
    });
  }

  if (isDuplicatePair && badges.length < 3) {
    badges.push({
      key: 'dup-pair',
      label: 'Duplicate Pair',
      className: 'border-fuchsia-200 bg-fuchsia-50 text-fuchsia-700',
    });
  }

  if (evaluated.ticket.status.toLowerCase() !== 'open' && badges.length < 3) {
    badges.push({
      key: 'status',
      label: evaluated.ticket.status,
      className: 'border-slate-200 bg-slate-50 text-slate-700 capitalize',
    });
  }

  return badges.slice(0, 3);
}

interface TicketCardProps {
  evaluated: EvaluatedTicket;
  selected: boolean;
  hasDraft: boolean;
  isDuplicatePair: boolean;
  tuckedDuplicates: EvaluatedTicket[];
  showTucked: boolean;
  onToggleTucked: () => void;
  onSelect: (ticketId: string) => void;
  selectedTicketId: string | null;
}

export function TicketCard({
  evaluated,
  selected,
  hasDraft,
  isDuplicatePair,
  tuckedDuplicates,
  showTucked,
  onToggleTucked,
  onSelect,
  selectedTicketId,
}: TicketCardProps) {
  const { ticket, tier, reasons } = evaluated;
  const bar = getSeverityBar(evaluated);
  const badges = buildCompactBadges(evaluated, hasDraft, isDuplicatePair);
  const primaryReason = reasons[0] ?? '';

  return (
    <div className="space-y-1">
      <div
        role="button"
        tabIndex={0}
        onClick={() => onSelect(ticket.ticket_id)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onSelect(ticket.ticket_id);
          }
        }}
        className={`cursor-pointer rounded-xl border bg-white px-3.5 py-2.5 transition ${
          selected
            ? 'border-slate-900 ring-2 ring-slate-900/10'
            : 'border-slate-200 hover:border-slate-300'
        }`}
      >
        {/* Row 1: ID / Name / Country·FW + Priority Tier */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className="shrink-0 font-mono text-xs font-bold text-slate-900">
              {ticket.ticket_id}
            </span>
            <span className="truncate text-sm font-semibold text-slate-900">
              {ticket.customer}
            </span>
            <span className="shrink-0 text-[11px] text-slate-400">
              {ticket.country} · v{ticket.firmware}
            </span>
          </div>

          <span
            className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${TIER_STYLES[tier]}`}
          >
            {tier}
          </span>
        </div>

        {/* Row 2: 1-line issue + 1 primary "why first" line */}
        <p className="mt-1 truncate text-xs text-slate-700">{ticket.issue}</p>
        {primaryReason && (
          <p className="mt-0.5 truncate text-xs text-slate-500">
            {primaryReason}
          </p>
        )}

        {/* Row 3: Compact progress bar + max 3 clean badges */}
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-[10rem] flex-1 items-center gap-2">
            <div className="h-1.5 w-20 shrink-0 overflow-hidden rounded-full bg-slate-100">
              <div
                className={`h-full rounded-full transition-all ${BAR_COLORS[bar.color]}`}
                style={{ width: `${bar.percent}%` }}
              />
            </div>
            <span
              className={`truncate text-[11px] font-medium ${BAR_TEXT_COLORS[bar.color]}`}
            >
              {bar.label}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {badges.map((badge) => (
              <span
                key={badge.key}
                className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${badge.className}`}
              >
                {badge.label}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Tucked Confirmed Duplicate(s) */}
      {tuckedDuplicates.length > 0 && (
        <div className="ml-4 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-1.5">
          <div className="flex items-center justify-between gap-2 text-xs text-slate-600">
            <span>
              Tucked duplicate:{' '}
              <span className="font-mono font-semibold text-slate-800">
                {tuckedDuplicates.map((d) => d.ticket.ticket_id).join(', ')}
              </span>
            </span>
            <button
              type="button"
              onClick={onToggleTucked}
              className="font-medium text-indigo-700 hover:underline"
            >
              {showTucked ? 'Hide' : 'Reveal'}
            </button>
          </div>

          {showTucked && (
            <div className="mt-1.5 space-y-1">
              {tuckedDuplicates.map((dup) => (
                <button
                  key={dup.ticket.ticket_id}
                  type="button"
                  onClick={() => onSelect(dup.ticket.ticket_id)}
                  className={`flex w-full items-center justify-between rounded-md border px-2.5 py-1.5 text-left text-xs transition ${
                    selectedTicketId === dup.ticket.ticket_id
                      ? 'border-slate-900 bg-white'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <span className="truncate">
                    <span className="font-mono font-semibold text-slate-800">
                      {dup.ticket.ticket_id}
                    </span>{' '}
                    <span className="text-slate-600">{dup.ticket.issue}</span>
                  </span>
                  <span className="ml-2 shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                    duplicate
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
