import type { EvaluatedTicket } from '../types/ticket';
import type { TicketNote } from './storage';
import { DEFAULT_DATA_DATE, formatShortDate } from './policy';

export type HandoffAudience =
  | 'firmware_wei'
  | 'warehouse_stalls'
  | 'needs_manager';

function formatUserNotes(
  ticketId: string,
  userNotes: Record<string, TicketNote[]>,
): string {
  const list = userNotes[ticketId] ?? [];
  if (list.length === 0) return '';
  return ` | Ops notes: ${list.map((n) => n.text).join('; ')}`;
}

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
    const lines = [
      `Firmware v2.4.1 Handoff — Wei (${dateLabel})`,
      `Active mid-cycle halt tickets (${halts.length}):`,
    ];

    for (const item of halts) {
      const t = item.ticket;
      const refundNote =
        item.refundWindowEndDate && item.refundDaysRemaining !== null
          ? item.refundDaysRemaining >= 0
            ? ` | 30d refund ends ${formatShortDate(item.refundWindowEndDate)} (${item.refundDaysRemaining}d left)`
            : ` | Past 30d refund window`
          : '';
      const notes = formatUserNotes(t.ticket_id, userNotes);
      lines.push(
        `- ${t.ticket_id} (${t.customer}, ${t.country}, ${t.status}): ${t.issue}${refundNote}${notes}`,
      );
    }

    lines.push(
      'Excluded (non-halt): T-112 (v2.4.0 blinking amber while running normally), T-106 (v2.4.1 Wi-Fi setup).',
    );
    lines.push(
      'Ask: Confirm if v2.4.1 has a known mid-cycle pause regression and whether a hotfix or rollback ETA is available before T-102/T-103 refund cutoffs.',
    );
    return lines.join('\n');
  }

  if (audience === 'warehouse_stalls') {
    const stalls = active.filter(
      (e) => e.owners.includes('Warehouse') || e.internalStall.active,
    );
    const lines = [
      `Warehouse & Fulfillment Handoff (${dateLabel})`,
      `Blocked tickets (${stalls.length}):`,
    ];

    for (const item of stalls) {
      const t = item.ticket;
      const stallText = item.internalStall.label
        ? ` | ${item.internalStall.label}`
        : '';
      const notes = formatUserNotes(t.ticket_id, userNotes);
      lines.push(
        `- ${t.ticket_id} (${t.customer}, ${t.country}, ${t.status}): ${t.issue}${stallText}${notes}`,
      );
    }

    lines.push(
      'Ask: Confirm warehouse receipt on T-105 (unblocks Rule 4 refund payout) and allocate/ship replacement tracking for T-110 today.',
    );
    return lines.join('\n');
  }

  // needs_manager
  const managerTickets = active.filter((e) =>
    e.owners.includes('Needs Manager'),
  );
  const lines = [
    `Manager Decision Needed (${dateLabel})`,
    `Policy-exception tickets (${managerTickets.length}):`,
  ];

  for (const item of managerTickets) {
    const t = item.ticket;
    const windowInfo =
      item.policyWindow.type !== 'none'
        ? ` | ${item.policyWindow.statusLabel}`
        : '';
    const notes = formatUserNotes(t.ticket_id, userNotes);
    lines.push(
      `- ${t.ticket_id} (${t.customer}, ${t.country}, ${t.status}): ${t.issue}${windowInfo}${notes}`,
    );
  }

  lines.push(
    'Decision needed: Approve a one-time refund exception or confirm warranty replacement-only under Rule 2.',
  );
  return lines.join('\n');
}
