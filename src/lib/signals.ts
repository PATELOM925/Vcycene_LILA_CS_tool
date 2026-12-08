import type { EvaluatedTicket, Ticket } from '../types/ticket';

export interface DuplicatePair {
  primaryId: string;
  duplicateId: string;
  customer: string;
  delivered: string;
}

export interface FirmwareClusterSignal {
  haltTicketIds: string[];
  atRiskRefundTickets: Array<{
    ticketId: string;
    customer: string;
    refundWindowEndDate: string;
    refundDaysRemaining: number;
  }>;
  excludedNote: string;
}

export type HorizonFilterId =
  | 'all'
  | 'overdue_stalled'
  | 'tomorrow_1d'
  | 'next_2d'
  | 'next_5d'
  | 'next_10d';

export type CategoryFilterId =
  | 'urgent_today'
  | 'firmware_wei'
  | 'warehouse_stalls'
  | 'needs_manager'
  | 'duplicate_pair'
  | 'resolved';

export interface RadarPill<T extends string> {
  id: T;
  label: string;
  count: number;
  context: string;
}

export type SeverityColor = 'red' | 'amber' | 'purple' | 'emerald';

export interface SeverityBar {
  color: SeverityColor;
  percent: number;
  label: string;
}

/**
 * Detects same-customer + same-delivery duplicate pairs (e.g., T-101 <-> T-109).
 * Earliest opened ticket (tie-break: ticket_id ASC) is treated as primary.
 */
export function detectDuplicatePairs(tickets: Ticket[]): DuplicatePair[] {
  const groups = new Map<string, Ticket[]>();

  for (const ticket of tickets) {
    const key = `${ticket.customer.trim().toLowerCase()}::${ticket.delivered.trim()}`;
    const list = groups.get(key) ?? [];
    list.push(ticket);
    groups.set(key, list);
  }

  const pairs: DuplicatePair[] = [];
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    const sorted = [...group].sort((a, b) => {
      if (a.opened !== b.opened) return a.opened.localeCompare(b.opened);
      return a.ticket_id.localeCompare(b.ticket_id);
    });
    const primary = sorted[0];
    for (let i = 1; i < sorted.length; i++) {
      pairs.push({
        primaryId: primary.ticket_id,
        duplicateId: sorted[i].ticket_id,
        customer: primary.customer,
        delivered: primary.delivered,
      });
    }
  }

  return pairs;
}

export function getDuplicatePartner(
  ticketId: string,
  pairs: DuplicatePair[],
): { partnerId: string; role: 'primary' | 'candidate' } | null {
  for (const pair of pairs) {
    if (pair.primaryId === ticketId) {
      return { partnerId: pair.duplicateId, role: 'primary' };
    }
    if (pair.duplicateId === ticketId) {
      return { partnerId: pair.primaryId, role: 'candidate' };
    }
  }
  return null;
}

/**
 * Surfaces the v2.4.1 mid-cycle halt cluster and identifies which affected
 * units are still inside their 30-day refund window (key context for Wei).
 */
export function detectFirmwareCluster(
  evaluated: EvaluatedTicket[],
): FirmwareClusterSignal {
  const haltTickets = evaluated.filter(
    (e) => e.isFirmwareV241Halt && e.tier !== 'P3 · Low',
  );
  const atRiskRefundTickets = haltTickets
    .filter(
      (e) =>
        e.refundWindowEndDate !== null &&
        e.refundDaysRemaining !== null &&
        e.refundDaysRemaining >= 0 &&
        e.tier !== 'P3 · Low',
    )
    .map((e) => ({
      ticketId: e.ticket.ticket_id,
      customer: e.ticket.customer,
      refundWindowEndDate: e.refundWindowEndDate!,
      refundDaysRemaining: e.refundDaysRemaining!,
    }));

  return {
    haltTicketIds: haltTickets.map((e) => e.ticket.ticket_id),
    atRiskRefundTickets,
    excludedNote:
      'Excludes T-112 (v2.4.0 blinking amber while running normally) and T-106 (v2.4.1 Wi-Fi setup).',
  };
}

/**
 * Returns the calendar days remaining on the active deadline for horizon filtering:
 * - Carrier claim window (Rule 3)
 * - Active refund window (Rule 2)
 * - Refund-risk window on v2.4.1 halt tickets (via refundWindowEndDate)
 */
