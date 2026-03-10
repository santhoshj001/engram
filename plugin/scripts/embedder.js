// scripts/embedder.js
// Shared ONNX embedder singleton for Engram.
// Imported by both indexer.js and search.js so the model is loaded once.

let _embedder = null;

export async function getEmbedder() {
  if (_embedder) return _embedder;
  const { pipeline } = await import("@huggingface/transformers");
  const TIMEOUT_MS = 30_000;
  let timeoutId;
  const timeout = new Promise((_, reject) =>
    timeoutId = setTimeout(() => reject(new Error(
      "Embedder load timed out after 30s. The model may still be downloading (~600MB). Try again in a few minutes."
    )), TIMEOUT_MS)
  );
  try {
    _embedder = await Promise.race([
      pipeline("feature-extraction", "Xenova/gte-base", { dtype: "fp32" }),
      timeout,
    ]);
    return _embedder;
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
}

export async function generateEmbedding(text) {
  const embedder = await getEmbedder();
  const output = await embedder(text, { pooling: "mean", normalize: true });
  return Array.from(output.data);
}
