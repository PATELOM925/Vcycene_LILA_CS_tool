import type { EvaluatedTicket, OwnerBadge, PriorityTier } from '../types/ticket';
import { getSeverityBar, type SeverityColor } from '../lib/signals';

const TIER_STYLES: Record<PriorityTier, string> = {
  'P0 · Act Now': 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/60 dark:text-rose-300',
  'P1 · High': 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/60 dark:text-amber-300',
  'P2 · Today': 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/60 dark:text-emerald-300',
  'P3 · Low': 'border-stone-200 bg-stone-100 text-stone-600 dark:border-stone-700 dark:bg-stone-800 dark:text-stone-400',
};

const OWNER_STYLES: Record<OwnerBadge, string> = {
  'Needs Manager': 'bg-purple-50 text-purple-800 border-purple-200 dark:bg-purple-950/60 dark:text-purple-300 dark:border-purple-900/60',
  'Firmware / Wei': 'bg-teal-50 text-teal-800 border-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-900/60',
  Warehouse: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-900/60',
  Support: 'bg-stone-50 text-stone-700 border-stone-200 dark:bg-[#222a24] dark:text-stone-300 dark:border-[#323e36]',
};

const BAR_COLORS: Record<SeverityColor, string> = {
  red: 'bg-rose-500',
  amber: 'bg-amber-500',
  purple: 'bg-purple-600 dark:bg-purple-500',
  emerald: 'bg-emerald-600 dark:bg-emerald-500',
};

const BAR_TEXT_COLORS: Record<SeverityColor, string> = {
  red: 'text-rose-700 dark:text-rose-400',
  amber: 'text-amber-700 dark:text-amber-400',
  purple: 'text-purple-700 dark:text-purple-300',
  emerald: 'text-emerald-700 dark:text-emerald-400',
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
      className: 'border-amber-300 bg-amber-100 text-amber-900 dark:border-amber-800 dark:bg-amber-950/80 dark:text-amber-300',
    });
  }
  for (const owner of evaluated.owners) {
    if (badges.length >= 3) break;
    badges.push({ key: `owner-${owner}`, label: owner, className: OWNER_STYLES[owner] });
  }
  if (isDuplicatePair && badges.length < 3) {
    badges.push({
      key: 'dup-pair',
      label: 'Duplicate Pair',
      className: 'border-fuchsia-200 bg-fuchsia-50 text-fuchsia-700 dark:border-fuchsia-900/60 dark:bg-fuchsia-950/60 dark:text-fuchsia-300',
    });
  }
  if (evaluated.ticket.status.toLowerCase() !== 'open' && badges.length < 3) {
    badges.push({
      key: 'status',
      label: evaluated.ticket.status,
      className: 'border-stone-200 bg-stone-50 text-stone-700 capitalize dark:border-[#323e36] dark:bg-[#222a24] dark:text-stone-300',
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
  const { ticket, tier, issueCategory } = evaluated;
  const isResolved = ticket.status.toLowerCase() === 'resolved';
  const bar = getSeverityBar(evaluated);
  const badges = buildCompactBadges(evaluated, hasDraft, isDuplicatePair);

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
        className={`cursor-pointer rounded-xl border px-3.5 py-2.5 transition ${
          isResolved
            ? 'border-dashed bg-stone-50/80 opacity-65 hover:opacity-90 dark:bg-[#141915]'
            : 'bg-white dark:bg-[#181e1a]'
        } ${
          selected
            ? 'border-[#1f5a3b] ring-2 ring-[#1f5a3b]/15 dark:border-emerald-500 dark:ring-emerald-500/20'
            : 'border-stone-200 hover:border-stone-300 dark:border-[#263029] dark:hover:border-[#37463c]'
        }`}
      >
        {/* Row 1: ID / Name / Country·FW + Priority Tier */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span
              className={`shrink-0 font-mono text-xs font-bold ${
                isResolved
                  ? 'text-stone-500 line-through decoration-stone-400/70 dark:text-stone-400'
                  : 'text-stone-900 dark:text-stone-100'
              }`}
            >
              {ticket.ticket_id}
            </span>
            <span
              className={`truncate text-sm font-semibold ${
                isResolved
                  ? 'text-stone-500 line-through decoration-stone-400/70 dark:text-stone-400'
                  : 'text-stone-900 dark:text-stone-100'
              }`}
            >
              {ticket.customer}
            </span>
            <span className="shrink-0 text-[11px] text-stone-400 dark:text-stone-500">
              {ticket.country} · v{ticket.firmware}
            </span>
          </div>

          {isResolved ? (
            <span className="shrink-0 rounded-full border border-emerald-200/80 bg-emerald-50/70 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-400">
              ✓ Resolved
            </span>
          ) : (
            <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${TIER_STYLES[tier]}`}>
              {tier}
            </span>
          )}
        </div>

        {/* Row 2: Colored bold category right beside 1-line customer issue (no progress-bar repetition) */}
        <p className="mt-1 truncate text-xs text-stone-700 dark:text-stone-300">
          <span className={`font-semibold ${BAR_TEXT_COLORS[bar.color]}`}>
            {issueCategory}
          </span>
          <span className="mx-1.5 text-stone-300 dark:text-stone-600">·</span>
          <span>{ticket.issue}</span>
        </p>

        {/* Row 3: Compact progress bar + max 3 clean badges */}
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-[10rem] flex-1 items-center gap-2">
            <div className="h-1.5 w-20 shrink-0 overflow-hidden rounded-full bg-stone-100 dark:bg-[#263029]">
              <div
                className={`h-full rounded-full transition-all ${BAR_COLORS[bar.color]}`}
                style={{ width: `${bar.percent}%` }}
              />
            </div>
            <span className={`truncate text-[11px] font-medium ${BAR_TEXT_COLORS[bar.color]}`}>
              {bar.label}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {badges.map((b) => (
              <span key={b.key} className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${b.className}`}>
                {b.label}
              </span>
            ))}
          </div>
        </div>
      </div>

      {tuckedDuplicates.length > 0 && (
        <div className="ml-4 rounded-lg border border-dashed border-stone-300 bg-stone-100/70 px-3 py-1.5 dark:border-[#323e36] dark:bg-[#151b17]">
          <div className="flex items-center justify-between gap-2 text-xs text-stone-600 dark:text-stone-400">
            <span>
              Tucked duplicate:{' '}
              <span className="font-mono font-semibold text-stone-800 dark:text-stone-200">
                {tuckedDuplicates.map((d) => d.ticket.ticket_id).join(', ')}
              </span>
            </span>
            <button type="button" onClick={onToggleTucked} className="font-medium text-[#1f5a3b] hover:underline dark:text-emerald-400">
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
                      ? 'border-[#1f5a3b] bg-white dark:border-emerald-500 dark:bg-[#1d2520]'
                      : 'border-stone-200 bg-white hover:border-stone-300 dark:border-[#2c3830] dark:bg-[#181e1a]'
                  }`}
                >
                  <span className="truncate">
                    <span className="font-mono font-semibold text-stone-800 dark:text-stone-100">{dup.ticket.ticket_id}</span>{' '}
                    <span className="text-stone-600 dark:text-stone-400">{dup.ticket.issue}</span>
                  </span>
                  <span className="ml-2 shrink-0 rounded bg-stone-100 px-1.5 py-0.5 text-[10px] font-medium text-stone-600 dark:bg-[#263029] dark:text-stone-300">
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
