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

export const DEFAULT_DATA_DATE = '2026-10-05';

const MS_PER_DAY = 86_400_000;
const OWNER_PRECEDENCE: readonly OwnerBadge[] = [
  'Needs Manager',
  'Firmware / Wei',
  'Warehouse',
  'Support',
];

const MONTH_MAP: Record<string, number> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const SHORT_WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/**
 * Date-only (YYYY-MM-DD) UTC helpers so calculations never shift by local timezone.
 */
export function parseIsoDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function formatIsoDate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function diffCalendarDays(fromIso: string, toIso: string): number {
  const from = parseIsoDate(fromIso).getTime();
  const to = parseIsoDate(toIso).getTime();
  return Math.round((to - from) / MS_PER_DAY);
}

export function addCalendarDays(iso: string, days: number): string {
  const d = parseIsoDate(iso);
  d.setUTCDate(d.getUTCDate() + days);
  return formatIsoDate(d);
}

export function formatShortDate(iso: string, includeWeekday = false): string {
  const d = parseIsoDate(iso);
  const month = SHORT_MONTHS[d.getUTCMonth()];
  const day = d.getUTCDate();
  if (includeWeekday) {
    const wd = SHORT_WEEKDAYS[d.getUTCDay()];
    return `${wd} ${month} ${day}`;
  }
  return `${month} ${day}`;
}

export function isWeekendUtc(date: Date): boolean {
  const day = date.getUTCDay();
  return day === 0 || day === 6;
}

/**
 * Next Mon–Fri business day strictly after `iso`.
 * Fri -> Mon, Sat -> Mon, Sun -> Mon, Thu -> Fri.
 */
