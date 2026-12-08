import { useEffect, useState } from 'react';
import { DateClock } from '../lib/date';
import type { TicketNote } from '../lib/storage';

interface DrawerNotesProps {
  ticketId: string;
  originalNote: string;
  savedNotes: TicketNote[];
  draftText: string;
  onChangeDraft: (ticketId: string, text: string) => void;
  onSaveNote: (ticketId: string) => void;
  onDiscardDraft: (ticketId: string) => void;
  onEditNote: (ticketId: string, noteId: string, newText: string) => void;
  onDeleteNote: (ticketId: string, noteId: string) => void;
}

export function DrawerNotes({
  ticketId,
  originalNote,
  savedNotes,
  draftText,
  onChangeDraft,
  onSaveNote,
  onDiscardDraft,
  onEditNote,
  onDeleteNote,
}: DrawerNotesProps) {
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');

  useEffect(() => {
    setEditingNoteId(null);
    setEditingText('');
  }, [ticketId]);

  const hasDraft = draftText.length > 0;

  return (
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
        onChange={(e) => onChangeDraft(ticketId, e.target.value)}
        placeholder="Write a note (auto-saved as draft if you refresh)..."
        className="mt-1.5 w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2 text-xs text-stone-900 placeholder:text-stone-400 focus:border-[#1f5a3b] focus:outline-none dark:border-[#323e36] dark:bg-[#1f2722] dark:text-stone-100 dark:placeholder:text-stone-500 dark:focus:border-emerald-500"
      />

      <div className="mt-1.5 flex items-center justify-end gap-2">
        {hasDraft && (
          <button
            type="button"
            onClick={() => onDiscardDraft(ticketId)}
            className="rounded-md border border-stone-200 px-2.5 py-1 text-xs font-medium text-stone-600 hover:bg-stone-100 dark:border-[#323e36] dark:text-stone-300 dark:hover:bg-[#263029]"
          >
            Discard
          </button>
        )}
        <button
          type="button"
          disabled={!draftText.trim()}
          onClick={() => onSaveNote(ticketId)}
          className="rounded-md bg-[#1f5a3b] px-3 py-1 text-xs font-semibold text-white transition hover:bg-[#18482f] disabled:cursor-not-allowed disabled:opacity-40 dark:bg-emerald-600 dark:hover:bg-emerald-500"
        >
          Save Note
        </button>
      </div>

      {(savedNotes.length > 0 || originalNote) && (
        <div className="mt-3 space-y-1.5">
          {savedNotes.map((note) =>
            editingNoteId === note.id ? (
              <div
                key={note.id}
                className="space-y-1.5 rounded-lg border border-stone-200 bg-white px-2.5 py-2 text-xs dark:border-[#2c3830] dark:bg-[#1f2722]"
              >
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
                    className="rounded border border-stone-200 px-2 py-0.5 text-[11px] text-stone-600 hover:bg-stone-100 dark:border-[#323e36] dark:text-stone-300"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={!editingText.trim()}
                    onClick={() => {
                      onEditNote(ticketId, note.id, editingText);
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
              <div
                key={note.id}
                className="rounded-lg border border-stone-200 bg-white px-2.5 py-2 text-xs text-stone-800 dark:border-[#2c3830] dark:bg-[#1f2722] dark:text-stone-200"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] text-stone-400 dark:text-stone-500">
                    {DateClock.formatTimestamp(note.createdAt)}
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
                      onClick={() => onDeleteNote(ticketId, note.id)}
                      className="font-medium text-rose-600 hover:text-rose-800 dark:text-rose-400 dark:hover:text-rose-300"
                    >
                      Delete
                    </button>
                  </div>
                </div>
                <p className="mt-0.5 text-stone-800 dark:text-stone-200">{note.text}</p>
              </div>
            ),
          )}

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
  );
}
