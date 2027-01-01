import { test, expect, type Page } from "@playwright/test";

async function registerUser(
  page: Page,
  name: string,
  email: string,
  role = "Student",
) {
  await page.goto("/?tab=Community");
  await page.getByRole("radio", { name: role, exact: true }).click();
  await page.getByRole("textbox", { name: "Display name" }).fill(name);
  await page.getByRole("textbox", { name: "Email" }).fill(email);
  await page.getByRole("textbox", { name: "Password" }).fill("safe-pass-123");
  await page
    .getByRole("switch", { name: "Agree to Moxie community storage" })
    .click();
  await page.getByRole("button", { name: "Create Moxie account" }).click();
  await expect(page.getByText(`Hello, ${name}`)).toBeVisible();
}

test("music follows the confirmed mood and offers usable Spotify links without credentials", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Choose a mood for music" }).click();
  await page.getByRole("radio", { name: /Low/ }).click();
  await expect(page.getByText("Music for low moments.")).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Open A little comfort in Spotify" }),
  ).toBeVisible();
  await expect(
    page.getByText("Tap any direction above to open curated mixes in Spotify.", {
      exact: false,
    }),
  ).toBeVisible();
  await page.getByRole("radio", { name: /Tense/ }).click();
  await expect(page.getByText("Music for tense moments.")).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Open Turn down the pace in Spotify" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Open A little comfort in Spotify" }),
  ).toHaveCount(0);
});

test("two users invite, approve, chat, report and delete accounts", async ({
  page,
  browser,
}) => {
  const otherContext = await browser.newContext({
    baseURL: "http://127.0.0.1:4173",
    viewport: { width: 390, height: 844 },
  });
  const other = await otherContext.newPage();
  try {
    await registerUser(page, "River", "river@moxie.test");
    await registerUser(other, "Sky", "sky@moxie.test");
    await page.getByRole("tab", { name: "Peers", exact: true }).click();
    await other.getByRole("tab", { name: "Peers", exact: true }).click();
    await page.getByRole("button", { name: "Create friend invite" }).click();
    const code = await page.getByTestId("friend-invite").innerText();
    await other.getByRole("textbox", { name: "Friend invite code" }).fill(code);
    await other
      .getByRole("button", { name: "Request friend connection" })
      .click();
    await expect(other.getByText("Waiting for them to accept")).toBeVisible();
    await page.getByRole("button", { name: "Refresh community" }).click();
    await page.getByRole("button", { name: "Accept Sky" }).click();
    await page.getByRole("button", { name: "Chat with Sky" }).click();
    await page
      .getByRole("textbox", { name: "Message", exact: true })
      .fill("Want to take a short walk?");
    await page
      .getByRole("button", { name: "Send message", exact: true })
      .click();
    await other.getByRole("button", { name: "Refresh community" }).click();
    await other.getByRole("button", { name: "Chat with River" }).click();
    await expect(
      other.getByText("Want to take a short walk?", { exact: true }),
    ).toBeVisible();
    await other
      .getByRole("button", { name: "Report a concern" })
      .click();
    await other
      .getByRole("textbox", { name: "Report reason" })
      .fill("Automated test report");
    await other
      .getByRole("button", { name: "Submit report and block" })
      .click();
    await expect(
      other.getByText("Report saved and person blocked."),
    ).toBeVisible();
    await page.getByRole("button", { name: "Back to connections" }).click();
    for (const p of [page, other]) {
      await p.getByRole("button", { name: "Manage account" }).first().click();
      await p.getByRole("button", { name: "Delete my Moxie account" }).click();
      await p
        .getByRole("button", { name: "Permanently delete account" })
        .click();
      await expect(
        p.getByText("Your Moxie account has been deleted."),
      ).toBeVisible();
    }
  } finally {
    await otherContext.close();
  }
});
