import { describe, expect, it } from 'vitest';
import sampleCsvRaw from '../data/tickets.csv?raw';
import { parseTicketsCsv } from './csv';
import { DEFAULT_DATA_DATE, rankTickets } from './policy';
import {
  buildCategoryPills,
  buildHorizonPills,
  detectDuplicatePairs,
  detectFirmwareCluster,
  getDuplicatePartner,
  getSeverityBar,
  matchesCategoryFilter,
  matchesHorizonFilter,
} from './signals';

const SAMPLE_TICKETS = parseTicketsCsv(sampleCsvRaw);

describe('Ops Radar signals & duplicate detection (src/lib/signals.ts)', () => {
  it('detects same-customer + same-delivery pair T-101 <-> T-109', () => {
    const pairs = detectDuplicatePairs(SAMPLE_TICKETS);
    expect(pairs).toHaveLength(1);
    expect(pairs[0]).toMatchObject({
      primaryId: 'T-101',
      duplicateId: 'T-109',
      customer: 'Maya Okafor',
      delivered: '2026-08-25',
    });

    expect(getDuplicatePartner('T-101', pairs)).toEqual({
      partnerId: 'T-109',
      role: 'primary',
    });
    expect(getDuplicatePartner('T-109', pairs)).toEqual({
      partnerId: 'T-101',
      role: 'candidate',
    });
    expect(getDuplicatePartner('T-104', pairs)).toBeNull();
  });

  it('surfaces v2.4.1 halt cluster with at-risk 30d refund windows for Wei', () => {
    const ranked = rankTickets(SAMPLE_TICKETS, DEFAULT_DATA_DATE);
    const cluster = detectFirmwareCluster(ranked);

    expect(cluster.haltTicketIds).toEqual(['T-101', 'T-109', 'T-102', 'T-103']);
    expect(cluster.atRiskRefundTickets.map((t) => t.ticketId)).toEqual([
      'T-102',
      'T-103',
    ]);
    expect(cluster.excludedNote).toContain('T-112');
    expect(cluster.excludedNote).toContain('T-106');
  });

  it('computes horizon filter matches accurately including T-102 in Next 10d', () => {
    const ranked = rankTickets(SAMPLE_TICKETS, DEFAULT_DATA_DATE);

    const idsFor = (horizon: Parameters<typeof matchesHorizonFilter>[1]) =>
      ranked
        .filter((e) => matchesHorizonFilter(e, horizon))
        .map((e) => e.ticket.ticket_id);

    expect(idsFor('all')).toHaveLength(12);
    expect(idsFor('overdue_stalled')).toEqual([
      'T-104',
      'T-109',
      'T-108',
      'T-110',
      'T-105',
      'T-102',
      'T-112',
    ]);
    expect(idsFor('tomorrow_1d')).toEqual(['T-104']);
    expect(idsFor('next_5d')).toEqual(['T-104', 'T-108']);
    expect(idsFor('next_10d')).toEqual(['T-104', 'T-108', 'T-102']);
    expect(idsFor('next_10d')).not.toContain('T-111');
  });

  it('excludes duplicate and resolved tickets from active category filters', () => {
    const withClosed = SAMPLE_TICKETS.map((t) => {
      if (t.ticket_id === 'T-109') {
        return { ...t, status: 'duplicate' as const, duplicateOf: 'T-101' };
      }
      if (t.ticket_id === 'T-111') {
        return { ...t, status: 'resolved' as const };
      }
      return t;
    });
    const ranked = rankTickets(withClosed, DEFAULT_DATA_DATE);
    const pairs = detectDuplicatePairs(withClosed);

    const catIds = (cat: Parameters<typeof matchesCategoryFilter>[1]) =>
      ranked
        .filter((e) => matchesCategoryFilter(e, cat, pairs))
        .map((e) => e.ticket.ticket_id);

    expect(catIds('firmware_wei')).toEqual(['T-101', 'T-102', 'T-103']);
    expect(catIds('needs_manager')).toEqual(['T-101']);
    expect(catIds('duplicate_pair')).toEqual(['T-101', 'T-109']);
    expect(catIds('resolved')).toEqual(['T-111']);
  });

  it('updates T-104/T-108 labels and horizon counts live across date steps (Oct 6, Oct 7, Oct 10)', () => {
    const pairs = detectDuplicatePairs(SAMPLE_TICKETS);

    // +1d Oct 6: T-104 Due Today (Last Day), T-108 4 days left
    const oct6 = rankTickets(SAMPLE_TICKETS, '2026-10-06');
    const oct6T104 = oct6.find((e) => e.ticket.ticket_id === 'T-104')!;
    const oct6T108 = oct6.find((e) => e.ticket.ticket_id === 'T-108')!;
    expect(oct6T104.policyWindow.statusLabel).toBe('Due Today (Last Day)');
    expect(oct6T108.policyWindow.statusLabel).toMatch(/4 days left/);

    const oct6Horizons = buildHorizonPills(oct6);
    expect(oct6Horizons.find((p) => p.id === 'tomorrow_1d')?.count).toBe(1);
    expect(oct6Horizons.find((p) => p.id === 'next_5d')?.count).toBe(2);

    // +2d Oct 7: T-104 Expired -> flagged for Needs Manager; T-108 3 days left
    const oct7 = rankTickets(SAMPLE_TICKETS, '2026-10-07');
    const oct7T104 = oct7.find((e) => e.ticket.ticket_id === 'T-104')!;
    const oct7T108 = oct7.find((e) => e.ticket.ticket_id === 'T-108')!;
    expect(oct7T104.policyWindow.statusLabel).toBe('Expired');
    expect(oct7T108.policyWindow.statusLabel).toMatch(/3 days left/);

    const oct7Horizons = buildHorizonPills(oct7);
    expect(oct7Horizons.find((p) => p.id === 'tomorrow_1d')?.count).toBe(0);
    expect(oct7Horizons.find((p) => p.id === 'next_5d')?.count).toBe(2); // T-108 (3d), T-102 (5d)

    const oct7Categories = buildCategoryPills(oct7, pairs);
    const needsManagerOct7 = oct7
      .filter((e) => matchesCategoryFilter(e, 'needs_manager', pairs))
      .map((e) => e.ticket.ticket_id);
    expect(needsManagerOct7).toContain('T-104');
    expect(oct7Categories.find((p) => p.id === 'needs_manager')?.count).toBe(3);

    // +5d Oct 10: T-108 Due Today (Last Day) -> enters Tomorrow (+1d) horizon
    const oct10 = rankTickets(SAMPLE_TICKETS, '2026-10-10');
    const oct10T108 = oct10.find((e) => e.ticket.ticket_id === 'T-108')!;
    expect(oct10T108.policyWindow.statusLabel).toBe('Due Today (Last Day)');

    const oct10Horizons = buildHorizonPills(oct10);
    expect(oct10Horizons.find((p) => p.id === 'tomorrow_1d')?.count).toBe(1);
    const tomorrowOct10 = oct10
      .filter((e) => matchesHorizonFilter(e, 'tomorrow_1d'))
      .map((e) => e.ticket.ticket_id);
    expect(tomorrowOct10).toContain('T-108');
  });

  it('maps severity progress bar colors per spec (red, amber, purple, emerald)', () => {
    const ranked = rankTickets(SAMPLE_TICKETS, DEFAULT_DATA_DATE);
    const get = (id: string) => {
      const found = ranked.find((e) => e.ticket.ticket_id === id);
      if (!found) throw new Error(`Missing ${id}`);
      return getSeverityBar(found);
    };

    expect(get('T-104').color).toBe('red');
    expect(get('T-101').color).toBe('purple');
    expect(get('T-108').color).toBe('amber');
    expect(get('T-105').color).toBe('amber');
    expect(get('T-110').color).toBe('amber');
    expect(get('T-106').color).toBe('emerald');
    expect(get('T-111').color).toBe('emerald');
  });
});
