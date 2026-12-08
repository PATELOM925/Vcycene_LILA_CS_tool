import { useEffect, useState } from 'react';
import type { EvaluatedTicket, TicketStatus } from '../types/ticket';
import type { TicketNote } from '../lib/storage';
import { formatShortDate } from '../lib/policy';
import {
  getHandoffAudienceForTicket,
  type HandoffAudience,
} from '../lib/handoff';
import { CopyHandoffButton } from './CopyHandoffButton';

function formatNoteTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const monthDay = date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
  const time = date.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
  return `${monthDay} · ${time}`;
}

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
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState<string>('');
  const [policyOpen, setPolicyOpen] = useState<boolean>(false);

  const currentTicketId = evaluated?.ticket.ticket_id ?? null;

  useEffect(() => {
    setEditingNoteId(null);
    setEditingText('');
    setPolicyOpen(false);
  }, [currentTicketId]);

  if (!evaluated) {
    return (
      <aside className="rounded-xl border border-stone-200 bg-white p-6 text-sm text-stone-500 dark:border-[#263029] dark:bg-[#181e1a] dark:text-stone-400">
        Select a ticket to update its status, add notes, or review policy details.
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

  const isTuckedDuplicate =
    ticket.status.toLowerCase() === 'duplicate' && Boolean(ticket.duplicateOf);
  const hasDraft = draftText.length > 0;

  // Avoid repeating firmware version when issueCategory already includes it (e.g. "Firmware v2.4.1")
  const subtitleText = issueCategory.includes(ticket.firmware)
    ? issueCategory
    : `${issueCategory} · v${ticket.firmware}`;

  const handoffAudience = getHandoffAudienceForTicket(evaluated);
  const handoffLabel =
    handoffAudience === 'needs_manager'
      ? 'Copy Manager handoff'
      : handoffAudience === 'firmware_wei'
        ? 'Copy Wei handoff'
        : handoffAudience === 'warehouse_stalls'
          ? 'Copy Warehouse handoff'
          : '';

  // Deduplicate reasons against the structured Policy Breakdown rows
  const shownValues = [
    slaState.label,
    policyWindow.statusLabel,
    internalStall.label ?? '',
  ]
    .filter(Boolean)
    .map((s) => s.trim().toLowerCase());

  const uniqueReasons = reasons.filter((reason) => {
    const norm = reason.trim().toLowerCase();
    return !shownValues.some(
      (shown) => norm === shown || norm.endsWith(shown),
    );
  });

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
          <p className="mt-0.5 text-xs text-stone-500 dark:text-stone-400">
            {subtitleText}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {handoffAudience && (
            <CopyHandoffButton
              getText={() => getHandoffText(handoffAudience)}
              ariaLabel={handoffLabel}
              tooltip={`${handoffLabel} with notes`}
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

      {/* Duplicate Pair Cross-Link & 1-Click Tuck (available from BOTH sides of the pair) */}
      {duplicatePartner && (
        <div className="mt-3 rounded-lg border border-fuchsia-200 bg-fuchsia-50/70 p-2.5 text-xs dark:border-fuchsia-900/60 dark:bg-fuchsia-950/40">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-fuchsia-900 dark:text-fuchsia-200">
              Duplicate Pair ({ticket.ticket_id} ↔ {duplicatePartner.partnerId})
            </span>
            <button
              type="button"
              onClick={() => onSelectTicket(duplicatePartner.partnerId)}
              className="font-semibold text-fuchsia-700 underline hover:text-fuchsia-900 dark:text-fuchsia-300 dark:hover:text-fuchsia-100"
            >
              Open {duplicatePartner.partnerId}
            </button>
          </div>

          {/* Candidate view (e.g. T-109) */}
          {duplicatePartner.role === 'candidate' && !isTuckedDuplicate && (
            <button
              type="button"
              onClick={() =>
                onMarkDuplicate(ticket.ticket_id, duplicatePartner.partnerId)
              }
              className="mt-2 rounded-md bg-fuchsia-700 px-3 py-1 text-xs font-semibold text-white hover:bg-fuchsia-800 dark:bg-fuchsia-600 dark:hover:bg-fuchsia-500"
            >
              Mark as Duplicate of {duplicatePartner.partnerId}
            </button>
          )}

          {/* Primary view (e.g. T-101) — 1-click button to mark partner duplicate */}
          {duplicatePartner.role === 'primary' &&
            !isTuckedDuplicate &&
            !isPartnerMarkedDuplicate && (
              <button
                type="button"
                onClick={() =>
                  onMarkDuplicate(duplicatePartner.partnerId, ticket.ticket_id)
                }
                className="mt-2 rounded-md bg-fuchsia-700 px-3 py-1 text-xs font-semibold text-white hover:bg-fuchsia-800 dark:bg-fuchsia-600 dark:hover:bg-fuchsia-500"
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
                className="rounded-md border border-fuchsia-300 bg-white px-2.5 py-1 text-xs font-medium text-fuchsia-800 hover:bg-fuchsia-100 dark:border-fuchsia-800 dark:bg-[#1d1522] dark:text-fuchsia-200 dark:hover:bg-fuchsia-950"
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
                className="rounded-md border border-fuchsia-300 bg-white px-2.5 py-1 text-xs font-medium text-fuchsia-800 hover:bg-fuchsia-100 dark:border-fuchsia-800 dark:bg-[#1d1522] dark:text-fuchsia-200 dark:hover:bg-fuchsia-950"
              >
                Unmark Duplicate
              </button>
            </div>
          )}
        </div>
      )}

      {/* Compact Grouped Status Dropdown (right below issue quote) */}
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
          onChange={(e) =>
            onChangeStatus(ticket.ticket_id, e.target.value as TicketStatus)
          }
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

      {/* Add Note + Editable Notes (right below Status, above Policy Breakdown) */}
      <div className="mt-3.5 border-t border-stone-100 pt-3 dark:border-[#263029]">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold tracking-wide text-stone-500 uppercase dark:text-stone-400">
            Add Note
          </span>
          {hasDraft && (
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-900 dark:bg-amber-950/80 dark:text-amber-300">
              Unsaved Draft
            </span>
          )}
        </div>

        <textarea
          rows={2}
          value={draftText}
          onChange={(e) => onChangeDraft(ticket.ticket_id, e.target.value)}
          placeholder="Write a note (auto-saved as draft if you refresh)..."
          className="mt-1.5 w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2 text-xs text-stone-900 placeholder:text-stone-400 focus:border-[#1f5a3b] focus:outline-none dark:border-[#323e36] dark:bg-[#1f2722] dark:text-stone-100 dark:placeholder:text-stone-500 dark:focus:border-emerald-500"
        />

        <div className="mt-1.5 flex items-center justify-end gap-2">
          {hasDraft && (
            <button
              type="button"
              onClick={() => onDiscardDraft(ticket.ticket_id)}
              className="rounded-md border border-stone-200 px-2.5 py-1 text-xs font-medium text-stone-600 hover:bg-stone-100 dark:border-[#323e36] dark:text-stone-300 dark:hover:bg-[#263029]"
            >
              Discard
            </button>
          )}
          <button
            type="button"
            disabled={!draftText.trim()}
            onClick={() => onSaveNote(ticket.ticket_id)}
            className="rounded-md bg-[#1f5a3b] px-3 py-1 text-xs font-semibold text-white transition hover:bg-[#18482f] disabled:cursor-not-allowed disabled:opacity-40 dark:bg-emerald-600 dark:hover:bg-emerald-500"
          >
            Save Note
          </button>
        </div>

        {/* Saved Notes (editable/deletable) + Original CSV Note (read-only) */}
        {(savedNotes.length > 0 || originalNote) && (
          <div className="mt-3 space-y-1.5">
            {savedNotes.map((note) => {
              const isEditing = editingNoteId === note.id;
              return (
                <div
                  key={note.id}
                  className="rounded-lg border border-stone-200 bg-white px-2.5 py-2 text-xs text-stone-800 dark:border-[#2c3830] dark:bg-[#1f2722] dark:text-stone-200"
                >
                  {isEditing ? (
                    <div className="space-y-1.5">
                      <textarea
                        rows={2}
                        value={editingText}
                        onChange={(e) => setEditingText(e.target.value)}
                        className="w-full rounded border border-stone-300 bg-white px-2 py-1 text-xs text-stone-900 focus:border-[#1f5a3b] focus:outline-none dark:border-[#3a4a3f] dark:bg-[#161c18] dark:text-stone-100"
                      />
                      <div className="flex justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingNoteId(null);
                            setEditingText('');
                          }}
                          className="rounded border border-stone-200 px-2 py-0.5 text-[11px] text-stone-600 hover:bg-stone-100 dark:border-[#323e36] dark:text-stone-300 dark:hover:bg-[#263029]"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={!editingText.trim()}
                          onClick={() => {
                            onEditNote(ticket.ticket_id, note.id, editingText);
                            setEditingNoteId(null);
                            setEditingText('');
                          }}
                          className="rounded bg-[#1f5a3b] px-2 py-0.5 text-[11px] font-medium text-white hover:bg-[#18482f] disabled:opacity-40 dark:bg-emerald-600"
                        >
                          Save
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] text-stone-400 dark:text-stone-500">
                          {formatNoteTimestamp(note.createdAt)}
                          {note.updatedAt ? ' · edited' : ''}
                        </span>
                        <div className="flex items-center gap-2 text-[11px]">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingNoteId(note.id);
                              setEditingText(note.text);
                            }}
                            className="font-medium text-stone-500 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-100"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onDeleteNote(ticket.ticket_id, note.id)
                            }
                            className="font-medium text-rose-600 hover:text-rose-800 dark:text-rose-400 dark:hover:text-rose-300"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                      <p className="mt-0.5 text-stone-800 dark:text-stone-200">
                        {note.text}
                      </p>
                    </>
                  )}
                </div>
              );
            })}

            {originalNote && (
              <div className="rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-2 text-xs text-stone-700 dark:border-[#2c3830] dark:bg-[#151b17] dark:text-stone-300">
                <span className="block text-[10px] font-semibold tracking-wide text-stone-400 uppercase dark:text-stone-500">
                  Original Note
                </span>
                {originalNote}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Collapsible Policy Breakdown (deduplicated) */}
      <div className="mt-4 rounded-lg border border-stone-200 text-xs dark:border-[#263029]">
        <button
          type="button"
          aria-expanded={policyOpen}
          onClick={() => setPolicyOpen((v) => !v)}
          className="flex w-full items-center justify-between px-3 py-2 text-left"
        >
          <span className="text-[11px] font-semibold tracking-wide text-stone-500 uppercase dark:text-stone-400">
            Policy Breakdown
          </span>
          <span className="text-[11px] text-stone-400 dark:text-stone-500">
            {policyOpen ? '▾ Hide' : '▸ Show'}
          </span>
        </button>

        {policyOpen && (
          <div className="space-y-1.5 border-t border-stone-100 px-3 py-2.5 dark:border-[#263029]">
            <div className="flex justify-between gap-2">
              <span className="text-stone-500 dark:text-stone-400">
                Reply SLA
              </span>
              <span className="text-right font-medium text-stone-800 dark:text-stone-200">
                {slaState.label}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-stone-500 dark:text-stone-400">
                Policy Window
              </span>
              <span className="text-right font-medium text-stone-800 dark:text-stone-200">
                {policyWindow.statusLabel}
              </span>
            </div>
            {refundWindowEndDate && refundDaysRemaining !== null && (
              <div className="flex justify-between gap-2">
                <span className="text-stone-500 dark:text-stone-400">
                  30d Refund Window
                </span>
                <span className="text-right font-medium text-stone-800 dark:text-stone-200">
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
                <span className="text-stone-500 dark:text-stone-400">
                  Internal Stall
                </span>
                <span className="text-right font-medium text-amber-800 dark:text-amber-300">
                  {internalStall.label}
                </span>
              </div>
            )}
            {uniqueReasons.length > 0 && (
              <div className="border-t border-stone-100 pt-2 dark:border-[#263029]">
                <ul className="space-y-0.5 text-stone-700 dark:text-stone-300">
                  {uniqueReasons.map((r) => (
                    <li key={r}>• {r}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Compact Metadata + Related Links */}
      <dl className="mt-3 grid grid-cols-2 gap-2 rounded-lg border border-stone-100 bg-stone-50/60 p-2.5 text-xs dark:border-[#263029] dark:bg-[#151b17]">
        <div>
          <dt className="text-stone-400 dark:text-stone-500">Opened</dt>
          <dd className="font-medium text-stone-800 dark:text-stone-200">
            {ticket.opened}
          </dd>
        </div>
        <div>
          <dt className="text-stone-400 dark:text-stone-500">Delivered</dt>
          <dd className="font-medium text-stone-800 dark:text-stone-200">
            {ticket.delivered}
          </dd>
        </div>
        <div>
          <dt className="text-stone-400 dark:text-stone-500">Last Reply</dt>
          <dd className="font-medium text-stone-800 dark:text-stone-200">
            {ticket.last_reply_from} · {ticket.last_reply_date}
          </dd>
        </div>
        <div>
          <dt className="text-stone-400 dark:text-stone-500">Owners</dt>
          <dd className="font-medium text-stone-800 dark:text-stone-200">
            {owners.join(', ')}
          </dd>
        </div>
      </dl>

      {relatedTicketIds.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs">
          <span className="font-medium text-stone-500 dark:text-stone-400">
            Related:
          </span>
          {relatedTicketIds.map((relId) => (
            <button
              key={relId}
              type="button"
              onClick={() => onSelectTicket(relId)}
              className="rounded-md border border-stone-200 bg-stone-50 px-2 py-0.5 font-mono text-xs font-medium text-stone-700 hover:border-stone-400 hover:bg-stone-100 dark:border-[#2c3830] dark:bg-[#1f2722] dark:text-stone-200 dark:hover:border-emerald-500"
            >
              {relId}
            </button>
          ))}
        </div>
      )}
    </aside>
  );
}
