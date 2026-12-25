import { expect, test } from "vitest";
import { APP_NAME } from "@/lib/app";

test("the display name is set in one place", () => {
  expect(APP_NAME.length).toBeGreaterThan(0);
});
