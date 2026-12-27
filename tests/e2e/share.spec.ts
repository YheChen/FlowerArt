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

/** Angle on the color wheel in degrees. NaN for everything that is nearly gray. */
function hueOf(r: number, g: number, b: number): number {
  const most = Math.max(r, g, b);
  const range = most - Math.min(r, g, b);
  if (range < 60) return NaN;
  const sixth = most === r ? (g - b) / range : most === g ? 2 + (b - r) / range : 4 + (r - g) / range;
  return (sixth * 60 + 360) % 360;
}

/** How much of the picture has about the hue of this color, from 0 to 1. */
async function shareOf(page: Page, hex: string): Promise<number> {
  const wanted = hueOf(parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5), 16));
  const { data, width, height } = PNG.sync.read(await picture(page).screenshot());
  let count = 0;
  for (let i = 0; i < data.length; i += 4) {
    const apart = Math.abs(hueOf(data[i], data[i + 1], data[i + 2]) - wanted);
    if (Math.min(apart, 360 - apart) < 12) count++;
  }
  return count / (width * height);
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

test("the bouquet arrives in the resolution of its sender, and the guest can change it", async ({ page, browser }) => {
  // Waits for the first picture. Before that, there is no grid.
  const columns = async (screen: Page) => Number(await screen.locator("canvas[data-ready]").getAttribute("data-columns"));
  const slider = (screen: Page) => screen.getByRole("slider", { name: "Resolution" });
  await openBuilder(page);
  await add(page, "peony");
  await expect(slider(page)).toHaveAttribute("aria-valuetext", "normal");
  const normal = await copied(page, "Copy link", /Link copied/);
  const before = await columns(page);
  await slider(page).press("End");
  await expect(slider(page)).toHaveAttribute("aria-valuetext", "highest");
  await expect.poll(() => columns(page)).toBeGreaterThan(before * 1.5);
  const highest = await copied(page, "Copy link", /Link copied/);
  // Going all the way there is one step for undo.
  await button(page, "Undo").click();
  await expect(slider(page)).toHaveAttribute("aria-valuetext", "normal");
  await expect.poll(() => columns(page)).toBe(before);

  const context = await browser.newContext({ viewport: { width: 900, height: 640 } });
  const guest = await context.newPage();
  await guest.goto(normal);
  await expect(button(guest, "Tap to unwrap")).toBeVisible();
  const usual = await columns(guest);
  await guest.goto("/");
  await guest.goto(highest);
  await expect(button(guest, "Tap to unwrap")).toBeVisible();
  expect(await columns(guest)).toBeGreaterThan(usual * 1.5);
  await button(guest, "Tap to unwrap").click();
  await button(guest, "Skip").click();

  // First the hint, and once that has done its job, the slider in its place.
  await expect(guest.getByText("Drag to turn it around.")).toBeVisible();
  await expect(slider(guest)).toBeHidden();
  await picture(guest).focus();
  for (let i = 0; i < 12; i++) await guest.keyboard.press("ArrowRight");
  await expect(slider(guest)).toHaveAttribute("aria-valuetext", "highest");
  await slider(guest).press("Home");
  await expect(slider(guest)).toHaveAttribute("aria-valuetext", "lowest");
  await expect.poll(() => columns(guest)).toBeLessThan(usual * 0.7);
  expect(guest.url()).toBe(highest);
  await context.close();
});

test("colors from the color picker reach the guest", async ({ page, browser }) => {
  const group = (name: string) => page.getByRole("group", { name, exact: true });
  const picker = (name: string) => group(name).getByLabel(/^custom color/);
  // Nothing else in this bouquet has one of these hues.
  const [turquoise, violet, blue] = ["#1fb5a8", "#7c4dff", "#2f9bff"];
  const shows = async (screen: Page, ...colors: string[]) => {
    for (const color of colors) await expect.poll(() => shareOf(screen, color), color).toBeGreaterThan(0.001);
  };
  await openBuilder(page);
  for (const flower of ["rose", "rose", "daisy"]) await add(page, flower);
  await expect(page.locator("canvas[data-ready]")).toBeVisible();
  for (const color of [turquoise, violet, blue]) expect(await shareOf(page, color), color).toBeLessThan(0.0001);

  // Two colors in one visit are one step for undo.
  await picker("Color").fill("#ff8800");
  await expect(picture(page)).toHaveAttribute("aria-label", "A bouquet of 2 red roses and 1 orange daisy");
  await picker("Color").fill(turquoise);
  await expect(picture(page)).toHaveAttribute("aria-label", "A bouquet of 2 red roses and 1 turquoise daisy");
  await button(page, "Undo").click();
  await expect(picture(page)).toHaveAttribute("aria-label", "A bouquet of 2 red roses and 1 white daisy");
  // The picker still has the color, so one click brings it back, also for another flower.
  await picker("Color").click();
  await expect(picture(page)).toHaveAttribute("aria-label", "A bouquet of 2 red roses and 1 turquoise daisy");
  await page.keyboard.press("Escape");
  await page.getByRole("radio", { name: "red rose, 2" }).check({ force: true });
  await expect(group("Color").getByRole("radio", { name: "red" })).toBeChecked();
  await picker("Color").click();
  await expect(picture(page)).toHaveAttribute("aria-label", "A bouquet of 1 red rose, 1 turquoise rose and 1 turquoise daisy");
  await page.keyboard.press("Escape");

  // Buttons take the color of the ribbon.
  await group("Ribbon").getByRole("radio", { name: "pink" }).check({ force: true });
  await expect(button(page, "Copy link")).toHaveCSS("background-color", "rgb(255, 156, 196)");
  await picker("Ribbon").fill(blue);
  await expect(button(page, "Copy link")).toHaveCSS("background-color", "rgb(47, 155, 255)");
  await picker("Paper").fill(violet);
  await expect(page.getByLabel("custom color, in use")).toHaveCount(3);
  await shows(page, turquoise, violet, blue);

  await page.reload();
  await expect(page.getByLabel("custom color, in use")).toHaveCount(3);
  const link = await copied(page, "Copy link", /Link copied/);
  const context = await browser.newContext({ viewport: { width: 900, height: 640 } });
  const guest = await context.newPage();
  await guest.goto(link);
  await expect(button(guest, "Tap to unwrap")).toBeVisible();
  await shows(guest, violet, blue);
  await button(guest, "Tap to unwrap").click();
  await button(guest, "Skip").click();
  await expect(picture(guest)).toHaveAttribute("aria-label", /1 red rose, 1 turquoise rose and 1 turquoise daisy/);
  await shows(guest, turquoise, violet, blue);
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
