import {
  modelUri,
  MODEL_CHUNK_SIZE,
  type ModelAssetName,
  type ModelChunk,
} from "./modelAssets";
const files = new Map<ModelAssetName, Promise<Uint8Array>>();
export async function readModelChunk(
  name: ModelAssetName,
  offset: number,
): Promise<ModelChunk> {
  if (
    !(name === "wasm" || name === "emotion") ||
    !Number.isSafeInteger(offset) ||
    offset < 0
  )
    throw new Error("Invalid model asset request");
  let promise = files.get(name);
  if (!promise) {
    promise = modelUri(name).then(async (uri) => {
      const response = await fetch(uri);
      if (!response.ok) throw new Error("Model download failed");
      return new Uint8Array(await response.arrayBuffer());
    });
    files.set(name, promise);
    promise.catch(() => files.delete(name));
  }
  const bytes = await promise;
  if (offset >= bytes.length) throw new Error("Invalid model offset");
  const chunk = bytes.subarray(offset, offset + MODEL_CHUNK_SIZE);
  let binary = "";
  for (let i = 0; i < chunk.length; i += 8192)
    binary += String.fromCharCode(...chunk.subarray(i, i + 8192));
  return {
    type: "asset-chunk",
    name,
    offset,
    total: bytes.length,
    data: btoa(binary),
  };
}
