import assert from "node:assert/strict";
import { test } from "vitest";
import { normalizeClosedSvgPath as path } from "../../src/core/model/v1/svg-path.js";
import { normalizeVectorParts } from "../../src/core/model/v1/vector-geometry.js";

test("relative commands, implicit lineto and close restore the subpath origin", () => {
  assert.deepEqual(path("m10,20 3-4h5v6z m2 3l1 2z").commands, [
    { kind: "move", x: 10, y: 20 },
    { kind: "line", x: 13, y: 16 },
    { kind: "line", x: 18, y: 16 },
    { kind: "line", x: 18, y: 22 },
    { kind: "close" },
    { kind: "move", x: 12, y: 23 },
    { kind: "line", x: 13, y: 25 },
    { kind: "close" },
  ]);
});
test("smooth cubic reflects only a preceding cubic control", () => {
  const result = path("M1 2c1 2 3 4 5 6s3 4 5 6l1 1S20 20 25 25Z").commands;
  assert.deepEqual(result[2], {
    kind: "cubic",
    x1: 8,
    y1: 10,
    x2: 9,
    y2: 12,
    x: 11,
    y: 14,
  });
  assert.deepEqual(result[4], {
    kind: "cubic",
    x1: 12,
    y1: 15,
    x2: 20,
    y2: 20,
    x: 25,
    y: 25,
  });
});
test("quadratic and smooth quadratic convert exactly to cubics; control state resets", () => {
  assert.deepEqual(path("M0 0Q3 6 6 0t6 0L15 0T21 0Z").commands, [
    { kind: "move", x: 0, y: 0 },
    { kind: "cubic", x1: 2, y1: 4, x2: 4, y2: 4, x: 6, y: 0 },
    { kind: "cubic", x1: 8, y1: -4, x2: 10, y2: -4, x: 12, y: 0 },
    { kind: "line", x: 15, y: 0 },
    { kind: "cubic", x1: 15, y1: 0, x2: 17, y2: 0, x: 21, y: 0 },
    { kind: "close" },
  ]);
});
test("compact arc flags, adjacent decimals, exponents and repeated arcs are accepted", () => {
  assert.deepEqual(path("M.5.5a2 3 45 0110-2 4 5 0 10-1e1.25Z").commands, [
    { kind: "move", x: 0.5, y: 0.5 },
    {
      kind: "arc",
      rx: 2,
      ry: 3,
      rotation: 45,
      largeArc: false,
      sweep: true,
      x: 10.5,
      y: -1.5,
    },
    {
      kind: "arc",
      rx: 4,
      ry: 5,
      rotation: 0,
      largeArc: true,
      sweep: false,
      x: 0.5,
      y: -1.25,
    },
    { kind: "close" },
  ]);
});
test("real built-in file/folder icon paths retain arcs and evenodd subpaths", () => {
  for (const source of [
    "M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z",
    "M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z M14 2v6h6z",
  ]) {
    const geometry = path(source, "evenodd");
    const parts = normalizeVectorParts([
      { componentId: "tree", role: "native.icon-path", style: {}, geometry },
    ]);
    assert.equal(parts[0].geometry.kind, "path");
    assert.ok(
      Object.isFrozen(geometry) &&
        Object.isFrozen(geometry.commands) &&
        Object.isFrozen(geometry.commands[0]),
    );
  }
});
for (const input of [
  "",
  "L0 0Z",
  "M0",
  "M,0 0Z",
  "M0,,0Z",
  "M0 0,Z",
  "M0 0L1 1,Z",
  "M0 0Z,",
  "M0 0X1 1Z",
  "M0 0C1 2 3 4Z",
  "M0 0A1 2 0 2 0 3 4Z",
  "M0 0A-1 2 0 0 1 3 4Z",
  "M0 0L1e999 0Z",
  "M0 0A1 2 0 0.0 1 3 4Z",
  "M0 0LNaN 1Z",
  "M1e308 0l1e308 0Z",
]) {
  test(`malformed/nonfinite path rejected atomically: ${input}`, () =>
    assert.throws(() => path(input), /INVALID_SVG_PATH/));
}
for (const input of ["M0 0", "M0 0L2 2", "M0 0L1 1M2 2Z", "M0 0ZL1 1"]) {
  test(`open subpath is never silently closed: ${input}`, () =>
    assert.throws(() => path(input), /UNSUPPORTED_OPEN_SVG_PATH/));
}
