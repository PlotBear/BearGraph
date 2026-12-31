import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
test("published page identifies the protocol, repository and stable icon", async ({ page }) => {
  const manifest = JSON.parse(await readFile("package.json", "utf8"));
  await page.goto("/");
  await expect(page).toHaveTitle(/BearGraph.*Diagram Protocol.*TypeScript/);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", /Canvas, SVG or LeaferJS/);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", manifest.homepage);
  const data = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  const sdk = data["@graph"].find((item: { "@type": string }) => item["@type"] === "SoftwareSourceCode");
  expect(sdk.url).toBe(manifest.homepage);
  const icon = await page.locator('link[rel="icon"]').getAttribute("href");
  expect(new URL(icon!, manifest.homepage).href).toBe(sdk.image);
  expect((await page.request.get(new URL(icon!, page.url()).href)).ok()).toBe(true);
});

test("wheel zoom follows the pointer only inside the stage", async ({ page }) => {
  await page.setViewportSize({ width: 1680, height: 920 });
  await page.goto("/");
  const stage = page.locator("#stage");
  for (const id of ["svg", "canvas", "leafer"]) {
    await page.click("#" + id);
    const surface = stage.locator(id === "svg" ? "svg" : 'canvas[data-renderer="' + id + '"]');
    await surface.waitFor();
    await stage.evaluate(e => e.scrollIntoView({ block: "center", behavior: "instant" }));
    const box = (await stage.boundingBox())!;
    const scroll = await page.evaluate(() => scrollY);
    await page.mouse.move(box.x + box.width * 0.75, box.y + box.height / 2);
    await page.mouse.wheel(0, -120);
    await expect(page.locator("#scale")).toHaveText("120%");
    const anchor = await surface.evaluate(e => {
      const matrix = new DOMMatrix(getComputedStyle(e).transform);
      return matrix.e + (matrix.a - 1) * e.parentElement!.clientWidth / 4;
    });
    expect(Math.abs(anchor)).toBeLessThan(1);
    await page.mouse.wheel(0, 120);
    await expect(page.locator("#scale")).toHaveText("100%");
    expect(await page.evaluate(() => scrollY)).toBe(scroll);
  }
  const top = await page.evaluate(() => scrollY);
  await page.mouse.move(10, 400);
  await page.mouse.wheel(0, 150);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(top);
});
test("dragging across SVG labels and outside the stage never selects text", async ({ page }) => {
  await page.setViewportSize({ width: 1680, height: 920 });
  await page.goto("/");
  await page.click("#svg");
  await page.click("#in");
  const stage = page.locator("#stage");
  await stage.evaluate(e => e.scrollIntoView({ block: "center", behavior: "instant" }));
  const label = stage.locator("svg text").filter({ hasText: "Research" }).first();
  const start = (await label.boundingBox())!;
  const code = (await page.locator("#source").boundingBox())!;
  const selection = () => page.evaluate(() => window.getSelection()?.toString());
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
  await page.mouse.down();
  await page.mouse.move(code.x + code.width / 2, code.y + 50, { steps: 12 });
  expect(await selection()).toBe("");
  expect((await label.boundingBox())!.x).toBeLessThan(start.x);
  await page.mouse.up();
  expect(await selection()).toBe("");
  await page.mouse.move(code.x + 25, code.y + 22);
  await page.mouse.down();
  await page.mouse.move(code.x + 180, code.y + 100, { steps: 5 });
  await page.mouse.up();
  expect(await selection()).toContain("format");
});
test("mindmap pan uses the full preview and preserves upper branches", async ({ page }) => {
  await page.setViewportSize({ width: 1680, height: 900 });
  await page.goto("/");
  await page.click("#canvas");
  const stage = page.locator("#stage");
  const canvas = stage.locator("canvas");
  await canvas.waitFor();
  await stage.scrollIntoViewIfNeeded();
  const pixels = () => canvas.evaluate((c: HTMLCanvasElement) => c.toDataURL());
  const before = await pixels();
  const box = (await stage.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 - 95, { steps: 4 });
  await page.mouse.up();
  expect(await pixels() === before).toBe(true);
  for (const id of ["canvas", "leafer", "svg"]) {
    await page.click("#" + id);
    const el = stage.locator(id === "svg" ? "svg" : 'canvas[data-renderer="' + id + '"]');
    await el.waitFor();
    const offset = await el.evaluate(e => new DOMMatrix(getComputedStyle(e).transform).f);
    expect(offset).toBeCloseTo(-95, 0);
    expect(box.height / 2 + offset).toBeGreaterThanOrEqual(box.width * 404 / 1296 / 2 - 1);
  }
  await page.click("#fit");
  expect(await stage.locator("svg").evaluate(e => new DOMMatrix(getComputedStyle(e).transform).f)).toBe(0);
});
for (const width of [1440, 390])
  test("playground " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 920 });
    await page.goto("/");
    await expect(page.locator('#stage canvas[data-renderer="canvas"]')).toBeVisible();
    await expect(page.locator("#canvas")).toHaveAttribute("aria-selected", "true");
    await page.click("#svg");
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
    await expect(page.locator('nav a[href="https://plotbear.com/"]')).toBeVisible();
    await page.getByRole("tab", { name: "LeaferJS" }).click();
    const leafer = page.locator('#stage canvas[data-renderer="leafer"]');
    await expect(leafer).toBeVisible();
    expect(await leafer.evaluate((c: HTMLCanvasElement) =>
      c.getContext("2d")!.getImageData(50, 120, 1, 1).data[0])).toBe(237);
    await page.keyboard.press("Home");
    await expect(page.locator("#stage svg")).toBeVisible();
    await page.click("#recipe");
    await expect(page.locator("#source")).toContainText("GraphRenderer.svg");
    await page.click("#leafer");
    await expect(page.locator("#source")).toContainText("GraphRenderer.leafer(canvas, graph)");
    await page.click("#json");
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
  await page.click("#svg");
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

test("LeaferJS performance demo draws real tiles and can run again", async ({ page }) => {
  await page.goto("/");
  const image = page.locator("#landscape canvas");
  await expect(image).toHaveCount(0);
  await page.click('nav a[href="#performance"]');
  const timing = page.locator("#timing");
  await expect(timing).toHaveText(/^11,520 paths · [\d.]+ ms$/);
  await expect(image).toHaveAttribute("data-renderer", "leafer");
  await expect(image).toHaveCount(1);
  const colors = await image.evaluate((canvas: HTMLCanvasElement) => {
    const pixels = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height).data;
    const samples = new Set<number>();
    for (let y = 6; y < canvas.height; y += 12)
      for (let x = 6; x < canvas.width; x += 12) {
        const i = (y * canvas.width + x) * 4;
        samples.add(pixels[i] * 65536 + pixels[i + 1] * 256 + pixels[i + 2]);
      }
    return samples.size;
  });
  expect(colors).toBeGreaterThan(20);
  const first = await image.elementHandle();
  await page.click("#run-benchmark");
  await first!.waitForElementState("hidden");
  await expect(image).toHaveCount(1);
  await expect(page.locator("#stage canvas")).toHaveAttribute("data-renderer", "canvas");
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
