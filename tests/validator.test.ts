import { expect, test } from "vitest";
import { GraphValidator as V } from "../src";
import flow from "../examples/flowchart/graph.json";
import er from "../examples/er/graph.json";
import mind from "../examples/mindmap/graph.json";
test("all examples", () => {
  for (const input of [flow, er, mind])
    expect(V.validate(input).issues).toEqual([]);
});
test("pointers", () => {
  const g = structuredClone(flow);
  g.connections[0].source.portId = "missing";
  g.connections[1].id = "e1";
  g.components[0].placement.parentId = "n0" as any;
  expect(V.validate(g).issues.map((i) => i.path)).toEqual([
    "/connections/1/id",
    "/components/0/placement/parentId",
    "/connections/0/source/portId",
  ]);
  expect(() => V.read({ ...g, id: undefined })).toThrow("/id");
});
