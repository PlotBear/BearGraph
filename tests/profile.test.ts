import { test, expect } from "vitest";
import { GraphRenderer, GraphValidator, GraphDocument } from "../src";
import flow from "../examples/flowchart/graph.json";
const paths = flow.geometry;
import er from "../examples/er/graph.json";
const lines = er.geometry;
test("groups, markers, dash patterns and transform", () => {
  const g = new GraphDocument(flow)
    .updateNode("n0", { kind: "flowchart.subgraph", semanticKind: "subgraph" })
    .updateEdge("e1", { style: { startMarker: "arrow", lineType: "dashed" } });
  const svg = GraphRenderer.svg(g.toJSON(), paths, { zoom: 2, x: 3, y: 4 });
  expect(svg).toContain("translate(3 4) scale(2)");
  expect(svg).toContain("#f6f7fb");
  expect(svg).toContain('stroke-dasharray="7 5"');
});
test("incomplete edge labels and unknown endpoints", () => {
  const geo = structuredClone(lines);
  Reflect.deleteProperty(geo.paths.e1, "label");
  expect(() => GraphRenderer.svg(er, geo)).toThrow("MISSING_LABEL_POSITION");
  const g = structuredClone(flow);
  g.connections[0].source.componentId = "absent";
  expect(GraphValidator.validate(g).issues[0].code).toBe("UNKNOWN_COMPONENT");
});
