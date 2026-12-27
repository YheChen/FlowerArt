import { AxeBuilder } from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { encode } from "../../lib/bouquet/codec";
import type { Bouquet } from "../../lib/bouquet/types";
import { LONG_MESSAGE } from "../long-message";

const GIFT: Bouquet = {
  v: 1,
  seed: 7,
  stems: [
    { f: 1, c: 1 },
    { f: 2, c: 2 },
    { f: 4, c: 3 },
  ],
  greens: ["fern"],
  paper: 1,
  ribbon: 1,
  to: "Amy",
  from: "Leo",
  message: LONG_MESSAGE,
};
const link = `/b#${encode(GIFT)}`;

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

/** Next.js loads the builder ahead of time. Chromium remarks on that when nobody opens it within a few seconds. */
const LOADED_AHEAD = /was preloaded using link preload but not used/;

/** Collects everything a browser would complain about. */
function complaints(page: Page): string[] {
  const list: string[] = [];
  page.on("console", (message) => {
    if (message.type() !== "error" && message.type() !== "warning") return;
    if (!LOADED_AHEAD.test(message.text())) list.push(`${message.type()}: ${message.text()}`);
  });
  page.on("pageerror", (error) => list.push(`uncaught: ${error.message}`));
  page.on("response", (response) => {
    if (response.status() >= 400) list.push(`${response.status()}: ${response.url()}`);
  });
  return list;
}

/** Things to press that are smaller than 44 pixels. Hidden inputs count as big as the label around them. */
function smallTargets(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const small: string[] = [];
    for (const element of document.querySelectorAll<HTMLElement>("a, button, input, select, textarea")) {
      const target = element.matches("[type=radio], [type=checkbox], [type=color]") ? (element.closest("label") ?? element) : element;
      const { width, height } = target.getBoundingClientRect();
      if (width === 0) continue;
      if (width < 44 || height < 44) small.push(`${target.textContent || target.tagName} ${Math.round(width)}x${Math.round(height)}`);
      // Safari makes a menu that it draws itself 25 pixels high, whatever the page says. Chromium would not show that.
      if (element.matches("select") && getComputedStyle(element).appearance !== "none") small.push("a menu that Safari draws itself");
    }
    return small;
  });
}

async function inspect(page: Page, screen: string): Promise<void> {
  const sideways = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(sideways, `${screen} scrolls sideways`).toBe(0);
  expect(await smallTargets(page), `${screen} has small targets`).toEqual([]);
  const { violations } = await new AxeBuilder({ page }).analyze();
  const problems: string[] = [];
  for (const { id, nodes } of violations) for (const node of nodes) problems.push(`${id}: ${node.html.slice(0, 120)}`);
  expect(problems, `axe on ${screen}`).toEqual([]);
}

