import { describe, expect, it } from 'vitest';
import sampleCsvRaw from '../data/tickets.csv?raw';
import { parseTicketsCsv } from './csv';
import {
  DEFAULT_DATA_DATE,
  evaluateTicket,
  nextBusinessDay,
  rankTickets,
} from './policy';
import type { Ticket } from '../types/ticket';

const SAMPLE_TICKETS = parseTicketsCsv(sampleCsvRaw);

function byId(id: string): Ticket {
  const found = SAMPLE_TICKETS.find((t) => t.ticket_id === id);
  if (!found) throw new Error(`Missing fixture ticket ${id}`);
  return found;
}

describe('LILA deterministic policy engine (src/lib/policy.ts)', () => {
  it('fixes DEFAULT_DATA_DATE to Monday 2026-10-05', () => {
    expect(DEFAULT_DATA_DATE).toBe('2026-10-05');
  });

  it('assigns exact 2026-10-05 priority tiers for all 12 tickets', () => {
    const ranked = rankTickets(SAMPLE_TICKETS, DEFAULT_DATA_DATE);
    expect(ranked).toHaveLength(12);

    const byTier = (tier: string) =>
      ranked.filter((e) => e.tier === tier).map((e) => e.ticket.ticket_id);

    expect(byTier('P0 · Act Now')).toEqual(['T-104', 'T-101', 'T-109']);
    expect(byTier('P1 · High')).toEqual(['T-108', 'T-110', 'T-105', 'T-102']);
    expect(byTier('P2 · Today')).toEqual(['T-103', 'T-112', 'T-106', 'T-107', 'T-111']);
    expect(byTier('P3 · Low')).toEqual([]);

    // Every evaluated ticket includes plain-English "why first" reasons
    for (const item of ranked) {
      expect(item.reasons.length).toBeGreaterThan(0);
    }
  });

  it('evaluates T-105 (Grace) as refund-eligible on request date with warehouse receipt pending', () => {
    const t105 = evaluateTicket(byId('T-105'), DEFAULT_DATA_DATE, SAMPLE_TICKETS);

    expect(t105.policyWindow.type).toBe('refund');
    expect(t105.policyWindow.eligible).toBe(true);
    expect(t105.policyWindow.elapsedDays).toBe(17); // Sep 1 -> Sep 18
    expect(t105.policyWindow.limitDays).toBe(30);
    expect(t105.policyWindow.statusLabel).toMatch(/eligible/i);
    expect(t105.policyWindow.statusLabel).toMatch(/warehouse receipt confirmation pending/i);

    expect(t105.internalStall.active).toBe(true);
    expect(t105.internalStall.elapsedCalendarDays).toBe(9); // Sep 26 -> Oct 5
    expect(t105.owners).toContain('Warehouse');
    expect(t105.owners).not.toContain('Needs Manager');
  });

  it('catches T-110 (Hannah) replacement allocation stall at 9 calendar days overdue', () => {
    const t110 = evaluateTicket(byId('T-110'), DEFAULT_DATA_DATE, SAMPLE_TICKETS);

    expect(t110.tier).toBe('P1 · High');
    expect(t110.issueCategory).toBe('Fulfillment Stall');
    expect(t110.internalStall.active).toBe(true);
    expect(t110.internalStall.elapsedCalendarDays).toBe(9); // Sep 26 -> Oct 5
    expect(t110.internalStall.label).toMatch(/9 calendar days overdue/i);
  });

  it('assigns multi-owner badges to T-101 (Maya) with Needs Manager precedence', () => {
    const t101 = evaluateTicket(byId('T-101'), DEFAULT_DATA_DATE, SAMPLE_TICKETS);

    expect(t101.tier).toBe('P0 · Act Now');
    expect(t101.owners).toEqual(['Needs Manager', 'Firmware / Wei']);
    expect(t101.primaryOwner).toBe('Needs Manager');
    expect(t101.policyWindow.eligible).toBe(false);
    expect(t101.policyWindow.elapsedDays).toBe(34); // Aug 25 -> Sep 28
    expect(t101.isRepeatCustomer).toBe(true);
    expect(t101.relatedTicketIds).toContain('T-109');
  });

  it('handles inclusive carrier claim deadline boundaries for T-104 (Oct 5, Oct 6, Oct 7)', () => {
    const oct5 = evaluateTicket(byId('T-104'), '2026-10-05', SAMPLE_TICKETS);
    expect(oct5.policyWindow.daysRemaining).toBe(1);
    expect(oct5.policyWindow.eligible).toBe(true);
    expect(oct5.policyWindow.statusLabel).toBe('1 day left (Expires Tomorrow)');

    const oct6 = evaluateTicket(byId('T-104'), '2026-10-06', SAMPLE_TICKETS);
    expect(oct6.policyWindow.daysRemaining).toBe(0);
    expect(oct6.policyWindow.eligible).toBe(true);
    expect(oct6.policyWindow.statusLabel).toBe('Due Today (Last Day)');

    const oct7 = evaluateTicket(byId('T-104'), '2026-10-07', SAMPLE_TICKETS);
    expect(oct7.policyWindow.daysRemaining).toBe(-1);
    expect(oct7.policyWindow.eligible).toBe(false);
    expect(oct7.policyWindow.statusLabel).toBe('Expired');
    expect(oct7.owners).toContain('Needs Manager');
  });

  it('handles inclusive 30-day return window boundaries for T-108 (Oct 5, Oct 10, Oct 11)', () => {
    const oct5 = evaluateTicket(byId('T-108'), '2026-10-05', SAMPLE_TICKETS);
    expect(oct5.policyWindow.daysRemaining).toBe(5);
    expect(oct5.policyWindow.eligible).toBe(true);
    expect(oct5.policyWindow.statusLabel).toMatch(/5 days left/);

    const oct10 = evaluateTicket(byId('T-108'), '2026-10-10', SAMPLE_TICKETS);
    expect(oct10.policyWindow.daysRemaining).toBe(0);
    expect(oct10.policyWindow.eligible).toBe(true);
    expect(oct10.policyWindow.statusLabel).toBe('Due Today (Last Day)');

    const oct11 = evaluateTicket(byId('T-108'), '2026-10-11', SAMPLE_TICKETS);
    expect(oct11.policyWindow.daysRemaining).toBe(-1);
    expect(oct11.policyWindow.eligible).toBe(false);
    expect(oct11.policyWindow.statusLabel).toBe('Window Closed');
  });

  it('does NOT flag T-112 (v2.4.0) or T-106 (v2.4.1 Wi-Fi) as v2.4.1 mid-cycle halts', () => {
    const t112 = evaluateTicket(byId('T-112'), DEFAULT_DATA_DATE, SAMPLE_TICKETS);
    expect(t112.isFirmwareV241Halt).toBe(false);
    expect(t112.issueCategory).toBe('Diagnostic Check');
    expect(t112.owners).not.toContain('Firmware / Wei');

    const t106 = evaluateTicket(byId('T-106'), DEFAULT_DATA_DATE, SAMPLE_TICKETS);
    expect(t106.isFirmwareV241Halt).toBe(false);
    expect(t106.issueCategory).toBe('Setup / Onboarding');
    expect(t106.owners).not.toContain('Firmware / Wei');

    // Confirm actual v2.4.1 halt cluster members
    for (const id of ['T-101', 'T-102', 'T-103', 'T-109']) {
      const evaluated = evaluateTicket(byId(id), DEFAULT_DATA_DATE, SAMPLE_TICKETS);
      expect(evaluated.isFirmwareV241Halt).toBe(true);
      expect(evaluated.owners).toContain('Firmware / Wei');
    }
  });

  it('enforces Mon–Fri 1-business-day reply SLA (Fri/Sat/Sun due Mon Oct 5; Thu or earlier overdue)', () => {
    expect(nextBusinessDay('2026-10-01')).toBe('2026-10-02'); // Thu -> Fri
    expect(nextBusinessDay('2026-10-02')).toBe('2026-10-05'); // Fri -> Mon
    expect(nextBusinessDay('2026-10-03')).toBe('2026-10-05'); // Sat -> Mon
    expect(nextBusinessDay('2026-10-04')).toBe('2026-10-05'); // Sun -> Mon

    // Fri/Sat/Sun customer replies -> due_today on Mon Oct 5
    for (const id of ['T-101', 'T-103', 'T-106', 'T-107', 'T-111']) {
      const ev = evaluateTicket(byId(id), DEFAULT_DATA_DATE, SAMPLE_TICKETS);
      expect(ev.slaState.status).toBe('due_today');
      expect(ev.slaState.overdueBusinessDays).toBe(0);
    }

    // Thu Oct 1 -> 1 biz day overdue; Wed Sep 30 -> 2; Tue Sep 29 -> 3; Thu Sep 24 -> 6
    expect(evaluateTicket(byId('T-102'), DEFAULT_DATA_DATE).slaState.overdueBusinessDays).toBe(1);
    expect(evaluateTicket(byId('T-112'), DEFAULT_DATA_DATE).slaState.overdueBusinessDays).toBe(1);
    expect(evaluateTicket(byId('T-109'), DEFAULT_DATA_DATE).slaState.overdueBusinessDays).toBe(2);
    expect(evaluateTicket(byId('T-108'), DEFAULT_DATA_DATE).slaState.overdueBusinessDays).toBe(3);
    expect(evaluateTicket(byId('T-104'), DEFAULT_DATA_DATE).slaState.overdueBusinessDays).toBe(6);
  });

  it('demotes resolved and duplicate-archived tickets to P3 · Low (case-insensitive status)', () => {
    const resolved = evaluateTicket(
      { ...byId('T-104'), status: 'resolved' },
      DEFAULT_DATA_DATE,
    );
    expect(resolved.tier).toBe('P3 · Low');
    expect(resolved.score).toBeLessThan(30);
    expect(resolved.slaState.label).toBe('Resolved');

    const duplicate = evaluateTicket(
      { ...byId('T-109'), status: 'Duplicate' },
      DEFAULT_DATA_DATE,
    );
    expect(duplicate.tier).toBe('P3 · Low');
    expect(duplicate.score).toBeLessThan(30);
    expect(duplicate.slaState.label).toBe('Duplicate archived');
  });

  it('rejects pre-delivery refund dates and picks up internal stall dates from notes', () => {
    const preDelivery = evaluateTicket(
      { ...byId('T-108'), opened: '2026-09-08', delivered: '2026-09-10' },
      DEFAULT_DATA_DATE,
    );
    expect(preDelivery.policyWindow.eligible).toBe(false);
    expect(preDelivery.policyWindow.statusLabel).toMatch(/pre-delivery/i);

    const stallFromNotes = evaluateTicket(
      {
        ...byId('T-110'),
        issue: 'Waiting on replacement tracking number.',
        notes: 'Promised replacement by Sep 28.',
        last_reply_date: '2026-10-01',
      },
      DEFAULT_DATA_DATE,
    );
    expect(stallFromNotes.internalStall.active).toBe(true);
    expect(stallFromNotes.internalStall.sinceDate).toBe('2026-09-28');
    expect(stallFromNotes.internalStall.elapsedCalendarDays).toBe(7);
  });

  it('excludes closed/duplicate peers from open ticket count on T-101', () => {
    const queueWithDuplicate = SAMPLE_TICKETS.map((t) =>
      t.ticket_id === 'T-109'
        ? { ...t, status: 'duplicate' as const, duplicateOf: 'T-101' }
        : t,
    );
    const t101 = evaluateTicket(byId('T-101'), DEFAULT_DATA_DATE, queueWithDuplicate);
    expect(t101.reasons.join(' ')).not.toMatch(/2 open tickets/i);
    expect(t101.reasons.join(' ')).toMatch(/3rd contact/i);
    expect(t101.relatedTicketIds).toContain('T-109');
  });

  it('exposes refundWindowEndDate and refundDaysRemaining on non-refund tickets like T-102 and T-103', () => {
    const t102 = evaluateTicket(byId('T-102'), DEFAULT_DATA_DATE, SAMPLE_TICKETS);
    expect(t102.issueCategory).toBe('Firmware v2.4.1');
    expect(t102.policyWindow.type).toBe('none');
    expect(t102.refundWindowEndDate).toBe('2026-10-12');
    expect(t102.refundDaysRemaining).toBe(7);

    const t103 = evaluateTicket(byId('T-103'), DEFAULT_DATA_DATE, SAMPLE_TICKETS);
    expect(t103.issueCategory).toBe('Firmware v2.4.1');
    expect(t103.policyWindow.type).toBe('none');
    expect(t103.refundWindowEndDate).toBe('2026-10-20');
    expect(t103.refundDaysRemaining).toBe(15);
  });

  it('treats escalated status as action taken (clears SLA overdue without demoting to P3)', () => {
    const escalated = evaluateTicket(
      { ...byId('T-104'), status: 'escalated' },
      DEFAULT_DATA_DATE,
      SAMPLE_TICKETS,
    );
    expect(escalated.tier).toBe('P0 · Act Now');
    expect(escalated.slaState.status).toBe('ok');
    expect(escalated.slaState.overdueBusinessDays).toBe(0);
    expect(escalated.slaState.label).toBe('Escalated · action taken');
  });
});
