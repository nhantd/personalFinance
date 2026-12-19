import { describe, expect, it } from "vitest";
import {
  nextIsaYearEnd,
  nextSelfAssessmentDeadline,
  upcomingUkKeyDates,
} from "@/lib/uk/calendar";

describe("UK calendar", () => {
  it("returns the upcoming ISA year end", () => {
    expect(nextIsaYearEnd("2026-03-01")).toBe("2026-04-05");
    expect(nextIsaYearEnd("2026-04-05")).toBe("2026-04-05");
    expect(nextIsaYearEnd("2026-04-06")).toBe("2027-04-05");
  });

  it("returns the upcoming Self Assessment online deadline", () => {
    expect(nextSelfAssessmentDeadline("2026-01-15")).toBe("2026-01-31");
    expect(nextSelfAssessmentDeadline("2026-02-01")).toBe("2027-01-31");
  });

  it("lists upcoming key dates in order", () => {
    const dates = upcomingUkKeyDates("2026-03-01");
    expect(dates.length).toBeGreaterThan(3);
    expect(dates[0].date <= dates[dates.length - 1].date).toBe(true);
    expect(dates.some((item) => item.id === "isa-year-end")).toBe(true);
  });
});
