import { test, expect } from "@playwright/test";
import { mkdir } from "node:fs/promises";
test("camera capture and no-face retry are connected to the real model", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["camera"]);
  await page.goto("/");
  await page.getByRole("button", { name: "Check in with a selfie" }).click();
  await expect(
    page.getByRole("button", { name: "Take a selfie", exact: true }),
  ).toBeEnabled({ timeout: 30000 });
  await page
    .getByRole("button", { name: "Take a selfie", exact: true })
    .click();
  await expect(page.getByText(/No clear face found/)).toBeVisible({
    timeout: 30000,
  });
  await expect(
    page.getByRole("button", { name: "Take a selfie", exact: true }),
  ).toBeEnabled();
  await page
    .getByRole("button", { name: "I’ll choose my mood instead" })
    .click();
  await expect(page.getByRole("radio")).toHaveCount(5);
});
test("manual check-in, recommendations, bookmarks, timer and reset", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await expect(
    page.getByText("Meet yourself where you are today."),
  ).toBeVisible();
  await mkdir("artifacts", { recursive: true });
  await page.screenshot({ path: "artifacts/home-phone.png" });
  await page.getByRole("button", { name: /Or choose your mood/ }).click();
  await page.getByRole("radio", { name: /Tense/ }).click();
  await expect(page.getByTestId("checkin-suggestions")).toBeVisible();
  await expect(
    page
      .getByTestId("checkin-suggestions")
      .getByRole("button", { name: "Open Find a softer pace, 2 minutes" }),
  ).toBeVisible();
  await page.getByRole("tab", { name: "Today", exact: true }).click();
  await expect(page.getByText("For tense moments")).toBeVisible();
  await page
    .getByRole("button", { name: "Save Find a softer pace", exact: true })
    .click();
  await page.getByRole("tab", { name: "Saved", exact: true }).click();
  await page
    .getByRole("button", { name: "Open Find a softer pace, 2 minutes" })
    .click();
  await page.getByRole("button", { name: "Start my moment" }).click();
  await expect(page.getByRole("button", { name: "Pause timer" })).toBeVisible();
  await page.getByRole("button", { name: "Pause timer" }).click();
  await expect(
    page.getByRole("button", { name: "Resume timer" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Finish activity" }).click();
  await expect(page.getByText("A little time, well spent.")).toBeVisible();
  await page.getByRole("button", { name: "Back to my day" }).click();
  await page.reload();
  await page.getByRole("tab", { name: "Saved", exact: true }).click();
  await expect(page.getByText("Find a softer pace")).toBeVisible();
  await page.getByRole("tab", { name: "You", exact: true }).click();
  await expect(page.getByText("1", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Open Account & Data" }).click();
  await page
    .getByRole("button", { name: "Reset local check-ins, journal & saved data" })
    .click();
  await page.getByRole("button", { name: "Yes, reset my local data" }).click();
  await page.getByRole("button", { name: "Go back" }).click();
  await page.getByRole("tab", { name: "You", exact: true }).click();
  await expect(page.getByText("0", { exact: true }).first()).toBeVisible();
  await page.getByRole("tab", { name: "Saved", exact: true }).click();
  await expect(page.getByText("Nothing saved yet.")).toBeVisible();
  expect(errors).toEqual([]);
});

test("neutral, sad and angry outputs lead to distinct, immediately visible activities", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["camera"]);
  for (const scenario of [
    {
      expression: "neutral",
      title: "Neutral-looking, not necessarily calm.",
      mood: "Low",
      activity: "Open Take the scenic route, 10 minutes",
    },
    {
      expression: "sad",
      title: "We noticed a downturned expression.",
      mood: "Low",
      activity: "Open One song, all yours, 4 minutes",
    },
    {
      expression: "angry",
      title: "We noticed a tense expression.",
      mood: "Tense",
      activity: "Open Unfold your day, 3 minutes",
    },
  ]) {
    await page.goto("/");
    await page.getByRole("button", { name: "Check in with a selfie" }).click();
    await expect(
      page.getByRole("button", { name: "Take a selfie", exact: true }),
    ).toBeEnabled({ timeout: 30000 });
    // Deliberately stub only classifier output to test result routing. Separate
    // detector tests run the real model on actual image fixtures offline.
    const frame = page
      .frames()
      .find((frame) => frame.parentFrame() === page.mainFrame())!;
    await frame.evaluate((expression) => {
      (window as any).analyzePhoto = (request: any) => {
        const scores = Object.fromEntries(
          [
            "neutral",
            "happy",
            "sad",
            "angry",
            "fearful",
            "disgusted",
            "surprised",
          ].map((label) => [label, label === expression ? 0.94 : 0.01]),
        );
        window.parent.postMessage(
          JSON.stringify({
            channel: "moxie-detector",
            type: "result",
            id: request.id,
            scores,
            consistent: true,
          }),
          "*",
        );
      };
    }, scenario.expression);
    await page
      .getByRole("button", { name: "Take a selfie", exact: true })
      .click();
    await expect(page.getByText(scenario.title)).toBeVisible();
    await expect(page.getByRole("radio", { checked: true })).toHaveCount(1);
    await expect(page.getByTestId("checkin-suggestions")).toBeVisible();
    await expect(page.getByText("94%", { exact: true })).toBeVisible();
    await page.getByRole("radio", { name: new RegExp(scenario.mood) }).click();
    await expect(
      page
        .getByTestId("checkin-suggestions")
        .getByRole("button", { name: scenario.activity }),
    ).toBeVisible();
    await expect(page.getByText(/Blended with your input:/)).toBeVisible();
    if (scenario.expression === "angry")
      await page.screenshot({
        path: "artifacts/updated-expression-results.png",
      });
  }
});
test("activity filters and camera-free fallback work on a small phone", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/");
  await page.getByRole("tab", { name: "Discover", exact: true }).click();
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await expect(page.getByRole("button", { name: /^Open / })).toHaveCount(2);
  await page.screenshot({ path: "artifacts/discover-small-phone.png" });
  await page.getByRole("tab", { name: "Today", exact: true }).click();
  await page.getByRole("button", { name: "Check in with a selfie" }).click();
  await expect(page.getByText("Your camera, your choice.")).toBeVisible();
  await page
    .getByRole("button", { name: "I’ll choose my mood instead" })
    .click();
  await expect(page.getByRole("radio")).toHaveCount(5);
  await page.screenshot({ path: "artifacts/checkin-small-phone.png" });
});
