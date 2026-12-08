import type { EvaluatedTicket, TicketStatus } from '../types/ticket';
import type { TicketNote } from '../lib/storage';
import { getHandoffAudienceForTicket, type HandoffAudience } from '../lib/handoff';
import { CopyHandoffButton } from './CopyHandoffButton';
import { DrawerNotes } from './DrawerNotes';
import { DrawerPolicyBreakdown } from './DrawerPolicyBreakdown';

const HANDOFF_LABELS: Record<HandoffAudience, string> = {
  needs_manager: 'Copy Manager handoff',
  firmware_wei: 'Copy Wei handoff',
  warehouse_stalls: 'Copy Warehouse handoff',
};

interface TicketDrawerProps {
  evaluated: EvaluatedTicket | null;
  originalNote: string;
  savedNotes: TicketNote[];
  draftText: string;
  duplicatePartner: { partnerId: string; role: 'primary' | 'candidate' } | null;
  isPartnerMarkedDuplicate: boolean;
  onSelectTicket: (ticketId: string) => void;
  onChangeStatus: (ticketId: string, status: TicketStatus) => void;
  onChangeDraft: (ticketId: string, text: string) => void;
  onSaveNote: (ticketId: string) => void;
  onDiscardDraft: (ticketId: string) => void;
  onEditNote: (ticketId: string, noteId: string, newText: string) => void;
  onDeleteNote: (ticketId: string, noteId: string) => void;
  onMarkDuplicate: (duplicateId: string, primaryId: string) => void;
  onUnmarkDuplicate: (duplicateId: string) => void;
  getHandoffText: (audience: HandoffAudience) => string;
}

