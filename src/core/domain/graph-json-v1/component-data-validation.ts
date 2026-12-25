import {
  type MermaidFamilyId,
  editModelForFamily,
} from "../mermaid-families.js";
import {
  type ComponentDefinitionRegistryLike,
  type ComponentDefinitionLike,
} from "./hierarchy.js";
import { type ValidationIssue } from "./diagnostics.js";

export interface ComponentDataIdentity {
  readonly id: string;
  readonly kind: string;
  readonly version: number;
  readonly libraryRef: string;
  readonly data: unknown;
  readonly layout?: unknown;
}

interface ComponentDataValidator {
  validate(
    value: unknown,
    context: {
      readonly componentId: string;
      readonly jsonPointer: string;
      readonly nodeShape?: string;
    },
  ): unknown;
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function failureSummary(result: unknown): string {
  if (!isRecord(result) || !Array.isArray(result.issues))
    return "the validator returned an invalid result";
  const messages = result.issues.slice(0, 3).flatMap((candidate) => {
    if (!isRecord(candidate)) return [];
    const code = typeof candidate.code === "string" ? candidate.code : "";
    const message =
      typeof candidate.message === "string" ? candidate.message : "";
    return code || message
      ? [code && message ? code + ": " + message : code || message]
      : [];
  });
  return messages.length > 0
    ? messages.join("; ")
    : "the validator rejected the data";
}

/** Shared production-schema boundary; registry resolution cannot change protocol identity. */
export function validateRegisteredComponentData(
  family: MermaidFamilyId,
  component: ComponentDataIdentity,
  jsonPointer: string,
  registry: ComponentDefinitionRegistryLike | undefined,
  requireSchema = true,
  requireDefinition = false,
  skip = false,
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  if (skip) return issues;
  const fail = (code: string, message: string, pointer = jsonPointer) => {
    issues.push({
      code,
      severity: "error",
      message,
      jsonPointer: pointer,
      componentId: component.id,
    });
  };
  let definition: ComponentDefinitionLike | undefined;
  try {
    definition = registry?.resolve({
      libraryRef: component.libraryRef,
      kind: component.kind,
      version: component.version,
    });
  } catch (error) {
    fail(
      "COMPONENT_DEFINITION_UNAVAILABLE",
      "Component definition resolution failed: " +
        (error instanceof Error ? error.message : "unknown error") +
        ".",
    );
    return issues;
  }
  if (!definition) {
    if (requireDefinition)
      fail(
        "COMPONENT_DEFINITION_NOT_FOUND",
        'No component definition matches "' +
          component.libraryRef +
          "+" +
          component.kind +
          "@" +
          component.version +
          '".',
        jsonPointer.slice(0, -5) + "/kind",
      );
    else if (requireSchema)
      fail(
        "COMPONENT_DATA_SCHEMA_UNAVAILABLE",
        'Structured data for "' +
          family +
          '" root "' +
          component.id +
          '" requires a resolved dataSchema.validate function.',
      );
    return issues;
  }
  if (definition.semanticFamily !== family) {
    fail(
      "FAMILY_MISMATCH",
      'Resolved definition belongs to "' +
        definition.semanticFamily +
        '", not "' +
        family +
        '".',
      jsonPointer.slice(0, -5) + "/kind",
    );
    return issues;
  }
  if (
    definition.kind !== component.kind ||
    definition.version !== component.version ||
    definition.editModel !== editModelForFamily(family)
  ) {
    fail(
      "COMPONENT_DEFINITION_MISMATCH",
      "Resolved component definition must match the requested kind, version and family edit model.",
      jsonPointer.slice(0, -5) + "/kind",
    );
    return issues;
  }
  const dataSchema: unknown = definition.dataSchema;
  if (!isRecord(dataSchema) || typeof dataSchema.validate !== "function") {
    if (requireSchema)
      fail(
        "COMPONENT_DATA_SCHEMA_UNAVAILABLE",
        'Structured data for "' +
          family +
          '" root "' +
          component.id +
          '" requires a resolved dataSchema.validate function.',
      );
    return issues;
  }
  try {
    const result = (dataSchema as unknown as ComponentDataValidator).validate(
      component.data,
      {
        componentId: component.id,
        jsonPointer,
        ...(isRecord(component.layout) &&
        typeof component.layout.nodeShape === "string"
          ? { nodeShape: component.layout.nodeShape }
          : {}),
      },
    );
    if (!isRecord(result) || result.valid !== true) {
      fail(
        "COMPONENT_DATA_INVALID",
        'Structured data for "' +
          family +
          '" root "' +
          component.id +
          '" failed schema validation: ' +
          failureSummary(result) +
          ".",
      );
    }
  } catch (error) {
    fail(
      "COMPONENT_DATA_INVALID",
      "Structured data validation failed: " +
        (error instanceof Error ? error.message : "unknown error") +
        ".",
    );
  }
  return issues;
}
