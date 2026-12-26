import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { PNG } from "pngjs";

/** Small windows, because tests draw without a GPU. */
test.use({ viewport: { width: 1100, height: 640 }, permissions: ["clipboard-read", "clipboard-write"] });

const picture = (page: Page) => page.getByRole("img");
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
/** The name of these buttons also says how many of the flower there are. */
const add = (page: Page, flower: string) => page.getByRole("button", { name: new RegExp(`^Add ${flower}`) }).click();

async function openBuilder(page: Page): Promise<void> {
  await page.goto("/make");
  await expect(picture(page)).toHaveAttribute("aria-label", "An empty bouquet");
}

async function copied(page: Page, name: string, status: RegExp): Promise<string> {
  await button(page, name).click();
  await expect(page.getByRole("status").filter({ hasText: status })).toBeVisible();
  return page.evaluate(() => navigator.clipboard.readText());
}

test("a bouquet travels in its link to a clean browser", async ({ page, browser }) => {
  await openBuilder(page);
  await expect(page.getByText("Add a flower first.")).toBeVisible();
  for (const flower of ["rose", "rose", "lily", "lavender"]) await add(page, flower);
  await page.getByRole("radio", { name: "white", exact: true }).check({ force: true });
  await page.getByRole("radio", { name: "sage" }).check({ force: true });
  await page.getByRole("radio", { name: "gold" }).check({ force: true });
  await page.getByRole("checkbox", { name: "fern" }).check();
  await page.getByLabel("To", { exact: true }).fill("Amy");
  await page.getByLabel("From", { exact: true }).fill("Leo & Zoë");
  await page.getByLabel("Message").fill("Happy birthday!\n<b>生日快乐</b> 🌷");
  const flowers = "A bouquet of 2 red roses, 1 pink lily and 1 white lavender sprig, with fern";
  await expect(picture(page)).toHaveAttribute("aria-label", flowers);
  const link = await copied(page, "Copy link", /Link copied/);
  expect(link).toMatch(/\/b#[\w-]+$/);

  // A new context has no storage, no cookies and no cache. Every request it makes is written down.
  const context = await browser.newContext({ viewport: { width: 900, height: 640 } });
  const guest = await context.newPage();
  const requests: string[] = [];
  guest.on("request", (request) => requests.push(request.url() + (request.postData() ?? "")));
  await guest.goto(link);
  await expect(guest).toHaveTitle("Someone sent you flowers");
  await expect(guest.getByRole("heading", { name: "For Amy" })).toBeVisible();
  // Nothing gives the flowers or the letter away before the parcel is open.
  await expect(picture(guest)).toHaveAttribute("aria-label", "A closed parcel");
  await expect(guest.getByText("Drag to turn it around")).toBeHidden();

  await button(guest, "Tap to unwrap").click();
  await expect(button(guest, "Skip")).toBeVisible();
  await expect(guest.getByText("Drag to turn it around. There is something on the back.")).toBeVisible({ timeout: 25_000 });
  await expect(picture(guest)).toHaveAttribute("aria-label", new RegExp(`^${flowers}\\.`));

  await button(guest, "Read the letter").click();
  const letter = guest.getByRole("dialog", { name: "The letter" });
  await expect(letter).toContainText("To Amy");
  await expect(letter).toContainText("From Leo & Zoë");
  // The markup in the message stays text.
  await expect(letter.getByText("<b>生日快乐</b> 🌷")).toBeVisible();
  await expect(letter.locator("b")).toHaveCount(0);
  await guest.keyboard.press("Escape");
  await expect(letter).toBeHidden();

  // Twelve steps of 15 degrees show the back, and the hint has done its job.
  await picture(guest).focus();
  for (let i = 0; i < 12; i++) await guest.keyboard.press("ArrowRight");
  await expect(guest.getByText("Drag to turn it around")).toBeHidden();

  // The part behind the "#" never leaves the browser.
  const payload = link.split("#")[1];
  for (const request of requests) expect(request).not.toContain(payload);
  await context.close();
});

test("the draft is still there after a reload, and undo takes steps back", async ({ page }) => {
  await openBuilder(page);
  await add(page, "daisy");
  await button(page, "Surprise me").click();
  await expect(picture(page)).not.toHaveAttribute("aria-label", "A bouquet of 1 white daisy");
  await button(page, "Undo").click();
  await expect(picture(page)).toHaveAttribute("aria-label", "A bouquet of 1 white daisy");
  await page.getByLabel("Message").fill("Remember me");
  await page.reload();
  await expect(picture(page)).toHaveAttribute("aria-label", "A bouquet of 1 white daisy");
  await expect(page.getByLabel("Message")).toHaveValue("Remember me");
  await add(page, "tulip");
  await page.keyboard.press("ControlOrMeta+z");
  await expect(picture(page)).toHaveAttribute("aria-label", "A bouquet of 1 white daisy");
});

test("the bouquet can be copied as text and saved as a picture", async ({ page }) => {
  await openBuilder(page);
  for (const flower of ["peony", "rose", "tulip"]) await add(page, flower);
  await page.getByLabel("Message").fill("Hello there");

  const text = await copied(page, "Copy as text", /^Copied/);
  const [art, ...letter] = text.split("\n\n");
  expect(letter.join("\n\n")).toBe("Hello there");
  const lines = art.split("\n");
  expect(lines.length).toBeGreaterThan(24);
  for (const line of lines) expect(line.length).toBeLessThanOrEqual(64);
  expect(art).toMatch(/^[ -~\n]+$/);

  const download = page.waitForEvent("download");
  await button(page, "Download PNG").click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("ascii-bouquet.png");
  const image = PNG.sync.read(readFileSync(await file.path()));
  expect([image.width, image.height]).toEqual([1560, 1872]);
  let lit = 0;
  for (let i = 0; i < image.data.length; i += 4) if (image.data[i] > 120) lit++;
  expect(lit / (image.width * image.height)).toBeGreaterThan(0.03);
});

test("a damaged link shows a way on", async ({ page }) => {
  await page.goto("/b#this-is-no-bouquet");
  await expect(page.getByRole("heading")).toHaveText("This bouquet did not arrive");
  await page.getByRole("link", { name: "Make a bouquet" }).click();
  await expect(page).toHaveURL(/\/make$/);
  await page.goto("/b");
  await expect(page.getByRole("heading")).toHaveText("There is no bouquet in this link");
});