for (const [device, viewport] of Object.entries({
  "a small phone": { width: 360, height: 640 },
  "a phone held sideways": { width: 667, height: 375 },
  "a laptop": { width: 1440, height: 900 },
})) {
  test(`every screen is sound on ${device}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const problems = complaints(page);
    await page.addInitScript(() => {
      document.addEventListener("securitypolicyviolation", (event) => console.error(`blocked: ${event.violatedDirective} ${event.blockedURI}`));
    });

    await page.goto("/");
    await expect(page.getByRole("img")).toBeVisible();
    await inspect(page, "home");

    await page.getByRole("link", { name: "Make a bouquet" }).click();
    await expect(page.getByText("No flowers yet.")).toBeVisible();
    await inspect(page, "the empty builder");
    await button(page, "Surprise me").click();
    // Buttons and borders have to stay readable in the darkest color.
    await page.getByRole("group", { name: "Ribbon", exact: true }).getByLabel(/^custom color/).fill("#000001");
    await page.getByLabel("Message").fill(LONG_MESSAGE);
    await expect(button(page, "Copy link")).toBeVisible();
    await inspect(page, "the builder");

    await page.goto(link);
    await expect(button(page, "Tap to unwrap")).toBeVisible();
    await inspect(page, "the closed parcel");
    await button(page, "Tap to unwrap").click();
    await button(page, "Skip").click();
    await inspect(page, "the open parcel");
    await button(page, "Read the letter").click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await inspect(page, "the letter");
    await page.keyboard.press("Escape");
    await page.getByRole("img").focus();
    for (let i = 0; i < 12; i++) await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("slider")).toBeVisible();
    await inspect(page, "the open parcel with its slider");

    await page.goto("/b#nothing");
    await expect(page.getByRole("heading")).toHaveText("This bouquet did not arrive");
    await inspect(page, "a broken link");
    expect(problems).toEqual([]);
  });
}

/** Presses Tab until the wanted thing has the focus. Everything on the way must show that it is focused. */
async function tabTo(page: Page, name: string | RegExp): Promise<void> {
  for (let i = 0; i < 80; i++) {
    await page.keyboard.press("Tab");
    const focus = page.locator(":focus");
    if ((await focus.count()) === 0) continue;
    const shown = await focus.evaluate((element) => {
      const marked = [element, element.closest("label")];
      return marked.some((one) => one && getComputedStyle(one).outlineStyle !== "none");
    });
    expect(shown, `focus is visible on ${await focus.evaluate((element) => element.outerHTML.slice(0, 100))}`).toBe(true);
    if (await focus.and(page.getByRole("button", { name }).or(page.getByLabel(name)).or(page.getByRole("link", { name }))).count()) return;
  }
  throw new Error(`Tab never reached ${name}`);
}

test("everything works with the keyboard alone", async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 640 });
  await page.goto("/");
  await tabTo(page, "Make a bouquet");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/make$/);

  await tabTo(page, /^Add rose/);
  await page.keyboard.press("Enter");
  await tabTo(page, /^Add tulip/);
  await page.keyboard.press("Space");
  await expect(page.getByRole("img")).toHaveAttribute("aria-label", /^A bouquet of 1 red rose and 1 .+ tulip$/);
  await tabTo(page, "Remove");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("img")).toHaveAttribute("aria-label", "A bouquet of 1 red rose");
  await tabTo(page, "To");
  await page.keyboard.type("Amy");
  await tabTo(page, "Message");
  await page.keyboard.type("Hello");
  await tabTo(page, "Link to the bouquet");
  const url = await page.getByLabel("Link to the bouquet").inputValue();

  await page.goto(url);
  await tabTo(page, "Tap to unwrap");
  await page.keyboard.press("Enter");
  await tabTo(page, "Skip");
  await page.keyboard.press("Enter");
  // The open bouquet has the focus right away, so the arrow keys turn it.
  await expect(page.getByRole("img")).toBeFocused();
  await expect(page.getByText("There is something on the back.")).toBeVisible();
  for (let i = 0; i < 12; i++) await page.keyboard.press("ArrowLeft");
  await expect(page.getByText("There is something on the back.")).toBeHidden();
  await tabTo(page, "Resolution");
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("slider")).toHaveAttribute("aria-valuetext", "high");
  await tabTo(page, "Read the letter");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).toContainText("Hello");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(button(page, "Read the letter")).toBeFocused();
});

test.describe("with a finger", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test("a tap opens the parcel and a swipe turns the bouquet", async ({ page }) => {
    // Over the internet, the font arrives well after the page. A tap must not get lost in between.
    await page.route("**/*.woff2", async (route) => {
      await new Promise((done) => setTimeout(done, 500));
      await route.continue();
    });
    await page.goto(link, { waitUntil: "commit" });
    await expect(button(page, "Tap to unwrap")).toBeVisible();
    await page.touchscreen.tap(195, 400);
    await page.getByRole("button", { name: "Skip" }).tap();
    const hint = page.getByText("There is something on the back.");
    await expect(hint).toBeVisible();

    const client = await page.context().newCDPSession(page);
    const touch = (type: "touchStart" | "touchMove" | "touchEnd", ...touchPoints: { id: number; x: number; y: number }[]) =>
      client.send("Input.dispatchTouchEvent", { type, touchPoints });
    // Up and down as well, which would scroll any other page. A second finger changes nothing.
    for (let swipe = 0; swipe < 6 && (await hint.isVisible()); swipe++) {
      await touch("touchStart", { id: 1, x: 60, y: 300 });
      await touch("touchStart", { id: 1, x: 60, y: 300 }, { id: 2, x: 300, y: 600 });
      for (let i = 1; i <= 8; i++) {
        await touch("touchMove", { id: 1, x: 60 + i * 34, y: 300 + i * 20 }, { id: 2, x: 300 - i * 30, y: 600 - i * 30 });
        await page.waitForTimeout(16);
      }
      await touch("touchEnd");
      await page.waitForTimeout(100);
    }
    await expect(hint).toBeHidden();
    expect(await page.evaluate(() => [window.scrollY, window.visualViewport?.scale])).toEqual([0, 1]);
  });
});

test("nothing moves by itself with reduced motion", async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 480 });
  const moves = async () => {
    await page.goto("/");
    await page.waitForTimeout(800);
    const before = await page.getByRole("img").screenshot();
    await page.waitForTimeout(600);
    return !before.equals(await page.getByRole("img").screenshot());
  };
  expect(await moves()).toBe(true);
  await page.emulateMedia({ reducedMotion: "reduce" });
  expect(await moves()).toBe(false);
});

test("a preview in a chat shows the closed parcel and no more", async ({ request }) => {
  const page = await (await request.get("/b")).text();
  expect(page).toContain('<meta property="og:title" content="Someone sent you flowers"/>');
  const image = page.match(/<meta property="og:image" content="(https?:[^"]+)"/)?.[1];
  expect(new URL(image!).pathname).toBe("/parcel.png");
  const answer = await request.get("/parcel.png");
  expect(answer.headers()["content-type"]).toBe("image/png");
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });
  test("the page says what it needs", async ({ page }) => {
    await page.goto("/make");
    // Searching by text skips this element.
    await expect(page.locator("noscript p")).toBeVisible();
  });
});
