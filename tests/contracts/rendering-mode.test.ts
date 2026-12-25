import assert from "node:assert/strict";
import { test } from "vitest";
import {
  assertCustomRenderingMode,
  readRenderingMode,
} from "../../src/core/domain/graph-json-v1/rendering-mode.js";
import { validateGraphJsonV1 } from "../../src/core/domain/graph-json-v1/validation.js";
import { createDomainTestSupport } from "./test-support.js";

const { VALID_FLOWCHART } = createDomainTestSupport();

test("legacy rendering intent stays unknown; custom compatibility never writes a default", () => {
  const before = JSON.stringify(VALID_FLOWCHART);
  assert.equal(
    readRenderingMode(VALID_FLOWCHART.metadata.renderingMode),
    undefined,
  );
  assertCustomRenderingMode(undefined);
  assert.equal(JSON.stringify(VALID_FLOWCHART), before);
});

for (const mode of ["native", "custom"] as const) {
  test(`strict schema and runtime reader accept explicit ${mode} intent`, () => {
    const renderingMode = { version: 1, mode } as const;
    const document = {
      ...VALID_FLOWCHART,
      metadata: { ...VALID_FLOWCHART.metadata, renderingMode },
    };
    const value = JSON.parse(JSON.stringify(document));
    assert.equal(validateGraphJsonV1(value).valid, true);
    assert.equal(readRenderingMode(value.metadata.renderingMode), mode);
    assert.equal(Object.hasOwn(value.metadata, "restorationEligible"), false);
    if (mode === "native")
      assert.throws(() => assertCustomRenderingMode(renderingMode), {
        code: "MERMAID_NATIVE_SCENE_REQUIRED",
      });
    else assertCustomRenderingMode(renderingMode);
  });
}

for (const invalid of [
  null,
  "native",
  [],
  {},
  { mode: "native" },
  { version: 1 },
  { version: 2, mode: "native" },
  { version: "1", mode: "native" },
  { version: 1, mode: "unknown" },
  { version: 1, mode: "native", restorationEligible: true },
]) {
  test(`rejects malformed or future rendering intent: ${JSON.stringify(invalid)}`, () => {
    const document = {
      ...VALID_FLOWCHART,
      metadata: { ...VALID_FLOWCHART.metadata, renderingMode: invalid },
    };
    assert.equal(validateGraphJsonV1(document).valid, false);
    assert.throws(() => readRenderingMode(invalid), {
      code: "INVALID_RENDERING_MODE",
    });
    assert.throws(() => assertCustomRenderingMode(invalid), {
      code: "INVALID_RENDERING_MODE",
    });
  });
}

test("runtime mode inspection rejects getters and hidden or symbolic additions without evaluating them", () => {
  let reads = 0;
  const getter = {
    version: 1,
    get mode() {
      reads++;
      return "custom";
    },
  };
  const hidden = Object.defineProperty(
    { version: 1, mode: "custom" },
    "extra",
    { value: true },
  );
  for (const value of [
    getter,
    hidden,
    { version: 1, mode: "custom", [Symbol("extra")]: true },
    Object.create({ version: 1, mode: "custom" }),
  ]) {
    assert.throws(() => readRenderingMode(value), {
      code: "INVALID_RENDERING_MODE",
    });
  }
  assert.equal(reads, 0);
});

test("mode is accepted only in metadata, never as a duplicate document field", () => {
  assert.equal(
    validateGraphJsonV1({
      ...VALID_FLOWCHART,
      renderingMode: { version: 1, mode: "native" },
    }).valid,
    false,
  );
});
