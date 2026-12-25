import assert from "node:assert/strict";
import { test } from "vitest";
import {
  MINDMAP_SHAPES,
  isMindmapShape,
  resolveMindmapShape,
} from "../../src/core/domain/mindmap-shapes.js";
test("mindmap exposes exactly seven canonical official authoring shapes and keeps aliases read-only", () => {
  assert.deepEqual(MINDMAP_SHAPES, [
    "default",
    "rect",
    "rounded-rect",
    "circle",
    "cloud",
    "bang",
    "hexagon",
  ]);
  for (const shape of MINDMAP_SHAPES) {
    assert.equal(isMindmapShape(shape), true);
    assert.equal(resolveMindmapShape(shape), shape);
  }
  for (const alias of ["roundedRect", "rounded", "task", "refdoc"])
    assert.equal(isMindmapShape(alias), false);
  assert.equal(resolveMindmapShape("roundedRect"), "rounded-rect");
  assert.equal(resolveMindmapShape("task"), "default");
  for (const value of ["diamond", "network", "ellipse", undefined, null, 42])
    assert.throws(() => resolveMindmapShape(value), /INVALID_MINDMAP_SHAPE/);
});
