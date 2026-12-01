import { describe, expect, it } from "vitest";
import { formatSince } from "./format";

const now = new Date("2026-11-30T12:00:00Z");
const ago = (ms: number) => new Date(now.getTime() - ms).toISOString();
const minute = 60 * 1000;
const hour = 60 * minute;
const day = 24 * hour;

describe("formatSince", () => {
  it("handles missing and recent timestamps", () => {
    expect(formatSince(null, now)).toBe("—");
    expect(formatSince(undefined, now)).toBe("—");
    expect(formatSince(ago(10 * 1000), now)).toBe("agora");
  });

  it("uses minutes, hours and days in pt-BR", () => {
    expect(formatSince(ago(5 * minute), now)).toBe("há 5 minutos");
    expect(formatSince(ago(3 * hour), now)).toBe("há 3 horas");
    expect(formatSince(ago(2 * day), now)).toBe("anteontem");
    expect(formatSince(ago(5 * day), now)).toBe("há 5 dias");
  });

  it("falls back to months and years", () => {
    expect(formatSince(ago(60 * day), now)).toBe("há 2 meses");
    expect(formatSince(ago(800 * day), now)).toBe("há 2 anos");
  });
});
