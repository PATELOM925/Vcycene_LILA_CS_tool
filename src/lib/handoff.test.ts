import { describe, expect, it } from 'vitest';
import sampleCsvRaw from '../data/tickets.csv?raw';
import { parseTicketsCsv } from './csv';
import { DEFAULT_DATA_DATE, rankTickets } from './policy';
import { buildHandoffText, getHandoffAudienceForTicket } from './handoff';
import type { TicketNote } from './storage';

const SAMPLE_TICKETS = parseTicketsCsv(sampleCsvRaw);

describe('Deterministic team handoff generator (src/lib/handoff.ts)', () => {
  it('builds Firmware / Wei handoff with v2.4.1 cluster, refund cutoffs, exclusions, and user notes', () => {
    const ranked = rankTickets(SAMPLE_TICKETS, DEFAULT_DATA_DATE);
    const notes: Record<string, TicketNote[]> = {
      'T-102': [
        {
          id: 'n1',
          text: 'Customer sent photo of amber blink code.',
          createdAt: '2026-10-05T14:00:00.000Z',
        },
      ],
    };

    const text = buildHandoffText('firmware_wei', ranked, notes, DEFAULT_DATA_DATE);
    expect(text).toContain('T-101');
    expect(text).toContain('T-102');
    expect(text).toContain('T-103');
    expect(text).toContain('Oct 12'); // T-102 refund cutoff
    expect(text).toContain('Oct 20'); // T-103 refund cutoff
    expect(text).toContain('T-112'); // excluded contrast
    expect(text).toContain('T-106'); // excluded contrast
    expect(text).toContain('Customer sent photo of amber blink code.');
  });

  it('builds Warehouse and Needs Manager handoffs with live user notes', () => {
    const ranked = rankTickets(SAMPLE_TICKETS, DEFAULT_DATA_DATE);
    const notes: Record<string, TicketNote[]> = {
      'T-101': [
        {
          id: 'n2',
          text: 'Called Maya; willing to wait for manager call.',
          createdAt: '2026-10-05T15:00:00.000Z',
        },
      ],
    };

    const warehouse = buildHandoffText('warehouse_stalls', ranked, notes, DEFAULT_DATA_DATE);
    expect(warehouse).toContain('T-105');
    expect(warehouse).toContain('T-110');
    expect(warehouse).toContain('Rule 4');

    const manager = buildHandoffText('needs_manager', ranked, notes, DEFAULT_DATA_DATE);
    expect(manager).toContain('T-101');
    expect(manager).toContain('Called Maya; willing to wait for manager call.');
    expect(manager).toContain('Decision needed');
  });

  it('maps tickets to their primary handoff audience cleanly', () => {
    const ranked = rankTickets(SAMPLE_TICKETS, DEFAULT_DATA_DATE);
    const find = (id: string) => ranked.find((e) => e.ticket.ticket_id === id)!;

    expect(getHandoffAudienceForTicket(find('T-101'))).toBe('needs_manager');
    expect(getHandoffAudienceForTicket(find('T-102'))).toBe('firmware_wei');
    expect(getHandoffAudienceForTicket(find('T-105'))).toBe('warehouse_stalls');
    expect(getHandoffAudienceForTicket(find('T-111'))).toBeNull();
  });
});
