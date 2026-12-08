import type { Ticket, TicketStatus } from '../types/ticket';
import { parseTicketsCsv } from './csv';

export const STORAGE_KEY = 'lila_queue_v1';

export type CsvImportMode = 'merge' | 'replace';

export interface CsvImportSummary {
  mode: CsvImportMode;
  updated: number;
  added: number;
  localEditsKept: number;
  message: string;
}

export interface TicketNote {
  id: string;
  text: string;
  createdAt: string;
  updatedAt?: string;
}

export interface PersistedQueueState {
  version: 1;
  importedBaseTickets?: Ticket[];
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
      importedBaseTickets: Array.isArray(parsed.importedBaseTickets)
        ? parsed.importedBaseTickets
        : undefined,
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
 * Merges persisted status edits and duplicate links onto the canonical CSV tickets
 * without mutating the baseline array.
 *
 * Original CSV `ticket.notes` stays strictly immutable so user-written notes
 * never trigger or corrupt policy keyword rules; user notes stay in `state.notes`.
 */
export function applyPersistedState(
  baseTickets: Ticket[],
  state: PersistedQueueState,
): Ticket[] {
  return baseTickets.map((ticket) => {
    const id = ticket.ticket_id;
    const status = state.statusOverrides[id] ?? ticket.status;
    const duplicateOf = state.duplicateLinks[id] ?? ticket.duplicateOf;

    return {
      ...ticket,
      status,
      duplicateOf,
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

/**
 * Re-imports a CSV string in either:
 * - 'merge' (default): updates matching base rows, adds new ticket_ids, keeps all local edits
 * - 'replace': replaces the base queue and clears all local edits
 */
export function importCsvTickets(
  currentBase: Ticket[],
  state: PersistedQueueState,
  rawCsv: string,
  mode: CsvImportMode = 'merge',
): { nextState: PersistedQueueState; summary: CsvImportSummary } {
  const incoming = parseTicketsCsv(rawCsv);
  if (incoming.length === 0) {
    throw new Error('CSV contains no ticket rows.');
  }

  if (mode === 'replace') {
    const nextState: PersistedQueueState = {
      ...createEmptyPersistedState(),
      importedBaseTickets: incoming,
    };
    return {
      nextState,
      summary: {
        mode,
        updated: 0,
        added: incoming.length,
        localEditsKept: 0,
        message: `Replaced queue with ${incoming.length} tickets (local edits cleared)`,
      },
    };
  }

  const baseMap = new Map<string, Ticket>();
  for (const t of currentBase) {
    baseMap.set(t.ticket_id, t);
  }

  let updated = 0;
  let added = 0;
  for (const row of incoming) {
    if (baseMap.has(row.ticket_id)) {
      updated++;
    } else {
      added++;
    }
    baseMap.set(row.ticket_id, row);
  }

  const editedTicketIds = new Set<string>([
    ...Object.keys(state.statusOverrides),
    ...Object.keys(state.notes),
    ...Object.keys(state.drafts),
    ...Object.keys(state.duplicateLinks),
  ]);
  const localEditsKept = editedTicketIds.size;

  const nextState: PersistedQueueState = {
    ...state,
    importedBaseTickets: Array.from(baseMap.values()),
  };

  return {
    nextState,
    summary: {
      mode,
      updated,
      added,
      localEditsKept,
      message: `${updated} updated · ${added} new · ${localEditsKept} local ${localEditsKept === 1 ? 'edit' : 'edits'} kept`,
    },
  };
}
