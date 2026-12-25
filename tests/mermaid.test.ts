import { test, expect } from "vitest";
import { MermaidExporter as M } from "../src";
import flow from "../examples/flowchart/graph.json";
import er from "../examples/er/graph.json";
test("syntax and unsupported", () => {
  expect(M.export(flow)).toBe(
    'flowchart LR\n  N0["Draft"]\n  N1["Review"]\n  N2["Publish"]\n  N3["Revise"]\n  N0 --> N1\n  N1 --> N2\n  N1 --> N3\n',
  );
  expect(() => M.export(er)).toThrow("UNSUPPORTED_MERMAID");
  const g = structuredClone(flow);
  g.components[0].data.label = 'a"b';
  expect(M.export(g)).toContain("a#34;b");
  Object.assign(g.components[0].data, { unknown: 1 });
  expect(() => M.export(g)).toThrow("/data/unknown");
});
