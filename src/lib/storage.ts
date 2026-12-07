import type { Ticket, TicketStatus } from '../types/ticket';

export const STORAGE_KEY = 'lila_queue_v1';

export interface TicketNote {
  id: string;
  text: string;
  createdAt: string;
  updatedAt?: string;
}

export interface PersistedQueueState {
  version: 1;
  statusOverrides: Record<string, TicketStatus>;
  duplicateLinks: Record<string, string>; // duplicateId -> primaryId
  notes: Record<string, TicketNote[]>;
  drafts: Record<string, string>;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function createEmptyPersistedState(): PersistedQueueState {
  return {
    version: 1,
    statusOverrides: {},
    duplicateLinks: {},
    notes: {},
    drafts: {},
  };
}

function getDefaultStorage(): StorageLike | null {
  if (typeof window === 'undefined' || !window.localStorage) {
    return null;
  }
  return window.localStorage;
}

export function loadQueueState(
  storage: StorageLike | null = getDefaultStorage(),
): PersistedQueueState {
  if (!storage) return createEmptyPersistedState();

  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return createEmptyPersistedState();
    const parsed = JSON.parse(raw) as Partial<PersistedQueueState>;
    if (!parsed || typeof parsed !== 'object') {
      return createEmptyPersistedState();
    }
    return {
      version: 1,
      statusOverrides:
        parsed.statusOverrides && typeof parsed.statusOverrides === 'object'
          ? { ...parsed.statusOverrides }
          : {},
      duplicateLinks:
        parsed.duplicateLinks && typeof parsed.duplicateLinks === 'object'
          ? { ...parsed.duplicateLinks }
          : {},
      notes:
        parsed.notes && typeof parsed.notes === 'object'
          ? { ...parsed.notes }
          : {},
      drafts:
        parsed.drafts && typeof parsed.drafts === 'object'
          ? { ...parsed.drafts }
          : {},
    };
  } catch {
    return createEmptyPersistedState();
  }
}

export function saveQueueState(
  state: PersistedQueueState,
  storage: StorageLike | null = getDefaultStorage(),
): void {
  if (!storage) return;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota / private-mode write errors
  }
}

export function clearQueueState(
  storage: StorageLike | null = getDefaultStorage(),
): void {
  if (!storage) return;
  try {
    storage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage removal errors
  }
}

/**
 * Merges persisted status edits, duplicate links, and added notes onto the
 * canonical CSV tickets without mutating the baseline array.
 */
export function applyPersistedState(
  baseTickets: Ticket[],
  state: PersistedQueueState,
): Ticket[] {
  return baseTickets.map((ticket) => {
    const id = ticket.ticket_id;
    const status = state.statusOverrides[id] ?? ticket.status;
    const duplicateOf = state.duplicateLinks[id] ?? ticket.duplicateOf;
    const addedNotes = state.notes[id] ?? [];

    const combinedNotes = [
      ticket.notes,
      ...addedNotes.map((n) => n.text),
    ]
      .filter((s) => s.trim().length > 0)
      .join(' | ');

    return {
      ...ticket,
      status,
      duplicateOf,
      notes: combinedNotes,
    };
  });
}

export function setTicketStatus(
  state: PersistedQueueState,
  ticketId: string,
  status: TicketStatus,
): PersistedQueueState {
  const nextDuplicateLinks = { ...state.duplicateLinks };
  if (status.toLowerCase() !== 'duplicate') {
    delete nextDuplicateLinks[ticketId];
  }

  return {
    ...state,
    statusOverrides: {
      ...state.statusOverrides,
      [ticketId]: status,
    },
    duplicateLinks: nextDuplicateLinks,
  };
}

export function addTicketNote(
  state: PersistedQueueState,
  ticketId: string,
  text: string,
  createdAt: string = new Date().toISOString(),
): PersistedQueueState {
  const trimmed = text.trim();
  if (!trimmed) return state;

  const existing = state.notes[ticketId] ?? [];
  const nextNote: TicketNote = {
    id: `${ticketId}-${Date.now()}-${existing.length + 1}`,
    text: trimmed,
    createdAt,
  };

  const nextDrafts = { ...state.drafts };
  delete nextDrafts[ticketId];

  return {
    ...state,
    notes: {
      ...state.notes,
      [ticketId]: [...existing, nextNote],
    },
    drafts: nextDrafts,
  };
}

export function editTicketNote(
  state: PersistedQueueState,
  ticketId: string,
  noteId: string,
  newText: string,
  updatedAt: string = new Date().toISOString(),
): PersistedQueueState {
  const trimmed = newText.trim();
  if (!trimmed) return state;

  const existing = state.notes[ticketId] ?? [];
  const nextList = existing.map((n) =>
    n.id === noteId ? { ...n, text: trimmed, updatedAt } : n,
  );

  return {
    ...state,
    notes: {
      ...state.notes,
      [ticketId]: nextList,
    },
  };
}

export function deleteTicketNote(
  state: PersistedQueueState,
  ticketId: string,
  noteId: string,
): PersistedQueueState {
  const existing = state.notes[ticketId] ?? [];
  const nextList = existing.filter((n) => n.id !== noteId);
  const nextNotes = { ...state.notes };

  if (nextList.length === 0) {
    delete nextNotes[ticketId];
  } else {
    nextNotes[ticketId] = nextList;
  }

  return {
    ...state,
    notes: nextNotes,
  };
}

export function setNoteDraft(
  state: PersistedQueueState,
  ticketId: string,
  text: string,
): PersistedQueueState {
  const nextDrafts = { ...state.drafts };
  if (text.length === 0) {
    delete nextDrafts[ticketId];
  } else {
    nextDrafts[ticketId] = text;
  }

  return {
    ...state,
    drafts: nextDrafts,
  };
}

export function discardNoteDraft(
  state: PersistedQueueState,
  ticketId: string,
): PersistedQueueState {
  if (!(ticketId in state.drafts)) return state;
  const nextDrafts = { ...state.drafts };
  delete nextDrafts[ticketId];
  return {
    ...state,
    drafts: nextDrafts,
  };
}

export function markTicketDuplicate(
  state: PersistedQueueState,
  duplicateId: string,
  primaryId: string,
  createdAt: string = new Date().toISOString(),
): PersistedQueueState {
  const withStatus: PersistedQueueState = {
    ...state,
    statusOverrides: {
      ...state.statusOverrides,
      [duplicateId]: 'duplicate',
    },
    duplicateLinks: {
      ...state.duplicateLinks,
      [duplicateId]: primaryId,
    },
  };

  return addTicketNote(
    withStatus,
    duplicateId,
    `Marked as duplicate of ${primaryId}.`,
    createdAt,
  );
}

export function unmarkTicketDuplicate(
  state: PersistedQueueState,
  duplicateId: string,
  restoredStatus: TicketStatus = 'open',
): PersistedQueueState {
  const nextDuplicateLinks = { ...state.duplicateLinks };
  delete nextDuplicateLinks[duplicateId];

  return {
    ...state,
    statusOverrides: {
      ...state.statusOverrides,
      [duplicateId]: restoredStatus,
    },
    duplicateLinks: nextDuplicateLinks,
  };
}
