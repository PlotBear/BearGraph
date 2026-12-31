import { test, expect } from "vitest";
import { GraphRenderer as R } from "../src";
import flow from "../examples/flowchart/graph.json";
import workflow from "../examples/gallery/editor-workflow.json";
test("direct geometry supports workflow groups, cylinders and classic arrows", () => {
  const boxes = Object.fromEntries(workflow.components.map(n => [n.id, n.bounds]));
  const paths = Object.fromEntries(workflow.connections.map(e => [e.id, {
    points: [{ x: 10, y: 20 }, { x: 50, y: 20 }], label: { x: 30, y: 20 },
  }]));
  const svg = R.svg(workflow, { boxes, paths });
  expect(svg).toContain("Storage");
  expect(svg).toContain("Orders DB");
  expect(svg).toContain("token");
  expect(svg).toContain("M50 20l-10 -5");
  expect(svg.match(/ A[\d.]+ [\d.]+ 0 0/g)).toHaveLength(6);
});
const geom = flow.geometry;
test("paint", () => {
  const g = structuredClone(flow);
  Object.assign(g.components[0], {
    layout: { nodeShape: "ellipse" },
    data: { label: "<Draft>" },
    style: { fill: "#123456" },
  });
  const svg = R.svg(g, geom);
  for (const s of ["&lt;Draft&gt;", "#123456", "M172 140L220 140", "a72 32"])
    expect(svg).toContain(s);
});
test("no recovery", () => {
  expect(() => R.svg(flow, {})).toThrow("MISSING_EDGE_PATH");
  const g = structuredClone(flow);
  Reflect.deleteProperty(g.components[0].bounds, "x");
  expect(() => R.svg(g, geom)).toThrow("MISSING_LAYOUT");
});
