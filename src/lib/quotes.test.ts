import { describe, expect, it } from "vitest";
import { brapiQuote, normalizeApiToken, quoteCacheMs, yahooQuote } from "./quotes";

describe("API token cleanup", () => {
  it("trims spaces and strips quotes pasted around the key", () => {
    expect(normalizeApiToken('  "abc123"  ')).toBe("abc123");
    expect(normalizeApiToken("'abc123'")).toBe("abc123");
    expect(normalizeApiToken("abc123")).toBe("abc123");
  });
  it("treats blank and missing keys as not configured", () => {
    expect(normalizeApiToken(null)).toBeNull();
    expect(normalizeApiToken(undefined)).toBeNull();
    expect(normalizeApiToken("   ")).toBeNull();
    expect(normalizeApiToken('""')).toBeNull();
  });
});

describe("quote cache window", () => {
  it("keeps quotes for 5 minutes while B3 is open", () => {
    expect(quoteCacheMs(new Date("2026-12-02T15:00:00Z"))).toBe(5 * 60_000); // Wed 12:00 BRT
  });
  it("keeps quotes for 30 minutes outside trading hours", () => {
    expect(quoteCacheMs(new Date("2026-12-02T23:00:00Z"))).toBe(30 * 60_000); // Wed 20:00 BRT
    expect(quoteCacheMs(new Date("2026-12-05T15:00:00Z"))).toBe(30 * 60_000); // Saturday
  });
});

describe("Yahoo Finance quote parsing", () => {
  const payload = (meta: Record<string, unknown>) => ({ chart: { result: [{ meta }] } });

  it("reads price, change, name and time", () => {
    const q = yahooQuote(
      payload({
        regularMarketPrice: 143.51,
        regularMarketChangePercent: -1.658,
        regularMarketTime: 1796159040,
        longName: "Cshg Logistica FII",
      }),
    );
    expect(q).toMatchObject({
      price: 143.51,
      changePercent: -1.658,
      name: "Cshg Logistica FII",
      source: "yahoo",
    });
    expect(q?.updatedAt).toBe(new Date(1796159040 * 1000).toISOString());
  });

  it("derives the change from the previous close when the feed omits the percentage", () => {
    const q = yahooQuote(
      payload({ regularMarketPrice: 110, chartPreviousClose: 100, shortName: "FII X" }),
    );
    expect(q?.changePercent).toBeCloseTo(10);
    expect(q?.name).toBe("FII X");
  });

  it("returns null when the payload has no usable price", () => {
    expect(yahooQuote(null)).toBeNull();
    expect(yahooQuote({ chart: { result: [] } })).toBeNull();
    expect(yahooQuote(payload({ regularMarketPrice: 0 }))).toBeNull();
  });
});

describe("brapi quote parsing", () => {
  it("reads the flat results payload", () => {
    const q = brapiQuote({
      results: [
        {
          symbol: "HGLG11",
          regularMarketPrice: 143.51,
          regularMarketChangePercent: -1.65,
          longName: "Patria Log FII",
          regularMarketTime: "2026-12-01T21:30:30.000Z",
        },
      ],
    });
    expect(q).toMatchObject({
      price: 143.51,
      changePercent: -1.65,
      name: "Patria Log FII",
      source: "brapi",
    });
  });
  it("returns null when the ticker has no quote", () => {
    expect(brapiQuote({ results: [] })).toBeNull();
    expect(brapiQuote({ error: true })).toBeNull();
  });
});
