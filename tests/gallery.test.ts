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
  expect(box("Client").x + box("Client").width).toBeLessThan(box("Services").x);
  expect(box("Services").x + box("Services").width).toBeLessThan(box("Storage").x);
  const branches = graph.connections.filter((e: sdk.Edge) =>
    e.source.componentId === "flow-node-API-6"
  ).map((e: sdk.Edge) => graph.geometry.paths[e.id].points);
  expect(branches).toHaveLength(2);
  expect(branches[0].slice(0, 2)).toEqual(branches[1].slice(0, 2));
  expect(branches[0].at(-1)).not.toEqual(branches[1].at(-1));
  const svg = GraphRenderer.svg(graph);
  expect(svg).toContain("token");
  expect(svg).toContain('stroke-dasharray="4px, 4px"');
  expect(svg).toContain('font-weight="600"');
});

test("nine gallery scenes include complete orthogonal paths and retain Mermaid output", () => {
  const fixtures = JSON.parse(readFileSync("tests/fixtures/mermaid-output.json", "utf8"));
  const files = [
    "editor-workflow", "order-flow", "er-model", "er-complex-order",
    "usecase-official", "class-official", "state-official", "c4-official", "requirement-official",
  ];
  for (const id of files) {
    const graph: sdk.Graph = JSON.parse(readFileSync("examples/gallery/" + id + ".json", "utf8"));
    const paths = graph.geometry!.paths!;
    expect(graph.geometry!.scene!.revision).toBe(sdk.sceneRevision(graph));
    expect(Object.keys(paths).sort()).toEqual(graph.connections.map(e => e.id).sort());
    for (const { points } of Object.values(paths)) {
      expect(points.length).toBeGreaterThanOrEqual(2);
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1], b = points[i];
        expect((a.x === b.x) !== (a.y === b.y), id).toBe(true);
      }
    }
    expect(sdk.MermaidExporter.export(graph)).toBe(fixtures[id + ".json"]);
  }
});

test("use case contacts stay on existing role ports and inside their bounds", () => {
  const graph = JSON.parse(readFileSync("examples/gallery/usecase-official.json", "utf8"));
  const hint = graph.connections[0].data.canvasPortGeometry.source;
  expect(sdk.GraphValidator.validate(graph).valid).toBe(true);
  hint.contact.u = 2;
  expect(sdk.GraphValidator.validate(graph).valid).toBe(false);
  hint.contact.u = 0.5;
  hint.portId = "wrong-role";
  expect(sdk.GraphValidator.validate(graph).valid).toBe(false);
});
