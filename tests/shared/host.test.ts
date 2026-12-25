import { describe, expect, test } from "bun:test";
import { almaApiBase } from "../../src/shared/host.ts";

describe("almaApiBase", () => {
  test("defaults to the standard Alma port when ALMA_PORT is absent or empty", () => {
    expect(almaApiBase({})).toBe("http://127.0.0.1:23001");
    expect(almaApiBase({ ALMA_PORT: "" })).toBe("http://127.0.0.1:23001");
  });

  test("uses a configured port and pins the host to loopback", () => {
    expect(almaApiBase({ ALMA_PORT: "24000" })).toBe("http://127.0.0.1:24000");
  });

  test("rejects ports that are out of range or not integers", () => {
    expect(() => almaApiBase({ ALMA_PORT: "0" })).toThrow("Invalid ALMA_PORT");
    expect(() => almaApiBase({ ALMA_PORT: "70000" })).toThrow("Invalid ALMA_PORT");
    expect(() => almaApiBase({ ALMA_PORT: "12.5" })).toThrow("Invalid ALMA_PORT");
    expect(() => almaApiBase({ ALMA_PORT: "abc" })).toThrow("Invalid ALMA_PORT");
  });
});
