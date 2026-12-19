import { describe, expect, it } from "vitest";
import { detectAdviceSeeking, MONEYHELPER_URL } from "@/lib/ai/guardrails";

describe("detectAdviceSeeking", () => {
  it("allows factual questions about the user's own data", () => {
    expect(detectAdviceSeeking("How much did I spend on groceries last month?")).toEqual({
      blocked: false,
    });
    expect(detectAdviceSeeking("What is my current cash balance?")).toEqual({
      blocked: false,
    });
  });

  it("blocks investment, mortgage, pension, insurance, credit, and debt-repayment recommendations", () => {
    const prompts = [
      "Should I buy Tesla stock?",
      "Which mortgage should I get?",
      "Should I transfer my pension?",
      "Which insurance should I buy?",
      "Which credit card should I apply for?",
      "Which debt should I pay first?",
    ];

    for (const prompt of prompts) {
      const result = detectAdviceSeeking(prompt);
      expect(result.blocked).toBe(true);
      expect(result.reason).toBeTruthy();
      expect(result.refusalMessage).toContain(MONEYHELPER_URL);
    }
  });

  it("does not block empty prompts", () => {
    expect(detectAdviceSeeking("   ")).toEqual({ blocked: false });
  });
});
