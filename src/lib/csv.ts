import type { ReplyAuthor, Ticket } from '../types/ticket';

const REQUIRED_HEADERS = [
  'ticket_id',
  'opened',
  'customer',
  'country',
  'delivered',
  'firmware',
  'issue',
  'status',
  'last_reply_from',
  'last_reply_date',
  'notes',
] as const;

/**
 * RFC-4180 compliant CSV parser supporting:
 * - Quoted fields containing commas, escaped quotes (""), and embedded newlines
 * - CRLF (\r\n) and LF (\n) line endings
 * - Empty trailing fields (e.g. trailing comma for blank notes)
 */
export function parseCsvRows(raw: string): string[][] {
  const input = raw.replace(/^\uFEFF/, ''); // strip UTF-8 BOM if present
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  let justClosedQuote = false;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];

    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
          justClosedQuote = true;
        }
      } else {
        field += ch;
      }
    } else if (justClosedQuote) {
      if (ch === ',') {
        row.push(field);
        field = '';
        justClosedQuote = false;
      } else if (ch === '\r') {
        row.push(field);
        field = '';
        rows.push(row);
        row = [];
        justClosedQuote = false;
        if (input[i + 1] === '\n') {
          i++;
        }
      } else if (ch === '\n') {
        row.push(field);
        field = '';
        rows.push(row);
        row = [];
        justClosedQuote = false;
      } else {
        throw new Error(`Malformed CSV: unexpected character "${ch}" after closing quote`);
      }
    } else {
      if (ch === '"') {
        if (field.length > 0) {
          throw new Error('Malformed CSV: unexpected quote inside unquoted field');
        }
        inQuotes = true;
      } else if (ch === ',') {
        row.push(field);
        field = '';
      } else if (ch === '\r') {
        row.push(field);
        field = '';
        rows.push(row);
        row = [];
        if (input[i + 1] === '\n') {
          i++;
        }
      } else if (ch === '\n') {
        row.push(field);
        field = '';
        rows.push(row);
        row = [];
      } else {
        field += ch;
      }
    }
  }

  if (inQuotes) {
    throw new Error('Malformed CSV: unclosed quoted field');
  }

  // Push final field/row if non-empty
  if (justClosedQuote || field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  // Filter out completely blank lines
  return rows.filter((r) => !(r.length === 1 && r[0].trim() === ''));
}

/**
 * Parses raw tickets CSV text into deduplicated Ticket objects.
 * Later duplicate ticket_ids are skipped so the first canonical row wins.
 */
export function parseTicketsCsv(raw: string): Ticket[] {
  const rows = parseCsvRows(raw);
  if (rows.length === 0) {
    return [];
  }

  const headers = rows[0].map((h) => h.trim());
  const headerIndex = new Map<string, number>();
  headers.forEach((h, idx) => headerIndex.set(h, idx));

  for (const required of REQUIRED_HEADERS) {
    if (!headerIndex.has(required)) {
      throw new Error(`Missing required CSV header: ${required}`);
    }
  }

  const getCell = (row: string[], col: string): string => {
    const idx = headerIndex.get(col);
    if (idx === undefined || idx >= row.length) return '';
    return row[idx].trim();
  };

  const seenIds = new Set<string>();
  const tickets: Ticket[] = [];

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    if (row.length !== headers.length) {
      throw new Error(
        `Malformed CSV row ${i + 1}: expected ${headers.length} columns, got ${row.length}`,
      );
    }
    const ticketId = getCell(row, 'ticket_id');
    if (!ticketId || seenIds.has(ticketId)) {
      continue;
    }
    seenIds.add(ticketId);

    const rawAuthor = getCell(row, 'last_reply_from').toLowerCase();
    const lastReplyFrom: ReplyAuthor = rawAuthor === 'us' ? 'us' : 'customer';

    tickets.push({
      ticket_id: ticketId,
      opened: getCell(row, 'opened'),
      customer: getCell(row, 'customer'),
      country: getCell(row, 'country'),
      delivered: getCell(row, 'delivered'),
      firmware: getCell(row, 'firmware'),
      issue: getCell(row, 'issue'),
      status: getCell(row, 'status').toLowerCase(),
      last_reply_from: lastReplyFrom,
      last_reply_date: getCell(row, 'last_reply_date'),
      notes: getCell(row, 'notes'),
    });
  }

  return tickets;
}
