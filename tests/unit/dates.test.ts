import { afterEach, describe, expect, it, vi } from "vitest";
import { localToday } from "@/lib/dates";

afterEach(() => vi.unstubAllEnvs());

describe("localToday", () => {
  it("gives the date in the local time zone, not UTC", () => {
    const now = new Date("2027-01-17T20:00:00Z");
    vi.stubEnv("TZ", "Asia/Manila");
    expect(localToday(now)).toBe("2027-01-18");
    vi.stubEnv("TZ", "America/New_York");
    expect(localToday(now)).toBe("2027-01-17");
  });

  it("pads month and day", () => {
    expect(localToday(new Date(2027, 2, 5))).toBe("2027-03-05");
  });
});