export function TicketDrawer({
  evaluated,
  originalNote,
  savedNotes,
  draftText,
  duplicatePartner,
  isPartnerMarkedDuplicate,
  onSelectTicket,
  onChangeStatus,
  onChangeDraft,
  onSaveNote,
  onDiscardDraft,
  onEditNote,
  onDeleteNote,
  onMarkDuplicate,
  onUnmarkDuplicate,
  getHandoffText,
}: TicketDrawerProps) {
  if (!evaluated) {
    return (
      <aside className="rounded-xl border border-stone-200 bg-white p-6 text-sm text-stone-500 dark:border-[#263029] dark:bg-[#181e1a] dark:text-stone-400">
        Select a ticket to update its status, add notes, or review policy details.
      </aside>
    );
  }

  const { ticket, tier, issueCategory } = evaluated;
  const isTuckedDuplicate = ticket.status.toLowerCase() === 'duplicate' && Boolean(ticket.duplicateOf);
  const subtitle = issueCategory.includes(ticket.firmware)
    ? issueCategory
    : `${issueCategory} · v${ticket.firmware}`;
  const handoffAudience = getHandoffAudienceForTicket(evaluated);

  return (
    <aside className="rounded-xl border border-stone-200 bg-white p-4 lg:sticky lg:top-4 dark:border-[#263029] dark:bg-[#181e1a]">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-stone-100 pb-3 dark:border-[#263029]">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-sm font-bold text-stone-900 dark:text-stone-100">
              {ticket.ticket_id}
            </span>
            <span className="text-base font-semibold text-stone-900 dark:text-stone-100">
              {ticket.customer}
            </span>
            <span className="rounded bg-stone-100 px-1.5 py-0.5 text-xs text-stone-600 dark:bg-[#232c26] dark:text-stone-300">
              {ticket.country}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-stone-500 dark:text-stone-400">{subtitle}</p>
        </div>

        <div className="flex items-center gap-2">
          {handoffAudience && (
            <CopyHandoffButton
              getText={() => getHandoffText(handoffAudience)}
              ariaLabel={HANDOFF_LABELS[handoffAudience]}
              tooltip={`${HANDOFF_LABELS[handoffAudience]} with notes`}
            />
          )}
          <span className="rounded-full bg-[#1f5a3b] px-2.5 py-0.5 text-xs font-semibold text-white dark:bg-emerald-600">
            {tier}
          </span>
        </div>
      </div>

      {/* Issue Quote */}
      <div className="mt-3 rounded-lg bg-stone-50 p-3 text-sm text-stone-800 dark:bg-[#1f2722] dark:text-stone-200">
        {ticket.issue}
      </div>

      {/* Duplicate Pair Cross-Link & 1-Click Tuck */}
      {duplicatePartner && (
        <div className="mt-3 rounded-lg border border-fuchsia-200 bg-fuchsia-50/70 p-2.5 text-xs dark:border-fuchsia-900/60 dark:bg-fuchsia-950/40">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-fuchsia-900 dark:text-fuchsia-200">
              Duplicate Pair ({ticket.ticket_id} ↔ {duplicatePartner.partnerId})
            </span>
            <button
              type="button"
              onClick={() => onSelectTicket(duplicatePartner.partnerId)}
              className="font-semibold text-fuchsia-700 underline hover:text-fuchsia-900 dark:text-fuchsia-300"
            >
              Open {duplicatePartner.partnerId}
            </button>
          </div>

          {duplicatePartner.role === 'candidate' && !isTuckedDuplicate && (
            <button
              type="button"
              onClick={() => onMarkDuplicate(ticket.ticket_id, duplicatePartner.partnerId)}
              className="mt-2 rounded-md bg-fuchsia-700 px-3 py-1 text-xs font-semibold text-white hover:bg-fuchsia-800 dark:bg-fuchsia-600"
            >
              Mark as Duplicate of {duplicatePartner.partnerId}
            </button>
          )}

          {duplicatePartner.role === 'primary' && !isTuckedDuplicate && !isPartnerMarkedDuplicate && (
            <button
              type="button"
              onClick={() => onMarkDuplicate(duplicatePartner.partnerId, ticket.ticket_id)}
              className="mt-2 rounded-md bg-fuchsia-700 px-3 py-1 text-xs font-semibold text-white hover:bg-fuchsia-800 dark:bg-fuchsia-600"
            >
              Mark {duplicatePartner.partnerId} Duplicate
            </button>
          )}

          {duplicatePartner.role === 'primary' && isPartnerMarkedDuplicate && (
            <div className="mt-2 flex items-center justify-between gap-2">
              <span className="text-fuchsia-800 dark:text-fuchsia-300">
                {duplicatePartner.partnerId} tucked under {ticket.ticket_id}.
              </span>
              <button
                type="button"
                onClick={() => onUnmarkDuplicate(duplicatePartner.partnerId)}
                className="rounded-md border border-fuchsia-300 bg-white px-2.5 py-1 text-xs font-medium text-fuchsia-800 hover:bg-fuchsia-100 dark:border-fuchsia-800 dark:bg-[#1d1522] dark:text-fuchsia-200"
              >
                Unmark {duplicatePartner.partnerId}
              </button>
            </div>
          )}

          {isTuckedDuplicate && (
            <div className="mt-2 flex items-center justify-between gap-2">
              <span className="text-fuchsia-800 dark:text-fuchsia-300">
                Tucked under {ticket.duplicateOf}.
              </span>
              <button
                type="button"
                onClick={() => onUnmarkDuplicate(ticket.ticket_id)}
                className="rounded-md border border-fuchsia-300 bg-white px-2.5 py-1 text-xs font-medium text-fuchsia-800 hover:bg-fuchsia-100 dark:border-fuchsia-800 dark:bg-[#1d1522] dark:text-fuchsia-200"
              >
                Unmark Duplicate
              </button>
            </div>
          )}
        </div>
      )}

      {/* Compact Grouped Status Dropdown */}
      <div className="mt-3.5 flex items-center justify-between gap-3">
        <label
          htmlFor="ticket-status-select"
          className="text-[11px] font-semibold tracking-wide text-stone-500 uppercase dark:text-stone-400"
        >
          Status
        </label>
        <select
          id="ticket-status-select"
          value={ticket.status.toLowerCase()}
          onChange={(e) => onChangeStatus(ticket.ticket_id, e.target.value as TicketStatus)}
          className="w-56 rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-medium text-stone-900 focus:border-[#1f5a3b] focus:outline-none dark:border-[#323e36] dark:bg-[#1f2722] dark:text-stone-100 dark:focus:border-emerald-500"
        >
          <optgroup label="Open">
            <option value="open">Open</option>
            <option value="waiting on us">Waiting on us</option>
            <option value="waiting on warehouse">Waiting on warehouse</option>
            <option value="waiting on customer">Waiting on customer</option>
          </optgroup>
          <optgroup label="Escalated">
            <option value="escalated">Escalated</option>
          </optgroup>
          <optgroup label="Closed">
            <option value="resolved">Resolved</option>
            <option value="duplicate">Duplicate</option>
          </optgroup>
        </select>
      </div>

      <DrawerNotes
        ticketId={ticket.ticket_id}
        originalNote={originalNote}
        savedNotes={savedNotes}
        draftText={draftText}
        onChangeDraft={onChangeDraft}
        onSaveNote={onSaveNote}
        onDiscardDraft={onDiscardDraft}
        onEditNote={onEditNote}
        onDeleteNote={onDeleteNote}
      />

      <DrawerPolicyBreakdown evaluated={evaluated} onSelectTicket={onSelectTicket} />
    </aside>
  );
}
