export interface UkKeyDate {
  id: string;
  label: string;
  date: string;
}

function parseUtcDate(iso: string): Date {
  return new Date(`${iso.slice(0, 10)}T00:00:00Z`);
}

function formatUtcDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function ymd(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function onOrAfter(fromDate: string, candidate: string): boolean {
  return candidate >= fromDate.slice(0, 10);
}

/** Next ISA tax-year end (5 April), inclusive of fromDate. */
export function nextIsaYearEnd(fromDate: string): string {
  const from = fromDate.slice(0, 10);
  const year = parseUtcDate(from).getUTCFullYear();
  const thisYearEnd = ymd(year, 4, 5);
  if (onOrAfter(from, thisYearEnd)) return thisYearEnd;
  return ymd(year + 1, 4, 5);
}

/**
 * Next Self Assessment online filing deadline (31 January), inclusive of fromDate.
 * Paper deadline (31 October) is listed separately in upcomingUkKeyDates.
 */
export function nextSelfAssessmentDeadline(fromDate: string): string {
  const from = fromDate.slice(0, 10);
  const year = parseUtcDate(from).getUTCFullYear();
  const thisYear = ymd(year, 1, 31);
  if (onOrAfter(from, thisYear)) return thisYear;
  return ymd(year + 1, 1, 31);
}

function nextOccurrence(fromDate: string, month: number, day: number): string {
  const from = fromDate.slice(0, 10);
  const year = parseUtcDate(from).getUTCFullYear();
  const thisYear = ymd(year, month, day);
  if (onOrAfter(from, thisYear)) return thisYear;
  return ymd(year + 1, month, day);
}

export function upcomingUkKeyDates(fromDate: string): UkKeyDate[] {
  const from = fromDate.slice(0, 10);

  const dates: UkKeyDate[] = [
    {
      id: "isa-year-end",
      label: "ISA allowance year end",
      date: nextIsaYearEnd(from),
    },
    {
      id: "tax-year-start",
      label: "UK tax year starts",
      date: nextOccurrence(from, 4, 6),
    },
    {
      id: "self-assessment-online",
      label: "Self Assessment online deadline",
      date: nextSelfAssessmentDeadline(from),
    },
    {
      id: "self-assessment-paper",
      label: "Self Assessment paper deadline",
      date: nextOccurrence(from, 10, 31),
    },
    {
      id: "payment-on-account-jan",
      label: "Self Assessment balancing payment / first payment on account",
      date: nextOccurrence(from, 1, 31),
    },
    {
      id: "payment-on-account-jul",
      label: "Second payment on account",
      date: nextOccurrence(from, 7, 31),
    },
  ];

  return dates
    .filter((item) => item.date >= from)
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
}

export function formatUkDate(iso: string): string {
  return parseUtcDate(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

export { formatUtcDate };
