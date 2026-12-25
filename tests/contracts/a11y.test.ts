import assert from "node:assert/strict";
import { test } from "vitest";
import type { GraphJsonV1 } from "../../src/index.js";
import {
  describeGraphForA11y,
  validateA11yThemeContrast,
} from "../../src/core/render/a11y.js";

function fixture(): GraphJsonV1 {
  return {
    format: "beargraph",
    schemaVersion: 1,
    id: "a11y fixture",
    page: { width: 640, height: 360, background: "#ffffff" },
    metadata: {
      diagramType: "pie",
      title: "费用构成",
      description: "按类别展示费用占比。",
      accessibility: {
        name: "费用构成可访问名称",
        description: "读屏使用的图表说明。",
      },
      inputs: [{ format: "beargraph" }],
    },
    libraries: { core: { package: "core", version: "1.0.0" } },
    theme: {
      tokens: { background: "#ffffff", text: "#0f172a" },
      text: { fontSizePt: 12 },
    },
    components: [
      {
        id: "chart-1",
        semanticFamily: "pie",
        semanticKind: "pie",
        kind: "mermaid.pie",
        version: 1,
        libraryRef: "core",
        placement: { parentId: null, order: 0, mode: "free" },
        bounds: { x: 40, y: 40, width: 560, height: 280 },
        data: {
          objects: [
            { id: "title", type: "title", text: "费用构成" },
            { id: "travel", type: "slice", label: "差旅", value: 60 },
            { id: "equipment", type: "slice", label: "设备", value: 40 },
          ],
        },
        layout: {},
        style: {
          text: { fontSizePt: 12 },
          objects: {
            travel: { fill: "#2563eb" },
            equipment: { fill: "#f59e0b" },
          },
        },
        ports: [],
      },
    ],
    connections: [],
    assets: [],
  };
}

test("a11y: graph title and description produce one deterministic navigation description", () => {
  const description = describeGraphForA11y(fixture());
  assert.deepEqual(description, {
    role: "img",
    label: "费用构成可访问名称",
    description: "读屏使用的图表说明。",
    titleId: "graphjson-title-a11y-fixture",
    descriptionId: "graphjson-description-a11y-fixture",
    summary: "1 个语义组件，0 条连接",
    components: [
      {
        id: "chart-1",
        kind: "mermaid.pie",
        role: "group",
        tabindex: 0,
        label: "费用构成",
        description: null,
        parentId: null,
        objectIds: ["title", "travel", "equipment"],
        portIds: [],
      },
    ],
    connections: [],
  });
});

test("a11y: labels sanitize control characters and missing names fall back deterministically", () => {
  const base = fixture();
  const document = {
    ...base,
    metadata: { ...base.metadata },
    components: [...base.components],
  };
  document.metadata.accessibility = {};
  document.metadata.title = "  标题\u0000  ";
  document.metadata.description = "  描述\u0007  ";
  document.components[0] = {
    ...document.components[0]!,
    data: { objects: [{ id: "title", type: "title", text: "\u0000 " }] },
  };
  const description = describeGraphForA11y(document);
  assert.equal(description.label, "标题");
  assert.equal(description.description, "描述");
  assert.equal(description.components[0]?.label, "mermaid.pie");
  assert.equal(description.components[0]?.description, null);
});

test("a11y: theme contrast returns non-color-only diagnostics", () => {
  const good = validateA11yThemeContrast({
    tokens: { background: "#ffffff", text: "#0f172a" },
  });
  assert.deepEqual(good, []);
  const bad = validateA11yThemeContrast({
    tokens: { background: "#ffffff", text: "#dddddd" },
  });
  assert.equal(bad.length, 1);
  assert.deepEqual(bad[0], {
    code: "LOW_TEXT_CONTRAST",
    severity: "warning",
    message:
      "Text color #dddddd on background #ffffff has contrast 1.36:1; expected at least 4.5:1.",
    jsonPointer: "/theme/tokens",
  });
  const unsupported = validateA11yThemeContrast({
    tokens: { background: "var(--background)", text: "currentColor" },
  });
  assert.equal(unsupported.length, 1);
  assert.equal(unsupported[0]?.code, "UNVERIFIABLE_TEXT_CONTRAST");
});
