import { mutableCopy, type Mutable } from "./mutable.js";
import type { ComponentDefinitionLike } from "../../src/core/domain/graph-json-v1/hierarchy.js";
import assert from "node:assert/strict";
import { test } from "vitest";
import { createDomainTestSupport } from "./test-support.js";
import {
  assertGraphJsonV1,
  validateGraphJsonV1,
  validateGraphJsonV1Text,
  GraphJsonValidationError,
  type GraphJsonV1,
  type RuntimeDefinitionRegistryLike,
} from "../../src/index.js";

const { VALID_FLOWCHART } = createDomainTestSupport();

function clone(): Mutable<GraphJsonV1> {
  return mutableCopy(VALID_FLOWCHART);
}

function codes(result: ReturnType<typeof validateGraphJsonV1>): string[] {
  return result.issues.map((issue) => issue.code);
}

test("reports errors without repairing or mutating input", () => {
  const input = clone();
  input.components[1].id = "step-1";
  input.components[1].placement.parentId = "missing";
  const before = structuredClone(input);
  const result = validateGraphJsonV1(input);
  assert.equal(result.valid, false);
  assert.ok(
    result.issues.some(
      (issue) =>
        issue.code === "DUPLICATE_COMPONENT_ID" &&
        issue.jsonPointer === "/components/1/id",
    ),
  );
  assert.ok(result.issues.some((issue) => issue.code === "UNKNOWN_PARENT"));
  assert.deepEqual(input, before);
  assert.equal("value" in result, false);
});

test("valid input is returned as an identity-preserving read-only success", () => {
  const input = clone();
  const result = validateGraphJsonV1(input);
  assert.equal(result.valid, true);
  assert.equal(result.issues.length, 0);
  assert.equal(result.value, input);
});

test("schema and unknown fields are strict errors with stable pointers", () => {
  const input = clone() as GraphJsonV1 & { unexpected?: unknown };
  input.unexpected = true;
  const result = validateGraphJsonV1(input);
  assert.equal(result.valid, false);
  assert.ok(
    result.issues.some(
      (issue) =>
        issue.code === "SCHEMA_VIOLATION" &&
        issue.jsonPointer === "/unexpected",
    ),
  );
  assert.equal("unexpected" in input, true);
});

test("duplicate component, connection and port ids are rejected", () => {
  const duplicateComponent = clone();
  duplicateComponent.components[1].id = duplicateComponent.components[0].id;
  assert.ok(
    codes(validateGraphJsonV1(duplicateComponent)).includes(
      "DUPLICATE_COMPONENT_ID",
    ),
  );
  const duplicateConnection = clone();
  duplicateConnection.connections.push({
    ...duplicateConnection.connections[0]!,
  });
  assert.ok(
    codes(validateGraphJsonV1(duplicateConnection)).includes(
      "DUPLICATE_CONNECTION_ID",
    ),
  );
  const duplicatePort = clone();
  const first = duplicatePort.components[1];
  const port = first.ports[0];
  assert.ok(port);
  (first.ports as Array<typeof port>).push({ ...port });
  assert.ok(
    codes(validateGraphJsonV1(duplicatePort)).includes("DUPLICATE_PORT_ID"),
  );
});

test("parent references are closed, acyclic and slot-aware", () => {
  const missing = clone();
  missing.components[1].placement.parentId = "missing";
  assert.ok(codes(validateGraphJsonV1(missing)).includes("UNKNOWN_PARENT"));
  const cycle = clone();
  cycle.components[0].placement.parentId = "step-3";
  cycle.components[1].placement.parentId = "step-1";
  cycle.components[2].placement.parentId = "step-2";
  const cycleResult = validateGraphJsonV1(cycle);
  assert.equal(cycleResult.valid, false);
  assert.ok(cycleResult.issues.some((issue) => issue.code === "PARENT_CYCLE"));
});

