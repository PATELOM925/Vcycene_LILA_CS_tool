const MS_PER_DAY = 86_400_000;

const MONTH_MAP: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
};

const SHORT_MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

const SHORT_WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/**
 * Pure UTC date-only (YYYY-MM-DD) calendar and business-day clock.
 */
export class DateClock {
  static parseIso(iso: string): Date {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d));
  }

  static formatIso(date: Date): string {
    const y = date.getUTCFullYear();
    const m = String(date.getUTCMonth() + 1).padStart(2, '0');
    const d = String(date.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  static diffCalendarDays(fromIso: string, toIso: string): number {
    return Math.round(
      (DateClock.parseIso(toIso).getTime() - DateClock.parseIso(fromIso).getTime()) /
        MS_PER_DAY,
    );
  }

  static addCalendarDays(iso: string, days: number): string {
    const d = DateClock.parseIso(iso);
    d.setUTCDate(d.getUTCDate() + days);
    return DateClock.formatIso(d);
  }

  static formatShort(iso: string, includeWeekday = false): string {
    const d = DateClock.parseIso(iso);
    const label = `${SHORT_MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
    return includeWeekday ? `${SHORT_WEEKDAYS[d.getUTCDay()]} ${label}` : label;
  }

  static formatTimestamp(iso: string): string {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return iso;
    const day = date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    const time = date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
    return `${day} · ${time}`;
  }

  static isWeekend(date: Date): boolean {
    const day = date.getUTCDay();
    return day === 0 || day === 6;
  }

  static nextBusinessDay(iso: string): string {
    const d = DateClock.parseIso(iso);
    do {
      d.setUTCDate(d.getUTCDate() + 1);
    } while (DateClock.isWeekend(d));
    return DateClock.formatIso(d);
  }

  static businessDaysBetween(fromIso: string, toIso: string): number {
    if (toIso <= fromIso) return 0;
    const cursor = DateClock.parseIso(fromIso);
    const end = DateClock.parseIso(toIso).getTime();
    let count = 0;
    while (cursor.getTime() < end) {
      cursor.setUTCDate(cursor.getUTCDate() + 1);
      if (!DateClock.isWeekend(cursor)) count++;
    }
    return count;
  }

  static extractMentionedDate(text: string, year: string): string | null {
    const match = text.match(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+(\d{1,2})\b/i);
    if (!match) return null;
    const month = MONTH_MAP[match[1].toLowerCase()];
    const day = Number(match[2]);
    if (!month || day < 1 || day > 31) return null;
    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }
}

export const formatShortDate = DateClock.formatShort;
export const nextBusinessDay = DateClock.nextBusinessDay;
