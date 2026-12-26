import { rmSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { encode } from "../../lib/bouquet/codec";
import { FLOWERS } from "../../lib/bouquet/catalog";
import type { Bouquet } from "../../lib/bouquet/types";
import { startServer } from "../harness/server";
import { SECRET, startStore } from "../harness/store";

/** One server with a store for the whole file. */
test.describe.configure({ mode: "default" });
test.use({ viewport: { width: 1100, height: 640 }, permissions: ["clipboard-read", "clipboard-write"] });

const bouquet: Bouquet = {
  v: 1,
  seed: 7,
  stems: [
    { f: FLOWERS[0].id, c: FLOWERS[0].defaultColor },
    { f: FLOWERS[1].id, c: FLOWERS[1].defaultColor },
  ],
  greens: [],
  paper: 1,
  ribbon: 1,
  to: "Mei",
  from: "Leo",
  message: "A secret message",
};

let store: Awaited<ReturnType<typeof startStore>>;
let server: Awaited<ReturnType<typeof startServer>>;

test.beforeAll(async () => {
  store = await startStore();
  server = await startServer({ STORE_URL: store.url, STORE_SECRET: SECRET, RATE_LIMIT_SALT: "pepper", TRUST_PROXY: "vercel" });
});

test.afterAll(async () => {
  server?.stop();
  await store?.stop();
  if (store) rmSync(store.folder, { recursive: true });
});

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

async function build(page: Page): Promise<void> {
  await page.goto(`${server.url}/make`);
  await page.getByRole("button", { name: /^Add rose/ }).click();
  await page.getByRole("button", { name: /^Add tulip/ }).click();
  await page.getByLabel("Message").fill("A secret message");
}

test("without a store there is no offer to store anything", async ({ page, request }) => {
  expect(await (await request.get("/api/health")).json()).toEqual({ ok: true, shortLinks: false });
  expect((await request.post("/api/bouquets", { data: { payload: encode(bouquet) } })).status()).toBe(503);
  expect((await request.get("/s/0123456789")).status()).toBe(404);
  const asked = page.waitForResponse("**/api/health");
  await page.goto("/make");
  await page.getByRole("button", { name: /^Add rose/ }).click();
  await asked;
  await expect(page.getByText("Nothing is stored on a server.")).toBeVisible();
  await expect(button(page, "Make a short link")).toHaveCount(0);
});

test("a short link opens the same bouquet in a clean browser", async ({ page, browser }) => {
  await page.setExtraHTTPHeaders({ "x-forwarded-for": "203.0.113.1" });
  await build(page);
  await expect(page.getByText("A short link stores them on the server instead.")).toBeVisible();
  const field = page.getByLabel("Link to the bouquet");
  const long = await field.inputValue();
  expect(long).toContain("/b#");
  await button(page, "Make a short link").click();
  await expect(field).toHaveValue(/\/s\/[0-9A-Za-z]{10}$/);
  await expect(field).toBeFocused();
  await expect(page.getByText("This short link stores the flowers and the letter on the server.")).toBeVisible();
  await button(page, "Copy link").click();
  await expect(page.getByText("Link copied.")).toBeVisible();
  const link = await page.evaluate(() => navigator.clipboard.readText());

  const context = await browser.newContext({ viewport: { width: 900, height: 640 } });
  const guest = await context.newPage();
  const answer = await guest.goto(link);
  expect(answer?.status()).toBe(200);
  expect(answer?.headers()["x-robots-tag"]).toBe("noindex");
  const source = (await answer!.text()).toLowerCase();
  for (const word of ["secret", "rose", "tulip"]) expect(source).not.toContain(word);
  await expect(guest).toHaveTitle("Someone sent you flowers");
  await expect(guest.getByRole("img")).toHaveAttribute("aria-label", "A closed parcel");
  await button(guest, "Tap to unwrap").click();
  await button(guest, "Skip").click();
  await expect(guest.getByRole("img")).toHaveAttribute("aria-label", /^A bouquet of 1 red rose and 1 .+ tulip\./);
  await button(guest, "Read the letter").click();
  await expect(guest.getByRole("dialog")).toContainText("A secret message");
  await context.close();

  // The short link belongs to the bouquet it was made for.
  await page.getByRole("button", { name: /^Add rose/ }).click();
  await expect(field).toHaveValue(/\/b#/);
  await button(page, "Undo").click();
  await expect(field).toHaveValue(link);
});

test("an unknown short link shows a way on", async ({ page }) => {
  for (const id of ["0123456789", "short", "%27or%201"]) {
    const answer = await page.goto(`${server.url}/s/${id}`);
    expect(answer?.status()).toBe(404);
    await expect(page.getByRole("heading")).toHaveText("There is no bouquet here");
  }
  await page.getByRole("link", { name: "Make a bouquet" }).click();
  await expect(page).toHaveURL(/\/make$/);
});

test("after twenty short links the long link stays", async ({ page, request }) => {
  const address = { "x-forwarded-for": "203.0.113.2" };
  const statuses: number[] = [];
  for (let i = 0; i < 21; i++) {
    const answer = await request.post(`${server.url}/api/bouquets`, { data: { payload: encode({ ...bouquet, seed: i }) }, headers: address });
    statuses.push(answer.status());
  }
  expect(statuses).toEqual([...Array<number>(20).fill(201), 429]);

  await page.setExtraHTTPHeaders(address);
  await build(page);
  await button(page, "Make a short link").click();
  await expect(page.getByText("The long link works just as well.")).toBeVisible();
  await expect(page.getByLabel("Link to the bouquet")).toHaveValue(/\/b#/);
});

test("a store that is switched off does not stop anybody, and everything works again when it is back", async ({ page }) => {
  await page.setExtraHTTPHeaders({ "x-forwarded-for": "203.0.113.3" });
  await build(page);
  const field = page.getByLabel("Link to the bouquet");
  await button(page, "Make a short link").click();
  await expect(field).toHaveValue(/\/s\//);
  const link = await field.inputValue();
  await page.getByRole("button", { name: /^Add rose/ }).click();

  await store.stop();
  await button(page, "Make a short link").click();
  await expect(page.getByText("The short link could not be made. The long link works just as well.")).toBeVisible();
  await expect(field).toHaveValue(/\/b#/);
  // Whoever comes now is not even asked.
  const asked = page.waitForResponse("**/api/health");
  await page.reload();
  expect(await (await asked).json()).toEqual({ ok: true, shortLinks: false });
  await expect(page.getByText("Nothing is stored on a server.")).toBeVisible();
  await expect(button(page, "Make a short link")).toHaveCount(0);

  const answer = await page.goto(link);
  expect(answer?.status()).toBe(500);
  await expect(page.getByRole("heading")).toHaveText("This bouquet is out of reach");
  await button(page, "Try again").click();
  await expect(page.getByRole("heading")).toHaveText("This bouquet is out of reach");
  store = await startStore(store.folder, Number(new URL(store.url).port));
  await button(page, "Try again").click();
  await expect(page.getByRole("img")).toHaveAttribute("aria-label", "A closed parcel");
  await expect(button(page, "Tap to unwrap")).toBeVisible();
});
