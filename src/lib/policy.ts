import type {
  EvaluatedTicket,
  InternalStall,
  IssueCategory,
  OwnerBadge,
  PolicyWindow,
  PriorityTier,
  SlaState,
  Ticket,
} from '../types/ticket';
import { DateClock } from './date';

export { formatShortDate, nextBusinessDay } from './date';

export const DEFAULT_DATA_DATE = '2026-10-05';

const OWNER_PRECEDENCE: readonly OwnerBadge[] = [
  'Needs Manager',
  'Firmware / Wei',
  'Warehouse',
  'Support',
];

const hasAny = (text: string, terms: readonly string[]) =>
  terms.some((t) => text.includes(t));

const ticketText = (t: Ticket) => `${t.issue} ${t.notes}`.toLowerCase();

const isClosed = (t: Ticket) => {
  const s = t.status.toLowerCase();
  return s === 'resolved' || s === 'duplicate' || Boolean(t.duplicateOf);
};

const isDirectV241Halt = (t: Ticket) =>
  t.firmware === '2.4.1' &&
  hasAny(ticketText(t), [
    'stops halfway',
    'pauses mid-cycle',
    'stops after',
    'mid-cycle',
    'cycle stops',
  ]);

const isCarrierDamage = (t: Ticket) =>
  hasAny(ticketText(t), ['crushed', 'cracked', 'carrier claim', 'damaged in transit']);

const isRefundTicket = (t: Ticket) =>
  hasAny(ticketText(t), ['refund', 'return label']);

const isWarehouseReturnPending = (t: Ticket) =>
  t.status.toLowerCase() === 'waiting on warehouse' ||
  hasAny(ticketText(t), ['sent the unit back', 'reached the warehouse']);

const isFulfillmentStall = (t: Ticket) => {
  const s = t.status.toLowerCase();
  if (s === 'waiting on warehouse') return true;
  return (
    s === 'waiting on us' &&
    t.last_reply_from === 'us' &&
    hasAny(ticketText(t), ['replacement', 'warehouse', 'tracking', 'allocated'])
  );
};

/**
 * Deterministic LILA house-rules evaluation engine bound to a fixed scenario date.
 */
export class PolicyEngine {
  readonly dataDate: string;

  constructor(dataDate: string = DEFAULT_DATA_DATE) {
    this.dataDate = dataDate;
  }

  evaluate(ticket: Ticket, allTickets?: Ticket[]): EvaluatedTicket {
    const peers = (allTickets ?? []).filter((o) => o.ticket_id !== ticket.ticket_id);
    const sameCustomer = peers.filter(
      (o) => o.customer.toLowerCase() === ticket.customer.toLowerCase(),
    );
    const openSameCustomer = sameCustomer.filter((o) => !isClosed(o));
    const text = ticketText(ticket);

    const isRepeatCustomer =
      sameCustomer.length > 0 ||
      hasAny(text, ['third time', 'earlier tickets']);

    const directHalt = isDirectV241Halt(ticket);
    const isFirmwareV241Halt =
      directHalt ||
      (ticket.firmware === '2.4.1' && sameCustomer.some(isDirectV241Halt));

    const carrierDamage = isCarrierDamage(ticket);
    const issueCategory = this.classifyIssue(ticket, carrierDamage, isFirmwareV241Halt);
    const slaState = this.evaluateSla(ticket);
    const policyWindow = this.evaluatePolicyWindow(ticket, carrierDamage);
    const internalStall = this.evaluateInternalStall(ticket);

    const refundWindowEndDate = ticket.delivered
      ? DateClock.addCalendarDays(ticket.delivered, 30)
      : null;
    const refundDaysRemaining = ticket.delivered
      ? 30 - DateClock.diffCalendarDays(ticket.delivered, this.dataDate)
      : null;

    const relatedIds = new Set<string>(sameCustomer.map((o) => o.ticket_id));
    if (isFirmwareV241Halt) {
      peers.filter(isDirectV241Halt).forEach((o) => relatedIds.add(o.ticket_id));
    }

    const owners = this.resolveOwners(ticket, policyWindow, isFirmwareV241Halt, issueCategory);
    const { score, reasons } = this.scoreTicket({
      ticket,
      text,
      directHalt,
      isFirmwareV241Halt,
      isRepeatCustomer,
      openPeerCount: openSameCustomer.length,
      issueCategory,
      slaState,
      policyWindow,
      internalStall,
    });

    return {
      ticket,
      tier: this.tierFromScore(score),
      score,
      reasons,
      issueCategory,
      owners,
      primaryOwner: owners[0],
      slaState,
      policyWindow,
      refundWindowEndDate,
      refundDaysRemaining,
      internalStall,
      isFirmwareV241Halt,
      isRepeatCustomer,
      relatedTicketIds: Array.from(relatedIds).sort(),
    };
  }

