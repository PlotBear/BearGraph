import {
  type ComponentLookup,
  type ComponentDefinition,
  type ComponentDefinitionSummary,
  isMermaidFamilyId,
  type ComponentDefinitionRegistry,
} from "../components/types.js";
import { type JsonObject } from "../domain/graph-json-v1/types.js";

export const COMPONENT_LOADER_VERSION = 1 as const;

export type ComponentLookupField = "libraryRef" | "kind" | "version";

export interface ComponentLoaderIssue {
  readonly code:
    | "INVALID_COMPONENT_REGISTRY"
    | "INVALID_COMPONENT_LOOKUP"
    | "INVALID_COMPONENT_DEFINITION"
    | "UNKNOWN_COMPONENT_DEFINITION"
    | "UNKNOWN_LIBRARY_REF"
    | "UNKNOWN_COMPONENT_KIND"
    | "UNKNOWN_COMPONENT_VERSION";
  readonly severity: "error";
  readonly message: string;
  readonly jsonPointer: string;
  readonly libraryRef?: string;
  readonly kind?: string;
  readonly version?: number;
  readonly field?: ComponentLookupField;
}

export interface RendererRegistryPort {
  resolve(lookup: ComponentLookup): ComponentDefinition<JsonObject> | undefined;
  list?(filter?: {
    readonly libraryRef?: string;
  }): readonly ComponentDefinitionSummary[];
}

export class ComponentLoaderError extends Error {
  readonly code: ComponentLoaderIssue["code"];
  readonly issues: readonly ComponentLoaderIssue[];

