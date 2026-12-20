import { describe, expect, it } from "vitest";
import { getBaseCurrency } from "@/lib/finance/profile";
import type { Profile } from "@/lib/types/database";

describe("getBaseCurrency", () => {
  it("defaults to GBP when profile is missing", () => {
    expect(getBaseCurrency(null)).toBe("GBP");
  });

  it("uses the profile currency when present", () => {
    const profile = {
      id: "u1",
      display_name: "Alex",
      default_currency: "EUR",
      created_at: "2026-03-01T00:00:00Z",
    } satisfies Profile;
    expect(getBaseCurrency(profile)).toBe("EUR");
  });
});
