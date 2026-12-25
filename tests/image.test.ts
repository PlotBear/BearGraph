import { test, expect } from "vitest";
import { SvgExporter, PngExporter, GraphRenderer } from "../src";
import flow from "../examples/flowchart/graph.json";
const geom = flow.geometry;
test("same markup and explicit host requirement", async () => {
  expect(SvgExporter.export(flow, geom)).toBe(GraphRenderer.svg(flow, geom));
  await expect(PngExporter.export(flow, geom)).rejects.toThrow(
    "CANVAS_UNAVAILABLE",
  );
});