test("connection endpoints, ports, library refs and asset refs are validated", () => {
  const badConnection = clone();
  badConnection.connections[0].target.portId = "missing-port";
  assert.ok(codes(validateGraphJsonV1(badConnection)).includes("UNKNOWN_PORT"));
  const badLibrary = clone();
  badLibrary.components[0].libraryRef = "missing-library";
  assert.ok(codes(validateGraphJsonV1(badLibrary)).includes("UNKNOWN_LIBRARY"));
  const badOwner = clone();
  badOwner.connections[0].ownerId = "missing-owner";
  assert.ok(
    codes(validateGraphJsonV1(badOwner)).includes("UNKNOWN_CONNECTION_OWNER"),
  );
  const badAsset = clone();
  badAsset.components[0].assetRef = "missing-asset";
  assert.ok(codes(validateGraphJsonV1(badAsset)).includes("UNKNOWN_ASSET"));
});

test("connection ids are not valid connection owners", () => {
  const ownerAsConnection = clone();
  ownerAsConnection.connections[0].ownerId =
    ownerAsConnection.connections[0].id;
  const result = validateGraphJsonV1(ownerAsConnection);
  assert.equal(result.valid, false);
  assert.ok(codes(result).includes("UNKNOWN_CONNECTION_OWNER"));
});

test("non-finite numbers and configured limits are rejected without truncation", () => {
  const nonFiniteInput = clone();
  nonFiniteInput.page.width = Number.POSITIVE_INFINITY;
  const nonFinite = validateGraphJsonV1(nonFiniteInput);
  assert.equal(nonFinite.valid, false);
  assert.ok(
    codes(nonFinite).some(
      (code) => code === "SCHEMA_VIOLATION" || code === "NON_FINITE_NUMBER",
    ),
  );
  const nanInput = clone();
  nanInput.components[1].bounds.x = Number.NaN;
  assert.equal(validateGraphJsonV1(nanInput).valid, false);
  const limited = validateGraphJsonV1(VALID_FLOWCHART, { maxComponents: 1 });
  assert.equal(limited.valid, false);
  assert.ok(codes(limited).includes("LIMIT_EXCEEDED"));
  const longText = clone();
  longText.metadata.title = "x".repeat(11);
  assert.ok(
    codes(validateGraphJsonV1(longText, { maxTextLength: 10 })).includes(
      "LIMIT_EXCEEDED",
    ),
  );
});

test("the persisted font contract is pt-only and rejects font identity or px fields", () => {
  const valid = clone();
  const validResult = validateGraphJsonV1(valid);
  assert.equal(validResult.valid, true);
  assert.equal(
    validResult.valid && validResult.value.theme.text.fontSizePt,
    12,
  );

  const withFamily = clone() as GraphJsonV1 & {
    theme: GraphJsonV1["theme"] & { text: Record<string, unknown> };
  };
  withFamily.theme.text = { fontSizePt: 12, fontFamily: "Arial" };
  assert.equal(validateGraphJsonV1(withFamily).valid, false);

  const withPx = clone() as GraphJsonV1 & {
    theme: GraphJsonV1["theme"] & { text: Record<string, unknown> };
  };
  withPx.theme.text = { fontSizePt: 12, fontSizePx: 16 };
  assert.equal(validateGraphJsonV1(withPx).valid, false);

  const nested = clone();
  nested.components[1].layout = { plugin: { fontSizePx: 16 } };
  assert.equal(validateGraphJsonV1(nested).valid, false);
});
function runtimeComponentDefinition(revision: number): ComponentDefinitionLike {
  return {
    kind: "flowchart.node",
    version: revision,
    semanticFamily: "flowchart",
    editModel: "N",
    slots: [],
    portRules: [
      {
        id: "out",
        binding: "component",
        direction: "out",
        connectionKinds: ["connection.flow"],
      },
      {
        id: "in",
        binding: "component",
        direction: "in",
        connectionKinds: ["connection.flow"],
      },
    ],
    dataSchema: {
      id: "flowchart.node.runtime",
      version: 1,
      listObjects: () => [],
    },
  };
}

function runtimeDocument(): Mutable<GraphJsonV1> {
  return clone();
}

test("runtime resolves library package versions independently from same-library component revisions", () => {
  const value = runtimeDocument();
  const library = { package: "@acme/flow-components", version: "2.3.4" };
  for (const component of value.components) component.libraryRef = "shared";
  value.libraries.shared = library;
  value.components[0]!.version = 41;
  value.components[1]!.version = 41;
  value.components[2]!.version = 42;

  const registry: RuntimeDefinitionRegistryLike = {
    resolve(lookup) {
      if (lookup.libraryRef !== "shared" || lookup.kind !== "flowchart.node")
        return undefined;
      return [41, 42].includes(lookup.version)
        ? runtimeComponentDefinition(lookup.version)
        : undefined;
    },
    resolveLibrary(libraryRef) {
      return libraryRef === "shared" ? library : undefined;
    },
  };
  const result = validateGraphJsonV1(value, { registry });
  assert.equal(result.valid, true, JSON.stringify(result.issues));
});

