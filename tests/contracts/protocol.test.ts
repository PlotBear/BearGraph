import assert from "node:assert/strict";
import { test } from "vitest";
import { GRAPH_JSON_V1_VERSION, type GraphJsonV1 } from "../../src/index.js";
import {
  RENDERER_PROTOCOL_VERSION,
  RendererProtocolError,
  assertRendererProtocol,
  createRendererProtocol,
  isSupportedGraphJsonSchemaVersion,
  validateRendererProtocol,
} from "../../src/core/render/protocol.js";

function document(overrides: Record<string, unknown> = {}): unknown {
  return {
    format: "beargraph",
    schemaVersion: GRAPH_JSON_V1_VERSION,
    id: "protocol-doc",
    page: { width: 400, height: 300 },
    metadata: { diagramType: "flowchart" },
    libraries: { core: { package: "basic", version: "1.0.0" } },
    theme: { tokens: {}, text: { fontSizePt: 12 } },
    components: [],
    connections: [],
    assets: [],
    ...overrides,
  };
}

test("protocol version is public, frozen, and tied to exact BearGraph v1", () => {
  assert.equal(RENDERER_PROTOCOL_VERSION, 0);
  const protocol = createRendererProtocol();
  assert.equal(protocol.version, RENDERER_PROTOCOL_VERSION);
  assert.deepEqual(protocol.acceptedSchemaVersions, [1]);
  assert.equal(Object.isFrozen(protocol), true);
  assert.equal(Object.isFrozen(protocol.acceptedSchemaVersions), true);
});

test("supported schema check is exact and never accepts nearest or string versions", () => {
  assert.equal(isSupportedGraphJsonSchemaVersion(1), true);
  for (const value of [0, 2, 1.1, "1", null, undefined, Number.NaN]) {
    assert.equal(
      isSupportedGraphJsonSchemaVersion(value),
      false,
      String(value),
    );
  }
});

test("protocol accepts a valid BearGraph v1 document", () => {
  const result = validateRendererProtocol(document());
  assert.equal(result.valid, true);
  if (result.valid) {
    const value: GraphJsonV1 = result.value;
    assert.equal(value.format, "beargraph");
    assert.equal(value.schemaVersion, 1);
  }
});

test("protocol distinguishes unsupported schema, malformed protocol, and schema validation failures", () => {
  const unsupported = validateRendererProtocol(document({ schemaVersion: 2 }));
  assert.equal(unsupported.valid, false);
  if (!unsupported.valid)
    assert.ok(
      unsupported.issues.some(
        (issue) => issue.code === "UNSUPPORTED_SCHEMA_VERSION",
      ),
    );
  const malformed = validateRendererProtocol(document({ format: "mermaid" }));
  assert.equal(malformed.valid, false);
  if (!malformed.valid)
    assert.ok(
      malformed.issues.some((issue) => issue.code === "SCHEMA_VIOLATION"),
    );
  const nonObject = validateRendererProtocol(null);
  assert.equal(nonObject.valid, false);
  if (!nonObject.valid)
    assert.ok(
      nonObject.issues.some(
        (issue) => issue.code === "INVALID_PROTOCOL_DOCUMENT",
      ),
    );
});

test("assertRendererProtocol throws a structured, immutable diagnostic error", () => {
  try {
    assertRendererProtocol(document({ schemaVersion: 2 }));
    assert.fail("expected assertion failure");
  } catch (error) {
    assert.equal(error instanceof RendererProtocolError, true);
    assert.equal(
      (error as RendererProtocolError).code,
      "UNSUPPORTED_SCHEMA_VERSION",
    );
    assert.equal(
      Object.isFrozen((error as RendererProtocolError).issues),
      true,
    );
    assert.match(
      String((error as Error).message),
      /UNSUPPORTED_SCHEMA_VERSION/,
    );
  }
});

test("protocol never mutates or repairs the input document", () => {
  const input = document() as Record<string, unknown>;
  const before = structuredClone(input);
  const result = validateRendererProtocol(input);
  assert.equal(result.valid, true);
  assert.deepEqual(input, before);
  input.extra = true;
  assert.equal(validateRendererProtocol(input).valid, false);
});
