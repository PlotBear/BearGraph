import { test, expect } from "vitest";
import { GraphRenderer as R } from "../src";
import flow from "../examples/flowchart/graph.json";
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
