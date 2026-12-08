import { useEffect, useState } from 'react';
import { DateClock } from '../lib/date';
import type { EvaluatedTicket } from '../types/ticket';

interface DrawerPolicyBreakdownProps {
  evaluated: EvaluatedTicket;
  onSelectTicket: (ticketId: string) => void;
}

export function DrawerPolicyBreakdown({
  evaluated,
  onSelectTicket,
}: DrawerPolicyBreakdownProps) {
  const [open, setOpen] = useState(false);
  const {
    ticket,
    owners,
    reasons,
    slaState,
    policyWindow,
    refundWindowEndDate,
    refundDaysRemaining,
    internalStall,
    relatedTicketIds,
  } = evaluated;

  useEffect(() => setOpen(false), [ticket.ticket_id]);

  const shown = [slaState.label, policyWindow.statusLabel, internalStall.label ?? '']
    .filter(Boolean)
    .map((s) => s.trim().toLowerCase());

  const uniqueReasons = reasons.filter((r) => {
    const norm = r.trim().toLowerCase();
    return !shown.some((s) => norm === s || norm.includes(s));
  });

  return (
    <>
      <div className="mt-4 rounded-lg border border-stone-200 text-xs dark:border-[#263029]">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className="flex w-full items-center justify-between px-3 py-2 text-left"
        >
          <span className="text-[11px] font-semibold tracking-wide text-stone-500 uppercase dark:text-stone-400">
            Policy Breakdown
          </span>
          <span className="text-[11px] text-stone-400 dark:text-stone-500">
            {open ? '▾ Hide' : '▸ Show'}
          </span>
        </button>

        {open && (
          <div className="space-y-1.5 border-t border-stone-100 px-3 py-2.5 dark:border-[#263029]">
            <Row label="Reply SLA" value={slaState.label} />
            <Row label="Policy Window" value={policyWindow.statusLabel} />
            {refundWindowEndDate && refundDaysRemaining !== null && (
              <Row
                label="30d Refund Window"
                value={`Ends ${DateClock.formatShort(refundWindowEndDate)} (${
                  refundDaysRemaining >= 0
                    ? `${refundDaysRemaining}d left`
                    : `${Math.abs(refundDaysRemaining)}d past`
                })`}
              />
            )}
            {internalStall.active && internalStall.label && (
              <Row label="Internal Stall" value={internalStall.label} tone="amber" />
            )}
            {uniqueReasons.length > 0 && (
              <ul className="space-y-0.5 border-t border-stone-100 pt-2 text-stone-700 dark:border-[#263029] dark:text-stone-300">
                {uniqueReasons.map((r) => (
                  <li key={r}>• {r}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-2 rounded-lg border border-stone-100 bg-stone-50/60 p-2.5 text-xs dark:border-[#263029] dark:bg-[#151b17]">
        <MetaItem label="Opened" value={ticket.opened} />
        <MetaItem label="Delivered" value={ticket.delivered} />
        <MetaItem label="Last Reply" value={`${ticket.last_reply_from} · ${ticket.last_reply_date}`} />
        <MetaItem label="Owners" value={owners.join(', ')} />
      </dl>

      {relatedTicketIds.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs">
          <span className="font-medium text-stone-500 dark:text-stone-400">Related:</span>
          {relatedTicketIds.map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => onSelectTicket(id)}
              className="rounded-md border border-stone-200 bg-stone-50 px-2 py-0.5 font-mono text-xs font-medium text-stone-700 hover:border-stone-400 hover:bg-stone-100 dark:border-[#2c3830] dark:bg-[#1f2722] dark:text-stone-200 dark:hover:border-emerald-500"
            >
              {id}
            </button>
          ))}
        </div>
      )}
    </>
  );
}

function Row({ label, value, tone }: { label: string; value: string; tone?: 'amber' }) {
  return (
    <div className="flex justify-between gap-2">
      <span className="text-stone-500 dark:text-stone-400">{label}</span>
      <span
        className={`text-right font-medium ${
          tone === 'amber'
            ? 'text-amber-800 dark:text-amber-300'
            : 'text-stone-800 dark:text-stone-200'
        }`}
      >
        {value}
      </span>
    </div>
  );
}

function MetaItem({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-stone-400 dark:text-stone-500">{label}</dt>
      <dd className="font-medium text-stone-800 dark:text-stone-200">{value}</dd>
    </div>
  );
}
