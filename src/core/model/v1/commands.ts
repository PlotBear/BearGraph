import {
  type SemanticCommand,
  type GraphCommandContext,
  type SemanticCommandDefinition,
  type SemanticChange,
  type GraphCommandRegistry,
} from "./types.js";
import { type GraphJsonV1 } from "../../domain/graph-json-v1/types.js";

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function invalid(message: string): never {
  throw new Error(`INVALID_COMMAND: ${message}`);
}

function exactKeys(
  command: SemanticCommand,
  expected: readonly string[],
): Record<string, unknown> {
  const record = command as unknown as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  const allowed = [...expected].sort();
  if (
    keys.length !== allowed.length ||
    keys.some((key, index) => key !== allowed[index])
  ) {
    invalid(`expected fields ${allowed.join(", ")}`);
  }
  return record;
}

function requiredString(
  record: Record<string, unknown>,
  field: string,
): string {
  const value = record[field];
  if (typeof value !== "string" || value.length === 0 || value.length > 256)
    invalid(`${field} must be a non-empty id`);
  return value;
}

function setPieValue(
  candidate: GraphJsonV1,
  command: SemanticCommand,
): SemanticChange {
  const record = exactKeys(command, [
    "type",
    "componentId",
    "objectId",
    "value",
  ]);
  const componentId = requiredString(record, "componentId");
  const objectId = requiredString(record, "objectId");
  if (
    typeof record.value !== "number" ||
    !Number.isFinite(record.value) ||
    record.value < 0
  ) {
    invalid("value must be a finite non-negative number");
  }
  const componentIndex = candidate.components.findIndex(
    (component) => component.id === componentId,
  );
  if (componentIndex < 0) throw new Error(`UNKNOWN_COMPONENT: ${componentId}`);
  const component = candidate.components[componentIndex]!;
  if (component.kind !== "mermaid.pie" || component.version !== 1) {
    throw new Error(
      `COMMAND_NOT_APPLICABLE: setPieValue requires mermaid.pie@1`,
    );
  }
  const objects = component.data.objects;
  if (!Array.isArray(objects))
    throw new Error(
      `COMMAND_NOT_APPLICABLE: mermaid.pie@1 requires data.objects`,
    );
  const objectIndex = objects.findIndex(
    (item) => isRecord(item) && item.id === objectId && item.type === "slice",
  );
  if (objectIndex < 0) throw new Error(`UNKNOWN_OBJECT: ${objectId}`);
  const item = objects[objectIndex];
  if (!isRecord(item))
    throw new Error(
      `COMMAND_NOT_APPLICABLE: mermaid.pie@1 slice must be an object`,
    );
  const before = item.value;
  const mutableObjects = objects as Array<Record<string, unknown>>;
  mutableObjects[objectIndex] = { ...item, value: record.value };
  const total = mutableObjects
    .filter((current) => current.type === "slice")
    .reduce(
      (sum, current) =>
        sum +
        (typeof current.value === "number" && Number.isFinite(current.value)
          ? current.value
          : 0),
      0,
    );
  if (!(total > 0)) invalid("pie values must have a positive total");
  return {
    type: "setPieValue",
    componentId,
    objectId,
    path: `/components/${componentIndex}/data/objects/${objectIndex}/value`,
    before,
    after: record.value,
  };
}

export const SET_PIE_VALUE_COMMAND: SemanticCommandDefinition = Object.freeze({
  type: "setPieValue",
  execute: setPieValue,
});

export function createGraphCommandRegistry(
  definitions: readonly SemanticCommandDefinition[] = [SET_PIE_VALUE_COMMAND],
): GraphCommandRegistry {
  const values = new Map<string, SemanticCommandDefinition>();
  for (const definition of definitions) {
    if (!definition.type || values.has(definition.type))
      throw new Error(`DUPLICATE_COMMAND_DEFINITION: ${definition.type}`);
    values.set(definition.type, Object.freeze({ ...definition }));
  }
  return {
    get: (type) => values.get(type),
    list: () => Object.freeze([...values.values()]),
  };
}

export const DEFAULT_GRAPH_COMMAND_REGISTRY = createGraphCommandRegistry();

export function resolveCommandDefinition(
  command: SemanticCommand,
  context: GraphCommandContext,
): SemanticCommandDefinition {
  const registry = context.registry ?? DEFAULT_GRAPH_COMMAND_REGISTRY;
  const definition = registry.get(command.type);
  if (!definition) throw new Error(`UNSUPPORTED_COMMAND: ${command.type}`);
  return definition;
}
