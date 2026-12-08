import { describe, expect, it } from 'vitest';
import sampleCsvRaw from '../data/tickets.csv?raw';
import { parseCsvRows, parseTicketsCsv } from './csv';

const SAMPLE_CSV_RAW = sampleCsvRaw;

describe('RFC-4180 CSV parser (src/lib/csv.ts)', () => {
  it('loads all 12 verbatim sample tickets cleanly', () => {
    const tickets = parseTicketsCsv(SAMPLE_CSV_RAW);
    expect(tickets).toHaveLength(12);
    expect(tickets.map((t) => t.ticket_id)).toEqual([
      'T-101',
      'T-102',
      'T-103',
      'T-104',
      'T-105',
      'T-106',
      'T-107',
      'T-108',
      'T-109',
      'T-110',
      'T-111',
      'T-112',
    ]);

    const t101 = tickets[0];
    expect(t101.customer).toBe('Maya Okafor');
    expect(t101.notes).toBe("Two earlier tickets were closed with 'restart the unit'.");

    // Trailing comma with empty notes
    const t102 = tickets[1];
    expect(t102.notes).toBe('');
  });

  it('handles quoted commas, escaped quotes, and CRLF line endings', () => {
    const csv = [
      'ticket_id,opened,customer,country,delivered,firmware,issue,status,last_reply_from,last_reply_date,notes',
      'T-201,2026-10-01,"Doe, Jane",US,2026-09-20,2.4.1,"Unit said ""error"", then stopped.",open,customer,2026-10-01,',
    ].join('\r\n');

    const rows = parseCsvRows(csv);
    expect(rows).toHaveLength(2);

    const tickets = parseTicketsCsv(csv);
    expect(tickets).toHaveLength(1);
    expect(tickets[0].customer).toBe('Doe, Jane');
    expect(tickets[0].issue).toBe('Unit said "error", then stopped.');
    expect(tickets[0].notes).toBe('');
  });

  it('deduplicates identical ticket_ids keeping the first occurrence', () => {
    const duplicated = `${SAMPLE_CSV_RAW}\nT-101,2026-10-05,Duplicate Row,US,2026-08-25,2.4.1,"Should be ignored",open,customer,2026-10-05,\n`;
    const tickets = parseTicketsCsv(duplicated);
    expect(tickets).toHaveLength(12);
    expect(tickets.find((t) => t.ticket_id === 'T-101')?.customer).toBe('Maya Okafor');
  });

  it('throws on missing required headers', () => {
    expect(() => parseTicketsCsv('ticket_id,customer\nT-1,Alice')).toThrow(
      /Missing required CSV header/,
    );
  });

  it('rejects malformed quoting (unclosed quote, trailing chars, mid-field quote) and mismatched column counts', () => {
    expect(() => parseCsvRows('a,"unclosed')).toThrow(/unclosed quoted field/i);
    expect(() => parseCsvRows('a,"quoted"extra,b')).toThrow(/after closing quote/i);
    expect(() => parseCsvRows('a,un"quoted,b')).toThrow(/inside unquoted field/i);

    const shortRow = [
      'ticket_id,opened,customer,country,delivered,firmware,issue,status,last_reply_from,last_reply_date,notes',
      'T-999,2026-10-05,Short Row,US',
    ].join('\n');
    expect(() => parseTicketsCsv(shortRow)).toThrow(/expected 11 columns, got 4/i);
  });
});
