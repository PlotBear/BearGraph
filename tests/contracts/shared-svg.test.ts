import assert from "node:assert/strict";
import { test } from "vitest";
import * as svgRenderer from "../../src/index.js";
import {
  renderSharedLayoutToSvg,
  type VectorPart,
  type SharedLayoutSnapshot,
} from "../../src/index.js";
import data from "../fixtures/pie.json";
function fixture() {
  return structuredClone(data) as unknown as SharedLayoutSnapshot;
}
test("explicit runtime text appearance and viewport do not enter canonical parts", () => {
  const snapshot = fixture(),
    before = JSON.stringify(snapshot);
  const textHost = {
    fontFamily: '"Trebuchet MS", Arial, sans-serif',
    whiteSpace: "pre" as const,
  };
  const rendered = renderSharedLayoutToSvg(snapshot, {
    mode: "node",
    parts: snapshot.parts,
    page: { x: -2, y: -3, width: 400, height: 200 },
    viewport: { width: 200, height: 100 },
    textHost,
  });
  assert.match(
    rendered.markup,
    /width="200" height="100" viewBox="-2 -3 400 200"/,
  );
  assert.match(
    rendered.markup,
    /font-family="&quot;Trebuchet MS&quot;, Arial, sans-serif" style="white-space:pre"/,
  );
  assert.match(
    svgRenderer.renderSvgParts(snapshot.parts, textHost),
    /^<g font-family=/,
  );
  assert.match(
    rendered.markup,
    /style="white-space:pre" data-graphjson-geometry="text"/,
  );
  assert.equal(JSON.stringify(snapshot), before);
  assert.doesNotMatch(
    JSON.stringify(rendered.parts),
    /fontFamily|font-family|whiteSpace/,
  );
  const unsafe = renderSharedLayoutToSvg(snapshot, {
    mode: "node",
    parts: snapshot.parts,
    textHost: { fontFamily: '"><script>unsafe</script>' },
  });
  assert.doesNotMatch(unsafe.markup, /<script>/);
  assert.throws(
    () =>
      svgRenderer.renderSvgParts(snapshot.parts, {
        whiteSpace: "invalid",
      } as never),
    /INVALID_SVG_OPTION/,
  );
  assert.throws(
    () => svgRenderer.renderSvgParts(snapshot.parts, { fontFamily: "" }),
    /INVALID_SVG_OPTION/,
  );
  assert.throws(
    () =>
      renderSharedLayoutToSvg(snapshot, {
        mode: "node",
        parts: snapshot.parts,
        viewport: { width: 0, height: 100 },
      }),
    /INVALID_SVG_OPTION/,
  );
});

test("native parts reject missing, moved, recolored and clipped geometry outside the legacy critical-role subset", () => {
  const base = fixture();
  const parts: VectorPart[] = [
    {
      componentId: "native",
      role: "mermaid.native.viewport",
      style: {},
      geometry: {
        kind: "group",
        children: [
          {
            componentId: "native",
            objectId: "label",
            role: "mermaid.native.label",
            style: { fill: "#000000" },
            geometry: { kind: "text", x: 10, y: 10, width: 60, height: 20 },
            text: { content: " Native ", fontSizePt: 12 },
          },
        ],
      },
    },
  ];
  const snapshot = { ...base, parts };
  assert.doesNotThrow(() =>
    renderSharedLayoutToSvg(snapshot, { mode: "node", parts }),
  );
  for (const defect of [
    "missing",
    "moved",
    "recolored",
    "clip",
    "host-override",
  ]) {
    const changed = parts.map((part) => ({ ...part }));
    if (defect === "missing") changed.length = 0;
    if (defect === "moved") changed[0].transform = { translateX: 2 };
    if (defect === "recolored")
      changed[0].style = { ...changed[0].style, opacity: 0.5 };
    if (defect === "clip")
      changed[0].clip = {
        kind: "path",
        commands: [{ kind: "move", x: 0, y: 0 }, { kind: "close" }],
      };
    assert.throws(
      () =>
        renderSharedLayoutToSvg(snapshot, {
          mode: "node",
          parts: changed,
          ...(defect === "host-override"
            ? { componentStyles: { native: { opacity: 0.5 } } }
            : {}),
        }),
      /SVG_NATIVE_SCENE_PARTS_MISMATCH/,
    );
  }
});
