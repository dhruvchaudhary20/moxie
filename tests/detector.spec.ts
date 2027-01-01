import { test, expect } from "@playwright/test";
import { bootDetector } from "./bootDetector";
import { readFile } from "node:fs/promises";
test("bundled expression reader starts offline and rejects a photo without a face", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await context.setOffline(true);
  await bootDetector(page);
  await expect
    .poll(() => page.evaluate(() => (window as any).detectorMessages), {
      timeout: 30000,
    })
    .toContainEqual({ channel: "moxie-detector", type: "ready" });
  await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 320;
    canvas.height = 320;
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#fff";
    context.fillRect(0, 0, 320, 320);
    const frame = document.querySelector<HTMLIFrameElement>("#test-detector")!;
    frame.contentWindow!.postMessage(
      JSON.stringify({
        type: "analyze",
        data: canvas.toDataURL(),
        id: "blank",
      }),
      "*",
    );
  });
  await expect
    .poll(
      () =>
        page.evaluate(() =>
          (window as any).detectorMessages.find((m: any) => m.id === "blank"),
        ),
      { timeout: 30000 },
    )
    .toMatchObject({ type: "error", code: "no-face" });
});

test("a real face produces seven expression scores entirely offline", async ({
  page,
  context,
}) => {
  const photo = (await readFile("tests/fixtures/face.jpg")).toString("base64");
  await page.goto("/");
  await context.setOffline(true);
  await bootDetector(page);
  await expect
    .poll(
      () =>
        page.evaluate(() =>
          (window as any).detectorMessages.some((m: any) => m.type === "ready"),
        ),
      { timeout: 30000 },
    )
    .toBe(true);
  await page.evaluate((data) => {
    document
      .querySelector<HTMLIFrameElement>("#test-detector")!
      .contentWindow!.postMessage(
        JSON.stringify({
          type: "analyze",
          data: `data:image/jpeg;base64,${data}`,
          id: "face",
        }),
        "*",
      );
  }, photo);
  await expect
    .poll(
      () =>
        page.evaluate(() =>
          (window as any).detectorMessages.find((m: any) => m.id === "face"),
        ),
      { timeout: 30000 },
    )
    .toMatchObject({ type: "result", model: "EmotiEffNet-B2" });
  const scores = await page.evaluate(
    () =>
      (window as any).detectorMessages.find((m: any) => m.id === "face").scores,
  );
  expect(Object.keys(scores).sort()).toEqual([
    "angry",
    "disgusted",
    "fearful",
    "happy",
    "neutral",
    "sad",
    "surprised",
  ]);
  for (const score of Object.values(scores) as number[]) {
    expect(score).toBeGreaterThanOrEqual(0);
    expect(score).toBeLessThanOrEqual(1);
  }
  expect(
    (Object.values(scores) as number[]).reduce((sum, value) => sum + value, 0),
  ).toBeCloseTo(1, 4);
  // A second photo in the same engine must not reuse the first result.
  const smile = (await readFile("tests/fixtures/smile.png")).toString("base64");
  await page.evaluate((data) => {
    document
      .querySelector<HTMLIFrameElement>("#test-detector")!
      .contentWindow!.postMessage(
        JSON.stringify({
          type: "analyze",
          data: `data:image/png;base64,${data}`,
          id: "smile",
        }),
        "*",
      );
  }, smile);
  await expect
    .poll(
      () =>
        page.evaluate(() =>
          (window as any).detectorMessages.find((m: any) => m.id === "smile"),
        ),
      { timeout: 30000 },
    )
    .toMatchObject({ type: "result" });
  const second = await page.evaluate(
    () =>
      (window as any).detectorMessages.find((m: any) => m.id === "smile")
        .scores,
  );
  expect(second).not.toEqual(scores);
  expect(second.happy).toBeGreaterThan(second.neutral);
});
