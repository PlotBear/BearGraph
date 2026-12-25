import assert from "node:assert/strict";
import { test } from "vitest";
import type { JsonObject } from "../../src/index.js";
import {
  type ComponentDataSchema,
  type ComponentDefinition,
} from "../../src/core/components/types.js";
import { createComponentDefinitionRegistry } from "../../src/index.js";
import { pieDefinitionV1 } from "./component-test-support.js";

function failingSchema(): ComponentDataSchema<JsonObject> {
  return {
    id: "test.failing",
    version: 1,
    validate(value: unknown, context) {
      if (
        !value ||
        typeof value !== "object" ||
        Array.isArray(value) ||
        !("required" in value)
      ) {
        return {
          valid: false,
          issues: [
            {
              code: "OBJECT_REQUIRED",
              severity: "error",
              message: "Object required.",
              jsonPointer: context.jsonPointer ?? "/",
            },
          ],
        };
      }
      return { valid: true, value: value as JsonObject, issues: [] };
    },
  };
}

function definition(
  kind = "mermaid.pie",
  version = 1,
): ComponentDefinition<JsonObject> {
  return {
    kind,
    version,
    semanticFamily: "pie",
    editModel: "D",
    allowedKinds: [{ kind: "pie", role: "semantic-root" }],
    libraryGroup: { id: "advanced", label: "高级组件" },
    dataSchema: pieDefinitionV1.dataSchema,
    slots: [],
    portRules: [],
    editor: { id: "pie-editor", kind: "object-list" },
    layoutId: "mermaid.pie",
    commands: [],
    exportPolicy: { preferred: "G", candidates: ["G", "S"] },
  };
}

function snapshotDefinition(item: ComponentDefinition<JsonObject>): string {
  return JSON.stringify(item);
}

test("registry resolves exact libraryRef + kind@version and never falls back silently", () => {
  const registry = createComponentDefinitionRegistry();
  const handle = registry.register(definition());
  assert.equal(handle.status, "registered");
  assert.equal(
    registry.resolve({ libraryRef: "core", kind: "mermaid.pie", version: 1 })
      ?.kind,
    "mermaid.pie",
  );
  assert.equal(
    registry.resolve({ libraryRef: "core", kind: "mermaid.pie", version: 2 }),
    undefined,
  );
  assert.equal(
    registry.resolve({ libraryRef: "other", kind: "mermaid.pie", version: 1 }),
    undefined,
  );
  assert.throws(() => registry.register(definition()), /already registered/);
});

test("registered definitions are immutable snapshots rather than caller-owned objects", () => {
  const registry = createComponentDefinitionRegistry();
  const mutable = definition() as ComponentDefinition<JsonObject> & {
    editor: { id: string; kind: string };
  };
  const before = snapshotDefinition(mutable);
  registry.register(mutable);
  mutable.editor.id = "mutated-after-register";
  assert.equal(
    snapshotDefinition(
      registry.get({ libraryRef: "core", kind: "mermaid.pie", version: 1 })!,
    ),
    before,
  );
  const received = registry.resolve({
    libraryRef: "core",
    kind: "mermaid.pie",
    version: 1,
  });
  assert.throws(() => {
    (received as any).editor.id = "mutated-through-get";
  });
  assert.equal(
    registry.resolve({ libraryRef: "core", kind: "mermaid.pie", version: 1 })
      ?.editor.id,
    "pie-editor",
  );
});

test("registration rejects invalid versions and missing schema/editor/exportPolicy", () => {
  const registry = createComponentDefinitionRegistry();
  assert.throws(
    () => registry.register(definition("mermaid.pie", 0)),
    /version/,
  );
  assert.throws(
    () =>
      registry.register({
        ...definition(),
        dataSchema: undefined,
      } as unknown as ComponentDefinition),
    /dataSchema/,
  );
  assert.throws(
    () =>
      registry.register({
        ...definition(),
        editor: undefined,
      } as unknown as ComponentDefinition),
    /editor/,
  );
  assert.throws(
    () =>
      registry.register({
        ...definition(),
        exportPolicy: undefined,
      } as unknown as ComponentDefinition),
    /exportPolicy/,
  );
});

test("schema validation returns structured diagnostics and never mutates the value", () => {
  const registry = createComponentDefinitionRegistry();
  registry.register({ ...definition(), dataSchema: failingSchema() });
  const resolved = registry.resolve({
    libraryRef: "core",
    kind: "mermaid.pie",
    version: 1,
  });
  assert.ok(resolved);
  const input = { items: [] };
  const result = resolved.dataSchema.validate(input, {
    jsonPointer: "/data",
    componentId: "pie-1",
  });
  assert.equal(result.valid, false);
  if (result.valid) assert.fail("Expected schema validation to fail.");
  assert.equal(result.issues[0]?.code, "OBJECT_REQUIRED");
  assert.equal(result.issues[0]?.jsonPointer, "/data");
  assert.deepEqual(input, { items: [] });
});

test("listing supports library groups without exposing edit models", () => {
  const registry = createComponentDefinitionRegistry();
  registry.register(definition());
  const listed = registry.list();
  assert.equal(listed.length, 1);
  assert.equal(listed[0]?.libraryGroup.id, "advanced");
  assert.equal(Object.hasOwn(listed[0] ?? {}, "editModel"), false);
  assert.equal(Object.hasOwn(listed[0] ?? {}, "dataSchema"), false);
  assert.deepEqual(registry.list({ libraryGroupId: "missing" }), []);
});

test("unregister is idempotent, removes only its own registration, and prevents stale handles", () => {
  const registry = createComponentDefinitionRegistry();
  const first = registry.register(definition());
  assert.equal(first.status, "registered");
  assert.equal(first.unregister(), true);
  assert.equal(first.status, "unregistered");
  assert.equal(first.unregister(), false);
  assert.equal(
    registry.resolve({ libraryRef: "core", kind: "mermaid.pie", version: 1 }),
    undefined,
  );
  registry.register(definition());
  const stale = registry.register({
    ...definition("mermaid.pie", 2),
    dataSchema: { ...definition().dataSchema, version: 2 },
  });
  stale.unregister();
  assert.equal(
    registry.resolve({ libraryRef: "core", kind: "mermaid.pie", version: 1 })
      ?.kind,
    "mermaid.pie",
  );
  assert.equal(
    registry.resolve({ libraryRef: "core", kind: "mermaid.pie", version: 2 }),
    undefined,
  );
});

test("definitions require all BearGraph data schema versions to agree", () => {
  const registry = createComponentDefinitionRegistry();
  const mismatch = definition();
  const schema = { ...mismatch.dataSchema, version: 2 };
  assert.throws(
    () => registry.register({ ...mismatch, dataSchema: schema }),
    /version/,
  );
});
