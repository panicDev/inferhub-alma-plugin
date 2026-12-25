import { describe, expect, test } from "bun:test";
import { statusText } from "../../src/plugin/status-bar.ts";
import type { StatusFacts } from "../../src/features/usage/usage-api.ts";

const facts: StatusFacts = {
  range: "today",
  fetchedAt: 0,
  balanceMicros: 800_000,
  spendMicros: 160,
  runwayDays: 35,
};

describe("statusText", () => {
  test("shows balance plus the window's actual spend", () => {
    expect(statusText(facts, "usd")).toBe("IH $0.80 · $0.000160 today");
  });

  test("converts both amounts to IDR when a rate is available", () => {
    expect(statusText(facts, "idr", 20_211)).toBe("IH Rp16.169 · Rp3 today");
  });

  test("falls back to USD without a rate and keeps the range label", () => {
    expect(statusText({ ...facts, range: "7d" }, "idr")).toBe("IH $0.80 · $0.000160 7d");
  });
});
