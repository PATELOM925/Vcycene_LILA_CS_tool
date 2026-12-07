import type { EvaluatedTicket, TicketStatus } from '../types/ticket';
import type { TicketNote } from '../lib/storage';
import { formatShortDate } from '../lib/policy';

const STATUS_OPTIONS: TicketStatus[] = [
  'open',
  'waiting on us',
  'waiting on warehouse',
  'waiting on customer',
  'escalated',
  'duplicate',
  'resolved',
];

interface TicketDrawerProps {
  evaluated: EvaluatedTicket | null;
  originalNote: string;
  savedNotes: TicketNote[];
  draftText: string;
  duplicatePartner: { partnerId: string; role: 'primary' | 'candidate' } | null;
  onSelectTicket: (ticketId: string) => void;
  onChangeStatus: (ticketId: string, status: TicketStatus) => void;
  onChangeDraft: (ticketId: string, text: string) => void;
  onSaveNote: (ticketId: string) => void;
  onDiscardDraft: (ticketId: string) => void;
  onMarkDuplicate: (duplicateId: string, primaryId: string) => void;
  onUnmarkDuplicate: (duplicateId: string) => void;
}

export function TicketDrawer({
  evaluated,
  originalNote,
  savedNotes,
  draftText,
  duplicatePartner,
  onSelectTicket,
  onChangeStatus,
  onChangeDraft,
  onSaveNote,
  onDiscardDraft,
  onMarkDuplicate,
  onUnmarkDuplicate,
}: TicketDrawerProps) {
  if (!evaluated) {
    return (
      <aside className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
        Select a ticket from the queue to inspect policy details, update status, or add notes.
      </aside>
    );
  }

  const {
    ticket,
    tier,
    owners,
    issueCategory,
    reasons,
    slaState,
    policyWindow,
    refundWindowEndDate,
    refundDaysRemaining,
    internalStall,
    relatedTicketIds,
  } = evaluated;

  const isConfirmedDuplicate =
    ticket.status.toLowerCase() === 'duplicate' || Boolean(ticket.duplicateOf);
  const hasDraft = draftText.length > 0;

  return (
    <aside className="rounded-xl border border-slate-200 bg-white p-5 lg:sticky lg:top-4">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-100 pb-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-sm font-bold text-slate-900">
              {ticket.ticket_id}
            </span>
            <span className="text-base font-semibold text-slate-900">
              {ticket.customer}
            </span>
            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-600">
              {ticket.country}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            {issueCategory} · Firmware v{ticket.firmware}
          </p>
        </div>

        <span className="rounded-full bg-slate-900 px-2.5 py-0.5 text-xs font-semibold text-white">
          {tier}
        </span>
      </div>

      {/* Issue Quote */}
      <div className="mt-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-800">
        {ticket.issue}
      </div>

      {/* Duplicate Pair Cross-Link & 1-Click Tuck */}
      {duplicatePartner && (
        <div className="mt-3 rounded-lg border border-fuchsia-200 bg-fuchsia-50/70 p-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-fuchsia-900">
              Duplicate Pair detected ({ticket.ticket_id} ↔ {duplicatePartner.partnerId})
            </span>
            <button
              type="button"
              onClick={() => onSelectTicket(duplicatePartner.partnerId)}
              className="font-semibold text-fuchsia-700 underline hover:text-fuchsia-900"
            >
              Open {duplicatePartner.partnerId}
            </button>
          </div>

          {duplicatePartner.role === 'candidate' && !isConfirmedDuplicate && (
            <button
              type="button"
              onClick={() =>
                onMarkDuplicate(ticket.ticket_id, duplicatePartner.partnerId)
              }
              className="mt-2 rounded-md bg-fuchsia-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-fuchsia-800"
            >
              Mark as Duplicate of {duplicatePartner.partnerId}
            </button>
          )}

          {isConfirmedDuplicate && (
            <div className="mt-2 flex items-center justify-between gap-2">
              <span className="text-fuchsia-800">
                Tucked under {ticket.duplicateOf ?? duplicatePartner.partnerId}.
              </span>
              <button
                type="button"
                onClick={() => onUnmarkDuplicate(ticket.ticket_id)}
                className="rounded-md border border-fuchsia-300 bg-white px-2.5 py-1 text-xs font-medium text-fuchsia-800 hover:bg-fuchsia-100"
              >
                Unmark Duplicate
              </button>
            </div>
          )}
        </div>
      )}

      {/* Metadata Grid */}
      <dl className="mt-3 grid grid-cols-2 gap-2 rounded-lg border border-slate-100 bg-slate-50/50 p-3 text-xs">
        <div>
          <dt className="text-slate-400">Opened</dt>
          <dd className="font-medium text-slate-800">{ticket.opened}</dd>
        </div>
        <div>
          <dt className="text-slate-400">Delivered</dt>
          <dd className="font-medium text-slate-800">{ticket.delivered}</dd>
        </div>
        <div>
          <dt className="text-slate-400">Last Reply</dt>
          <dd className="font-medium text-slate-800">
            {ticket.last_reply_from} · {ticket.last_reply_date}
          </dd>
        </div>
        <div>
          <dt className="text-slate-400">Owners</dt>
          <dd className="font-medium text-slate-800">{owners.join(', ')}</dd>
        </div>
      </dl>

      {/* Policy & Refund-Window Breakdown */}
      <div className="mt-3 space-y-2 rounded-lg border border-slate-200 p-3 text-xs">
        <h3 className="font-semibold tracking-wide text-slate-500 uppercase">
          Policy Breakdown
        </h3>
        <div className="flex justify-between gap-2">
          <span className="text-slate-500">Reply SLA (Rule 1)</span>
          <span className="text-right font-medium text-slate-800">
            {slaState.label}
          </span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="text-slate-500">Active Policy Window</span>
          <span className="text-right font-medium text-slate-800">
            {policyWindow.statusLabel}
          </span>
        </div>
        {refundWindowEndDate && refundDaysRemaining !== null && (
          <div className="flex justify-between gap-2">
            <span className="text-slate-500">30d Refund Window</span>
            <span className="text-right font-medium text-slate-800">
              Ends {formatShortDate(refundWindowEndDate)} (
              {refundDaysRemaining >= 0
                ? `${refundDaysRemaining}d left`
                : `${Math.abs(refundDaysRemaining)}d past`}
              )
            </span>
          </div>
        )}
        {internalStall.active && internalStall.label && (
          <div className="flex justify-between gap-2">
            <span className="text-slate-500">Internal Stall</span>
            <span className="text-right font-medium text-amber-800">
              {internalStall.label}
            </span>
          </div>
        )}
        <div className="border-t border-slate-100 pt-2">
          <p className="mb-1 font-medium text-slate-500">Why prioritized:</p>
          <ul className="space-y-0.5 text-slate-700">
            {reasons.map((r) => (
              <li key={r}>• {r}</li>
            ))}
          </ul>
        </div>
      </div>

      {/* Related Tickets */}
      {relatedTicketIds.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs">
          <span className="font-medium text-slate-500">Related:</span>
          {relatedTicketIds.map((relId) => (
            <button
              key={relId}
              type="button"
              onClick={() => onSelectTicket(relId)}
              className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-xs font-medium text-slate-700 hover:border-slate-400 hover:bg-slate-100"
            >
              {relId}
            </button>
          ))}
        </div>
      )}

      {/* Status Dropdown */}
      <div className="mt-4">
        <label
          htmlFor="ticket-status-select"
          className="block text-xs font-semibold text-slate-700"
        >
          Status
        </label>
        <select
          id="ticket-status-select"
          value={ticket.status}
          onChange={(e) =>
            onChangeStatus(ticket.ticket_id, e.target.value as TicketStatus)
          }
          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
        >
          {STATUS_OPTIONS.map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
        </select>
      </div>

      {/* Notes & Gmail-Style Draft Recovery */}
      <div className="mt-4 border-t border-slate-100 pt-4">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold text-slate-700">Notes</h3>
          {hasDraft && (
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
              Unsaved Draft
            </span>
          )}
        </div>

        {/* Original CSV note + Saved timestamped notes */}
        <div className="mt-2 space-y-2">
          {originalNote && (
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
              <span className="block text-[10px] font-semibold tracking-wide text-slate-400 uppercase">
                CSV Note
              </span>
              {originalNote}
            </div>
          )}

          {savedNotes.map((note) => (
            <div
              key={note.id}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800"
            >
              <span className="block text-[10px] text-slate-400">
                {new Date(note.createdAt).toLocaleString()}
              </span>
              {note.text}
            </div>
          ))}

          {!originalNote && savedNotes.length === 0 && (
            <p className="text-xs text-slate-400">No saved notes yet.</p>
          )}
        </div>

        {/* Draft Textarea */}
        <textarea
          rows={3}
          value={draftText}
          onChange={(e) => onChangeDraft(ticket.ticket_id, e.target.value)}
          placeholder="Add an internal note (auto-saved as draft on refresh)..."
          className="mt-3 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
        />

        <div className="mt-2 flex items-center justify-end gap-2">
          {hasDraft && (
            <button
              type="button"
              onClick={() => onDiscardDraft(ticket.ticket_id)}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
            >
              Discard
            </button>
          )}
          <button
            type="button"
            disabled={!draftText.trim()}
            onClick={() => onSaveNote(ticket.ticket_id)}
            className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Save Note
          </button>
        </div>
      </div>
    </aside>
  );
}
