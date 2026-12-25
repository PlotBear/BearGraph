import assert from "node:assert/strict";

import { test } from "vitest";
import {
  GRAPHJSON_UNSUPPORTED_VERSION,
  GraphJsonPersistenceError,
  readPersistedGraphJsonV1,
  writePersistedGraphJsonV1,
  type PersistedGraphJsonV1,
} from "../../src/core/domain/graph-json-v1/persistence.js";
import { createDomainTestSupport } from "./test-support.js";

const { VALID_FLOWCHART } = createDomainTestSupport();

function clone<Value>(value: Value): Value {
  return structuredClone(value);
}

function envelope(
  graphJson: PersistedGraphJsonV1["graphJson"] = clone(VALID_FLOWCHART),
): PersistedGraphJsonV1 {
  return {
    id: "diagram-1",
    name: "费用审批",
    revision: 3,
    graphJson,
    view: { zoom: 1.25, panX: 80, panY: -40 },
    createdAt: "2026-10-26T00:00:00.000Z",
    updatedAt: "2026-10-26T01:00:00.000Z",
  };
}

test("legacy schemaVersion 3 is rejected with a version-specific persistence error", async () => {
  const legacy: unknown = { ...VALID_FLOWCHART, schemaVersion: 3 };
  assert.throws(
    () => readPersistedGraphJsonV1({ ...envelope(), graphJson: legacy }),
    (error) => {
      assert.ok(error instanceof GraphJsonPersistenceError);
      assert.equal(error.code, GRAPHJSON_UNSUPPORTED_VERSION);
      assert.equal(error.issues[0]?.code, GRAPHJSON_UNSUPPORTED_VERSION);
      assert.equal(error.issues[0]?.jsonPointer, "/graphJson/schemaVersion");
      return true;
    },
  );
});

test("write then read preserves the complete v1 document deep-equal", () => {
  const value = envelope();
  const written = writePersistedGraphJsonV1(value);
  const restored = readPersistedGraphJsonV1(written);
  assert.deepEqual(restored, value);
  assert.notEqual(restored, value);
  assert.notEqual(restored.graphJson, value.graphJson);
});

test("persistence normalization never mutates the input", () => {
  const value = envelope();
  const before = clone(value);
  const written = writePersistedGraphJsonV1(value);
  readPersistedGraphJsonV1(written);
  assert.deepEqual(value, before);
});

test("raw source, model, X6 identity, SVG DOM and runtime geometry are rejected", () => {
  const forbidden: readonly [string, unknown][] = [
    ["source", "flowchart LR\nA-->B"],
    ["model", { nodes: [], edges: [] }],
    ["x6CellId", "cell-1"],
    ["svgDom", "<svg/>"],
    ["runtimeGeometry", { x: 1, y: 2 }],
  ];
  for (const [field, value] of forbidden) {
    assert.throws(
      () => readPersistedGraphJsonV1({ ...envelope(), [field]: value }),
      (error) => {
        assert.ok(error instanceof GraphJsonPersistenceError);
        assert.equal(error.code, "GRAPHJSON_INVALID");
        assert.ok(
          error.issues.some(
            (issue) =>
              issue.code === "SCHEMA_VIOLATION" &&
              issue.jsonPointer === `/${field}`,
          ),
        );
        return true;
      },
      field,
    );
  }
});

test("unknown or extra fields are rejected with their exact JSON Pointer", () => {
  assert.throws(
    () => readPersistedGraphJsonV1({ ...envelope(), unexpected: true }),
    (error) => {
      assert.ok(error instanceof GraphJsonPersistenceError);
      assert.equal(error.code, "GRAPHJSON_INVALID");
      assert.ok(
        error.issues.some(
          (issue) =>
            issue.code === "SCHEMA_VIOLATION" &&
            issue.jsonPointer === "/unexpected",
        ),
      );
      return true;
    },
  );
  const badGraph = clone(VALID_FLOWCHART) as typeof VALID_FLOWCHART & {
    unexpected?: boolean;
  };
  badGraph.unexpected = true;
  assert.throws(
    () => readPersistedGraphJsonV1(envelope(badGraph)),
    (error) => {
      assert.ok(error instanceof GraphJsonPersistenceError);
      assert.ok(
        error.issues.some(
          (issue) =>
            issue.code === "SCHEMA_VIOLATION" &&
            issue.jsonPointer === "/graphJson/unexpected",
        ),
      );
      return true;
    },
  );
});

test("the document view is outside GraphJson and cannot be smuggled into it", () => {
  const graphWithView = clone(VALID_FLOWCHART) as typeof VALID_FLOWCHART & {
    view?: unknown;
  };
  graphWithView.view = { zoom: 2, panX: 0, panY: 0 };
  assert.throws(
    () => readPersistedGraphJsonV1(envelope(graphWithView)),
    (error) => {
      assert.ok(error instanceof GraphJsonPersistenceError);
      assert.ok(
        error.issues.some((issue) => issue.jsonPointer === "/graphJson/view"),
      );
      return true;
    },
  );
});

test("missing schemaVersion is invalid rather than an unsupported legacy version", () => {
  const graph = clone(VALID_FLOWCHART) as unknown as Record<string, unknown>;
  delete graph.schemaVersion;
  assert.throws(
    () => readPersistedGraphJsonV1({ ...envelope(), graphJson: graph }),
    (error) => {
      assert.ok(error instanceof GraphJsonPersistenceError);
      assert.equal(error.code, "GRAPHJSON_INVALID");
      assert.ok(
        error.issues.some(
          (issue) => issue.jsonPointer === "/graphJson/schemaVersion",
        ),
      );
      return true;
    },
  );
});
