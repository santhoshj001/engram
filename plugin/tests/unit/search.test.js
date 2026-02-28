import { describe, it, expect, vi, beforeEach } from "vitest";
import { formatRelativeDate, formatScore } from "../../scripts/search.js";

describe("formatRelativeDate", () => {
  it("returns 'unknown' for null/undefined", () => {
    expect(formatRelativeDate(null)).toBe("unknown");
    expect(formatRelativeDate(undefined)).toBe("unknown");
  });

  it("returns 'just now' for less than 1 hour ago", () => {
    const now = Math.floor(Date.now() / 1000) - 60; // 1 minute ago
    expect(formatRelativeDate(now)).toBe("just now");
  });

  it("returns hours for 1-23 hours ago", () => {
    const twoHoursAgo = Math.floor(Date.now() / 1000) - 7200;
    expect(formatRelativeDate(twoHoursAgo)).toBe("2h ago");
  });

  it("returns days for 1-6 days ago", () => {
    const threeDaysAgo = Math.floor(Date.now() / 1000) - 3 * 86400;
    expect(formatRelativeDate(threeDaysAgo)).toBe("3d ago");
  });

  it("returns date string for 7+ days ago", () => {
    const twoWeeksAgo = Math.floor(Date.now() / 1000) - 14 * 86400;
    const result = formatRelativeDate(twoWeeksAgo);
    // Should be a localized date string, not relative
    expect(result).not.toContain("ago");
    expect(result).not.toBe("unknown");
  });
});

describe("formatScore", () => {
  it("returns 100 for distance 0", () => {
    expect(formatScore(0)).toBe(100);
  });

  it("returns 0 for distance 2", () => {
    expect(formatScore(2)).toBe(0);
  });

  it("returns 75 for distance 0.5", () => {
    expect(formatScore(0.5)).toBe(75);
  });

  it("never goes below 0", () => {
    expect(formatScore(10)).toBe(0);
  });
});

describe("runSearch", () => {
  it("returns { results, query } object", async () => {
    // Mock the DB and embedder modules so we don't need real infrastructure
    vi.mock("../../scripts/db.js", () => ({
      searchSessions: vi.fn(() => [
        {
          id: "abc-123",
          cwd: "/my/project",
          title: "Redis Caching",
          summary: "Set up Redis",
          tags: JSON.stringify(["redis", "cache"]),
          turn_count: 5,
          indexed_at: Math.floor(Date.now() / 1000) - 3600,
          transcript_path: "/tmp/fake.jsonl",
          transcript_exists: 0,
          distance: 0.5,
        },
      ]),
      getStats: vi.fn(() => ({ count: 1, lastIndexed: null, dbPath: "/tmp/test.db" })),
    }));

    vi.mock("@huggingface/transformers", () => ({
      pipeline: vi.fn(() => async (text, opts) => ({ data: new Float32Array(768).fill(0.1) })),
    }));

    const { runSearch } = await import("../../scripts/search.js");
    const result = await runSearch("redis caching", 5);

    expect(result).toHaveProperty("results");
    expect(result).toHaveProperty("query");
    expect(result.query).toBe("redis caching");
    expect(Array.isArray(result.results)).toBe(true);
    expect(result.results.length).toBeGreaterThan(0);
    expect(result.results[0]).toHaveProperty("id", "abc-123");
  });
});
