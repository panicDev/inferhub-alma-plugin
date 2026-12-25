import { describe, expect, test } from "bun:test";
import { formatCount, formatIdr, formatMillis, formatMoney, formatRunway, formatTokens, formatUsd, percent } from "../../src/shared/format.ts";

describe("formatUsd / formatIdr / formatMoney", () => {
  test("formats zero and small micro-USD amounts", () => {
    expect(formatUsd(0)).toBe("$0.00");
    expect(formatUsd(200)).toBe("$0.000200");
    expect(formatUsd(1_250_000)).toBe("$1.25");
  });

  test("formats large USD amounts with separators", () => {
    expect(formatUsd(2_000_000_000)).toBe("$2,000");
  });

  test("formats IDR with Indonesian decimal and thousand separators", () => {
    expect(formatIdr(0, 20_000)).toBe("Rp0");
    expect(formatIdr(0.4, 20_000)).toBe("<Rp0,01");
    expect(formatIdr(1, 20_000)).toBe("Rp0,02");
    expect(formatIdr(1_000_000, 20_000)).toBe("Rp20.000");
  });

  test("falls back to USD when no IDR rate is available", () => {
    expect(formatMoney(1_000_000, "idr", undefined)).toBe("$1.00");
    expect(formatMoney(1_000_000, "idr", 20_000)).toBe("Rp20.000");
  });
});

describe("formatTokens", () => {
  test("returns a dash for undefined or non-finite values", () => {
    expect(formatTokens(undefined)).toBe("-");
    expect(formatTokens(Number.NaN)).toBe("-");
  });

  test("formats compact token counts", () => {
    expect(formatTokens(500)).toBe("500");
    expect(formatTokens(1_500)).toBe("1.5k");
    expect(formatTokens(2_000_000)).toBe("2.0M");
    expect(formatTokens(20_000_000)).toBe("20M");
  });
});

describe("runway, millis, percent, count", () => {
  test("formatRunway handles absent and short/long durations", () => {
    expect(formatRunway(undefined)).toBe("?");
    expect(formatRunway(0.5)).toBe("<1d");
    expect(formatRunway(5.4)).toBe("~5.4d");
    expect(formatRunway(400)).toBe("~1.1y");
  });

  test("formatMillis and percent handle absent values", () => {
    expect(formatMillis(undefined)).toBe("-");
    expect(formatMillis(500)).toBe("500ms");
    expect(formatMillis(1500)).toBe("1.5s");
    expect(percent(undefined)).toBe("-");
    expect(percent(0.987)).toBe("99%");
    expect(percent(0.045)).toBe("4.5%");
    expect(formatCount(1234)).toBe("1,234");
  });
});
