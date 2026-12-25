import {
  type ComponentDefinitionRegistry,
  type ComponentDefinition,
  type ComponentLookup,
  type ComponentDefinitionRegistration,
  isMermaidFamilyId,
  type ComponentDefinitionListFilter,
  type ComponentDefinitionSummary,
  type ComponentLibraryGroup,
} from "./types.js";
import { type JsonObject } from "../domain/graph-json-v1/types.js";
import {
  type SemanticKindRole,
  semanticKindRoleForFamily,
  isSemanticConnectorKind,
} from "../domain/semantic-kind-roles.js";
import { inferMermaidSemanticKindFromComponentKind } from "../domain/semantic-identity.js";

interface StoredDefinition {
  readonly definition: ComponentDefinition<JsonObject>;
  readonly libraryRef: string;
  readonly key: string;
}

const DEFAULT_LIBRARY_REF = "core";

function cloneDefinition<TData extends JsonObject>(
  definition: ComponentDefinition<TData>,
): ComponentDefinition<JsonObject> {
  const cloneValue = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(cloneValue);
    if (value !== null && typeof value === "object") {
      const result: Record<string, unknown> = {};
      for (const [key, child] of Object.entries(value))
        result[key] = cloneValue(child);
      return result;
    }
    return value;
  };
  return cloneValue(definition) as ComponentDefinition<JsonObject>;
}

function freezeDeep<T>(value: T, seen = new WeakSet<object>()): T {
  if (value === null || typeof value !== "object") return value;
  const record = value as Record<string, unknown>;
  if (seen.has(record)) return value;
  seen.add(record);
  Object.freeze(record);
  for (const child of Object.values(record)) freezeDeep(child, seen);
  return value;
}

function snapshotDefinition<TData extends JsonObject>(
  definition: ComponentDefinition<TData>,
): ComponentDefinition<JsonObject> {
  return freezeDeep(cloneDefinition(definition));
}

function assertNonEmpty(
  value: unknown,
  field: string,
): asserts value is string {
  if (typeof value !== "string" || value.length === 0)
    throw new TypeError(
      `Component definition ${field} must be a non-empty string.`,
    );
}

const SEMANTIC_KIND_ROLES: ReadonlySet<SemanticKindRole> = new Set([
  "semantic-root",
  "insertable-shape",
  "connector",
  "internal-object",
  "annotation",
  "style",
]);

function assertAllowedKinds(definition: ComponentDefinition<JsonObject>): void {
  if (
    !Array.isArray(definition.allowedKinds) ||
    definition.allowedKinds.length === 0
  ) {
    throw new TypeError(
      "Component definition allowedKinds must be a non-empty array.",
    );
  }
  const seen = new Set<string>();
  for (const item of definition.allowedKinds) {
    if (!item || typeof item !== "object") {
      throw new TypeError(
        "Component definition allowedKinds entries must be objects.",
      );
    }
    assertNonEmpty(item.kind, "allowedKinds.kind");
    if (!SEMANTIC_KIND_ROLES.has(item.role)) {
      throw new TypeError(
        `Component definition allowed kind "${item.kind}" has an invalid role.`,
      );
    }
    if (seen.has(item.kind)) {
      throw new Error(
        `Component definition allowed kind "${item.kind}" is duplicated.`,
      );
    }
    seen.add(item.kind);
    const domainRole = semanticKindRoleForFamily(
      definition.semanticFamily,
      item.kind,
    );
    if (domainRole !== item.role) {
      throw new TypeError(
        `KIND_CONTRACT_ROLE_MISMATCH:${definition.semanticFamily}:${item.kind}:${item.role}:${domainRole ?? "unknown"}`,
      );
    }
  }

  if (definition.editModel === "N") {
    for (const item of definition.allowedKinds) {
      if (item.role !== "insertable-shape" && item.role !== "connector") {
        throw new TypeError(
          `KIND_CONTRACT_N_ROLE_FORBIDDEN:${definition.semanticFamily}:${item.kind}:${item.role}`,
        );
      }
    }
    const componentSemanticKind = inferMermaidSemanticKindFromComponentKind(
      definition.semanticFamily,
      definition.kind,
    );
    if (componentSemanticKind === undefined) {
      throw new TypeError(
        `KIND_CONTRACT_COMPONENT_KIND_INVALID:${definition.semanticFamily}:${definition.kind}`,
      );
    }
    if (!seen.has(componentSemanticKind)) {
      throw new TypeError(
        `KIND_CONTRACT_COMPONENT_KIND_NOT_ALLOWED:${definition.semanticFamily}:${definition.kind}:${componentSemanticKind}`,
      );
    }
    return;
  }

  const canonicalKind = `mermaid.${definition.semanticFamily}`;
  if (definition.kind !== canonicalKind) {
    throw new TypeError(
      `KIND_CONTRACT_CANONICAL_KIND_REQUIRED:${definition.semanticFamily}:${definition.kind}:${canonicalKind}`,
    );
  }
  if (
    definition.allowedKinds.length !== 1 ||
    definition.allowedKinds[0]?.kind !== definition.semanticFamily ||
    definition.allowedKinds[0]?.role !== "semantic-root"
  ) {
    throw new TypeError(
      `KIND_CONTRACT_CANONICAL_ROOT_REQUIRED:${definition.semanticFamily}`,
    );
  }
  if (
    definition.allowedKinds.some((item) =>
      isSemanticConnectorKind(definition.semanticFamily, item.kind),
    )
  ) {
    throw new TypeError(
      `KIND_CONTRACT_CD_CONNECTOR_FORBIDDEN:${definition.semanticFamily}`,
    );
  }
  if (definition.editModel === "D" && definition.slots.length > 0) {
    throw new TypeError(
      `KIND_CONTRACT_D_SLOT_FORBIDDEN:${definition.semanticFamily}`,
    );
  }
}

