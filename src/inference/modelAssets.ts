import { Asset } from "expo-asset";
export type ModelAssetName = "wasm" | "emotion";
export type ModelChunk = {
  type: "asset-chunk";
  name: ModelAssetName;
  offset: number;
  total: number;
  data: string;
};
// Metro requires literal require calls for bundled binary assets.
/* eslint-disable @typescript-eslint/no-require-imports */
export const modelModules = {
  wasm: require("../../assets/models/runtime.bin"),
  emotion: require("../../assets/models/emotion.bin"),
};
const downloads = new Map<ModelAssetName, Promise<string>>();
export function modelUri(name: ModelAssetName): Promise<string> {
  let promise = downloads.get(name);
  if (!promise) {
    promise = Asset.fromModule(modelModules[name])
      .downloadAsync()
      .then((asset) => asset.localUri ?? asset.uri);
    downloads.set(name, promise);
    promise.catch(() => downloads.delete(name));
  }
  return promise;
}
export const MODEL_CHUNK_SIZE = 192 * 1024;