export function getHorizonDaysRemaining(e: EvaluatedTicket): number | null {
  if (e.tier === 'P3 · Low') return null;

  if (e.policyWindow.type === 'carrier_claim' && e.policyWindow.daysRemaining !== null) {
    return e.policyWindow.daysRemaining;
  }

  if (e.policyWindow.type === 'refund' && e.policyWindow.daysRemaining !== null) {
    // Only active countdowns (not already past-30d on open date)
    if (e.policyWindow.eligible !== false) {
      return e.policyWindow.daysRemaining;
    }
    return null;
  }

  if (
    e.isFirmwareV241Halt &&
    e.refundDaysRemaining !== null &&
    e.refundDaysRemaining >= 0
  ) {
    return e.refundDaysRemaining;
  }

  return null;
}

export function matchesHorizonFilter(
  e: EvaluatedTicket,
  horizon: HorizonFilterId,
): boolean {
  if (horizon === 'all') return true;
  if (e.tier === 'P3 · Low') return false;

  const days = getHorizonDaysRemaining(e);

  switch (horizon) {
    case 'overdue_stalled':
      return (
        e.slaState.status === 'overdue' ||
        e.internalStall.active ||
        (days !== null && days < 0)
      );
    case 'tomorrow_1d':
      return days !== null && days >= 0 && days <= 1;
    case 'next_2d':
      return days !== null && days >= 0 && days <= 2;
    case 'next_5d':
      return days !== null && days >= 0 && days <= 5;
    case 'next_10d':
      return days !== null && days >= 0 && days <= 10;
  }
}

export function matchesCategoryFilter(
  e: EvaluatedTicket,
  category: CategoryFilterId,
  pairs: DuplicatePair[],
): boolean {
  const statusLower = e.ticket.status.toLowerCase();
  const isClosed = e.tier === 'P3 · Low';

  switch (category) {
    case 'urgent_today':
      return !isClosed && (e.tier === 'P0 · Act Now' || e.tier === 'P1 · High');
    case 'firmware_wei':
      return !isClosed && e.owners.includes('Firmware / Wei');
    case 'warehouse_stalls':
      return !isClosed && (e.owners.includes('Warehouse') || e.internalStall.active);
    case 'needs_manager':
      return !isClosed && e.owners.includes('Needs Manager');
    case 'duplicate_pair':
      return (
        statusLower === 'duplicate' ||
        Boolean(e.ticket.duplicateOf) ||
        getDuplicatePartner(e.ticket.ticket_id, pairs) !== null
      );
    case 'resolved':
      return statusLower === 'resolved';
  }
}

export function buildHorizonPills(
  evaluated: EvaluatedTicket[],
): RadarPill<HorizonFilterId>[] {
  const count = (id: HorizonFilterId) =>
    evaluated.filter((e) => matchesHorizonFilter(e, id)).length;

  return [
    {
      id: 'all',
      label: 'All',
      count: evaluated.length,
      context: 'Showing full Monday queue ordered by policy priority.',
    },
    {
      id: 'overdue_stalled',
      label: 'Overdue / Stalled',
      count: count('overdue_stalled'),
      context:
        'Strictly breached work: SLA overdue, internal stalls, or expired policy windows.',
    },
    {
      id: 'tomorrow_1d',
      label: 'Tomorrow (+1d)',
      count: count('tomorrow_1d'),
      context: 'Policy deadlines expiring today or tomorrow (<= 1 calendar day).',
    },
    {
      id: 'next_2d',
      label: 'Next 2d',
      count: count('next_2d'),
      context: 'Policy deadlines falling within 2 calendar days.',
    },
    {
      id: 'next_5d',
      label: 'Next 5d',
      count: count('next_5d'),
      context: 'Carrier claim and return deadlines within 5 calendar days.',
    },
    {
      id: 'next_10d',
      label: 'Next 10d',
      count: count('next_10d'),
      context:
        'Deadlines within 10 calendar days — includes v2.4.1 units approaching their 30d refund cutoff (e.g. T-102).',
    },
  ];
}

