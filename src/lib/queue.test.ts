import { describe, expect, it } from 'vitest';
import sampleCsvRaw from '../data/tickets.csv?raw';
import { parseCsvRows, parseTicketsCsv } from './csv';
import { DEFAULT_DATA_DATE, PolicyEngine, evaluateTicket, rankTickets } from './policy';
import {
  buildCategoryPills,
  buildHorizonPills,
  detectDuplicatePairs,
  getSeverityBar,
  matchesHorizonFilter,
} from './signals';

const SAMPLE = parseTicketsCsv(sampleCsvRaw);
const byId = (id: string) => SAMPLE.find((t) => t.ticket_id === id)!;

describe('Queue engine, CSV integrity & policy invariants', () => {
  it('parses verbatim 12-row CSV cleanly and rejects malformed quoting or column mismatches', () => {
    expect(SAMPLE).toHaveLength(12);
    expect(byId('T-102').notes).toBe('');
    expect(byId('T-101').notes).toBe("Two earlier tickets were closed with 'restart the unit'.");

    // Deduplicates repeated ticket_id
    const dupCsv = `${sampleCsvRaw}\nT-101,2026-10-05,Dup,US,2026-08-25,2.4.1,"Ignored",open,customer,2026-10-05,\n`;
    expect(parseTicketsCsv(dupCsv)).toHaveLength(12);

    // Rejects malformed RFC-4180 CSV
    expect(() => parseCsvRows('a,"unclosed')).toThrow(/unclosed/i);
    expect(() => parseCsvRows('a,"q"extra,b')).toThrow(/after closing quote/i);
    expect(() => parseTicketsCsv('ticket_id,customer\nT-1,Alice')).toThrow(/Missing required CSV header/);
    expect(() =>
      parseTicketsCsv(
        'ticket_id,opened,customer,country,delivered,firmware,issue,status,last_reply_from,last_reply_date,notes\nT-9,2026-10-05,Short,US',
      ),
    ).toThrow(/expected 11 columns/i);
  });

  it('enforces exact 2026-10-05 ranking, tier invariants, issue isolation & severity colors', () => {
    const ranked = rankTickets(SAMPLE, DEFAULT_DATA_DATE);
    const idsInTier = (tier: string) => ranked.filter((e) => e.tier === tier).map((e) => e.ticket.ticket_id);

    expect(idsInTier('P0 · Act Now')).toEqual(['T-104', 'T-101', 'T-109']);
    expect(idsInTier('P1 · High')).toEqual(['T-108', 'T-110', 'T-105', 'T-102']);
    expect(idsInTier('P2 · Today')).toEqual(['T-103', 'T-112', 'T-106', 'T-107', 'T-111']);
    expect(idsInTier('P3 · Low')).toEqual([]);

    // Property checks across all 12 tickets
    for (let i = 0; i < ranked.length; i++) {
      expect(ranked[i].reasons.length).toBeGreaterThan(0);
      if (i > 0) expect(ranked[i - 1].score).toBeGreaterThanOrEqual(ranked[i].score);
    }

    // Specific policy facts
    const find = (id: string) => ranked.find((e) => e.ticket.ticket_id === id)!;
    expect(find('T-105').policyWindow).toMatchObject({ eligible: true, elapsedDays: 17, limitDays: 30 });
    expect(find('T-105').internalStall.elapsedCalendarDays).toBe(9);
    expect(find('T-110').internalStall.elapsedCalendarDays).toBe(9);
    expect(find('T-101').owners).toEqual(['Needs Manager', 'Firmware / Wei']);
    expect(find('T-102')).toMatchObject({ refundWindowEndDate: '2026-10-12', refundDaysRemaining: 7 });
    expect(find('T-112').isFirmwareV241Halt).toBe(false);
    expect(find('T-106').isFirmwareV241Halt).toBe(false);

    // Bar colors & horizon separation
    expect(getSeverityBar(find('T-104')).color).toBe('red');
    expect(getSeverityBar(find('T-101')).color).toBe('purple');
    expect(getSeverityBar(find('T-108')).color).toBe('amber');
    expect(getSeverityBar(find('T-111')).color).toBe('emerald');

    const overdueStalled = ranked.filter((e) => matchesHorizonFilter(e, 'overdue_stalled')).map((e) => e.ticket.ticket_id);
    expect(overdueStalled).toEqual(['T-104', 'T-109', 'T-108', 'T-110', 'T-105', 'T-102', 'T-112']);
    const next10d = ranked.filter((e) => matchesHorizonFilter(e, 'next_10d')).map((e) => e.ticket.ticket_id);
    expect(next10d).toEqual(['T-104', 'T-108', 'T-102']);
  });

  it('flips inclusive deadline boundaries and radar counts across Oct 5 -> Oct 6 -> Oct 7 -> Oct 10 -> Oct 11', () => {
    const pairs = detectDuplicatePairs(SAMPLE);

    expect(evaluateTicket(byId('T-104'), '2026-10-05').policyWindow).toMatchObject({ daysRemaining: 1, eligible: true, statusLabel: '1 day left (Expires Tomorrow)' });
    expect(evaluateTicket(byId('T-104'), '2026-10-06').policyWindow).toMatchObject({ daysRemaining: 0, eligible: true, statusLabel: 'Due Today (Last Day)' });
    expect(evaluateTicket(byId('T-104'), '2026-10-07').policyWindow).toMatchObject({ daysRemaining: -1, eligible: false, statusLabel: 'Expired' });

    const oct7 = new PolicyEngine('2026-10-07').rank(SAMPLE);
    expect(buildCategoryPills(oct7, pairs).find((p) => p.id === 'needs_manager')?.count).toBe(3);

    expect(evaluateTicket(byId('T-108'), '2026-10-10').policyWindow).toMatchObject({ daysRemaining: 0, eligible: true, statusLabel: 'Due Today (Last Day)' });
    expect(evaluateTicket(byId('T-108'), '2026-10-11').policyWindow).toMatchObject({ daysRemaining: -1, eligible: false, statusLabel: 'Window Closed' });

    const oct10 = new PolicyEngine('2026-10-10').rank(SAMPLE);
    expect(buildHorizonPills(oct10).find((p) => p.id === 'tomorrow_1d')?.count).toBe(1);
  });

  it('handles escalated action-taken, closed statuses, and pre-delivery guard cleanly', () => {
    const escalated = evaluateTicket({ ...byId('T-104'), status: 'escalated' }, DEFAULT_DATA_DATE, SAMPLE);
    expect(escalated.tier).toBe('P0 · Act Now');
    expect(escalated.slaState).toMatchObject({ status: 'ok', overdueBusinessDays: 0, label: 'Escalated · action taken' });

    const preDelivery = evaluateTicket({ ...byId('T-108'), opened: '2026-09-08' }, DEFAULT_DATA_DATE);
    expect(preDelivery.policyWindow.eligible).toBe(false);

    const dup = evaluateTicket({ ...byId('T-109'), status: 'Duplicate' }, DEFAULT_DATA_DATE);
    expect(dup.tier).toBe('P3 · Low');
    expect(dup.slaState.label).toBe('Duplicate archived');
  });
});
