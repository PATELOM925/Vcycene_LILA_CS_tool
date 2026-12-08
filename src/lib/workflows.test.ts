import { describe, expect, it } from 'vitest';
import sampleCsvRaw from '../data/tickets.csv?raw';
import { parseTicketsCsv } from './csv';
import { buildHandoffText, getHandoffAudienceForTicket } from './handoff';
import { DEFAULT_DATA_DATE, evaluateTicket, rankTickets } from './policy';
import { detectDuplicatePairs, matchesCategoryFilter } from './signals';
import {
  QueueStore,
  STORAGE_KEY,
  createEmptyPersistedState,
  type StorageLike,
} from './storage';

const SAMPLE = parseTicketsCsv(sampleCsvRaw);

function memoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, v),
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

describe('End-to-end ops workflows (persistence, duplicates, CSV merge, handoffs)', () => {
  it('persists status, note CRUD, draft recovery, and isolates user notes from policy rules', () => {
    const rawStore = memoryStorage();
    const store = new QueueStore(rawStore);

    let state = createEmptyPersistedState();
    state = QueueStore.setStatus(state, 'T-104', 'escalated');
    state = QueueStore.addNote(state, 'T-104', 'Filed UPS claim #9912', '2026-10-05T14:00:00.000Z');
    const noteId = state.notes['T-104'][0].id;
    state = QueueStore.editNote(state, 'T-104', noteId, 'UPS claim #9912 confirmed', '2026-10-05T14:10:00.000Z');
    state = QueueStore.setDraft(state, 'T-108', 'Drafting Canada Post return label');
    state = QueueStore.addNote(state, 'T-106', 'Customer confirmed NOT asking for refund and box not crushed.');

    store.save(state);
    const reloaded = store.load();

    expect(reloaded.statusOverrides['T-104']).toBe('escalated');
    expect(reloaded.notes['T-104'][0].text).toBe('UPS claim #9912 confirmed');
    expect(reloaded.drafts['T-108']).toBe('Drafting Canada Post return label');

    // User notes with policy keywords must NOT corrupt policy classification
    const merged = QueueStore.apply(SAMPLE, reloaded);
    const t106 = evaluateTicket(merged.find((t) => t.ticket_id === 'T-106')!, DEFAULT_DATA_DATE, merged);
    expect(t106.issueCategory).toBe('Setup / Onboarding');
    expect(t106.policyWindow.type).toBe('none');

    // Delete note + corrupt storage recovery + reset
    const afterDelete = QueueStore.deleteNote(reloaded, 'T-104', noteId);
    expect(afterDelete.notes['T-104']).toBeUndefined();
    rawStore.setItem(STORAGE_KEY, '{corrupt');
    expect(store.load()).toEqual(createEmptyPersistedState());
  });

  it('confirms duplicate T-109 under T-101, updates active filter counts, and unmarks cleanly', () => {
    const pairs = detectDuplicatePairs(SAMPLE);
    expect(pairs).toHaveLength(1);
    expect(pairs[0]).toMatchObject({ primaryId: 'T-101', duplicateId: 'T-109' });

    const state = QueueStore.markDuplicate(createEmptyPersistedState(), 'T-109', 'T-101', '2026-10-05T15:00:00.000Z');
    const merged = QueueStore.apply(SAMPLE, state);
    const ranked = rankTickets(merged, DEFAULT_DATA_DATE);

    const t101 = ranked.find((e) => e.ticket.ticket_id === 'T-101')!;
    expect(t101.reasons.join(' ')).not.toMatch(/2 open tickets/i);
    expect(ranked.filter((e) => matchesCategoryFilter(e, 'firmware_wei', pairs)).map((e) => e.ticket.ticket_id)).toEqual(['T-101', 'T-102', 'T-103']);
    expect(ranked.filter((e) => matchesCategoryFilter(e, 'duplicate_pair', pairs)).map((e) => e.ticket.ticket_id)).toEqual(['T-101', 'T-109']);

    const unmarked = QueueStore.unmarkDuplicate(state, 'T-109');
    expect(QueueStore.apply(SAMPLE, unmarked).find((t) => t.ticket_id === 'T-109')?.duplicateOf).toBeUndefined();
  });

  it('merges updated CSV preserving local edits, replaces all cleanly, and builds live handoffs', () => {
    let state = QueueStore.setStatus(createEmptyPersistedState(), 'T-104', 'escalated');
    state = QueueStore.addNote(state, 'T-102', 'Amber blink photo attached.');
    state = QueueStore.addNote(state, 'T-101', 'Maya open to expedited replacement if approved.');

    const incomingCsv = [
      'ticket_id,opened,customer,country,delivered,firmware,issue,status,last_reply_from,last_reply_date,notes',
      'T-104,2026-09-24,Tom Lindqvist,US,2026-09-22,2.3.0,"Box arrived crushed. New photos added.",waiting on us,customer,2026-09-24,"Carrier claim not filed yet."',
      'T-113,2026-10-05,Liam Patel,CA,2026-10-01,2.4.1,"Wi-Fi setup help.",open,customer,2026-10-05,',
    ].join('\n');

    const { nextState, summary } = QueueStore.importCsv(SAMPLE, state, incomingCsv, 'merge');
    expect(summary).toMatchObject({ updated: 1, added: 1, localEditsKept: 3 });
    expect(nextState.importedBaseTickets).toHaveLength(13);

    const merged = QueueStore.apply(nextState.importedBaseTickets!, nextState);
    expect(merged.find((t) => t.ticket_id === 'T-104')?.status).toBe('escalated');
    expect(merged.find((t) => t.ticket_id === 'T-113')?.customer).toBe('Liam Patel');

    // Deterministic handoffs include live user notes, refund cutoffs, exclusions, and stay concise (<= 100w)
    const wordCount = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;

    const defaultRanked = rankTickets(SAMPLE, DEFAULT_DATA_DATE);
    const defaultWei = buildHandoffText('firmware_wei', defaultRanked, {}, DEFAULT_DATA_DATE);
    const defaultMgr = buildHandoffText('needs_manager', defaultRanked, {}, DEFAULT_DATA_DATE);
    const defaultWh = buildHandoffText('warehouse_stalls', defaultRanked, {}, DEFAULT_DATA_DATE);

    expect(wordCount(defaultWei)).toBeLessThanOrEqual(95);
    expect(wordCount(defaultMgr)).toBeLessThanOrEqual(95);
    expect(wordCount(defaultWh)).toBeLessThanOrEqual(80);
    expect(defaultMgr).toContain('Done:');
    expect(defaultMgr).toContain('Blocked:');
    expect(defaultMgr).toContain('Decision needed:');

    const ranked = rankTickets(merged, DEFAULT_DATA_DATE);
    const wei = buildHandoffText('firmware_wei', ranked, nextState.notes, DEFAULT_DATA_DATE);
    expect(wei).toContain('Oct 12');
    expect(wei).toContain('T-112');
    expect(wei).toContain('Amber blink photo attached.');

    const mgr = buildHandoffText('needs_manager', ranked, nextState.notes, DEFAULT_DATA_DATE);
    expect(mgr).toContain('Maya open to expedited replacement');
    expect(getHandoffAudienceForTicket(ranked.find((e) => e.ticket.ticket_id === 'T-101')!)).toBe('needs_manager');

    // Replace all clears edits
    const replaced = QueueStore.importCsv(SAMPLE, state, incomingCsv, 'replace');
    expect(replaced.nextState.importedBaseTickets).toHaveLength(2);
    expect(replaced.nextState.statusOverrides).toEqual({});
  });
});