  rank(tickets: Ticket[]): EvaluatedTicket[] {
    return tickets
      .map((t) => this.evaluate(t, tickets))
      .sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        if (b.slaState.overdueBusinessDays !== a.slaState.overdueBusinessDays) {
          return b.slaState.overdueBusinessDays - a.slaState.overdueBusinessDays;
        }
        if (a.ticket.opened !== b.ticket.opened) {
          return a.ticket.opened.localeCompare(b.ticket.opened);
        }
        return a.ticket.ticket_id.localeCompare(b.ticket.ticket_id);
      });
  }

  private evaluateSla(ticket: Ticket): SlaState {
    const s = ticket.status.toLowerCase();
    if (isClosed(ticket)) {
      const isDup = s === 'duplicate' || Boolean(ticket.duplicateOf);
      return {
        status: 'closed',
        dueDate: null,
        overdueBusinessDays: 0,
        label: isDup ? 'Duplicate archived' : 'Resolved',
      };
    }
    if (s === 'escalated') {
      return { status: 'ok', dueDate: null, overdueBusinessDays: 0, label: 'Escalated · action taken' };
    }
    if (ticket.last_reply_from === 'us') {
      return { status: 'internal_wait', dueDate: null, overdueBusinessDays: 0, label: `Internal wait (${ticket.status})` };
    }

    const dueDate = DateClock.nextBusinessDay(ticket.last_reply_date);
    const overdue = DateClock.businessDaysBetween(dueDate, this.dataDate);
    if (overdue > 0) {
      return {
        status: 'overdue',
        dueDate,
        overdueBusinessDays: overdue,
        label: `Overdue by ${overdue} ${overdue === 1 ? 'business day' : 'business days'} (due ${DateClock.formatShort(dueDate, true)})`,
      };
    }
    if (dueDate === this.dataDate) {
      return {
        status: 'due_today',
        dueDate,
        overdueBusinessDays: 0,
        label: `Due Today (${DateClock.formatShort(this.dataDate, true)})`,
      };
    }
    return { status: 'ok', dueDate, overdueBusinessDays: 0, label: `Due ${DateClock.formatShort(dueDate, true)}` };
  }

  private buildCountdownWindow(
    type: 'carrier_claim' | 'refund',
    delivered: string,
    limitDays: number,
    expiredLabel: string,
    futurePrefix: string,
  ): PolicyWindow {
    const deadlineDate = DateClock.addCalendarDays(delivered, limitDays);
    const elapsedDays = DateClock.diffCalendarDays(delivered, this.dataDate);
    const daysRemaining = limitDays - elapsedDays;
    const statusLabel =
      daysRemaining > 1
        ? `${daysRemaining} days left (${futurePrefix} ${DateClock.formatShort(deadlineDate)})`
        : daysRemaining === 1
          ? '1 day left (Expires Tomorrow)'
          : daysRemaining === 0
            ? 'Due Today (Last Day)'
            : expiredLabel;

    return {
      type,
      elapsedDays,
      limitDays,
      daysRemaining,
      deadlineDate,
      eligible: daysRemaining >= 0,
      statusLabel,
    };
  }

  private evaluatePolicyWindow(ticket: Ticket, carrierDamage: boolean): PolicyWindow {
    if (carrierDamage) {
      return this.buildCountdownWindow('carrier_claim', ticket.delivered, 14, 'Expired', 'Deadline');
    }
    if (isRefundTicket(ticket)) {
      const limitDays = 30;
      const requestDay = DateClock.diffCalendarDays(ticket.delivered, ticket.opened);
      const deadlineDate = DateClock.addCalendarDays(ticket.delivered, limitDays);

      if (requestDay < 0) {
        return {
          type: 'refund',
          elapsedDays: requestDay,
          limitDays,
          daysRemaining: null,
          deadlineDate,
          eligible: false,
          statusLabel: `Pre-delivery request (opened ${Math.abs(requestDay)}d before delivery; verify dates)`,
        };
      }
      if (isWarehouseReturnPending(ticket)) {
        const eligible = requestDay <= limitDays;
        return {
          type: 'refund',
          elapsedDays: requestDay,
          limitDays,
          daysRemaining: null,
          deadlineDate,
          eligible,
          statusLabel: eligible
            ? `Refund-eligible (opened Day ${requestDay} <= 30) · warehouse receipt confirmation pending`
            : `Past 30d · Warranty Only (opened Day ${requestDay})`,
        };
      }
      if (requestDay > limitDays) {
        return {
          type: 'refund',
          elapsedDays: requestDay,
          limitDays,
          daysRemaining: limitDays - requestDay,
          deadlineDate,
          eligible: false,
          statusLabel: `Past 30d · Warranty Only (opened Day ${requestDay}; manager approval required)`,
        };
      }
      return this.buildCountdownWindow('refund', ticket.delivered, limitDays, 'Window Closed', 'Window ends');
    }

    return {
      type: 'none',
      elapsedDays: DateClock.diffCalendarDays(ticket.delivered, this.dataDate),
      limitDays: 0,
      daysRemaining: null,
      deadlineDate: null,
      eligible: null,
      statusLabel: 'No active policy deadline',
    };
  }

  private evaluateInternalStall(ticket: Ticket): InternalStall {
    const s = ticket.status.toLowerCase();
    if (isClosed(ticket) || ticket.last_reply_from !== 'us' || (s !== 'waiting on us' && s !== 'waiting on warehouse')) {
      return { active: false, elapsedCalendarDays: 0, sinceDate: null, label: null };
    }
    const year = ticket.opened.slice(0, 4);
    const sinceDate =
      DateClock.extractMentionedDate(ticket.issue, year) ??
      DateClock.extractMentionedDate(ticket.notes, year) ??
      ticket.last_reply_date;
    const elapsed = Math.max(0, DateClock.diffCalendarDays(sinceDate, this.dataDate));
    const shortSince = DateClock.formatShort(sinceDate);

    const label =
      s === 'waiting on warehouse'
        ? `Receipt confirmation pending (${elapsed} calendar days since ${shortSince})`
        : ticket.issue.toLowerCase().includes('replacement')
          ? `Replacement unallocated (${elapsed} calendar days overdue)`
          : `Internal stall (${elapsed} calendar days since ${shortSince})`;

    return { active: true, elapsedCalendarDays: elapsed, sinceDate, label };
  }

  private classifyIssue(t: Ticket, carrierDamage: boolean, v241Halt: boolean): IssueCategory {
    if (carrierDamage) return 'Carrier Damage';
    if (v241Halt) return 'Firmware v2.4.1';
    if (isFulfillmentStall(t)) return 'Fulfillment Stall';
    if (isRefundTicket(t)) return 'Refund / Return';
    const text = ticketText(t);
    if (hasAny(text, ['amber light', 'blinking'])) return 'Diagnostic Check';
    if (hasAny(text, ['wi-fi', 'wifi', 'setup', 'onboarding'])) return 'Setup / Onboarding';
    if (hasAny(text, ['second unit', 'order a second', 'loves it'])) return 'Sales / Delight';
    return 'General Support';
  }

  private resolveOwners(
    ticket: Ticket,
    window: PolicyWindow,
    v241Halt: boolean,
    category: IssueCategory,
  ): OwnerBadge[] {
    const set = new Set<OwnerBadge>();
    if ((window.type === 'refund' || window.type === 'carrier_claim') && window.eligible === false) {
      set.add('Needs Manager');
    }
    if (v241Halt) set.add('Firmware / Wei');
    if (ticket.status.toLowerCase() === 'waiting on warehouse' || category === 'Fulfillment Stall') {
      set.add('Warehouse');
    }
    if (set.size === 0 || (ticket.last_reply_from === 'customer' && !set.has('Needs Manager'))) {
      set.add('Support');
    }
    return OWNER_PRECEDENCE.filter((b) => set.has(b));
  }

  private scoreTicket(ctx: {
    ticket: Ticket;
    text: string;
    directHalt: boolean;
    isFirmwareV241Halt: boolean;
    isRepeatCustomer: boolean;
    openPeerCount: number;
    issueCategory: IssueCategory;
    slaState: SlaState;
    policyWindow: PolicyWindow;
    internalStall: InternalStall;
  }): { score: number; reasons: string[] } {
    const { ticket, text, slaState, policyWindow, internalStall } = ctx;
    if (isClosed(ticket)) {
      const resolved = ticket.status.toLowerCase() === 'resolved';
      return { score: resolved ? 10 : 5, reasons: [resolved ? 'Ticket resolved' : 'Archived as duplicate'] };
    }

    const reasons: string[] = [];
    let score = 35;
    const overdue = slaState.overdueBusinessDays;
    const isEscalatedFollowUp =
      ctx.isRepeatCustomer || hasAny(text, ['third time', 'nobody has answered', 'following up']);

    if (policyWindow.type === 'carrier_claim' && policyWindow.daysRemaining !== null) {
      if (policyWindow.daysRemaining <= 2) {
        score = Math.max(score, 96 + Math.min(4, overdue));
        reasons.push(`Rule 3 carrier damage claim: ${policyWindow.statusLabel} (14d from ${DateClock.formatShort(ticket.delivered)})`);
      } else if (policyWindow.daysRemaining <= 7) {
        score = Math.max(score, 75 + Math.min(10, overdue * 2));
        reasons.push(`Rule 3 carrier damage claim: ${policyWindow.statusLabel}`);
      }
    }

    const openedPastRefund =
      policyWindow.type === 'refund' && DateClock.diffCalendarDays(ticket.delivered, ticket.opened) > 30;
    if (openedPastRefund) {
      score = Math.max(
        score,
        isEscalatedFollowUp
          ? 91 + (text.includes('third time') ? 2 : 0) + (ctx.directHalt ? 3 : 0) + Math.min(3, overdue)
          : 70 + Math.min(10, overdue * 2),
      );
      reasons.push(`Rule 2 refund window expired (${policyWindow.elapsedDays}d > 30d) — warranty only unless manager grants exception`);
      if (ctx.isRepeatCustomer) {
        reasons.push(
          ctx.openPeerCount > 0
            ? `Repeat customer escalation (${ctx.openPeerCount + 1} open tickets)`
            : 'Repeat customer escalation (3rd contact)',
        );
      }
    } else if (policyWindow.type === 'refund' && policyWindow.daysRemaining !== null) {
      const d = policyWindow.daysRemaining;
      if (d < 0) score = Math.max(score, 65 + Math.min(10, overdue * 2));
      else if (d <= 2) score = Math.max(score, 90 + Math.min(4, overdue));
      else if (d <= 7) score = Math.max(score, 80 + Math.min(9, overdue * 2));
      if (d <= 7) reasons.push(`Rule 2 return window: ${policyWindow.statusLabel}`);
    }

    if (internalStall.active) {
      score = Math.max(
        score,
        internalStall.elapsedCalendarDays >= 5
          ? 74 + (ticket.status.toLowerCase() === 'waiting on us' ? 4 : 2) + Math.min(6, Math.floor(internalStall.elapsedCalendarDays / 3))
          : 52,
      );
      if (internalStall.label) reasons.push(internalStall.label);
      if (policyWindow.type === 'refund' && isWarehouseReturnPending(ticket)) {
        reasons.push('Rule 4: refund payout blocked until warehouse confirms receipt');
      }
    }

    if (ctx.isFirmwareV241Halt) {
      if (slaState.status === 'overdue') score = Math.max(score, 68 + Math.min(10, overdue * 2));
      else if (slaState.status === 'due_today') score = Math.max(score, 55);
      reasons.push('Firmware v2.4.1 mid-cycle halt pattern — escalate to Wei');
    }

    if (ticket.status.toLowerCase() === 'escalated') {
      reasons.push('Escalated · action taken');
    } else if (slaState.status === 'overdue') {
      score = Math.max(score, 48 + Math.min(10, overdue * 2));
      reasons.push(`Rule 1 SLA: ${slaState.label}`);
    } else if (slaState.status === 'due_today') {
      if (ctx.issueCategory === 'Setup / Onboarding') {
        score = Math.max(score, hasAny(text, ['cannot connect', 'wi-fi']) ? 42 : 40);
      } else {
        score = Math.max(score, ctx.issueCategory === 'Sales / Delight' ? 35 : 40);
      }
      reasons.push(`Rule 1 SLA: ${slaState.label}`);
    }

    return { score, reasons };
  }

  private tierFromScore(score: number): PriorityTier {
    if (score >= 90) return 'P0 · Act Now';
    if (score >= 60) return 'P1 · High';
    if (score >= 30) return 'P2 · Today';
    return 'P3 · Low';
  }
}

export function evaluateTicket(
  ticket: Ticket,
  dataDate: string = DEFAULT_DATA_DATE,
  allTickets?: Ticket[],
): EvaluatedTicket {
  return new PolicyEngine(dataDate).evaluate(ticket, allTickets);
}

export function rankTickets(
  tickets: Ticket[],
  dataDate: string = DEFAULT_DATA_DATE,
): EvaluatedTicket[] {
  return new PolicyEngine(dataDate).rank(tickets);
}
