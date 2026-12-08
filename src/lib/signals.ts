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

const HORIZON_META: ReadonlyArray<{ id: HorizonFilterId; label: string; context: string }> = [
  { id: 'all', label: 'All', context: 'Showing full Monday queue ordered by policy priority.' },
  {
    id: 'overdue_stalled',
    label: 'Overdue / Stalled',
    context: 'Strictly breached work: SLA overdue, internal stalls, or expired policy windows.',
  },
  { id: 'tomorrow_1d', label: 'Tomorrow (+1d)', context: 'Policy deadlines expiring today or tomorrow (<= 1 calendar day).' },
  { id: 'next_2d', label: 'Next 2d', context: 'Policy deadlines falling within 2 calendar days.' },
  { id: 'next_5d', label: 'Next 5d', context: 'Carrier claim and return deadlines within 5 calendar days.' },
  {
    id: 'next_10d',
    label: 'Next 10d',
    context: 'Deadlines within 10 calendar days — includes v2.4.1 units approaching their 30d refund cutoff (e.g. T-102).',
  },
];

export function detectDuplicatePairs(tickets: Ticket[]): DuplicatePair[] {
  const groups = new Map<string, Ticket[]>();
  for (const t of tickets) {
    const key = `${t.customer.trim().toLowerCase()}::${t.delivered.trim()}`;
    const list = groups.get(key) ?? [];
    list.push(t);
    groups.set(key, list);
  }

  const pairs: DuplicatePair[] = [];
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    const sorted = [...group].sort((a, b) =>
      a.opened !== b.opened ? a.opened.localeCompare(b.opened) : a.ticket_id.localeCompare(b.ticket_id),
    );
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
    if (pair.primaryId === ticketId) return { partnerId: pair.duplicateId, role: 'primary' };
    if (pair.duplicateId === ticketId) return { partnerId: pair.primaryId, role: 'candidate' };
  }
  return null;
}

export function detectFirmwareCluster(evaluated: EvaluatedTicket[]): FirmwareClusterSignal {
  const halts = evaluated.filter((e) => e.isFirmwareV241Halt && e.tier !== 'P3 · Low');
  return {
    haltTicketIds: halts.map((e) => e.ticket.ticket_id),
    atRiskRefundTickets: halts
      .filter((e) => e.refundWindowEndDate && e.refundDaysRemaining !== null && e.refundDaysRemaining >= 0)
      .map((e) => ({
        ticketId: e.ticket.ticket_id,
        customer: e.ticket.customer,
        refundWindowEndDate: e.refundWindowEndDate!,
        refundDaysRemaining: e.refundDaysRemaining!,
      })),
    excludedNote: 'Excludes T-112 (v2.4.0 blinking amber while running normally) and T-106 (v2.4.1 Wi-Fi setup).',
  };
}

export function getHorizonDaysRemaining(e: EvaluatedTicket): number | null {
  if (e.tier === 'P3 · Low') return null;
  if (e.policyWindow.type === 'carrier_claim' && e.policyWindow.daysRemaining !== null) {
    return e.policyWindow.daysRemaining;
  }
  if (e.policyWindow.type === 'refund' && e.policyWindow.daysRemaining !== null) {
    return e.policyWindow.eligible !== false ? e.policyWindow.daysRemaining : null;
  }
  if (e.isFirmwareV241Halt && e.refundDaysRemaining !== null && e.refundDaysRemaining >= 0) {
    return e.refundDaysRemaining;
  }
  return null;
}

export function matchesHorizonFilter(e: EvaluatedTicket, horizon: HorizonFilterId): boolean {
  if (horizon === 'all') return true;
  if (e.tier === 'P3 · Low') return false;
  const days = getHorizonDaysRemaining(e);
  if (horizon === 'overdue_stalled') {
    return e.slaState.status === 'overdue' || e.internalStall.active || (days !== null && days < 0);
  }
  const maxDays: Record<Exclude<HorizonFilterId, 'all' | 'overdue_stalled'>, number> = {
    tomorrow_1d: 1,
    next_2d: 2,
    next_5d: 5,
    next_10d: 10,
  };
  return days !== null && days >= 0 && days <= maxDays[horizon];
}

export function matchesCategoryFilter(
  e: EvaluatedTicket,
  category: CategoryFilterId,
  pairs: DuplicatePair[],
): boolean {
  const status = e.ticket.status.toLowerCase();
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
      return status === 'duplicate' || Boolean(e.ticket.duplicateOf) || getDuplicatePartner(e.ticket.ticket_id, pairs) !== null;
    case 'resolved':
      return status === 'resolved';
  }
}