function assertValidDefinition(
  definition: ComponentDefinition<JsonObject>,
  libraryRef: string,
): void {
  if (!definition || typeof definition !== "object")
    throw new TypeError("Component definition must be an object.");
  assertNonEmpty(definition.kind, "kind");
  assertAllowedKinds(definition);
  if (!Number.isInteger(definition.version) || definition.version < 1) {
    throw new RangeError(
      "Component definition version must be a positive integer.",
    );
  }
  if (!isMermaidFamilyId(definition.semanticFamily))
    throw new TypeError("Component definition semanticFamily is invalid.");
  if (!definition.libraryGroup || typeof definition.libraryGroup !== "object") {
    throw new TypeError("Component definition libraryGroup is required.");
  }
  assertNonEmpty(definition.libraryGroup.id, "libraryGroup.id");
  assertNonEmpty(definition.libraryGroup.label, "libraryGroup.label");
  if (
    !definition.dataSchema ||
    typeof definition.dataSchema.validate !== "function"
  ) {
    throw new TypeError(
      "Component definition dataSchema is required and must be validatable.",
    );
  }
  assertNonEmpty(definition.dataSchema.id, "dataSchema.id");
  if (definition.dataSchema.version !== definition.version) {
    throw new RangeError(
      "Component definition dataSchema version must match definition version.",
    );
  }
  if (!definition.editor || typeof definition.editor !== "object") {
    throw new TypeError("Component definition editor is required.");
  }
  assertNonEmpty(definition.editor.id, "editor.id");
  if (!definition.exportPolicy || typeof definition.exportPolicy !== "object") {
    throw new TypeError("Component definition exportPolicy is required.");
  }
  if (
    !Array.isArray(definition.exportPolicy.candidates) ||
    definition.exportPolicy.candidates.length === 0
  ) {
    throw new TypeError(
      "Component definition exportPolicy.candidates must not be empty.",
    );
  }
  if (!Array.isArray(definition.slots))
    throw new TypeError("Component definition slots must be an array.");
  if (!Array.isArray(definition.portRules))
    throw new TypeError("Component definition portRules must be an array.");
  if (definition.portRules.length > 0 && definition.editModel !== "N") {
    throw new TypeError(
      `KIND_CONTRACT_PORT_FORBIDDEN:${definition.semanticFamily}:${definition.editModel}`,
    );
  }
  if (!Array.isArray(definition.commands))
    throw new TypeError("Component definition commands must be an array.");
  if (!libraryRef)
    throw new RangeError("Component definition libraryRef must be non-empty.");
  const slotIds = new Set<string>();
  for (const slot of definition.slots) {
    assertNonEmpty(slot.id, "slot.id");
    if (slotIds.has(slot.id))
      throw new Error(
        `Component definition slot "${slot.id}" is already declared.`,
      );
    slotIds.add(slot.id);
    if (!Array.isArray(slot.accepts) || slot.accepts.length === 0) {
      throw new TypeError(
        `Component definition slot "${slot.id}" must accept at least one kind.`,
      );
    }
  }
  const portIds = new Set<string>();
  for (const port of definition.portRules) {
    assertNonEmpty(port.id, "portRule.id");
    if (portIds.has(port.id))
      throw new Error(
        `Component definition port "${port.id}" is already declared.`,
      );
    portIds.add(port.id);
    if (!["component", "object"].includes(port.binding))
      throw new TypeError(
        `Component definition port "${port.id}" has invalid binding.`,
      );
    if (!["in", "out", "bidirectional"].includes(port.direction))
      throw new TypeError(
        `Component definition port "${port.id}" has invalid direction.`,
      );
  }
}

