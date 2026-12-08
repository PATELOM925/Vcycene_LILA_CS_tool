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
  duplicateLinks: Record<string, string>;
  notes: Record<string, TicketNote[]>;
  drafts: Record<string, string>;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function createEmptyPersistedState(): PersistedQueueState {
  return { version: 1, statusOverrides: {}, duplicateLinks: {}, notes: {}, drafts: {} };
}

const defaultBrowserStorage = (): StorageLike | null =>
  typeof window !== 'undefined' && window.localStorage ? window.localStorage : null;

const omitKey = <T>(record: Record<string, T>, key: string): Record<string, T> => {
  if (!(key in record)) return record;
  const copy = { ...record };
  delete copy[key];
  return copy;
};

/**
 * Encapsulates localStorage persistence, immutable state transitions, and Safe-Merge CSV import.
 */
export class QueueStore {
  private readonly storage: StorageLike | null;

  constructor(storage: StorageLike | null = defaultBrowserStorage()) {
    this.storage = storage;
  }

  load(): PersistedQueueState {
    if (!this.storage) return createEmptyPersistedState();
    try {
      const raw = this.storage.getItem(STORAGE_KEY);
      if (!raw) return createEmptyPersistedState();
      const parsed = JSON.parse(raw) as Partial<PersistedQueueState>;
      if (!parsed || typeof parsed !== 'object') return createEmptyPersistedState();
      return {
        version: 1,
        importedBaseTickets: Array.isArray(parsed.importedBaseTickets)
          ? parsed.importedBaseTickets
          : undefined,
        statusOverrides: parsed.statusOverrides ? { ...parsed.statusOverrides } : {},
        duplicateLinks: parsed.duplicateLinks ? { ...parsed.duplicateLinks } : {},
        notes: parsed.notes ? { ...parsed.notes } : {},
        drafts: parsed.drafts ? { ...parsed.drafts } : {},
      };
    } catch {
      return createEmptyPersistedState();
    }
  }

  save(state: PersistedQueueState): void {
    try {
      this.storage?.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota / private-mode write errors
    }
  }

  clear(): void {
    try {
      this.storage?.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }

  /**
   * Merges persisted status edits and duplicate links onto canonical CSV tickets.
   * Original CSV `ticket.notes` remains immutable so user notes never corrupt policy rules.
   */
  static apply(baseTickets: Ticket[], state: PersistedQueueState): Ticket[] {
    return baseTickets.map((ticket) => ({
      ...ticket,
      status: state.statusOverrides[ticket.ticket_id] ?? ticket.status,
      duplicateOf: state.duplicateLinks[ticket.ticket_id] ?? ticket.duplicateOf,
    }));
  }

  static setStatus(
    state: PersistedQueueState,
    ticketId: string,
    status: TicketStatus,
  ): PersistedQueueState {
    return {
      ...state,
      statusOverrides: { ...state.statusOverrides, [ticketId]: status },
      duplicateLinks:
        status.toLowerCase() !== 'duplicate'
          ? omitKey(state.duplicateLinks, ticketId)
          : state.duplicateLinks,
    };
  }

  static addNote(
    state: PersistedQueueState,
    ticketId: string,
    text: string,
    createdAt: string = new Date().toISOString(),
  ): PersistedQueueState {
    const trimmed = text.trim();
    if (!trimmed) return state;
    const existing = state.notes[ticketId] ?? [];
    const note: TicketNote = {
      id: `${ticketId}-${Date.now()}-${existing.length + 1}`,
      text: trimmed,
      createdAt,
    };
    return {
      ...state,
      notes: { ...state.notes, [ticketId]: [...existing, note] },
      drafts: omitKey(state.drafts, ticketId),
    };
  }

  static editNote(
    state: PersistedQueueState,
    ticketId: string,
    noteId: string,
    newText: string,
    updatedAt: string = new Date().toISOString(),
  ): PersistedQueueState {
    const trimmed = newText.trim();
    if (!trimmed) return state;
    const list = (state.notes[ticketId] ?? []).map((n) =>
      n.id === noteId ? { ...n, text: trimmed, updatedAt } : n,
    );
    return { ...state, notes: { ...state.notes, [ticketId]: list } };
  }

  static deleteNote(
    state: PersistedQueueState,
    ticketId: string,
    noteId: string,
  ): PersistedQueueState {
    const remaining = (state.notes[ticketId] ?? []).filter((n) => n.id !== noteId);
    return {
      ...state,
      notes:
        remaining.length === 0
          ? omitKey(state.notes, ticketId)
          : { ...state.notes, [ticketId]: remaining },
    };
  }

  static setDraft(
    state: PersistedQueueState,
    ticketId: string,
    text: string,
  ): PersistedQueueState {
    return {
      ...state,
      drafts:
        text.length === 0
          ? omitKey(state.drafts, ticketId)
          : { ...state.drafts, [ticketId]: text },
    };
  }

  static markDuplicate(
    state: PersistedQueueState,
    duplicateId: string,
    primaryId: string,
    createdAt: string = new Date().toISOString(),
  ): PersistedQueueState {
    const linked: PersistedQueueState = {
      ...state,
      statusOverrides: { ...state.statusOverrides, [duplicateId]: 'duplicate' },
      duplicateLinks: { ...state.duplicateLinks, [duplicateId]: primaryId },
    };
    return QueueStore.addNote(linked, duplicateId, `Marked as duplicate of ${primaryId}.`, createdAt);
  }

  static unmarkDuplicate(
    state: PersistedQueueState,
    duplicateId: string,
    restoredStatus: TicketStatus = 'open',
  ): PersistedQueueState {
    return {
      ...state,
      statusOverrides: { ...state.statusOverrides, [duplicateId]: restoredStatus },
      duplicateLinks: omitKey(state.duplicateLinks, duplicateId),
    };
  }

  static importCsv(
    currentBase: Ticket[],
    state: PersistedQueueState,
    rawCsv: string,
    mode: CsvImportMode = 'merge',
  ): { nextState: PersistedQueueState; summary: CsvImportSummary } {
    const incoming = parseTicketsCsv(rawCsv);
    if (incoming.length === 0) throw new Error('CSV contains no ticket rows.');

    if (mode === 'replace') {
      return {
        nextState: { ...createEmptyPersistedState(), importedBaseTickets: incoming },
        summary: {
          mode,
          updated: 0,
          added: incoming.length,
          localEditsKept: 0,
          message: `Replaced queue with ${incoming.length} tickets (local edits cleared)`,
        },
      };
    }

    const baseMap = new Map(currentBase.map((t) => [t.ticket_id, t]));
    let updated = 0;
    let added = 0;
    for (const row of incoming) {
      if (baseMap.has(row.ticket_id)) updated++;
      else added++;
      baseMap.set(row.ticket_id, row);
    }

    const localEditsKept = new Set([
      ...Object.keys(state.statusOverrides),
      ...Object.keys(state.notes),
      ...Object.keys(state.drafts),
      ...Object.keys(state.duplicateLinks),
    ]).size;

    return {
      nextState: { ...state, importedBaseTickets: Array.from(baseMap.values()) },
      summary: {
        mode,
        updated,
        added,
        localEditsKept,
        message: `${updated} updated · ${added} new · ${localEditsKept} local ${localEditsKept === 1 ? 'edit' : 'edits'} kept`,
      },
    };
  }
}
