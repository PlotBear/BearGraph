import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "vitest";
import { Ajv2020 } from "ajv/dist/2020.js";
import {
  validateGraphJsonV1,
  validateGraphJsonV1Text,
  type ConnectionEndpointV1,
} from "../../src/index.js";
import { createDomainTestSupport } from "./test-support.js";

const { VALID_FLOWCHART } = createDomainTestSupport();
const schema = JSON.parse(
  readFileSync(new URL("../../src/spec/schema.json", import.meta.url), "utf8"),
);
const ajv = new Ajv2020({ strict: true, allErrors: true, useDefaults: true });
const validateSchema = ajv.compile(schema);

for (const source of [undefined, "auto", "fixed"] as const)
  for (const target of [undefined, "auto", "fixed"] as const) {
    test(`endpoint attachment source=${source ?? "omitted"}, target=${target ?? "omitted"} is independent and round-trips`, () => {
      const graph = structuredClone(VALID_FLOWCHART),
        connection = graph.connections[0]!;
      const original = structuredClone(connection),
        portsBefore = JSON.stringify(
          graph.components.map((component) => component.ports),
        );
      const sourceEndpoint: ConnectionEndpointV1 = {
        ...connection.source,
        ...(source ? { attachment: source } : {}),
      };
      const targetEndpoint: ConnectionEndpointV1 = {
        ...connection.target,
        ...(target ? { attachment: target } : {}),
      };
      Object.assign(connection, {
        source: sourceEndpoint,
        target: targetEndpoint,
      });
      const bytes = JSON.stringify(graph);
      assert.equal(
        validateSchema(graph),
        true,
        ajv.errorsText(validateSchema.errors),
      );
      assert.equal(validateGraphJsonV1(graph).valid, true);
      const reopened = validateGraphJsonV1Text(bytes);
      assert.equal(reopened.valid, true);
      if (!reopened.valid) return;
      assert.deepEqual(reopened.value.connections[0], connection);
      assert.equal(
        JSON.stringify(graph),
        bytes,
        "validation does not materialize a policy default",
      );
      assert.equal(
        Object.hasOwn(connection.source, "attachment"),
        source !== undefined,
      );
      assert.equal(
        Object.hasOwn(connection.target, "attachment"),
        target !== undefined,
      );
      assert.equal(connection.ownerId, original.ownerId);
      for (const side of ["source", "target"] as const) {
        assert.equal(connection[side].componentId, original[side].componentId);
        assert.equal(connection[side].portId, original[side].portId);
        assert.equal(connection[side].objectId, original[side].objectId);
      }
      assert.equal(
        JSON.stringify(graph.components.map((component) => component.ports)),
        portsBefore,
      );
    });
  }

for (const side of ["source", "target"] as const)
  test(`${side}: attachment is a closed optional enum`, () => {
    for (const attachment of [
      "",
      "AUTO",
      "Fixed",
      " auto",
      "auto ",
      "automatic",
      null,
      false,
      0,
      {},
      [],
      ["auto"],
    ]) {
      const graph = structuredClone(VALID_FLOWCHART);
      Object.assign(graph.connections[0]![side], { attachment });
      assert.equal(validateSchema(graph), false, JSON.stringify(attachment));
      assert.ok(
        validateSchema.errors?.some(
          (error) => error.instancePath === `/connections/0/${side}/attachment`,
        ),
      );
      const result = validateGraphJsonV1(graph);
      assert.equal(result.valid, false);
      assert.ok(
        result.issues.some(
          (issue) =>
            issue.code === "SCHEMA_VIOLATION" &&
            issue.jsonPointer === `/connections/0/${side}/attachment`,
        ),
      );
    }
  });

test("legacy default-position ports and auto route never imply attachment:auto", () => {
  const graph = structuredClone(VALID_FLOWCHART);
  // Make every connection use auto routing, leaving canonical default ports.
  for (const connection of graph.connections)
    Object.assign(connection, { route: { mode: "auto" } });
  const bytes = JSON.stringify(graph);
  assert.equal(validateSchema(graph), true);
  const result = validateGraphJsonV1Text(bytes);
  assert.equal(result.valid, true);
  if (!result.valid) return;
  assert.equal(JSON.stringify(result.value), bytes);
  for (const connection of result.value.connections)
    for (const side of ["source", "target"] as const) {
      assert.equal(Object.hasOwn(connection[side], "attachment"), false);
      assert.equal(connection[side].attachment ?? "fixed", "fixed");
    }
});

test("attachment does not weaken endpoint closure or exact canonical port lookup", () => {
  for (const attachment of ["auto", "fixed"] as const) {
    const graph = structuredClone(VALID_FLOWCHART);
    Object.assign(graph.connections[0]!.source, {
      attachment,
      portId: "missing-port",
    });
    assert.equal(validateSchema(graph), true);
    const result = validateGraphJsonV1(graph);
    assert.equal(result.valid, false);
    assert.ok(result.issues.some((issue) => issue.code === "UNKNOWN_PORT"));
    const unknownProperty = structuredClone(VALID_FLOWCHART);
    Object.assign(unknownProperty.connections[0]!.source, {
      attachment,
      attachmentHint: "auto",
    });
    assert.equal(
      validateSchema(unknownProperty),
      false,
      "endpoint additionalProperties remains false",
    );
  }
});
