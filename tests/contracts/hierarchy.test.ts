import assert from "node:assert/strict";
import { test } from "vitest";
import {
  HIERARCHY_MAX_DEPTH,
  validateComponentHierarchy,
} from "../../src/core/domain/graph-json-v1/hierarchy.js";
import {
  component,
  documentWith,
  hierarchyRegistry,
  nestedDocument,
} from "./hierarchy.test-support.js";
import { validateGraphJsonV1 } from "../../src/core/domain/graph-json-v1/validation.js";

const registry = hierarchyRegistry();

function codes(doc: ReturnType<typeof nestedDocument>): string[] {
  return validateComponentHierarchy(doc, registry).map((issue) => issue.code);
}

test("hierarchy rejects self cycles and two-node placement cycles", () => {
  const self = nestedDocument([
    {
      ...component("self", { parentId: "self", slotId: "child" }),
      kind: "flowchart.subgraph",
    },
  ]);
  assert.equal(codes(self).includes("PLACEMENT_CYCLE"), true);

  const pair = nestedDocument([
    {
      ...component("a", { parentId: "b", slotId: "child" }),
      kind: "flowchart.subgraph",
    },
    {
      ...component("b", { parentId: "a", slotId: "child" }),
      kind: "flowchart.subgraph",
    },
  ]);
  const pairCodes = codes(pair);
  assert.equal(pairCodes.includes("PLACEMENT_CYCLE"), true);
  assert.equal(
    pairCodes.filter((code) => code === "PLACEMENT_CYCLE").length,
    1,
  );

  const integrated = validateGraphJsonV1(pair, { registry });
  assert.equal(integrated.valid, false);
  assert.equal(
    integrated.issues.some((issue) => issue.code === "PARENT_CYCLE"),
    true,
  );
  assert.equal(
    integrated.issues.some((issue) => issue.code === "PLACEMENT_CYCLE"),
    false,
  );
});

test("hierarchy distinguishes root/child coordinate modes and validates parents and slots", () => {
  const rootWithSlot = nestedDocument([
    component("root", { parentId: null, slotId: "child" }),
  ]);
  assert.equal(codes(rootWithSlot).includes("ROOT_SLOT_NOT_ALLOWED"), true);

  const missingSlot = nestedDocument([
    { ...component("parent"), kind: "flowchart.subgraph" },
    component("child", { parentId: "parent" }),
  ]);
  assert.equal(codes(missingSlot).includes("SLOT_REQUIRED"), true);

  const missingParent = nestedDocument([
    component("child", { parentId: "missing", slotId: "child" }),
  ]);
  assert.equal(codes(missingParent).includes("UNKNOWN_PARENT"), true);

  const unknownSlot = documentWith(
    "flowchart.node",
    "flowchart.subgraph",
    "unknown",
  );
  assert.equal(codes(unknownSlot).includes("UNKNOWN_SLOT"), true);

  const wrongKind = documentWith("gantt.other", "gantt.chart", "task-slot");
  assert.equal(codes(wrongKind).includes("SLOT_KIND_NOT_ALLOWED"), true);
});

test("hierarchy enforces unique non-negative integer ordering per parent slot", () => {
  const duplicateOrder = nestedDocument([
    { ...component("parent"), kind: "flowchart.subgraph" },
    component("first", { parentId: "parent", slotId: "child", order: 0 }),
    component("second", { parentId: "parent", slotId: "child", order: 0 }),
  ]);
  assert.equal(codes(duplicateOrder).includes("DUPLICATE_SLOT_ORDER"), true);

  const badOrder = nestedDocument([
    { ...component("parent"), kind: "flowchart.subgraph" },
    component("negative", { parentId: "parent", slotId: "child", order: -1 }),
    component("fractional", {
      parentId: "parent",
      slotId: "child",
      order: 1.5,
    }),
  ]);
  assert.equal(
    codes(badOrder).filter((code) => code === "ORDER_INVALID").length,
    2,
  );
});

test("hierarchy rejects unknown component definitions and excessive depth", () => {
  const unknownDefinition = nestedDocument([
    component("unknown", {}, { x: 0, y: 0, width: 10, height: 10 }),
  ]);
  Object.assign(unknownDefinition.components[0], {
    kind: "missing.definition",
  });
  assert.equal(
    codes(unknownDefinition).includes("COMPONENT_DEFINITION_NOT_FOUND"),
    true,
  );

  const components = Array.from(
    { length: HIERARCHY_MAX_DEPTH + 2 },
    (_, index) =>
      component(
        `node-${index}`,
        index === 0
          ? { parentId: null, order: 0 }
          : { parentId: `node-${index - 1}`, slotId: "child", order: 0 },
      ),
  );
  for (const item of components.slice(0, -1)) {
    Object.assign(item, { kind: "flowchart.subgraph" });
  }
  assert.equal(
    codes(nestedDocument(components)).includes("HIERARCHY_DEPTH_EXCEEDED"),
    true,
  );
});
