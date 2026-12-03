import { describe, expect, it } from "vitest";
import { meetsMinimumAge } from "@/lib/age-verification";

describe("minimum age of 13", () => {
  const today = new Date("2026-12-03T01:20:00Z");

  it("accepts someone on their 13th birthday", () => {
    expect(meetsMinimumAge("2013-12-03", today)).toBe(true);
  });
  it("rejects someone one day short of 13", () => {
    expect(meetsMinimumAge("2013-12-04", today)).toBe(false);
  });
  it("accepts ages 13 through 17", () => {
    for (const year of [2013, 2012, 2011, 2010, 2009]) {
      expect(meetsMinimumAge(`${year}-12-03`, today)).toBe(true);
    }
  });
  it("rejects impossible dates, malformed dates and future births", () => {
    for (const date of ["", "2013-02-29", "2013-04-31", "2013-13-01", "2013-00-01", "2013-12-00", "2013-1-1", "2027-01-01"]) {
      expect(meetsMinimumAge(date, today)).toBe(false);
    }
  });
  it("uses the UTC calendar day, regardless of time-zone offset", () => {
    expect(meetsMinimumAge("2013-12-03", new Date("2026-12-02T20:00:00-05:00"))).toBe(true);
    expect(meetsMinimumAge("2013-12-03", new Date("2026-12-03T00:00:00+08:00"))).toBe(false);
  });
  it("handles leap-day birthdays without accepting early", () => {
    expect(meetsMinimumAge("2012-02-29", new Date("2025-02-28T12:00:00Z"))).toBe(false);
    expect(meetsMinimumAge("2012-02-29", new Date("2025-03-01T00:00:00Z"))).toBe(true);
  });
});