test("runtime rejects unknown libraries and exact-missing component or connection definitions", () => {
  const unknownLibrary = clone();
  unknownLibrary.components[0].libraryRef = "missing";
  const unknownLibraryResult = validateGraphJsonV1(unknownLibrary);
  assert.equal(unknownLibraryResult.valid, false);
  assert.ok(codes(unknownLibraryResult).includes("UNKNOWN_LIBRARY"));

  const registry: RuntimeDefinitionRegistryLike = {
    resolve(lookup) {
      return lookup.libraryRef === "core" &&
        lookup.kind === "flowchart.node" &&
        lookup.version === 1
        ? runtimeComponentDefinition(1)
        : undefined;
    },
  };
  const missingComponent = clone();
  missingComponent.components[0] = {
    ...missingComponent.components[0]!,
    libraryRef: "core",
    version: 2,
  };
  assert.ok(
    codes(validateGraphJsonV1(missingComponent, { registry })).includes(
      "COMPONENT_DEFINITION_NOT_FOUND",
    ),
  );

  const missingConnection = clone();
  missingConnection.libraries.custom = {
    package: "@acme/connectors",
    version: "5.0.0",
  };
  missingConnection.connections[0]!.libraryRef = "custom";
  assert.ok(
    codes(validateGraphJsonV1(missingConnection, { registry })).includes(
      "CONNECTION_DEFINITION_NOT_FOUND",
    ),
  );
});

test("runtime rejects mismatched component library, kind, revision and family identities", () => {
  const value = clone();
  const queries: Array<{ libraryRef: string; kind: string; version: number }> =
    [];
  const kindMismatch: RuntimeDefinitionRegistryLike = {
    resolve: () => ({
      ...runtimeComponentDefinition(1),
      kind: "flowchart.subgraph",
    }),
  };
  const revisionMismatch: RuntimeDefinitionRegistryLike = {
    resolve: () => ({ ...runtimeComponentDefinition(2) }),
  };
  const familyMismatch: RuntimeDefinitionRegistryLike = {
    resolve: () => ({
      ...runtimeComponentDefinition(1),
      semanticFamily: "class",
    }),
  };
  const libraryAware: RuntimeDefinitionRegistryLike = {
    resolve(lookup) {
      queries.push(lookup);
      return lookup.libraryRef === "declared"
        ? runtimeComponentDefinition(1)
        : undefined;
    },
  };
  const wrongLibrary = clone();
  for (const component of wrongLibrary.components)
    component.libraryRef = "undeclared";
  wrongLibrary.libraries.undeclared = {
    package: "@acme/wrong",
    version: "1.0.0",
  };
  for (const registry of [
    kindMismatch,
    revisionMismatch,
    familyMismatch,
    libraryAware,
  ]) {
    assert.equal(validateGraphJsonV1(value, { registry }).valid, false);
  }
  assert.ok(queries.every((query) => query.libraryRef === "core"));
  assert.ok(!queries.some((query) => query.libraryRef === "declared"));
  assert.equal(
    validateGraphJsonV1(wrongLibrary, { registry: libraryAware }).valid,
    false,
  );
});

test("runtime rejects custom connections without an exact connection definition", () => {
  const value = clone();
  value.libraries.custom = { package: "@acme/connectors", version: "5.0.0" };
  value.connections[0]!.libraryRef = "custom";
  const registry: RuntimeDefinitionRegistryLike = {
    resolve: (lookup) =>
      lookup.libraryRef === "core"
        ? runtimeComponentDefinition(lookup.version)
        : undefined,
  };
  const result = validateGraphJsonV1(value, { registry });
  assert.equal(result.valid, false);
  assert.ok(codes(result).includes("CONNECTION_DEFINITION_NOT_FOUND"));
});

