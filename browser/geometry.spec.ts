import { test, expect } from "@playwright/test";
import { loadApi } from "./load-api";
import type { VectorPart } from "../src/index.js";
test.beforeEach(async ({ page }) => {
  await loadApi(page);
});
test("shared SVG places text at the declared box alignment and keeps legacy default left", async ({
  page,
}) => {
  await page.evaluate(() => {
    const svgRenderer = (window as any).BearGraph as typeof import("../src");
    const equal = (actual: unknown, expected: unknown) => {
      if (actual !== expected)
        throw Error(JSON.stringify({ actual, expected }));
    };
    for (const [textAlign, x, anchor] of [
      [undefined, 10, "start"],
      ["left", 10, "start"],
      ["center", 60, "middle"],
      ["right", 110, "end"],
    ] as const) {
      const part = {
        componentId: "r1",
        role: "requirement.name",
        style: { fill: "#000000" },
        geometry: {
          kind: "text" as const,
          x: 10,
          y: 20,
          width: 100,
          height: 24,
        },
        text: {
          content: "Mixed 中文",
          fontSizePt: 12,
          ...(textAlign ? { textAlign } : {}),
        },
      };
      const xml = new DOMParser().parseFromString(
        '<svg xmlns="http://www.w3.org/2000/svg">' +
          svgRenderer.renderSvgParts([part]) +
          "</svg>",
        "image/svg+xml",
      );
      const text = xml.querySelector("text")!;
      equal(text.getAttribute("x"), String(x));
      equal(text.getAttribute("text-anchor") ?? "start", anchor);
      equal(text.textContent, "Mixed 中文");
    }
  });
});
test("nested content-scale groups keep unique clip references for every text part", async ({
  page,
}) => {
  await page.evaluate(() => {
    const svgRenderer = (window as any).BearGraph as typeof import("../src");
    const equal = (actual: unknown, expected: unknown) => {
      if (actual !== expected)
        throw Error(JSON.stringify({ actual, expected }));
    };
    const parts: VectorPart[] = [0, 1, 2].map((index) => ({
      componentId: "root",
      role: "component.content-scale",
      style: {},
      transform: { scaleX: 1.25, scaleY: 1.1 },
      geometry: {
        kind: "group",
        children: [
          {
            componentId: "root",
            objectId: "label-" + index,
            role: "label",
            style: { fill: "#000000" },
            geometry: {
              kind: "text",
              x: index * 100,
              y: 0,
              width: 80,
              height: 20,
            },
            text: { content: "label-" + index, fontSizePt: 12 },
            clip: {
              kind: "path",
              commands: [
                { kind: "move", x: index * 100, y: 0 },
                { kind: "line", x: index * 100 + 80, y: 0 },
                { kind: "line", x: index * 100 + 80, y: 20 },
                { kind: "line", x: index * 100, y: 20 },
                { kind: "close" },
              ],
            },
          },
        ],
      },
    }));
    const document = new DOMParser().parseFromString(
      '<svg xmlns="http://www.w3.org/2000/svg">' +
        svgRenderer.renderSvgParts(parts) +
        "</svg>",
      "image/svg+xml",
    );
    const ids = Array.from(document.querySelectorAll("clipPath")).map(
      (element) => element.id,
    );
    equal(ids.length, 3);
    equal(new Set(ids).size, ids.length);
    for (const element of document.querySelectorAll("[clip-path]")) {
      const id = element.getAttribute("clip-path")!.slice(5, -1);
      equal(document.querySelectorAll('[id="' + id + '"]').length, 1);
    }
  });
});
test("different inline scenes never resolve another scene viewport clip", async ({
  page,
}) => {
  await page.evaluate(() => {
    const svgRenderer = (window as any).BearGraph as typeof import("../src");
    const equal = (actual: unknown, expected: unknown) => {
      if (actual !== expected)
        throw Error(JSON.stringify({ actual, expected }));
    };
    const parts = (width: number): VectorPart[] => [
      {
        componentId: "same-root",
        role: "viewport",
        style: {},
        geometry: { kind: "group", children: [] },
        clip: {
          kind: "path",
          commands: [
            { kind: "move", x: 0, y: 0 },
            { kind: "line", x: width, y: 0 },
            { kind: "line", x: width, y: 40 },
            { kind: "close" },
          ],
        },
      },
    ];
    const a = svgRenderer.renderSvgParts(parts(100)),
      b = svgRenderer.renderSvgParts(parts(200));
    const host = document.createElement("div");
    host.innerHTML = `<svg>${a}</svg><svg>${b}</svg>`;
    const ids = Array.from(host.querySelectorAll("clipPath")).map((p) => p.id);
    equal(ids.length, 2);
    equal(new Set(ids).size, 2);
    equal(a, svgRenderer.renderSvgParts(parts(100)));
    for (const svg of host.querySelectorAll("svg")) {
      const reference = svg
        .querySelector("[clip-path]")!
        .getAttribute("clip-path")!
        .slice(5, -1);
      equal(svg.querySelector("clipPath")!.id, reference);
    }
  });
});

test("rounded paths use the actual endpoints and reject invalid SVG routes", async ({
  page,
}) => {
  const result = await page.evaluate(() => {
    const api = (window as any).BearGraph as typeof import("../src");
    function route(d: string) {
      const doc = new DOMParser().parseFromString(
        '<svg xmlns="http://www.w3.org/2000/svg"><g data-graphjson-role="connection.route" data-graphjson-connection-id="edge-a"><path d="' +
          d +
          '"/></g></svg>',
        "image/svg+xml",
      );
      return api.extractCriticalDomGeometry(doc)[0]?.values;
    }
    const invalid = [
      "M 0 0 L 5 5 Z",
      "M 0 0 M 5 5",
      "m 0 0 l 5 5",
      "M 0 0 C 1 2 3 4",
      "M 0 0 L NaN 5",
      "M 0 0",
    ];
    return {
      endpoints: route("M 110 45 L 150 45 C 158 45 160 50 160 55 L 160 100"),
      unexpected: invalid.filter((d) => {
        try {
          route(d);
          return true;
        } catch (e) {
          if (!String(e).includes("INVALID_DOM_GEOMETRY")) throw e;
          return false;
        }
      }),
    };
  });
  expect(result).toEqual({ endpoints: [110, 45, 160, 100], unexpected: [] });
});
