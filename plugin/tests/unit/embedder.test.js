import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

vi.mock("@huggingface/transformers", () => ({
  pipeline: vi.fn(async () => async () => ({ data: new Float32Array(768).fill(0.1) })),
}));

describe("getEmbedder", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("clears the startup timeout once the model finishes loading", async () => {
    const clearSpy = vi.spyOn(global, "clearTimeout");
    const { getEmbedder } = await import("../../scripts/embedder.js");

    await getEmbedder();

    expect(clearSpy).toHaveBeenCalledTimes(1);
  });
});
