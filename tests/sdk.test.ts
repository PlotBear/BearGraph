import { test, expect } from "vitest";
import { GraphDocument } from "../src";
import flow from "../examples/flowchart/graph.json";
test("immutable CRUD", () => {
  const g = GraphDocument.parse(JSON.stringify(flow));
  expect(g.toJSON()).toEqual(flow);
  expect(() => g.removeNode("n3")).toThrow("UNKNOWN_COMPONENT");
  const next = g.removeEdge("e3").removeNode("n3");
  expect(next.node("n3")).toBeUndefined();
  expect(next.addNode(g.node("n3")!).addEdge(g.edge("e3")!).toJSON()).toEqual(
    flow,
  );
  expect(
    g.updateNode("n1", { data: { label: "A" } }).node("n1")?.data.label,
  ).toBe("A");
  expect(g.node("n1")?.data.label).toBe("Review");
  expect(() => GraphDocument.parse("{")).toThrow("JSON_SYNTAX");
});
