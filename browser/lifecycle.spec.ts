import { test, expect } from "@playwright/test";
import { loadApi } from "./load-api";
import mind from "../examples/gallery/mindmap-official.json" with { type: "json" };
import pie from "../examples/gallery/pie-official.json" with { type: "json" };
import snapshot from "../tests/fixtures/pie.json" with { type: "json" };

test("public canvas lifecycle, document commits and host renderer", async ({
  page,
}) => {
  await loadApi(page);
  const result = await page.evaluate(
    async ({ mind, pie, snapshot }) => {
      const api = (window as any).BearGraph as typeof import("../src");
      const container = document.getElementById("diagram")!;
      const states: string[] = [];
      const surface = api.createCanvas({
        container,
        onStateChange: (e) => states.push(e.state),
      });
      const pending = surface.load(mind, () => new Promise(() => {}));
      await Promise.resolve();
      await surface.load(mind);
      const defaultCanvas = !!container.querySelector('canvas[data-renderer="canvas"]');
      await surface.redraw({ backend: "svg" });
      const cancelled = await pending;
      const before = surface.svg();
      await surface.setTheme("ocean");
      const recolored = before !== surface.svg();
      const pointer = "/components/0/data/objects/12/label";
      await surface.set(pointer, "Apps");
      const synced =
        surface.get(pointer) === "Apps" &&
        surface.mermaid().includes("Apps") &&
        container.textContent!.includes("Apps");
      const last = surface.svg();
      let rejected = false;
      try {
        await surface.load(mind, {});
      } catch {
        rejected = true;
      }
      const retained =
        surface.svg() === last && container.textContent!.includes("Apps");
      await surface.redraw({ backend: "canvas" });
      const png = await surface.png();
      await surface.dispose();
      await surface.dispose();
      const released = !container.childElementCount;
      const registry = api.createComponentDefinitionRegistry();
      api.registerProductionFamilyDefinitions(registry);
      const input = api.validateBearGraph(pie);
      if (!input.valid) throw Error("Invalid fixture");
      const host = await api.createBearGraphRenderer({
        container,
        registry,
        layout: () =>
          snapshot as unknown as import("../src").SharedLayoutSnapshot,
        initialDocument: input.value,
      });
      const issues = await host.update(input.value);
      const rendered = container.innerHTML.includes("Calcium");
      await host.dispose();
      return {
        defaultCanvas,
        cancelled,
        states,
        recolored,
        synced,
        rejected,
        retained,
        released,
        rendered,
        issues,
        png: png.type,
        disposed: host.disposed,
      };
    },
    { mind, pie, snapshot },
  );
  expect(result).toMatchObject({
    defaultCanvas: true,
    cancelled: "cancelled",
    recolored: true,
    synced: true,
    rejected: true,
    retained: true,
    released: true,
    png: "image/png",
    disposed: true,
    rendered: true,
    issues: [],
  });
  expect(result.states).toContain("error");
  expect(result.states.at(-1)).toBe("disposed");
});

test("gallery edit and generated protocol reference", async ({ page }) => {
  await page.goto("/#mindmap-official");
  await page.selectOption("#theme", "forest");
  await page.click("#rename");
  await page.click("#svg");
  await expect(page.locator("#stage svg")).toContainText("Apps");
  await page.click("#output");
  await expect(page.locator("#source")).toContainText("Apps");
  await page.click("#recipe");
  await expect(page.locator("#source")).toContainText('setTheme("forest")');
  await expect(page.locator("#source")).toContainText("doc.updateObject");
  await expect(page.locator("#mmd, #geom")).toHaveCount(0);
  await page.click("#json");
  await expect(page.locator("#source")).toContainText('"format": "beargraph"');
  await page.goto("/#graph-json");
  await expect(page.locator(".fields option")).toHaveCount(33);
  await page.selectOption(".fields select", "familyData_pie");
  await expect(page.locator(".fields table")).toContainText("value");
});
