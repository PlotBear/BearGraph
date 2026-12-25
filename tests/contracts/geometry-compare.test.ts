import assert from "node:assert/strict";
import { test } from "vitest";
import type { VectorPart } from "../../src/index.js";
import { compareCriticalGeometry } from "../../src/core/render/geometry-compare.js";

function parts(): VectorPart[] {
  return [
    {
      componentId: "a",
      role: "component.bounds",
      geometry: { kind: "rect", x: 10, y: 20, width: 100, height: 50 },
      style: {},
    },
    {
      componentId: "a",
      role: "component.text",
      geometry: { kind: "text", x: 25, y: 35, width: 70, height: 20 },
      style: {},
      text: { content: "A", fontSizePt: 12 },
    },
    {
      componentId: "a",
      portId: "out",
      role: "port.marker",
      geometry: { kind: "ellipse", cx: 110, cy: 45, rx: 4, ry: 4 },
      style: {},
    },
    {
      componentId: "edge-a",
      role: "connection.route",
      geometry: {
        kind: "polyline",
        points: [
          { x: 110, y: 45 },
          { x: 180, y: 45 },
        ],
      },
      style: {},
    },
  ];
}

test("identical semantic geometry reports a deterministic zero-difference result", () => {
  const left = parts();
  const right = structuredClone(left);
  assert.deepEqual(compareCriticalGeometry(left, right, 0.01), {
    equal: true,
    tolerance: 0.01,
    compared: 4,
    maxDelta: 0,
    issues: [],
  });
});

test("component bounds, text boxes, ports and connection endpoints are compared by semantic key", () => {
  const left = parts();
  const right = structuredClone(left);
  const bounds = right[0]!;
  if (bounds.geometry.kind !== "rect") throw new Error("fixture");
  right[0] = { ...bounds, geometry: { ...bounds.geometry, width: 101 } };
  const text = right[1]!;
  if (text.geometry.kind !== "text") throw new Error("fixture");
  right[1] = { ...text, geometry: { ...text.geometry, height: 21 } };
  const port = right[2]!;
  if (port.geometry.kind !== "ellipse") throw new Error("fixture");
  right[2] = { ...port, geometry: { ...port.geometry, cx: 111 } };
  const route = right[3]!;
  if (route.geometry.kind !== "polyline") throw new Error("fixture");
  right[3] = {
    ...route,
    geometry: {
      ...route.geometry,
      points: [route.geometry.points[0]!, { x: 181, y: 45 }],
    },
  };

  const diff = compareCriticalGeometry(left, right, 0.5);
  assert.equal(diff.equal, false);
  assert.equal(diff.maxDelta, 1);
  assert.deepEqual(
    diff.issues
      .map((issue) => [issue.code, issue.category, issue.key, issue.delta])
      .sort(),
    [
      ["GEOMETRY_MISMATCH", "componentBounds", "component:a:bounds", 1],
      [
        "GEOMETRY_MISMATCH",
        "connectionEndpoint",
        "connection:edge-a:endpoints",
        1,
      ],
      ["GEOMETRY_MISMATCH", "port", "port:a:out", 1],
      ["GEOMETRY_MISMATCH", "textBox", "component:a:text", 1],
    ].sort(),
  );
});

test("missing critical parts produce stable explicit issues instead of throwing", () => {
  const left = parts();
  const right = parts().filter((part) => part.role !== "port.marker");
  const diff = compareCriticalGeometry(left, right, 0.01);
  assert.equal(diff.equal, false);
  assert.deepEqual(diff.issues, [
    {
      code: "MISSING_RIGHT",
      category: "port",
      key: "port:a:out",
    },
  ]);
  assert.equal(diff.compared, 4);
});

test("tolerance is explicit and rejects invalid values", () => {
  assert.throws(
    () => compareCriticalGeometry(parts(), parts(), -1),
    /INVALID_GEOMETRY_TOLERANCE/,
  );
  assert.throws(
    () => compareCriticalGeometry(parts(), parts(), Number.NaN),
    /INVALID_GEOMETRY_TOLERANCE/,
  );
  assert.equal(compareCriticalGeometry(parts(), parts(), 0).equal, true);
});

test("rounded routes and canonical paths compare the real first and last endpoints", () => {
  const route: VectorPart = {
    componentId: "edge-a",
    role: "connection.route",
    style: {},
    geometry: {
      kind: "path",
      open: true,
      commands: [
        { kind: "move", x: 110, y: 45 },
        { kind: "line", x: 150, y: 45 },
        { kind: "cubic", x1: 158, y1: 45, x2: 160, y2: 50, x: 160, y: 55 },
        { kind: "line", x: 160, y: 100 },
      ],
    },
  };
  const polyline: VectorPart = {
    ...route,
    geometry: {
      kind: "polyline",
      points: [
        { x: 110, y: 45 },
        { x: 160, y: 100 },
      ],
    },
  };
  assert.equal(compareCriticalGeometry([route], [polyline], 0).equal, true);
  assert.throws(
    () =>
      compareCriticalGeometry(
        [
          {
            ...route,
            geometry: { ...route.geometry, open: false },
          } as unknown as VectorPart,
        ],
        [polyline],
        0,
      ),
    /INVALID_CRITICAL_GEOMETRY/,
  );
});