export function buildCategoryPills(
  evaluated: EvaluatedTicket[],
  pairs: DuplicatePair[],
): RadarPill<CategoryFilterId>[] {
  const count = (id: CategoryFilterId) =>
    evaluated.filter((e) => matchesCategoryFilter(e, id, pairs)).length;

  const cluster = detectFirmwareCluster(evaluated);
  const atRiskSummary =
    cluster.atRiskRefundTickets.length > 0
      ? ` At-risk 30d windows: ${cluster.atRiskRefundTickets
          .map((t) => `${t.ticketId} (${t.refundDaysRemaining}d left)`)
          .join(', ')}.`
      : '';

  return [
    {
      id: 'urgent_today',
      label: 'Urgent — Today',
      count: count('urgent_today'),
      context: 'P0 Act Now and P1 High tickets requiring immediate Monday action.',
    },
    {
      id: 'firmware_wei',
      label: 'Firmware / Wei',
      count: count('firmware_wei'),
      context: `v2.4.1 mid-cycle halt cluster (${cluster.haltTicketIds.join(', ')}).${atRiskSummary} ${cluster.excludedNote}`,
    },
    {
      id: 'warehouse_stalls',
      label: 'Warehouse Stalls',
      count: count('warehouse_stalls'),
      context: 'Blocked on warehouse receipt confirmation (Rule 4) or replacement allocation.',
    },
    {
      id: 'needs_manager',
      label: 'Needs Manager',
      count: count('needs_manager'),
      context: 'Outside house rules — manager approval required for any policy exception.',
    },
    {
      id: 'duplicate_pair',
      label: 'Duplicate Pair',
      count: count('duplicate_pair'),
      context: 'Same customer + delivery date pair; confirm duplicate to tuck under primary ticket.',
    },
    {
      id: 'resolved',
      label: 'Resolved',
      count: count('resolved'),
      context: 'Tickets marked resolved in this browser session.',
    },
  ];
}

/**
 * Color-coded severity progress bar for ticket cards:
 * - purple: past 30d warranty-only
 * - red: expiring <= 2d or critical overdue
 * - amber: <= 7d left or stalled >= 5d or 1-2d SLA overdue
 * - emerald: on track / due today / resolved
 */
export function getSeverityBar(e: EvaluatedTicket): SeverityBar {
  if (e.tier === 'P3 · Low') {
    return {
      color: 'emerald',
      percent: 100,
      label: e.slaState.label,
    };
  }

  if (e.policyWindow.type === 'refund' && e.policyWindow.eligible === false) {
    return {
      color: 'purple',
      percent: 100,
      label: `Day ${e.policyWindow.elapsedDays}/${e.policyWindow.limitDays} · Warranty Only`,
    };
  }

  if (e.policyWindow.type === 'carrier_claim') {
    const pct = Math.min(
      100,
      Math.max(10, Math.round((e.policyWindow.elapsedDays / e.policyWindow.limitDays) * 100)),
    );
    const days = e.policyWindow.daysRemaining ?? 0;
    return {
      color: days <= 2 ? 'red' : days <= 7 ? 'amber' : 'emerald',
      percent: pct,
      label: `Claim Day ${e.policyWindow.elapsedDays}/${e.policyWindow.limitDays} · ${e.policyWindow.statusLabel}`,
    };
  }

  if (e.policyWindow.type === 'refund' && e.policyWindow.daysRemaining !== null) {
    const pct = Math.min(
      100,
      Math.max(10, Math.round((e.policyWindow.elapsedDays / e.policyWindow.limitDays) * 100)),
    );
    const days = e.policyWindow.daysRemaining;
    return {
      color: days <= 2 ? 'red' : days <= 7 ? 'amber' : 'emerald',
      percent: pct,
      label: `Refund Day ${e.policyWindow.elapsedDays}/${e.policyWindow.limitDays} · ${e.policyWindow.statusLabel}`,
    };
  }

  if (e.internalStall.active) {
    const pct = Math.min(100, Math.max(25, e.internalStall.elapsedCalendarDays * 10));
    return {
      color: e.internalStall.elapsedCalendarDays >= 10 ? 'red' : 'amber',
      percent: pct,
      label: e.internalStall.label ?? `Stalled ${e.internalStall.elapsedCalendarDays}d`,
    };
  }

  if (e.slaState.status === 'overdue') {
    const biz = e.slaState.overdueBusinessDays;
    const pct = Math.min(100, Math.max(40, biz * 25));
    return {
      color: biz >= 3 ? 'red' : 'amber',
      percent: pct,
      label: `SLA overdue ${biz} biz ${biz === 1 ? 'day' : 'days'}`,
    };
  }

  if (
    e.isFirmwareV241Halt &&
    e.refundDaysRemaining !== null &&
    e.refundDaysRemaining >= 0 &&
    e.refundDaysRemaining <= 7
  ) {
    const elapsed = 30 - e.refundDaysRemaining;
    return {
      color: 'amber',
      percent: Math.round((elapsed / 30) * 100),
      label: `v2.4.1 halt · ${e.refundDaysRemaining}d left in 30d window`,
    };
  }

  return {
    color: 'emerald',
    percent: 35,
    label: e.slaState.label,
  };
}