function summary(
  libraryRef: string,
  definition: ComponentDefinition<JsonObject>,
): ComponentDefinitionSummary {
  return Object.freeze({
    libraryRef,
    kind: definition.kind,
    version: definition.version,
    semanticFamily: definition.semanticFamily,
    libraryGroup: definition.libraryGroup,
  });
}

export function createComponentDefinitionRegistry(): ComponentDefinitionRegistry {
  const definitions = new Map<string, StoredDefinition>();

  const keyFor = (
    libraryRef: string,
    kind: string,
    version: number,
  ): string => {
    if (typeof libraryRef !== "string" || libraryRef.length === 0)
      throw new TypeError("libraryRef must be a non-empty string.");
    if (typeof kind !== "string" || kind.length === 0)
      throw new TypeError("kind must be a non-empty string.");
    if (!Number.isInteger(version) || version < 1)
      throw new RangeError("version must be a positive integer.");
    return `${libraryRef}+${kind}@${version}`;
  };

  const resolve = <TData extends JsonObject = JsonObject>(
    lookup: ComponentLookup,
  ): ComponentDefinition<TData> | undefined => {
    const key = keyFor(lookup.libraryRef, lookup.kind, lookup.version);
    return definitions.get(key)?.definition as
      ComponentDefinition<TData> | undefined;
  };

  return Object.freeze({
    register<TData extends JsonObject>(
      definition: ComponentDefinition<TData>,
      registration: { readonly libraryRef?: string } = {},
    ): ComponentDefinitionRegistration {
      const libraryRef = registration.libraryRef ?? DEFAULT_LIBRARY_REF;
      const raw = definition as unknown as ComponentDefinition<JsonObject>;
      assertValidDefinition(raw, libraryRef);
      const key = keyFor(libraryRef, raw.kind, raw.version);
      if (definitions.has(key))
        throw new Error(`Component definition "${key}" is already registered.`);
      const stored: StoredDefinition = Object.freeze({
        definition: snapshotDefinition(raw),
        libraryRef,
        key,
      });
      definitions.set(key, stored);
      let active = true;
      return Object.freeze({
        libraryRef,
        kind: raw.kind,
        version: raw.version,
        key,
        get status() {
          return active ? "registered" : "unregistered";
        },
        unregister(): boolean {
          if (!active) return false;
          if (definitions.get(key) !== stored) {
            active = false;
            return false;
          }
          definitions.delete(key);
          active = false;
          return true;
        },
      });
    },
    get<TData extends JsonObject = JsonObject>(
      lookup: ComponentLookup,
    ): ComponentDefinition<TData> | undefined {
      return resolve<TData>(lookup);
    },
    resolve,
    list(
      filter: ComponentDefinitionListFilter = {},
    ): readonly ComponentDefinitionSummary[] {
      if (
        filter.libraryGroupId !== undefined &&
        (typeof filter.libraryGroupId !== "string" ||
          filter.libraryGroupId.length === 0)
      ) {
        throw new TypeError(
          "libraryGroupId filter must be a non-empty string.",
        );
      }
      if (
        filter.libraryRef !== undefined &&
        (typeof filter.libraryRef !== "string" ||
          filter.libraryRef.length === 0)
      ) {
        throw new TypeError("libraryRef filter must be a non-empty string.");
      }
      return Object.freeze(
        [...definitions.values()]
          .filter(
            (item) =>
              filter.libraryRef === undefined ||
              item.libraryRef === filter.libraryRef,
          )
          .filter(
            (item) =>
              filter.libraryGroupId === undefined ||
              item.definition.libraryGroup.id === filter.libraryGroupId,
          )
          .map((item) => summary(item.libraryRef, item.definition))
          .sort(
            (left, right) =>
              left.libraryGroup.label.localeCompare(right.libraryGroup.label) ||
              left.kind.localeCompare(right.kind) ||
              left.version - right.version,
          ),
      );
    },
    listLibraryGroups(): readonly ComponentLibraryGroup[] {
      const groups = new Map<string, ComponentLibraryGroup>();
      for (const item of definitions.values()) {
        const group = item.definition.libraryGroup;
        if (!groups.has(group.id))
          groups.set(group.id, Object.freeze({ ...group }));
      }
      return Object.freeze(
        [...groups.values()].sort((left, right) =>
          left.label.localeCompare(right.label),
        ),
      );
    },
  });
}
