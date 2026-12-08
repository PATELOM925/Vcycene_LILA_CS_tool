import { describe, expect, it } from 'vitest';
import sampleCsvRaw from '../data/tickets.csv?raw';
import { parseTicketsCsv } from './csv';
import { DEFAULT_DATA_DATE, evaluateTicket } from './policy';
import {
  STORAGE_KEY,
  addTicketNote,
  applyPersistedState,
  clearQueueState,
  createEmptyPersistedState,
  deleteTicketNote,
  discardNoteDraft,
  editTicketNote,
  importCsvTickets,
  loadQueueState,
  markTicketDuplicate,
  saveQueueState,
  setNoteDraft,
  setTicketStatus,
  unmarkTicketDuplicate,
  type StorageLike,
} from './storage';

const SAMPLE_TICKETS = parseTicketsCsv(sampleCsvRaw);

function createMemoryStorage(): StorageLike {
  const store = new Map<string, string>();
  return {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    },
    removeItem: (key) => {
      store.delete(key);
    },
  };
}

describe('Browser persistence & draft recovery (src/lib/storage.ts)', () => {
  it('persists status changes, timestamped notes, and unsaved drafts across refresh', () => {
    const storage = createMemoryStorage();
    let state = createEmptyPersistedState();

    state = setTicketStatus(state, 'T-104', 'escalated');
    state = setNoteDraft(state, 'T-104', 'Filed UPS claim #9912');
    state = addTicketNote(
      state,
      'T-104',
      'Filed UPS claim #9912',
      '2026-10-05T14:00:00.000Z',
    );
    // Leave an unsaved draft on T-108 to verify Gmail-style recovery
    state = setNoteDraft(state, 'T-108', 'Sending return label via Canada Post');

    saveQueueState(state, storage);

    // Simulate hard page refresh
    const reloaded = loadQueueState(storage);
    expect(reloaded.statusOverrides['T-104']).toBe('escalated');
    expect(reloaded.notes['T-104']).toHaveLength(1);
    expect(reloaded.notes['T-104'][0].text).toBe('Filed UPS claim #9912');
    expect(reloaded.drafts['T-104']).toBeUndefined(); // cleared on save
    expect(reloaded.drafts['T-108']).toBe('Sending return label via Canada Post');

    const merged = applyPersistedState(SAMPLE_TICKETS, reloaded);
    const t104 = merged.find((t) => t.ticket_id === 'T-104')!;
    expect(t104.status).toBe('escalated');
    // Original CSV note stays immutable; user-added notes stay in reloaded.notes
    expect(t104.notes).toBe('Carrier claim not filed yet.');

    // Discarding draft removes it cleanly
    const afterDiscard = discardNoteDraft(reloaded, 'T-108');
    expect(afterDiscard.drafts['T-108']).toBeUndefined();
  });

  it('marks and unmarks confirmed duplicate T-109 under T-101 with cross-reference note', () => {
    const storage = createMemoryStorage();
    let state = createEmptyPersistedState();

    state = markTicketDuplicate(
      state,
      'T-109',
      'T-101',
      '2026-10-05T15:00:00.000Z',
    );
    saveQueueState(state, storage);

    const reloaded = loadQueueState(storage);
    const merged = applyPersistedState(SAMPLE_TICKETS, reloaded);
    const t109 = merged.find((t) => t.ticket_id === 'T-109')!;
    expect(t109.status).toBe('duplicate');
    expect(t109.duplicateOf).toBe('T-101');
    expect(reloaded.notes['T-109'][0].text).toContain('Marked as duplicate of T-101.');

    const unmarked = unmarkTicketDuplicate(reloaded, 'T-109');
    const mergedAfterUnmark = applyPersistedState(SAMPLE_TICKETS, unmarked);
    const t109Restored = mergedAfterUnmark.find((t) => t.ticket_id === 'T-109')!;
    expect(t109Restored.status).toBe('open');
    expect(t109Restored.duplicateOf).toBeUndefined();

    // Manually setting status to duplicate without markTicketDuplicate leaves duplicateOf unset
    const manualOnly = setTicketStatus(createEmptyPersistedState(), 'T-106', 'duplicate');
    const mergedManual = applyPersistedState(SAMPLE_TICKETS, manualOnly);
    const t106 = mergedManual.find((t) => t.ticket_id === 'T-106')!;
    expect(t106.status).toBe('duplicate');
    expect(t106.duplicateOf).toBeUndefined();
  });

  it('recovers gracefully from corrupted storage and resets cleanly', () => {
    const storage = createMemoryStorage();
    storage.setItem(STORAGE_KEY, '{not-valid-json');
    expect(loadQueueState(storage)).toEqual(createEmptyPersistedState());

    saveQueueState(setTicketStatus(createEmptyPersistedState(), 'T-111', 'resolved'), storage);
    clearQueueState(storage);
    expect(loadQueueState(storage)).toEqual(createEmptyPersistedState());
  });

  it('supports editing and deleting user-added notes while keeping original CSV notes intact', () => {
    let state = createEmptyPersistedState();
    state = addTicketNote(state, 'T-104', 'Initial claim note', '2026-10-05T10:00:00.000Z');
    const noteId = state.notes['T-104'][0].id;

    state = editTicketNote(
      state,
      'T-104',
      noteId,
      'Updated UPS claim #9912',
      '2026-10-05T10:05:00.000Z',
    );
    expect(state.notes['T-104'][0].text).toBe('Updated UPS claim #9912');
    expect(state.notes['T-104'][0].updatedAt).toBe('2026-10-05T10:05:00.000Z');

    const mergedAfterEdit = applyPersistedState(SAMPLE_TICKETS, state);
    const t104Edited = mergedAfterEdit.find((t) => t.ticket_id === 'T-104')!;
    expect(t104Edited.notes).toBe('Carrier claim not filed yet.');

    state = deleteTicketNote(state, 'T-104', noteId);
    expect(state.notes['T-104']).toBeUndefined();

    // User notes containing policy keywords (e.g. "not asking for refund") must NOT corrupt policy evaluation
    const withKeywordNote = addTicketNote(
      createEmptyPersistedState(),
      'T-106',
      'Customer confirmed they are NOT asking for a refund and box is not crushed.',
      '2026-10-05T11:00:00.000Z',
    );
    const mergedWithKeyword = applyPersistedState(SAMPLE_TICKETS, withKeywordNote);
    const t106 = mergedWithKeyword.find((t) => t.ticket_id === 'T-106')!;
    const evaluated = evaluateTicket(t106, DEFAULT_DATA_DATE, mergedWithKeyword);
    expect(evaluated.issueCategory).toBe('Setup / Onboarding');
    expect(evaluated.policyWindow.type).toBe('none');
  });

  it('supports Safe-Merge CSV re-import keeping local edits and Replace All mode', () => {
    let state = createEmptyPersistedState();
    state = setTicketStatus(state, 'T-104', 'escalated');
    state = addTicketNote(state, 'T-104', 'Filed UPS claim #9912', '2026-10-05T10:00:00.000Z');

    const incomingCsv = [
      'ticket_id,opened,customer,country,delivered,firmware,issue,status,last_reply_from,last_reply_date,notes',
      'T-104,2026-09-24,Tom Lindqvist,US,2026-09-22,2.3.0,"Box arrived crushed and lid cracked. Updated photos.",waiting on us,customer,2026-09-24,"Carrier claim not filed yet."',
      'T-113,2026-10-05,Liam Patel,CA,2026-10-01,2.4.1,"Needs quick Wi-Fi setup help.",open,customer,2026-10-05,',
    ].join('\n');

    const mergedResult = importCsvTickets(SAMPLE_TICKETS, state, incomingCsv, 'merge');
    expect(mergedResult.summary).toMatchObject({
      updated: 1,
      added: 1,
      localEditsKept: 1,
    });
    expect(mergedResult.nextState.importedBaseTickets).toHaveLength(13);
    expect(mergedResult.nextState.statusOverrides['T-104']).toBe('escalated');
    expect(mergedResult.nextState.notes['T-104']).toHaveLength(1);

    const applied = applyPersistedState(
      mergedResult.nextState.importedBaseTickets!,
      mergedResult.nextState,
    );
    expect(applied.find((t) => t.ticket_id === 'T-104')?.status).toBe('escalated');
    expect(applied.find((t) => t.ticket_id === 'T-104')?.issue).toContain('Updated photos');
    expect(applied.find((t) => t.ticket_id === 'T-113')?.customer).toBe('Liam Patel');

    // Replace all clears local edits
    const replaced = importCsvTickets(SAMPLE_TICKETS, state, incomingCsv, 'replace');
    expect(replaced.nextState.importedBaseTickets).toHaveLength(2);
    expect(replaced.nextState.statusOverrides).toEqual({});
    expect(replaced.nextState.notes).toEqual({});
  });
});