test("runtime rejects a core connection revision that is not version 1", () => {
  const value = clone();
  value.connections[0]!.version = 2;
  const registry: RuntimeDefinitionRegistryLike = {
    resolve: () => runtimeComponentDefinition(1),
  };
  const result = validateGraphJsonV1(value, { registry });
  assert.equal(result.valid, false);
  assert.ok(codes(result).includes("CONNECTION_DEFINITION_NOT_FOUND"));
});

test("runtime rejects resolved connection identities that do not match exactly", () => {
  const value = clone();
  const exact = {
    libraryRef: "core",
    kind: "connection.flow",
    version: 1,
    semanticFamily: "flowchart" as const,
    semanticKind: "edge",
  };
  for (const change of [
    { libraryRef: "foreign" },
    { kind: "connection.relation" },
    { version: 2 },
    { semanticFamily: "class" as const },
    { semanticKind: "subgraph" },
  ]) {
    const registry: RuntimeDefinitionRegistryLike = {
      resolve: () => runtimeComponentDefinition(1),
      resolveConnection: () => ({ ...exact, ...change }),
    };
    const result = validateGraphJsonV1(value, { registry });
    assert.equal(result.valid, false, JSON.stringify(change));
    assert.ok(
      codes(result).includes("CONNECTION_DEFINITION_MISMATCH"),
      JSON.stringify(change),
    );
  }
});

test("runtime rejects mismatched resolved library package metadata without conflating revisions", () => {
  const value = clone();
  const wrongPackage: RuntimeDefinitionRegistryLike = {
    resolve: () => runtimeComponentDefinition(1),
    resolveLibrary: () => ({ package: "@acme/other", version: "1.0.0" }),
  };
  const wrongVersion: RuntimeDefinitionRegistryLike = {
    resolve: () => runtimeComponentDefinition(1),
    resolveLibrary: () => ({ package: "basic", version: "2.0.0" }),
  };
  for (const registry of [wrongPackage, wrongVersion]) {
    const result = validateGraphJsonV1(value, { registry });
    assert.equal(result.valid, false);
    assert.ok(codes(result).includes("LIBRARY_DEFINITION_MISMATCH"));
  }
});

test("text parsing distinguishes syntax errors from protocol errors", () => {
  const input = clone();
  const result = validateGraphJsonV1Text(JSON.stringify(input));
  assert.equal(result.valid, true);
  const invalid = validateGraphJsonV1Text("{");
  assert.equal(invalid.valid, false);
  assert.ok(
    invalid.issues.some(
      (issue) =>
        issue.code === "JSON_SYNTAX_ERROR" && issue.jsonPointer === "/",
    ),
  );
  const protocol = validateGraphJsonV1Text(
    JSON.stringify({ format: "beargraph", schemaVersion: 1 }),
  );
  assert.equal(protocol.valid, false);
  assert.ok(protocol.issues.some((issue) => issue.code === "SCHEMA_VIOLATION"));
});

test("assertion helper throws structured diagnostics and does not mutate", () => {
  const input = clone();
  input.components[1].id = "step-1";
  const before = structuredClone(input);
  assert.throws(
    () => assertGraphJsonV1(input),
    (error) => {
      assert.ok(error instanceof GraphJsonValidationError);
      assert.equal(error.name, "GraphJsonValidationError");
      assert.equal(error.issues.length > 0, true);
      return true;
    },
  );
  assert.deepEqual(input, before);
});

test("JSON byte limits include UTF-8 payload size and fail closed", () => {
  const bytes = Buffer.byteLength(JSON.stringify(VALID_FLOWCHART), "utf8");
  const limited = validateGraphJsonV1(VALID_FLOWCHART, {
    maxGraphJsonBytes: bytes - 1,
  });
  assert.equal(limited.valid, false);
  assert.ok(
    limited.issues.some(
      (issue) => issue.code === "LIMIT_EXCEEDED" && issue.jsonPointer === "/",
    ),
  );
  assert.equal(
    validateGraphJsonV1(VALID_FLOWCHART, { maxGraphJsonBytes: bytes }).valid,
    true,
  );

  const unicode = clone();
  unicode.metadata.title = "流程图";
  const unicodeBytes = Buffer.byteLength(JSON.stringify(unicode), "utf8");
  assert.ok(unicodeBytes > JSON.stringify(unicode).length);
  assert.equal(
    validateGraphJsonV1(unicode, { maxGraphJsonBytes: unicodeBytes - 1 }).valid,
    false,
  );
});
