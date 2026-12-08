import type { EvaluatedTicket } from '../types/ticket';
import type { TicketNote } from './storage';
import { DEFAULT_DATA_DATE, formatShortDate } from './policy';

export type HandoffAudience =
  | 'firmware_wei'
  | 'warehouse_stalls'
  | 'needs_manager';

const formatNotes = (id: string, userNotes: Record<string, TicketNote[]>) => {
  const list = userNotes[id] ?? [];
  return list.length > 0 ? ` — Note: ${list.map((n) => n.text).join('; ')}` : '';
};

const shortenIssue = (issue: string) => {
  const first = issue.split('.')[0]?.trim() ?? issue.trim();
  return first.length > 52 ? `${first.slice(0, 49).trim()}...` : first;
};

export function getHandoffAudienceForTicket(
  evaluated: EvaluatedTicket,
): HandoffAudience | null {
  if (evaluated.owners.includes('Needs Manager')) return 'needs_manager';
  if (evaluated.owners.includes('Firmware / Wei')) return 'firmware_wei';
  if (evaluated.owners.includes('Warehouse') || evaluated.internalStall.active) {
    return 'warehouse_stalls';
  }
  return null;
}

export function buildHandoffText(
  audience: HandoffAudience,
  evaluatedTickets: EvaluatedTicket[],
  userNotes: Record<string, TicketNote[]> = {},
  dataDate: string = DEFAULT_DATA_DATE,
): string {
  const dateLabel = formatShortDate(dataDate, true);
  const active = evaluatedTickets.filter((e) => e.tier !== 'P3 · Low');

  if (audience === 'firmware_wei') {
    const halts = active.filter((e) => e.owners.includes('Firmware / Wei'));
    const bullets = halts.map((item) => {
      const t = item.ticket;
      const cutoff =
        item.refundWindowEndDate && item.refundDaysRemaining !== null && item.refundDaysRemaining >= 0
          ? `; refund ends ${formatShortDate(item.refundWindowEndDate)} (${item.refundDaysRemaining}d)`
          : '';
      return `- ${t.ticket_id} (${t.country}): ${shortenIssue(t.issue)}${cutoff}${formatNotes(t.ticket_id, userNotes)}`;
    });

    return [
      `Wei — v2.4.1 mid-cycle halts (${dateLabel}):`,
      ...bullets,
      'Excluded: T-112 (v2.4.0 amber LED, runs fine), T-106 (Wi-Fi setup).',
      'Ask: Known v2.4.1 bug? Need hotfix/rollback ETA before T-102/T-103 cutoffs.',
    ].join('\n');
  }

  if (audience === 'warehouse_stalls') {
    const stalls = active.filter(
      (e) => e.owners.includes('Warehouse') || e.internalStall.active,
    );
    const bullets = stalls.map((item) => {
      const t = item.ticket;
      const detail =
        item.internalStall.label ?? shortenIssue(t.issue);
      return `- ${t.ticket_id} (${t.customer}, ${t.country}): ${detail}${formatNotes(t.ticket_id, userNotes)}`;
    });

    return [
      `Warehouse — stalled tickets (${dateLabel}):`,
      ...bullets,
      'Ask: Confirm T-105 arrival to release refund and allocate/ship T-110 tracking today.',
    ].join('\n');
  }

  // needs_manager: Done, Blocked, Decision needed
  const resolved = evaluatedTickets.filter(
    (e) => e.ticket.status.toLowerCase() === 'resolved',
  );
  const doneLine =
    resolved.length > 0
      ? `Done (${resolved.length}): ${resolved.map((e) => e.ticket.ticket_id).join(', ')}.`
      : 'Done: 0 resolved yet.';

  const weiIds = active
    .filter((e) => e.owners.includes('Firmware / Wei'))
    .map((e) => e.ticket.ticket_id);
  const whIds = active
    .filter((e) => e.owners.includes('Warehouse') || e.internalStall.active)
    .map((e) => e.ticket.ticket_id);
  const blockedParts = [
    weiIds.length ? `Wei v2.4.1 (${weiIds.join(', ')})` : '',
    whIds.length ? `Warehouse (${whIds.join(', ')})` : '',
  ].filter(Boolean);

  const managerItems = active.filter((e) => e.owners.includes('Needs Manager'));
  // Collapse Maya's duplicate follow-up T-109 into T-101 if both are still open
  const primaryManager = managerItems.filter(
    (e) =>
      !(
        e.ticket.ticket_id === 'T-109' &&
        managerItems.some((m) => m.ticket.ticket_id === 'T-101')
      ),
  );

  const decisions = primaryManager.map((item) => {
    const t = item.ticket;
    const windowSummary =
      item.policyWindow.type === 'refund' && item.policyWindow.eligible === false
        ? `Day ${item.policyWindow.elapsedDays} (>30d); 3rd contact`
        : item.policyWindow.statusLabel;
    return `- ${t.ticket_id} (${t.customer}): ${windowSummary} — approve exception or hold warranty-only?${formatNotes(t.ticket_id, userNotes)}`;
  });

  return [
    `Manager EOD (${dateLabel}):`,
    doneLine,
    `Blocked: ${blockedParts.length ? blockedParts.join('; ') : 'None'}.`,
    'Decision needed:',
    ...decisions,
  ].join('\n');
}
