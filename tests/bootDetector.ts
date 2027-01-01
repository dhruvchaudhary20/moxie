import type { Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { detectorHtml } from "../src/generated/detector";
export async function bootDetector(page: Page) {
  const files: Record<string, Buffer> = {
    wasm: await readFile("assets/models/runtime.bin"),
    emotion: await readFile("assets/models/emotion.bin"),
  };
  await page.exposeFunction(
    "readTestModelChunk",
    (name: string, offset: number) => {
      if (!files[name] || !Number.isSafeInteger(offset) || offset < 0)
        throw new Error("Invalid asset request");
      const bytes = files[name];
      return {
        type: "asset-chunk",
        name,
        offset,
        total: bytes.length,
        data: bytes.subarray(offset, offset + 192 * 1024).toString("base64"),
      };
    },
  );
  await page.evaluate((html) => {
    (window as any).detectorMessages = [];
    const frame = document.createElement("iframe");
    frame.id = "test-detector";
    frame.sandbox.add("allow-scripts");
    window.addEventListener("message", async (event) => {
      if (event.source !== frame.contentWindow) return;
      try {
        const message = JSON.parse(event.data);
        if (message.type === "asset-request") {
          const chunk = await (window as any).readTestModelChunk(
            message.name,
            message.offset,
          );
          frame.contentWindow!.postMessage(JSON.stringify(chunk), "*");
        } else (window as any).detectorMessages.push(message);
      } catch (error) {
        (window as any).detectorMessages.push({
          type: "test-error",
          message: String(error),
        });
      }
    });
    frame.srcdoc = html;
    document.body.appendChild(frame);
  }, detectorHtml);
}
