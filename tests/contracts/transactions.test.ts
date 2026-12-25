import assert from "node:assert/strict";
import { test } from "vitest";
import {
  executeGraphCommand,
  createComponentDefinitionRegistry,
  registerProductionFamilyDefinitions,
  type GraphCommandContext,
  type GraphTransactionResult,
} from "../../src/index.js";
import pie from "../../examples/gallery/pie-official.json";
const registry = createComponentDefinitionRegistry();
registerProductionFamilyDefinitions(registry);
const VALID_PIE_COMMAND = structuredClone(pie);
const component = VALID_PIE_COMMAND.components[0];
component.id = "pie-1";
Object.assign(component.data.objects[1], { id: "travel", value: 60 });
const context: GraphCommandContext = {
  actor: "test-user",
  now: () => "2026-10-26T00:00:00.000Z",
  componentRegistry: registry,
};

function setPieValue(objectId: string, value: number) {
  return { type: "setPieValue", componentId: "pie-1", objectId, value };
}
function pieValue(document: GraphTransactionResult["document"]): unknown {
  const pie = document.components.find((component) => component.id === "pie-1");
  const objects = pie?.data.objects;
  return Array.isArray(objects)
    ? (
        objects.find(
          (item) =>
            item !== null && typeof item === "object" && item.id === "travel",
        ) as { value?: unknown } | undefined
      )?.value
    : undefined;
}

test("a command validates a complete candidate and leaves input unchanged on failure", () => {
  const before = structuredClone(VALID_PIE_COMMAND);
  const result = executeGraphCommand(
    VALID_PIE_COMMAND,
    setPieValue("travel", 55),
    context,
  );
  assert.equal(pieValue(result.document), 55);
  assert.deepEqual(VALID_PIE_COMMAND, before);
  assert.throws(
    () =>
      executeGraphCommand(
        VALID_PIE_COMMAND,
        setPieValue("missing", 10),
        context,
      ),
    /UNKNOWN_OBJECT/,
  );
});

test("semantic command produces one atomic semantic change and candidate document", () => {
  const before = structuredClone(VALID_PIE_COMMAND);
  const result = executeGraphCommand(
    VALID_PIE_COMMAND,
    setPieValue("travel", 55),
    context,
  );
  assert.equal(result.changes.length, 1);
  assert.deepEqual(result.changes[0], {
    type: "setPieValue",
    componentId: "pie-1",
    objectId: "travel",
    path: "/components/0/data/objects/1/value",
    before: 60,
    after: 55,
  });
  assert.deepEqual(VALID_PIE_COMMAND, before);
});

test("non-finite values, unknown components and unsupported commands fail without partial results", () => {
  const before = structuredClone(VALID_PIE_COMMAND);
  for (const [command, pattern] of [
    [
      {
        type: "setPieValue",
        componentId: "pie-1",
        objectId: "travel",
        value: Number.NaN,
      },
      /INVALID_COMMAND/,
    ],
    [
      {
        type: "setPieValue",
        componentId: "missing",
        objectId: "travel",
        value: 10,
      },
      /UNKNOWN_COMPONENT/,
    ],
    [
      {
        type: "setPieValue",
        componentId: "pie-1",
        objectId: "travel",
        value: 10,
        extra: true,
      },
      /INVALID_COMMAND/,
    ],
    [
      { type: "setText", componentId: "step-1", text: "审核" },
      /UNSUPPORTED_COMMAND/,
    ],
  ] as const) {
    assert.throws(
      () => executeGraphCommand(VALID_PIE_COMMAND, command as never, context),
      pattern,
    );
  }
  assert.deepEqual(VALID_PIE_COMMAND, before);
});

test("command context cancellation fails before creating a result", () => {
  const controller = new AbortController();
  controller.abort();
  assert.throws(
    () =>
      executeGraphCommand(VALID_PIE_COMMAND, setPieValue("travel", 20), {
        ...context,
        signal: controller.signal,
      }),
    /ABORTED/,
  );
});