export function nextBusinessDay(iso: string): string {
  const d = parseIsoDate(iso);
  d.setUTCDate(d.getUTCDate() + 1);
  while (isWeekendUtc(d)) {
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return formatIsoDate(d);
}

/**
 * Counts Mon–Fri business days strictly after `fromIso` up to and including `toIso`.
 */
export function countBusinessDaysBetween(fromIso: string, toIso: string): number {
  if (toIso <= fromIso) return 0;
  const cursor = parseIsoDate(fromIso);
  const end = parseIsoDate(toIso).getTime();
  let count = 0;

  while (cursor.getTime() < end) {
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    if (!isWeekendUtc(cursor)) {
      count++;
    }
  }
  return count;
}

function isClosedStatus(ticket: Ticket): boolean {
  const s = ticket.status.toLowerCase();
  return s === 'resolved' || s === 'duplicate' || Boolean(ticket.duplicateOf);
}

function hasDirectV241HaltSymptom(ticket: Ticket): boolean {
  if (ticket.firmware !== '2.4.1') return false;
  const text = `${ticket.issue} ${ticket.notes}`.toLowerCase();
  return (
    text.includes('stops halfway') ||
    text.includes('pauses mid-cycle') ||
    text.includes('stops after') ||
    text.includes('mid-cycle') ||
    text.includes('cycle stops')
  );
}

function isCarrierDamageTicket(ticket: Ticket): boolean {
  const text = `${ticket.issue} ${ticket.notes}`.toLowerCase();
  return (
    text.includes('crushed') ||
    text.includes('cracked') ||
    text.includes('carrier claim') ||
    text.includes('damaged in transit')
  );
}

function isRefundOrReturnTicket(ticket: Ticket): boolean {
  const text = `${ticket.issue} ${ticket.notes}`.toLowerCase();
  return text.includes('refund') || text.includes('return label');
}

function isFulfillmentStallTicket(ticket: Ticket): boolean {
  const s = ticket.status.toLowerCase();
  if (s === 'waiting on warehouse') return true;
  if (s === 'waiting on us' && ticket.last_reply_from === 'us') {
    const text = `${ticket.issue} ${ticket.notes}`.toLowerCase();
    return (
      text.includes('replacement') ||
      text.includes('warehouse') ||
      text.includes('tracking') ||
      text.includes('allocated')
    );
  }
  return false;
}

function isWarehouseReturnPending(ticket: Ticket): boolean {
  const s = ticket.status.toLowerCase();
  const text = `${ticket.issue} ${ticket.notes}`.toLowerCase();
  return (
    s === 'waiting on warehouse' ||
    text.includes('sent the unit back') ||
    text.includes('reached the warehouse')
  );
}

function extractMentionedDate(text: string, fallbackYear: string): string | null {
  const match = text.match(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+(\d{1,2})\b/i);
  if (!match) return null;
  const month = MONTH_MAP[match[1].toLowerCase()];
  const day = Number(match[2]);
  if (!month || day < 1 || day > 31) return null;
  return `${fallbackYear}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function evaluateSla(ticket: Ticket, dataDate: string): SlaState {
  if (isClosedStatus(ticket)) {
    const isDuplicate =
      ticket.status.toLowerCase() === 'duplicate' || Boolean(ticket.duplicateOf);
    return {
      status: 'closed',
      dueDate: null,
      overdueBusinessDays: 0,
      label: isDuplicate ? 'Duplicate archived' : 'Resolved',
    };
  }

  if (ticket.status.toLowerCase() === 'escalated') {
    return {
      status: 'ok',
      dueDate: null,
      overdueBusinessDays: 0,
      label: 'Escalated · action taken',
    };
  }

  if (ticket.last_reply_from === 'us') {
    return {
      status: 'internal_wait',
      dueDate: null,
      overdueBusinessDays: 0,
      label: `Internal wait (${ticket.status})`,
    };
  }

  const dueDate = nextBusinessDay(ticket.last_reply_date);
  const overdueBizDays = countBusinessDaysBetween(dueDate, dataDate);

  if (overdueBizDays > 0) {
    const unit = overdueBizDays === 1 ? 'business day' : 'business days';
    return {
      status: 'overdue',
      dueDate,
      overdueBusinessDays: overdueBizDays,
      label: `Overdue by ${overdueBizDays} ${unit} (due ${formatShortDate(dueDate, true)})`,
    };
  }

  if (dueDate === dataDate) {
    return {
      status: 'due_today',
      dueDate,
      overdueBusinessDays: 0,
      label: `Due Today (${formatShortDate(dataDate, true)})`,
    };
  }

  return {
    status: 'ok',
    dueDate,
    overdueBusinessDays: 0,
    label: `Due ${formatShortDate(dueDate, true)}`,
  };
}

function evaluatePolicyWindow(
  ticket: Ticket,
  dataDate: string,
  carrierDamage: boolean,
): PolicyWindow {
  // Rule 3: 14-calendar-day carrier damage claim window (inclusive through deadline date <=)
  if (carrierDamage) {
    const limitDays = 14;
    const deadlineDate = addCalendarDays(ticket.delivered, limitDays);
    const elapsedDays = diffCalendarDays(ticket.delivered, dataDate);
    const daysRemaining = limitDays - elapsedDays;
    const eligible = daysRemaining >= 0;

    let statusLabel: string;
    if (daysRemaining > 1) {
      statusLabel = `${daysRemaining} days left (Deadline ${formatShortDate(deadlineDate)})`;
    } else if (daysRemaining === 1) {
      statusLabel = '1 day left (Expires Tomorrow)';
    } else if (daysRemaining === 0) {
      statusLabel = 'Due Today (Last Day)';
    } else {
      statusLabel = 'Expired';
    }

    return {
      type: 'carrier_claim',
      elapsedDays,
      limitDays,
      daysRemaining,
      deadlineDate,
      eligible,
      statusLabel,
    };
  }

  // Rule 2: 30-calendar-day refund window, evaluated on request date (0 <= opened - delivered <= 30)
  if (isRefundOrReturnTicket(ticket)) {
    const limitDays = 30;
    const requestDay = diffCalendarDays(ticket.delivered, ticket.opened);
    const deadlineDate = addCalendarDays(ticket.delivered, limitDays);
    const requestEligible = requestDay >= 0 && requestDay <= limitDays;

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

    // Return already shipped / waiting on warehouse confirmation (Rule 4)
    if (isWarehouseReturnPending(ticket)) {
      return {
        type: 'refund',
        elapsedDays: requestDay,
        limitDays,
        daysRemaining: null,
        deadlineDate,
        eligible: requestEligible,
        statusLabel: requestEligible
          ? `Refund-eligible (opened Day ${requestDay} <= 30) · warehouse receipt confirmation pending`
          : `Past 30d · Warranty Only (opened Day ${requestDay})`,
      };
    }

    // Requested after Day 30 -> warranty only, manager approval required for exception
    if (!requestEligible) {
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

    // Active return window countdown (inclusive through deadline date <=)
    const elapsedDays = diffCalendarDays(ticket.delivered, dataDate);
    const daysRemaining = limitDays - elapsedDays;
    const eligible = daysRemaining >= 0;

    let statusLabel: string;
    if (daysRemaining > 1) {
      statusLabel = `${daysRemaining} days left (Window ends ${formatShortDate(deadlineDate)})`;
    } else if (daysRemaining === 1) {
      statusLabel = '1 day left (Expires Tomorrow)';
    } else if (daysRemaining === 0) {
      statusLabel = 'Due Today (Last Day)';
    } else {
      statusLabel = 'Window Closed';
    }

    return {
      type: 'refund',
      elapsedDays,
      limitDays,
      daysRemaining,
      deadlineDate,
      eligible,
      statusLabel,
    };
  }

  return {
    type: 'none',
    elapsedDays: diffCalendarDays(ticket.delivered, dataDate),
    limitDays: 0,
    daysRemaining: null,
    deadlineDate: null,
    eligible: null,
    statusLabel: 'No active policy deadline',
  };
}

function evaluateInternalStall(ticket: Ticket, dataDate: string): InternalStall {
  const s = ticket.status.toLowerCase();
  if (
    isClosedStatus(ticket) ||
    ticket.last_reply_from !== 'us' ||
    (s !== 'waiting on us' && s !== 'waiting on warehouse')
  ) {
    return {
      active: false,
      elapsedCalendarDays: 0,
      sinceDate: null,
      label: null,
    };
  }

  const year = ticket.opened.slice(0, 4);
  const mentionedDate =
    extractMentionedDate(ticket.issue, year) ??
    extractMentionedDate(ticket.notes, year);
  const sinceDate = mentionedDate ?? ticket.last_reply_date;
  const elapsedCalendarDays = Math.max(0, diffCalendarDays(sinceDate, dataDate));
  const shortSince = formatShortDate(sinceDate);

  let label: string;
  if (s === 'waiting on warehouse') {
    label = `Receipt confirmation pending (${elapsedCalendarDays} calendar days since ${shortSince})`;
  } else if (ticket.issue.toLowerCase().includes('replacement')) {
    label = `Replacement unallocated (${elapsedCalendarDays} calendar days overdue)`;
  } else {
    label = `Internal stall (${elapsedCalendarDays} calendar days since ${shortSince})`;
  }

  return {
    active: true,
    elapsedCalendarDays,
    sinceDate,
    label,
  };
}

function classifyIssue(
  ticket: Ticket,
  carrierDamage: boolean,
  isFirmwareV241Halt: boolean,
): IssueCategory {
  if (carrierDamage) return 'Carrier Damage';
  if (isFirmwareV241Halt) return 'Firmware v2.4.1';
  if (isFulfillmentStallTicket(ticket)) return 'Fulfillment Stall';
  if (isRefundOrReturnTicket(ticket)) return 'Refund / Return';

  const text = `${ticket.issue} ${ticket.notes}`.toLowerCase();
  if (text.includes('amber light') || text.includes('blinking')) {
    return 'Diagnostic Check';
  }
  if (
    text.includes('wi-fi') ||
    text.includes('wifi') ||
    text.includes('setup') ||
    text.includes('onboarding')
  ) {
    return 'Setup / Onboarding';
  }
  if (
    text.includes('second unit') ||
    text.includes('order a second') ||
    text.includes('loves it')
  ) {
    return 'Sales / Delight';
  }

  return 'General Support';
}

function sortOwners(owners: Set<OwnerBadge>): OwnerBadge[] {
  return OWNER_PRECEDENCE.filter((badge) => owners.has(badge));
}

function tierFromScore(score: number): PriorityTier {
  if (score >= 90) return 'P0 · Act Now';
  if (score >= 60) return 'P1 · High';
  if (score >= 30) return 'P2 · Today';
  return 'P3 · Low';
}

/**
 * Evaluates a single ticket against the LILA house rules for a fixed scenario date.
 * Pass `allTickets` when evaluating within a queue so repeat customers and related tickets are linked.
 */
export function evaluateTicket(
  ticket: Ticket,
  dataDate: string = DEFAULT_DATA_DATE,
  allTickets?: Ticket[],
): EvaluatedTicket {
  const peerTickets = (allTickets ?? []).filter(
    (other) => other.ticket_id !== ticket.ticket_id,
  );
  const sameCustomerTickets = peerTickets.filter(
    (other) => other.customer.toLowerCase() === ticket.customer.toLowerCase(),
  );
  const openSameCustomerTickets = sameCustomerTickets.filter(
    (other) => !isClosedStatus(other),
  );
  const isRepeatCustomer =
    sameCustomerTickets.length > 0 ||
    ticket.issue.toLowerCase().includes('third time') ||
    ticket.notes.toLowerCase().includes('earlier tickets');

  const directV241Halt = hasDirectV241HaltSymptom(ticket);
  const linkedV241Halt =
    ticket.firmware === '2.4.1' &&
    sameCustomerTickets.some((other) => hasDirectV241HaltSymptom(other));
  const isFirmwareV241Halt = directV241Halt || linkedV241Halt;

  const carrierDamage = isCarrierDamageTicket(ticket);
  const issueCategory = classifyIssue(ticket, carrierDamage, isFirmwareV241Halt);
  const slaState = evaluateSla(ticket, dataDate);
  const policyWindow = evaluatePolicyWindow(ticket, dataDate, carrierDamage);
  const refundWindowEndDate = ticket.delivered
    ? addCalendarDays(ticket.delivered, 30)
    : null;
  const refundDaysRemaining = ticket.delivered
    ? 30 - diffCalendarDays(ticket.delivered, dataDate)
    : null;
  const internalStall = evaluateInternalStall(ticket, dataDate);

  // Related tickets: same customer OR shared v2.4.1 halt cluster
  const relatedIds = new Set<string>();
  for (const other of sameCustomerTickets) {
    relatedIds.add(other.ticket_id);
  }
  if (isFirmwareV241Halt) {
    for (const other of peerTickets) {
      if (hasDirectV241HaltSymptom(other)) {
        relatedIds.add(other.ticket_id);
      }
    }
  }

  // Multi-owner badges with deterministic precedence: Needs Manager > Firmware / Wei > Warehouse > Support
  const ownerSet = new Set<OwnerBadge>();
  if (policyWindow.type === 'refund' && policyWindow.eligible === false) {
    ownerSet.add('Needs Manager');
  }
  if (policyWindow.type === 'carrier_claim' && policyWindow.eligible === false) {
    ownerSet.add('Needs Manager');
  }
  if (isFirmwareV241Halt) {
    ownerSet.add('Firmware / Wei');
  }
  if (
    ticket.status.toLowerCase() === 'waiting on warehouse' ||
    issueCategory === 'Fulfillment Stall'
  ) {
    ownerSet.add('Warehouse');
  }
  if (
    ownerSet.size === 0 ||
    (ticket.last_reply_from === 'customer' && !ownerSet.has('Needs Manager'))
  ) {
    ownerSet.add('Support');
  }

  const owners = sortOwners(ownerSet);
  const primaryOwner = owners[0];

  // Deterministic score and plain-English "why first" reasons
  const reasons: string[] = [];
  let score = 35;

  if (isClosedStatus(ticket)) {
    score = ticket.status.toLowerCase() === 'resolved' ? 10 : 5;
    reasons.push(
      ticket.status.toLowerCase() === 'resolved'
        ? 'Ticket resolved'
        : 'Archived as duplicate',
    );
  } else {
    const textLower = `${ticket.issue} ${ticket.notes}`.toLowerCase();
    const isEscalatedFollowUp =
      isRepeatCustomer ||
      textLower.includes('third time') ||
      textLower.includes('nobody has answered') ||
      textLower.includes('following up');

    // 1. Carrier claim deadline (Rule 3)
    if (policyWindow.type === 'carrier_claim') {
      if (policyWindow.daysRemaining !== null && policyWindow.daysRemaining <= 2) {
        score = Math.max(score, 96 + Math.min(4, slaState.overdueBusinessDays));
        reasons.push(
          `Rule 3 carrier damage claim: ${policyWindow.statusLabel} (14d from ${formatShortDate(ticket.delivered)})`,
        );
      } else if (policyWindow.daysRemaining !== null && policyWindow.daysRemaining <= 7) {
        score = Math.max(score, 75 + Math.min(10, slaState.overdueBusinessDays * 2));
        reasons.push(`Rule 3 carrier damage claim: ${policyWindow.statusLabel}`);
      }
    }

    // 2. Past 30-day refund request on open date (Rule 2 — Maya T-101/T-109)
    const openedPastRefundWindow =
      policyWindow.type === 'refund' &&
      diffCalendarDays(ticket.delivered, ticket.opened) > 30;

    if (openedPastRefundWindow) {
      if (isEscalatedFollowUp) {
        const repeatBonus = textLower.includes('third time') ? 2 : 0;
        const haltBonus = directV241Halt ? 3 : 0;
        const slaBonus = Math.min(3, slaState.overdueBusinessDays);
        score = Math.max(score, 91 + repeatBonus + haltBonus + slaBonus);
      } else {
        score = Math.max(score, 70 + Math.min(10, slaState.overdueBusinessDays * 2));
      }
      reasons.push(
        `Rule 2 refund window expired (${policyWindow.elapsedDays}d > 30d) — warranty only unless manager grants exception`,
      );
      if (isRepeatCustomer) {
        reasons.push(
          openSameCustomerTickets.length > 0
            ? `Repeat customer escalation (${openSameCustomerTickets.length + 1} open tickets)`
            : 'Repeat customer escalation (3rd contact)',
        );
      }
    }

    // 3. Active refund return window (Rule 2 — Andre T-108)
    if (
      policyWindow.type === 'refund' &&
      !openedPastRefundWindow &&
      policyWindow.daysRemaining !== null
    ) {
      if (policyWindow.daysRemaining < 0) {
        score = Math.max(score, 65 + Math.min(10, slaState.overdueBusinessDays * 2));
        reasons.push(`Rule 2 return window: ${policyWindow.statusLabel}`);
      } else if (policyWindow.daysRemaining <= 2) {
        score = Math.max(score, 90 + Math.min(4, slaState.overdueBusinessDays));
        reasons.push(`Rule 2 return window: ${policyWindow.statusLabel}`);
      } else if (policyWindow.daysRemaining <= 7) {
        score = Math.max(score, 80 + Math.min(9, slaState.overdueBusinessDays * 2));
        reasons.push(`Rule 2 return window: ${policyWindow.statusLabel}`);
      }
    }

    // 4. Internal stall (Rule 4 warehouse gate & missed replacement commitments)
    if (internalStall.active) {
      if (internalStall.elapsedCalendarDays >= 5) {
        const statusWeight = ticket.status.toLowerCase() === 'waiting on us' ? 4 : 2;
        const durationBonus = Math.min(6, Math.floor(internalStall.elapsedCalendarDays / 3));
        score = Math.max(score, 74 + statusWeight + durationBonus);
      } else {
        score = Math.max(score, 52);
      }
      if (internalStall.label) {
        reasons.push(internalStall.label);
      }
      if (policyWindow.type === 'refund' && isWarehouseReturnPending(ticket)) {
        reasons.push('Rule 4: refund payout blocked until warehouse confirms receipt');
      }
    }

    // 5. Firmware v2.4.1 mid-cycle halt cluster
    if (isFirmwareV241Halt) {
      if (slaState.status === 'overdue') {
        score = Math.max(score, 68 + Math.min(10, slaState.overdueBusinessDays * 2));
      } else if (slaState.status === 'due_today') {
        score = Math.max(score, 55);
      }
      reasons.push('Firmware v2.4.1 mid-cycle halt pattern — escalate to Wei');
    }

    // 6. Reply SLA (Rule 1) or Escalated action taken
    if (ticket.status.toLowerCase() === 'escalated') {
      reasons.push('Escalated · action taken');
    } else if (slaState.status === 'overdue') {
      score = Math.max(score, 48 + Math.min(10, slaState.overdueBusinessDays * 2));
      reasons.push(`Rule 1 SLA: ${slaState.label}`);
    } else if (slaState.status === 'due_today') {
      if (issueCategory === 'Setup / Onboarding') {
        const setupBlocker = textLower.includes('cannot connect') || textLower.includes('wi-fi');
        score = Math.max(score, setupBlocker ? 42 : 40);
      } else if (issueCategory === 'Sales / Delight') {
        score = Math.max(score, 35);
      } else {
        score = Math.max(score, 40);
      }
      reasons.push(`Rule 1 SLA: ${slaState.label}`);
    }
  }

  return {
    ticket,
    tier: tierFromScore(score),
    score,
    reasons,
    issueCategory,
    owners,
    primaryOwner,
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

/**
 * Evaluates and ranks all tickets deterministically.
 * Tie-breaker: score DESC -> slaOverdueBizDays DESC -> opened ASC -> ticket_id ASC.
 */
export function rankTickets(
  tickets: Ticket[],
  dataDate: string = DEFAULT_DATA_DATE,
): EvaluatedTicket[] {
  const evaluated = tickets.map((ticket) =>
    evaluateTicket(ticket, dataDate, tickets),
  );

  return evaluated.sort((a, b) => {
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