export function buildHorizonPills(evaluated: EvaluatedTicket[]): RadarPill<HorizonFilterId>[] {
  return HORIZON_META.map((meta) => ({
    ...meta,
    count: evaluated.filter((e) => matchesHorizonFilter(e, meta.id)).length,
  }));
}

export function buildCategoryPills(
  evaluated: EvaluatedTicket[],
  pairs: DuplicatePair[],
): RadarPill<CategoryFilterId>[] {
  const cluster = detectFirmwareCluster(evaluated);
  const atRisk =
    cluster.atRiskRefundTickets.length > 0
      ? ` At-risk 30d windows: ${cluster.atRiskRefundTickets.map((t) => `${t.ticketId} (${t.refundDaysRemaining}d left)`).join(', ')}.`
      : '';

  const defs: Array<{ id: CategoryFilterId; label: string; context: string }> = [
    { id: 'urgent_today', label: 'Urgent — Today', context: 'P0 Act Now and P1 High tickets requiring immediate Monday action.' },
    { id: 'firmware_wei', label: 'Firmware / Wei', context: `v2.4.1 mid-cycle halt cluster (${cluster.haltTicketIds.join(', ')}).${atRisk} ${cluster.excludedNote}` },
    { id: 'warehouse_stalls', label: 'Warehouse Stalls', context: 'Blocked on warehouse receipt confirmation (Rule 4) or replacement allocation.' },
    { id: 'needs_manager', label: 'Needs Manager', context: 'Outside house rules — manager approval required for any policy exception.' },
    { id: 'duplicate_pair', label: 'Duplicate Pair', context: 'Same customer + delivery date pair; confirm duplicate to tuck under primary ticket.' },
    { id: 'resolved', label: 'Resolved', context: 'Tickets marked resolved in this browser session.' },
  ];

  return defs.map((d) => ({
    ...d,
    count: evaluated.filter((e) => matchesCategoryFilter(e, d.id, pairs)).length,
  }));
}

export function getSeverityBar(e: EvaluatedTicket): SeverityBar {
  if (e.tier === 'P3 · Low') return { color: 'emerald', percent: 100, label: e.slaState.label };
  if (e.policyWindow.type === 'refund' && e.policyWindow.eligible === false) {
    return { color: 'purple', percent: 100, label: `Day ${e.policyWindow.elapsedDays}/${e.policyWindow.limitDays} · Warranty Only` };
  }
  if (e.policyWindow.type === 'carrier_claim' || (e.policyWindow.type === 'refund' && e.policyWindow.daysRemaining !== null)) {
    const pct = Math.min(100, Math.max(10, Math.round((e.policyWindow.elapsedDays / e.policyWindow.limitDays) * 100)));
    const days = e.policyWindow.daysRemaining ?? 0;
    const prefix = e.policyWindow.type === 'carrier_claim' ? 'Claim' : 'Refund';
    return {
      color: days <= 2 ? 'red' : days <= 7 ? 'amber' : 'emerald',
      percent: pct,
      label: `${prefix} Day ${e.policyWindow.elapsedDays}/${e.policyWindow.limitDays} · ${e.policyWindow.statusLabel}`,
    };
  }
  if (e.internalStall.active) {
    return {
      color: e.internalStall.elapsedCalendarDays >= 10 ? 'red' : 'amber',
      percent: Math.min(100, Math.max(25, e.internalStall.elapsedCalendarDays * 10)),
      label: e.internalStall.label ?? `Stalled ${e.internalStall.elapsedCalendarDays}d`,
    };
  }
  if (e.slaState.status === 'overdue') {
    const biz = e.slaState.overdueBusinessDays;
    return {
      color: biz >= 3 ? 'red' : 'amber',
      percent: Math.min(100, Math.max(40, biz * 25)),
      label: `SLA overdue ${biz} biz ${biz === 1 ? 'day' : 'days'}`,
    };
  }
  if (e.isFirmwareV241Halt && e.refundDaysRemaining !== null && e.refundDaysRemaining >= 0 && e.refundDaysRemaining <= 7) {
    return {
      color: 'amber',
      percent: Math.round(((30 - e.refundDaysRemaining) / 30) * 100),
      label: `v2.4.1 halt · ${e.refundDaysRemaining}d left in 30d window`,
    };
  }
  return { color: 'emerald', percent: 35, label: e.slaState.label };
}