  constructor(issues: readonly ComponentLoaderIssue[]) {
    const frozenIssues = Object.freeze(
      issues.map((issue) => Object.freeze({ ...issue })),
    );
    const primary = frozenIssues[0];
    super(
      `${primary?.code ?? "INVALID_COMPONENT_LOOKUP"}: ${primary?.message ?? "Component loading failed."}`,
    );
    this.name = "ComponentLoaderError";
    this.code = primary?.code ?? "INVALID_COMPONENT_LOOKUP";
    this.issues = frozenIssues;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isValidLookup(lookup: unknown): lookup is ComponentLookup {
  if (!isRecord(lookup)) return false;
  return (
    typeof lookup.libraryRef === "string" &&
    lookup.libraryRef.length > 0 &&
    typeof lookup.kind === "string" &&
    lookup.kind.length > 0 &&
    typeof lookup.version === "number" &&
    Number.isInteger(lookup.version) &&
    lookup.version >= 1
  );
}

function pointerForField(
  field: ComponentLookupField,
  componentPosition = 0,
): string {
  return `/components/${componentPosition}/${field}`;
}

function issue(
  code: ComponentLoaderIssue["code"],
  message: string,
  field: ComponentLookupField,
  lookup: Partial<Record<ComponentLookupField, unknown>>,
  componentPosition = 0,
): ComponentLoaderIssue {
  return Object.freeze({
    code,
    severity: "error",
    message,
    jsonPointer: pointerForField(field, componentPosition),
    ...(typeof lookup.libraryRef === "string"
      ? { libraryRef: lookup.libraryRef }
      : {}),
    ...(typeof lookup.kind === "string" ? { kind: lookup.kind } : {}),
    ...(typeof lookup.version === "number" && Number.isFinite(lookup.version)
      ? { version: lookup.version }
      : {}),
    field,
  });
}

function assertRegistry(
  registry: unknown,
): asserts registry is RendererRegistryPort {
  if (!isRecord(registry) || typeof registry.resolve !== "function") {
    throw new ComponentLoaderError([
      issue(
        "INVALID_COMPONENT_REGISTRY",
        "Component registry must implement resolve(lookup).",
        "libraryRef",
        {},
      ),
    ]);
  }
}

function nonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

/** Validates a runtime definition returned by an untrusted registry or custom resolver. */
export function validateRendererComponentDefinition(
  definition: unknown,
  lookup: ComponentLookup,
  componentPosition = 0,
): readonly ComponentLoaderIssue[] {
  const candidates = ["E", "G", "S"];
  const editorKinds = [
    "form",
    "object-list",
    "table",
    "tree",
    "matrix",
    "timeline",
    "custom",
  ];
  const editModels = ["N", "C", "D"];
  const valid =
    isRecord(definition) &&
    nonEmptyString(definition.kind) &&
    definition.kind === lookup.kind &&
    typeof definition.version === "number" &&
    Number.isInteger(definition.version) &&
    definition.version >= 1 &&
    definition.version === lookup.version &&
    isMermaidFamilyId(definition.semanticFamily) &&
    editModels.includes(String(definition.editModel)) &&
    isRecord(definition.libraryGroup) &&
    nonEmptyString(definition.libraryGroup.id) &&
    nonEmptyString(definition.libraryGroup.label) &&
    isRecord(definition.dataSchema) &&
    nonEmptyString(definition.dataSchema.id) &&
    definition.dataSchema.version === definition.version &&
    typeof definition.dataSchema.validate === "function" &&
    Array.isArray(definition.slots) &&
    Array.isArray(definition.portRules) &&
    Array.isArray(definition.commands) &&
    isRecord(definition.editor) &&
    nonEmptyString(definition.editor.id) &&
    editorKinds.includes(String(definition.editor.kind)) &&
    nonEmptyString(definition.layoutId) &&
    isRecord(definition.exportPolicy) &&
    candidates.includes(String(definition.exportPolicy.preferred)) &&
    Array.isArray(definition.exportPolicy.candidates) &&
    definition.exportPolicy.candidates.length > 0 &&
    definition.exportPolicy.candidates.every((candidate) =>
      candidates.includes(String(candidate)),
    ) &&
    candidates.includes(String(definition.exportPolicy.preferred)) &&
    definition.exportPolicy.candidates.includes(
      definition.exportPolicy.preferred,
    ) &&
    new Set(definition.exportPolicy.candidates).size ===
      definition.exportPolicy.candidates.length;
  if (valid) return Object.freeze([]);
  return Object.freeze([
    issue(
      "INVALID_COMPONENT_DEFINITION",
      `Registry returned an invalid definition for ${lookup.libraryRef}+${lookup.kind}@${lookup.version}.`,
      "kind",
      lookup,
      componentPosition,
    ),
  ]);
}

export function assertRendererComponentDefinition(
  definition: unknown,
  lookup: ComponentLookup,
  componentPosition = 0,
): asserts definition is ComponentDefinition<JsonObject> {
  const issues = validateRendererComponentDefinition(
    definition,
    lookup,
    componentPosition,
  );
  if (issues.length > 0) throw new ComponentLoaderError(issues);
}

function classifyMissing(
  lookup: ComponentLookup,
  registry: RendererRegistryPort,
  componentPosition: number,
): ComponentLoaderIssue {
  if (typeof registry.list === "function") {
    let summaries: readonly ComponentDefinitionSummary[];
    try {
      summaries = Object.freeze([...registry.list()]);
    } catch (error) {
      return issue(
        "INVALID_COMPONENT_REGISTRY",
        `Component registry list() failed: ${error instanceof Error ? error.message : String(error)}`,
        "libraryRef",
        lookup,
        componentPosition,
      );
    }
    const inLibrary = summaries.filter(
      (item) => item.libraryRef === lookup.libraryRef,
    );
    if (inLibrary.length === 0) {
      return issue(
        "UNKNOWN_LIBRARY_REF",
        `Library "${lookup.libraryRef}" is not registered.`,
        "libraryRef",
        lookup,
        componentPosition,
      );
    }
    const sameKind = inLibrary.filter((item) => item.kind === lookup.kind);
    if (sameKind.length === 0) {
      return issue(
        "UNKNOWN_COMPONENT_KIND",
        `Component kind "${lookup.kind}" is not registered in library "${lookup.libraryRef}".`,
        "kind",
        lookup,
        componentPosition,
      );
    }
    return issue(
      "UNKNOWN_COMPONENT_VERSION",
      `Component version ${lookup.version} is not registered for ${lookup.libraryRef}+${lookup.kind}.`,
      "version",
      lookup,
      componentPosition,
    );
  }

  try {
    const sameKind = registry.resolve({ ...lookup, version: 0 });
    if (sameKind !== undefined) {
      return issue(
        "UNKNOWN_COMPONENT_VERSION",
        `Component version ${lookup.version} is not registered for ${lookup.libraryRef}+${lookup.kind}.`,
        "version",
        lookup,
        componentPosition,
      );
    }
  } catch {
    // Registry-specific validation errors are reduced to the stable missing lookup diagnostic.
  }
  return issue(
    "UNKNOWN_COMPONENT_KIND",
    `No component definition is registered for ${lookup.libraryRef}+${lookup.kind}@${lookup.version}.`,
    "kind",
    lookup,
    componentPosition,
  );
}

export function diagnoseRendererComponent(
  lookup: unknown,
  registry: unknown,
  componentPosition = 0,
): readonly ComponentLoaderIssue[] {
  // This function accepts structurally unknown input, then narrows both lookup and registry for safe dispatch.
  assertRegistry(registry);
  if (!isValidLookup(lookup)) {
    return Object.freeze([
      issue(
        "INVALID_COMPONENT_LOOKUP",
        "Component lookup requires a non-empty libraryRef, non-empty kind and positive integer version.",
        "version",
        isRecord(lookup) ? lookup : {},
        componentPosition,
      ),
    ]);
  }
  let definition: ComponentDefinition<JsonObject> | undefined;
  try {
    definition = registry.resolve({
      libraryRef: lookup.libraryRef,
      kind: lookup.kind,
      version: lookup.version,
    });
  } catch (error) {
    return Object.freeze([
      issue(
        "INVALID_COMPONENT_REGISTRY",
        `Component registry failed while resolving ${lookup.kind}@${lookup.version}: ${error instanceof Error ? error.message : String(error)}`,
        "libraryRef",
        lookup,
        componentPosition,
      ),
    ]);
  }
  if (definition === undefined) {
    return Object.freeze([
      classifyMissing(lookup, registry, componentPosition),
    ]);
  }
  const definitionIssues = validateRendererComponentDefinition(
    definition,
    lookup,
    componentPosition,
  );
  return definitionIssues;
}

/**
 * Classifies a miss from a custom RendererComponentResolver.
 * When the backing registry still has the exact definition, the miss belongs to the resolver
 * contract; otherwise the registry diagnostics identify an unknown library, kind or version.
 */
export function diagnoseRendererResolverMiss(
  lookup: ComponentLookup,
  registry: unknown,
  componentPosition = 0,
): readonly ComponentLoaderIssue[] {
  const diagnostics = diagnoseRendererComponent(
    lookup,
    registry,
    componentPosition,
  );
  if (diagnostics.length > 0) return diagnostics;
  return Object.freeze([
    issue(
      "UNKNOWN_COMPONENT_DEFINITION",
      `Resolver returned no definition for registered component ${lookup.libraryRef}+${lookup.kind}@${lookup.version}.`,
      "kind",
      lookup,
      componentPosition,
    ),
  ]);
}

export function resolveRendererComponent(
  kind: string,
  version: number,
  libraryRef: string,
  registry: RendererRegistryPort,
): ComponentDefinition<JsonObject> {
  const lookup = { kind, version, libraryRef };
  const issues = diagnoseRendererComponent(lookup, registry);
  if (issues.length > 0) throw new ComponentLoaderError(issues);
  const definition = registry.resolve(lookup);
  if (!definition) {
    throw new ComponentLoaderError([
      issue(
        "INVALID_COMPONENT_DEFINITION",
        `Registry returned no definition after validation for ${libraryRef}+${kind}@${version}.`,
        "kind",
        lookup,
      ),
    ]);
  }
  return definition;
}

export function createRendererComponentResolver(
  registry: undefined | ComponentDefinitionRegistry,
): {
  resolve(lookup: ComponentLookup): ComponentDefinition<JsonObject> | undefined;
} {
  assertRegistry(registry);
  return Object.freeze({
    resolve(lookup: ComponentLookup) {
      if (!isValidLookup(lookup)) {
        throw new ComponentLoaderError([
          issue(
            "INVALID_COMPONENT_LOOKUP",
            "Component lookup requires a non-empty libraryRef, non-empty kind and positive integer version.",
            "version",
            lookup,
          ),
        ]);
      }
      return registry.resolve(lookup);
    },
  });
}
