import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
for (const width of [1440, 390])
  test("playground " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 920 });
    await page.goto("/");
    await expect(page.locator("#stage svg")).toBeVisible();
    expect(
      await page.evaluate(() => document.body.scrollWidth),
    ).toBeLessThanOrEqual(width);
    if (!process.env.CI)
      await page.screenshot({
        path: ".local/" + width + ".png",
        fullPage: true,
      });
    await expect(page.locator("#sample")).toHaveValue("mindmap-official");
    await expect(page.locator("#stage svg text")).toHaveCount(18);
    await page.click("#expand");
    await expect(page.locator(".code")).toBeHidden();
    await page.click("#expand");
    await page.selectOption("#sample", "flowchart");
    await page.click("#in");
    await expect(page.locator("#scale")).toHaveText("125%");
    await page.click("#fit");
    await page.click("#canvas");
    await expect(page.locator("#stage canvas")).toBeVisible();
    expect(
      await page
        .locator("#stage canvas")
        .evaluate(
          (c: HTMLCanvasElement) =>
            c.getContext("2d")!.getImageData(50, 120, 1, 1).data[0],
        ),
    ).toBe(237);
    for (const ext of ["SVG", "PNG", "MMD"]) {
      const download = page.waitForEvent("download");
      await page.click("#save" + ext);
      const file = await download;
      const bytes = await readFile(await file.path());
      expect(file.suggestedFilename()).toBe("flowchart." + ext.toLowerCase());
      if (ext === "PNG") {
        expect(bytes.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
        expect(bytes.readUInt32BE(16)).toBe(584);
      } else
        expect(bytes.toString()).toContain(
          ext === "SVG" ? "<svg" : "flowchart LR",
        );
    }
    for (const id of ["er"]) {
      await page.selectOption("#sample", id);
      await expect(page.locator("#stage canvas")).toBeVisible();
      await expect(page.locator("#saveMMD")).toBeDisabled();
    }
    await page.selectOption("#sample", "missing");
    await expect(page.locator("#note")).toContainText("MISSING_LAYOUT");
    await page.selectOption("#sample", "unsupported");
    await expect(page.locator("#note")).toContainText("UNSUPPORTED_GRAPH");
    await page.fill("#filter", "mindmap");
    await page.click(".cards a:first-child");
    await page.click("#svg");
    await expect(page.locator("#stage svg")).toBeVisible();
    await page.click("#json");
    await expect(page.locator("#source")).toContainText("points");
  });

test("gallery, downloads and API links", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/#mindmap-official");
  const ids = await page
    .locator("optgroup option")
    .evaluateAll((nodes) => nodes.map((n) => (n as HTMLOptionElement).value));
  expect(ids.length).toBe(35);
  for (const id of ids) {
    await page.selectOption("#sample", id);
    await expect(page.locator("#stage svg")).toBeVisible();
    await expect(page.locator("#source")).toContainText(id);
    const doc = JSON.parse(await page.locator("#source").innerText());
    expect(doc.format).toBe("beargraph");
    expect(doc.geometry).toBeDefined();
    expect(doc).not.toHaveProperty("source");
    await page.click("#output");
    await expect(page.locator("#source")).not.toBeEmpty();
    await page.click("#recipe");
    await expect(page.locator("#source")).toContainText(id + ".json");
    await page.click("#canvas");
    await expect(page.locator("#stage canvas")).toBeVisible();
    const range = await page
      .locator("#stage canvas")
      .evaluate((el: HTMLCanvasElement) =>
        el
          .getContext("2d")!
          .getImageData(0, 0, el.width, el.height)
          .data.some((v, i) => i % 4 === 0 && v < 190),
      );
    expect(range, id).toBe(true);
    await page.click("#svg");
  }
  await page.click('nav a[href="#api-reference"]');
  await expect(page.locator("#guides h4")).toHaveCount(12);
  await page.click('.index a[href="#api-reference-graphvalidator"]');
  await page.reload();
  await expect(page.locator("#api-reference-graphvalidator")).toBeInViewport();
  expect(errors).toEqual([]);
});

test("documentation distinguishes direct drawing and prepared scenes", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 920 });
  await page.goto("/");
  await page.click("#quick-example summary");
  await expect(page.locator("#quick-example pre")).toContainText(
    "GraphRenderer.svg(doc.toJSON())",
  );
  await page.click('a[href="#renderer-support-matrix"]');
  const rows = page.locator(".support tbody tr");
  await expect(rows).toHaveCount(33);
  const supported = await rows.evaluateAll((nodes) =>
    nodes.map((r) =>
      [...r.querySelectorAll("td")].map((cell) => cell.textContent),
    ),
  );
  expect(
    supported.filter((cells) => cells[3] !== "No").map((cells) => cells[0]),
  ).toEqual(["er", "flowchart", "mindmap"]);
  expect(supported.filter((cells) => cells[4] === "Vector scene")).toHaveLength(
    32,
  );
  expect(
    await page.evaluate(() => document.body.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.goto("/#architecture-data-flow");
  await expect(page.locator(".diagram")).toContainText(
    "Mermaid exporter → .mmd",
  );
  await page.goto("/#graph-json-version-policy");
  await expect(page.locator("#graph-json-version-policy")).toBeVisible();
});
