import * as sdk from "../src";
import { test, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { GraphRenderer, GraphDocument, type Geometry } from "../src";
import mind from "../examples/gallery/mindmap-official.json";
import er from "../examples/gallery/er-model.json";
test("all English examples render through the public API", () => {
  const files = readdirSync("examples/gallery");
  expect(files).toHaveLength(35);
  for (const file of files) {
    const graph = JSON.parse(readFileSync("examples/gallery/" + file, "utf8"));
    expect(graph).not.toHaveProperty("source");
    expect(graph.geometry).toBeDefined();
    expect(GraphRenderer.svg(graph)).toContain("<text");
  }
});
test("mindmap changes propagate from the document", () => {
  const doc = new GraphDocument(mind);
  const node = mind.components[0],
    id = node.data.objects[12].id;
  const changed = doc.updateObject(node.id, id, {
    label: "Methods",
    id: "bad",
  });
  expect(doc.object(node.id, id)?.label).toBe("Tools");
  const svg = GraphRenderer.svg(changed.toJSON(), mind.geometry as Geometry);
  expect(svg).toContain(">Methods</text>");
  expect(svg).not.toContain(">Tools</text>");
  expect(svg).toContain("#4B7377");
  expect(svg.match(/C[0-9]/g)).toHaveLength(14);
  expect(() => doc.updateObject(node.id, "missing", {})).toThrow(
    "UNKNOWN_OBJECT",
  );
});
test("reject stale geometry, markup and external references", () => {
  const geo = structuredClone(er.geometry) as unknown as Geometry;
  expect(() => GraphRenderer.svg({ ...er, id: "other" }, geo)).toThrow(
    "STALE_SCENE",
  );
  const invalidAttributes: Record<string, string>[] = [
    { onload: "alert(1)" },
    { fill: "url(https://example.com)" },
    { stroke: "url(#missing)" },
  ];
  for (const attrs of invalidAttributes) {
    geo.scene!.attrs = attrs;
    expect(() => GraphRenderer.svg(er, geo)).toThrow("INVALID_SCENE");
  }
});

test("Mermaid is an export-only boundary", () => {
  expect(
    Object.keys(sdk)
      .filter((k) => /mermaid/i.test(k))
      .sort(),
  ).toEqual([
    "MERMAID_EXPORT_FAMILIES",
    "MermaidExporter",
    "assertMermaidRepresentable",
    "bearGraphToMermaid",
    "graphJsonToMermaid",
  ]);
  const output = sdk.MermaidExporter.export(mind);
  expect(() => GraphDocument.parse(output)).toThrow("JSON_SYNTAX");
  expect(sdk.GraphValidator.validate(output).valid).toBe(false);
  expect(sdk.GraphValidator.validate({ ...mind, source: output }).valid).toBe(
    false,
  );
  expect(
    sdk.GraphValidator.validate({
      ...mind,
      metadata: { ...mind.metadata, inputs: [{ format: "mermaid" }] },
    }).valid,
  ).toBe(false);
});
test("embedded geometry survives a JSON round trip and rejects invalid values", () => {
  const doc = new GraphDocument(mind);
  expect(
    GraphRenderer.svg(GraphDocument.parse(doc.serialize()).toJSON()),
  ).toEqual(GraphRenderer.svg(mind));
  expect(() => doc.set("/geometry/slots/bad", 8)).toThrow();
  expect(() =>
    doc.set("/geometry/boxes/bad", { x: 0, y: 0, width: -1, height: 4 }),
  ).toThrow();
  expect(() =>
    doc.set("/geometry/paths/bad", {
      curve: "cubic",
      points: [
        { x: 0, y: 0 },
        { x: 1, y: 1 },
      ],
    }),
  ).toThrow();
});
test("services keeps the grouped orthogonal diagram", () => {
  const graph = JSON.parse(
    readFileSync("examples/gallery/editor-workflow.json", "utf8"),
  );
  const box = (label: string) =>
    graph.components.find(
      (node: { data: { label: string } }) => node.data.label === label,
    ).bounds;
  expect(box("Services").x).toBeLessThan(box("Client").x);
  expect(box("Storage").y).toBeGreaterThan(box("Client").y);
  const svg = GraphRenderer.svg(graph);
  expect(svg).toContain("token");
  expect(svg).toContain('stroke-dasharray="4px, 4px"');
  expect(svg).toContain('font-weight="600"');
});
