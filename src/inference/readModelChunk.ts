import {
  getInfoAsync,
  readAsStringAsync,
  EncodingType,
} from "expo-file-system/legacy";
import {
  modelUri,
  MODEL_CHUNK_SIZE,
  type ModelAssetName,
  type ModelChunk,
} from "./modelAssets";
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
  const uri = await modelUri(name);
  const info = await getInfoAsync(uri);
  if (!info.exists || info.isDirectory || offset >= info.size)
    throw new Error("Model asset is missing");
  const length = Math.min(MODEL_CHUNK_SIZE, info.size - offset);
  const data = await readAsStringAsync(uri, {
    encoding: EncodingType.Base64,
    position: offset,
    length,
  });
  return { type: "asset-chunk", name, offset, total: info.size, data };
}
