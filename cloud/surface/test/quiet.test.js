// School hours and the /api/now cache time that follows them (util.js schoolHours, viewer.js nowTtl).
import { describe, expect, it } from "vitest";
import { schoolHours } from "../src/util.js";
import { nowTtl } from "../src/viewer.js";

const at = (iso) => Math.floor(Date.parse(iso) / 1000);

describe("school hours, New York time", () => {
  it("a weekday in class time is school hours", () => {
    expect(schoolHours(at("2026-12-08T09:30:00-05:00"))).toBe(true);   // Tuesday 9:30
    expect(schoolHours(at("2026-12-11T16:59:00-05:00"))).toBe(true);   // Friday 16:59
  });
  it("night, early morning and weekends are not", () => {
    expect(schoolHours(at("2026-12-08T23:00:00-05:00"))).toBe(false);  // Tuesday night
    expect(schoolHours(at("2026-12-08T06:59:00-05:00"))).toBe(false);  // before 7
    expect(schoolHours(at("2026-12-12T11:00:00-05:00"))).toBe(false);  // Saturday
    expect(schoolHours(at("2026-12-13T11:00:00-05:00"))).toBe(false);  // Sunday
  });
  it("uses the school's clock, not UTC: 02:00 UTC Tuesday is Monday 21:00 in New York", () => {
    expect(schoolHours(at("2026-12-08T02:00:00Z"))).toBe(false);
    expect(schoolHours(at("2026-12-08T14:00:00Z"))).toBe(true);        // 9:00 in New York
  });
  it("summer time too: 12:00 UTC in June is 8:00 in New York", () => {
    expect(schoolHours(at("2026-06-09T12:00:00Z"))).toBe(true);
    expect(schoolHours(at("2026-06-09T10:30:00Z"))).toBe(false);       // 6:30
  });
});

describe("/api/now cache time", () => {
  it("10 s in school hours, 30 s outside them", () => {
    expect(nowTtl(at("2026-12-08T10:00:00-05:00"))).toBe(10);
    expect(nowTtl(at("2026-12-08T22:00:00-05:00"))).toBe(30);
  });
});
