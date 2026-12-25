import { test, expect } from "vitest";
import { Ajv2020 } from "ajv/dist/2020.js";
import { graphSchema } from "../src";
import flow from "../examples/flowchart/graph.json";
const valid = new Ajv2020().compile(graphSchema);
test("protocol", () => {
  expect(valid(flow), JSON.stringify(valid.errors)).toBe(true);
  for (const v of [
    { schemaVersion: 2 },
    { format: "x" },
    { id: undefined },
    { page: {} },
  ])
    expect(valid({ ...flow, ...v })).toBe(false);
});
