import { existsSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";

it.each([["customer", 3000], ["crm", 3001]])("configures the %s development server", (app, port) => {
  const manifest = JSON.parse(readFileSync(`apps/${app}/package.json`, "utf8"));
  expect(manifest.scripts.dev).toBe(`next dev -p ${port}`);
  expect(existsSync(`apps/${app}/app/layout.tsx`)).toBe(true);
});
