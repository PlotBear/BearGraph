import { build } from "vite";
import type { Page } from "@playwright/test";
export async function loadApi(page: Page) {
  const output = await build({
    configFile: false,
    logLevel: "error",
    build: {
      write: false,
      lib: { entry: "dist/index.js", name: "BearGraph", formats: ["iife"] },
    },
  });
  const bundle = Array.isArray(output) ? output[0] : output;
  if (!("output" in bundle)) throw Error("No browser build");
  await page.setContent('<div id="diagram"></div>');
  await page.addScriptTag({ content: bundle.output[0].code });
}
