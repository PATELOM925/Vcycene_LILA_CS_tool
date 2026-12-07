import type { EvaluatedTicket, OwnerBadge, PriorityTier } from '../types/ticket';
import { getSeverityBar, type SeverityColor } from '../lib/signals';

const TIER_STYLES: Record<PriorityTier, string> = {
  'P0 · Act Now': 'border-rose-200 bg-rose-50 text-rose-800',
  'P1 · High': 'border-amber-200 bg-amber-50 text-amber-800',
  'P2 · Today': 'border-sky-200 bg-sky-50 text-sky-800',
  'P3 · Low': 'border-slate-200 bg-slate-100 text-slate-600',
};

const OWNER_STYLES: Record<OwnerBadge, string> = {
  'Needs Manager': 'bg-purple-100 text-purple-800 border-purple-200',
  'Firmware / Wei': 'bg-indigo-100 text-indigo-800 border-indigo-200',
  Warehouse: 'bg-amber-100 text-amber-800 border-amber-200',
  Support: 'bg-slate-100 text-slate-700 border-slate-200',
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
  const { ticket, tier, reasons, issueCategory, owners } = evaluated;
  const bar = getSeverityBar(evaluated);

  return (
    <div className="space-y-1.5">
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
        className={`cursor-pointer rounded-xl border bg-white p-3.5 transition ${
          selected
            ? 'border-slate-900 ring-2 ring-slate-900/10'
            : 'border-slate-200 hover:border-slate-300'
        }`}
      >
        {/* Top Row: ID, Customer, Country, Firmware, Tier */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs font-bold text-slate-900">
              {ticket.ticket_id}
            </span>
            <span className="text-sm font-semibold text-slate-900">
              {ticket.customer}
            </span>
            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600">
              {ticket.country}
            </span>
            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-600">
              v{ticket.firmware}
            </span>
          </div>

          <span
            className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${TIER_STYLES[tier]}`}
          >
            {tier}
          </span>
        </div>

        {/* Issue Summary */}
        <p className="mt-1.5 text-sm text-slate-700">{ticket.issue}</p>

        {/* Badges: Status, Category, Multi-Owners, Duplicate Pair, Unsaved Draft */}
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700 capitalize">
            {ticket.status}
          </span>
          <span className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600">
            {issueCategory}
          </span>
          {owners.map((owner) => (
            <span
              key={owner}
              className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${OWNER_STYLES[owner]}`}
            >
              {owner}
            </span>
          ))}
          {isDuplicatePair && (
            <span className="rounded-md border border-fuchsia-200 bg-fuchsia-50 px-2 py-0.5 text-[11px] font-semibold text-fuchsia-700">
              Duplicate Pair
            </span>
          )}
          {hasDraft && (
            <span className="rounded-md border border-amber-300 bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
              Unsaved Draft
            </span>
          )}
        </div>

        {/* Plain-English "Why First" Reasons */}
        <ul className="mt-2.5 space-y-0.5 text-xs text-slate-600">
          {reasons.slice(0, 3).map((reason) => (
            <li key={reason} className="flex items-start gap-1.5">
              <span className="mt-1 h-1 w-1 shrink-0 rounded-full bg-slate-400" />
              <span>{reason}</span>
            </li>
          ))}
        </ul>

        {/* Severity Progress Bar */}
        <div className="mt-3">
          <div className="mb-1 flex items-center justify-between text-[11px]">
            <span className={`font-medium ${BAR_TEXT_COLORS[bar.color]}`}>
              {bar.label}
            </span>
            <span className="font-mono text-slate-400">
              score {evaluated.score}
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className={`h-full rounded-full transition-all ${BAR_COLORS[bar.color]}`}
              style={{ width: `${bar.percent}%` }}
            />
          </div>
        </div>
      </div>

      {/* Tucked Confirmed Duplicate(s) */}
      {tuckedDuplicates.length > 0 && (
        <div className="ml-4 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2">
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
            <div className="mt-2 space-y-1.5">
              {tuckedDuplicates.map((dup) => (
                <button
                  key={dup.ticket.ticket_id}
                  type="button"
                  onClick={() => onSelect(dup.ticket.ticket_id)}
                  className={`flex w-full items-center justify-between rounded-md border px-2.5 py-2 text-left text-xs transition ${
                    selectedTicketId === dup.ticket.ticket_id
                      ? 'border-slate-900 bg-white'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div>
                    <span className="font-mono font-semibold text-slate-800">
                      {dup.ticket.ticket_id}
                    </span>{' '}
                    <span className="text-slate-600">{dup.ticket.issue}</span>
                  </div>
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
