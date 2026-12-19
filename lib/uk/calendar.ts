export interface UkKeyDate {
  date: string;
  label: string;
  detail: string;
}

function iso(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function nextOccurrence(now: Date, month: number, day: number): string {
  const year = now.getFullYear();
  const candidate = iso(year, month, day);
  const today = now.toISOString().slice(0, 10);
  return candidate >= today ? candidate : iso(year + 1, month, day);
}

export function getUpcomingUkKeyDates(from: Date = new Date(), limit = 6): UkKeyDate[] {
  const dates: UkKeyDate[] = [
    {
      date: nextOccurrence(from, 1, 31),
      label: "Self Assessment deadline",
      detail: "Online tax return and balancing payment for the previous tax year.",
    },
    {
      date: nextOccurrence(from, 4, 5),
      label: "ISA allowance deadline",
      detail: "Last day of the tax year to use this year’s ISA allowance.",
    },
    {
      date: nextOccurrence(from, 4, 6),
      label: "UK tax year starts",
      detail: "New tax year begins; allowances reset.",
    },
    {
      date: nextOccurrence(from, 7, 31),
      label: "Self Assessment payment on account",
      detail: "Second payment on account for Self Assessment, if it applies.",
    },
    {
      date: nextOccurrence(from, 10, 5),
      label: "Register for Self Assessment",
      detail: "Deadline to tell HMRC you need to file if you are new to Self Assessment.",
    },
    {
      date: nextOccurrence(from, 12, 30),
      label: "Paper Self Assessment deadline",
      detail: "Paper tax returns for the previous tax year are due.",
    },
  ];

  return dates
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, limit);
}
