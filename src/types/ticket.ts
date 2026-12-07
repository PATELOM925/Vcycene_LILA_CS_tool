export type TicketStatus =
  | 'open'
  | 'waiting on us'
  | 'waiting on warehouse'
  | 'waiting on customer'
  | 'escalated'
  | 'resolved'
  | 'duplicate'
  | (string & {});

export type ReplyAuthor = 'customer' | 'us';

export interface Ticket {
  ticket_id: string;
  opened: string; // YYYY-MM-DD
  customer: string;
  country: string;
  delivered: string; // YYYY-MM-DD
  firmware: string;
  issue: string;
  status: TicketStatus;
  last_reply_from: ReplyAuthor;
  last_reply_date: string; // YYYY-MM-DD
  notes: string;
  duplicateOf?: string;
}

export type PriorityTier =
  | 'P0 · Act Now'
  | 'P1 · High'
  | 'P2 · Today'
  | 'P3 · Low';

export type IssueCategory =
  | 'Firmware v2.4.1'
  | 'Carrier Damage'
  | 'Fulfillment Stall'
  | 'Refund / Return'
  | 'Diagnostic Check'
  | 'Setup / Onboarding'
  | 'Sales / Delight'
  | 'General Support';

export type OwnerBadge =
  | 'Needs Manager'
  | 'Firmware / Wei'
  | 'Warehouse'
  | 'Support';

export type SlaStatus =
  | 'overdue'
  | 'due_today'
  | 'ok'
  | 'internal_wait'
  | 'closed';

export interface SlaState {
  status: SlaStatus;
  dueDate: string | null;
  overdueBusinessDays: number;
  label: string;
}

export type PolicyWindowType = 'carrier_claim' | 'refund' | 'none';

export interface PolicyWindow {
  type: PolicyWindowType;
  elapsedDays: number;
  limitDays: number;
  daysRemaining: number | null;
  deadlineDate: string | null;
  eligible: boolean | null;
  statusLabel: string;
}

export interface InternalStall {
  active: boolean;
  elapsedCalendarDays: number;
  sinceDate: string | null;
  label: string | null;
}

export interface EvaluatedTicket {
  ticket: Ticket;
  tier: PriorityTier;
  score: number;
  reasons: string[];
  issueCategory: IssueCategory;
  owners: OwnerBadge[];
  primaryOwner: OwnerBadge;
  slaState: SlaState;
  policyWindow: PolicyWindow;
  refundWindowEndDate: string | null;
  refundDaysRemaining: number | null;
  internalStall: InternalStall;
  isFirmwareV241Halt: boolean;
  isRepeatCustomer: boolean;
  relatedTicketIds: string[];
}
