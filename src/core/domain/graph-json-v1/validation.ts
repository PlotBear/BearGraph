import {
  type ComponentDefinitionRegistryLike,
  validateComponentHierarchy,
} from "./hierarchy.js";
import {
  type MermaidFamilyId,
  editModelForFamily,
} from "../mermaid-families.js";
import { type LibraryRefV1, type GraphJsonV1 } from "./types.js";
import {
  type ValidationIssue,
  GraphJsonValidationError,
} from "./diagnostics.js";
import { validateSchema, validateEnvelope } from "./schema-validator.js";
import { copyFieldProvenance } from "./field-provenance.js";
import { flowchartStylesIssues } from "./flowchart-styles.js";
import { flowEdgeSemanticIssues } from "./flow-edge-semantics.js";
import { usecaseSemanticIssues } from "./usecase-semantics.js";
import { stateStylesIssues } from "./state-styles.js";
import { stateSemanticScopeIssues } from "./state-semantic-scopes.js";
import { validateGraphReferences } from "./graph-references.js";
import { validateFamilyContract } from "./family.js";
import { topLevelConnectionKindsForFamily } from "../graph-json-family-contract.js";
import { validateConnections } from "./connections.js";

export interface ConnectionLookupLike {
  readonly libraryRef: string;
  readonly kind: string;
  readonly version: number;
}

export interface ResolvedConnectionDefinitionLike extends ConnectionLookupLike {
  readonly semanticFamily: MermaidFamilyId;
  readonly semanticKind: string;
}

/** Component registries may additionally resolve exact connection definitions and library packages. */
export interface RuntimeDefinitionRegistryLike extends ComponentDefinitionRegistryLike {
  resolveConnection?(
    lookup: ConnectionLookupLike,
  ): ResolvedConnectionDefinitionLike | undefined;
  resolveLibrary?(libraryRef: string): LibraryRefV1 | undefined;
}

export interface ValidationOptions {
  readonly maxComponents?: number;
  readonly maxConnections?: number;
  readonly maxPortsPerComponent?: number;
  readonly maxAssets?: number;
  readonly maxTextLength?: number;
  readonly maxGraphJsonBytes?: number;
  readonly registry?: RuntimeDefinitionRegistryLike;
  /**
   * 加载期放行家族闭包违规（根数量、父级、顶层连接等）。
   * 画布自己有 `CANVAS_*_ROOT_COUNT_INVALID` 这类模型错误码，本意是
   * 「文档能打开，画布内报错」而不是整份文档拒载；保存期保持严格。
   */
  readonly tolerateFamilyClosure?: boolean;
}

export type ValidationResult<T> =
  | { readonly valid: true; readonly value: T; readonly issues: readonly [] }
  | { readonly valid: false; readonly issues: readonly ValidationIssue[] };

const LIMIT_DEFAULTS = Object.freeze({
  maxComponents: 10_000,
  maxConnections: 50_000,
  maxPortsPerComponent: 1_000,
  maxAssets: 5_000,
  maxTextLength: 100_000,
  maxGraphJsonBytes: 64 * 1024 * 1024,
});

function issue(
  code: string,
  message: string,
  jsonPointer: string,
  extra: Pick<
    ValidationIssue,
    "componentId" | "objectId" | "connectionId"
  > = {},
): ValidationIssue {
  return { code, severity: "error", message, jsonPointer, ...extra };
}

function pointerToken(value: string): string {
  return value.replaceAll("~", "~0").replaceAll("/", "~1");
}

export function schemaErrorPointer(error: {
  instancePath: string;
  keyword: string;
  params: Record<string, unknown>;
}): string {
  if (
    error.keyword === "additionalProperties" &&
    typeof error.params.additionalProperty === "string"
  ) {
    return `${error.instancePath}/${pointerToken(error.params.additionalProperty)}`;
  }
  if (
    error.keyword === "required" &&
    typeof error.params.missingProperty === "string"
  ) {
    return `${error.instancePath}/${pointerToken(error.params.missingProperty)}`;
  }
  return error.instancePath || "/";
}

function schemaIssues(errors = validateSchema.errors): ValidationIssue[] {
  return (errors ?? []).map((error) => {
    const path = schemaErrorPointer(error);
    return issue(
      "SCHEMA_VIOLATION",
      error.message ?? "GraphJson does not match the v1 schema.",
      path,
    );
  });
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function textLength(value: unknown, maximum: number): boolean {
  return typeof value === "string" && value.length > maximum;
}

function walkJson(
  value: unknown,
  pointer: string,
  maximum: number,
  issues: ValidationIssue[],
): void {
  if (textLength(value, maximum))
    issues.push(
      issue("LIMIT_EXCEEDED", `Text exceeds ${maximum} characters.`, pointer),
    );
  if (Array.isArray(value)) {
    value.forEach((item, index) =>
      walkJson(item, `${pointer}/${index}`, maximum, issues),
    );
    return;
  }
  const record = asRecord(value);
  if (!record) return;
  for (const [key, child] of Object.entries(record))
    walkJson(child, `${pointer}/${pointerToken(key)}`, maximum, issues);
}

function utf8ByteLength(text: string): number {
  let bytes = 0;
  for (const character of text) {
    const codePoint = character.codePointAt(0) ?? 0;
    bytes +=
      codePoint <= 0x7f
        ? 1
        : codePoint <= 0x7ff
          ? 2
          : codePoint <= 0xffff
            ? 3
            : 4;
  }
  return bytes;
}

function checkLimits(
  value: GraphJsonV1,
  options: ValidationOptions,
  issues: ValidationIssue[],
): void {
  const limits = { ...LIMIT_DEFAULTS, ...options };
  if (value.components.length > limits.maxComponents)
    issues.push(
      issue(
        "LIMIT_EXCEEDED",
        `Component count exceeds ${limits.maxComponents}.`,
        "/components",
      ),
    );
  if (value.connections.length > limits.maxConnections)
    issues.push(
      issue(
        "LIMIT_EXCEEDED",
        `Connection count exceeds ${limits.maxConnections}.`,
        "/connections",
      ),
    );
  if (value.assets.length > limits.maxAssets)
    issues.push(
      issue(
        "LIMIT_EXCEEDED",
        `Asset count exceeds ${limits.maxAssets}.`,
        "/assets",
      ),
    );
  value.components.forEach((component, index) => {
    if (component.ports.length > limits.maxPortsPerComponent) {
      issues.push(
        issue(
          "LIMIT_EXCEEDED",
          `Port count exceeds ${limits.maxPortsPerComponent}.`,
          `/components/${index}/ports`,
          { componentId: component.id },
        ),
      );
    }
  });
  walkJson(value, "", limits.maxTextLength, issues);
  const jsonBytes = utf8ByteLength(JSON.stringify(value));
  if (jsonBytes > limits.maxGraphJsonBytes) {
    issues.push(
      issue(
        "LIMIT_EXCEEDED",
        `GraphJson exceeds ${limits.maxGraphJsonBytes} bytes.`,
        "/",
      ),
    );
  }
}

function checkReferences(value: GraphJsonV1, issues: ValidationIssue[]): void {
  // Every component asset reference must resolve to the document-level asset table.
  const assetIds = new Set(value.assets.map((asset) => asset.id));
  const componentIndex = new Map<string, number>();
  value.components.forEach((component, index) => {
    if (componentIndex.has(component.id)) {
      issues.push(
        issue(
          "DUPLICATE_COMPONENT_ID",
          `Component id "${component.id}" is duplicated.`,
          `/components/${index}/id`,
          { componentId: component.id },
        ),
      );
    } else componentIndex.set(component.id, index);
  });

  const connectionIndex = new Map<string, number>();
  value.connections.forEach((connection, index) => {
    if (connectionIndex.has(connection.id)) {
      issues.push(
        issue(
          "DUPLICATE_CONNECTION_ID",
          `Connection id "${connection.id}" is duplicated.`,
          `/connections/${index}/id`,
          { connectionId: connection.id },
        ),
      );
    } else connectionIndex.set(connection.id, index);
  });

  const portKeys = new Set<string>();
  value.components.forEach((component, componentPosition) => {
    const componentPointer = `/components/${componentPosition}`;
    if (
      !Object.prototype.hasOwnProperty.call(
        value.libraries,
        component.libraryRef,
      )
    ) {
      issues.push(
        issue(
          "UNKNOWN_LIBRARY",
          `Library "${component.libraryRef}" is not declared.`,
          `${componentPointer}/libraryRef`,
          { componentId: component.id },
        ),
      );
    }
    if (component.assetRef !== undefined && !assetIds.has(component.assetRef)) {
      issues.push(
        issue(
          "UNKNOWN_ASSET",
          `Asset "${component.assetRef}" is not declared.`,
          `${componentPointer}/assetRef`,
          { componentId: component.id },
        ),
      );
    }
    if (
      component.placement.parentId !== null &&
      !componentIndex.has(component.placement.parentId)
    ) {
      issues.push(
        issue(
          "UNKNOWN_PARENT",
          `Parent component "${component.placement.parentId}" does not exist.`,
          `${componentPointer}/placement/parentId`,
          { componentId: component.id },
        ),
      );
    }
    component.ports.forEach((port, portPosition) => {
      const key = `${component.id}\u0000${port.id}`;
      if (portKeys.has(key)) {
        issues.push(
          issue(
            "DUPLICATE_PORT_ID",
            `Port id "${port.id}" is duplicated in component "${component.id}".`,
            `${componentPointer}/ports/${portPosition}/id`,
            { componentId: component.id },
          ),
        );
      }
      portKeys.add(key);
    });
  });

  const seen = new Set<string>();
  const visiting = new Set<string>();
  const visit = (id: string): void => {
    if (visiting.has(id)) {
      const index = componentIndex.get(id) ?? 0;
      issues.push(
        issue(
          "PARENT_CYCLE",
          `Component parent chain contains a cycle at "${id}".`,
          `/components/${index}/placement/parentId`,
          { componentId: id },
        ),
      );
      return;
    }
    if (seen.has(id)) return;
    visiting.add(id);
    const component = value.components[componentIndex.get(id) ?? -1];
    if (component?.placement.parentId) visit(component.placement.parentId);
    visiting.delete(id);
    seen.add(id);
  };
  for (const component of value.components) visit(component.id);

  value.connections.forEach((connection, index) => {
    const connectionPointer = `/connections/${index}`;
    if (
      !Object.prototype.hasOwnProperty.call(
        value.libraries,
        connection.libraryRef,
      )
    ) {
      issues.push(
        issue(
          "UNKNOWN_LIBRARY",
          `Library "${connection.libraryRef}" is not declared.`,
          `${connectionPointer}/libraryRef`,
          { connectionId: connection.id },
        ),
      );
    }
    if (
      connection.ownerId !== null &&
      !componentIndex.has(connection.ownerId)
    ) {
      issues.push(
        issue(
          "UNKNOWN_CONNECTION_OWNER",
          `Connection owner "${connection.ownerId}" does not exist.`,
          `${connectionPointer}/ownerId`,
          { connectionId: connection.id },
        ),
      );
    }
    for (const side of ["source", "target"] as const) {
      const endpoint = connection[side];
      const target =
        value.components[componentIndex.get(endpoint.componentId) ?? -1];
      if (!target) {
        issues.push(
          issue(
            "UNKNOWN_COMPONENT",
            `Endpoint component "${endpoint.componentId}" does not exist.`,
            `${connectionPointer}/${side}/componentId`,
            { connectionId: connection.id },
          ),
        );
        continue;
      }
      if (!target.ports.some((port) => port.id === endpoint.portId)) {
        issues.push(
          issue(
            "UNKNOWN_PORT",
            `Endpoint port "${endpoint.portId}" does not exist.`,
            `${connectionPointer}/${side}/portId`,
            { connectionId: connection.id, componentId: target.id },
          ),
        );
      }
    }
  });
}

function checkRuntimeDefinitions(
  value: GraphJsonV1,
  registry: RuntimeDefinitionRegistryLike | undefined,
  issues: ValidationIssue[],
): void {
  for (const [libraryRef, declared] of Object.entries(value.libraries)) {
    let resolved: LibraryRefV1 | undefined;
    try {
      resolved = registry?.resolveLibrary?.(libraryRef);
    } catch (error) {
      issues.push(
        issue(
          "LIBRARY_DEFINITION_UNAVAILABLE",
          `Library "${libraryRef}" resolution failed: ${error instanceof Error ? error.message : "unknown error"}.`,
          `/libraries/${pointerToken(libraryRef)}`,
        ),
      );
      continue;
    }
    if (resolved === undefined) continue;
    if (
      resolved.package !== declared.package ||
      resolved.version !== declared.version
    ) {
      issues.push(
        issue(
          "LIBRARY_DEFINITION_MISMATCH",
          `Resolved library "${libraryRef}" must match the declared package and package version exactly.`,
          `/libraries/${pointerToken(libraryRef)}`,
        ),
      );
    }
  }

  if (registry === undefined) return;

  for (const [index, component] of value.components.entries()) {
    let found: ReturnType<ComponentDefinitionRegistryLike["resolve"]>;
    try {
      found = registry.resolve({
        libraryRef: component.libraryRef,
        kind: component.kind,
        version: component.version,
      });
    } catch (error) {
      issues.push(
        issue(
          "COMPONENT_DEFINITION_UNAVAILABLE",
          `Component definition "${component.libraryRef}+${component.kind}@${component.version}" resolution failed: ${error instanceof Error ? error.message : "unknown error"}.`,
          `/components/${index}/kind`,
          { componentId: component.id },
        ),
      );
      continue;
    }
    if (found === undefined) {
      issues.push(
        issue(
          "COMPONENT_DEFINITION_NOT_FOUND",
          `No component definition matches "${component.libraryRef}+${component.kind}@${component.version}".`,
          `/components/${index}/kind`,
          { componentId: component.id },
        ),
      );
      continue;
    }
    if (
      found.kind !== component.kind ||
      found.version !== component.version ||
      found.semanticFamily !== component.semanticFamily ||
      found.editModel !== editModelForFamily(value.metadata.diagramType)
    ) {
      issues.push(
        issue(
          "COMPONENT_DEFINITION_MISMATCH",
          "Resolved component definition must match the requested kind, version, semantic family and family edit model exactly.",
          `/components/${index}/kind`,
          { componentId: component.id },
        ),
      );
    }
  }

  for (const [index, connection] of value.connections.entries()) {
    const lookup: ConnectionLookupLike = {
      libraryRef: connection.libraryRef,
      kind: connection.kind,
      version: connection.version,
    };
    let found: ResolvedConnectionDefinitionLike | undefined;
    try {
      found = registry.resolveConnection?.(lookup);
    } catch (error) {
      issues.push(
        issue(
          "CONNECTION_DEFINITION_UNAVAILABLE",
          `Connection definition "${connection.libraryRef}+${connection.kind}@${connection.version}" resolution failed: ${error instanceof Error ? error.message : "unknown error"}.`,
          `/connections/${index}/kind`,
          { connectionId: connection.id },
        ),
      );
      continue;
    }
    if (found === undefined && connection.libraryRef === "core") {
      found = resolveCoreConnectionDefinition(
        connection.semanticFamily,
        connection.kind,
        connection.version,
        connection.semanticKind,
      );
    }
    if (found === undefined) {
      issues.push(
        issue(
          "CONNECTION_DEFINITION_NOT_FOUND",
          `No connection definition matches "${connection.libraryRef}+${connection.kind}@${connection.version}".`,
          `/connections/${index}/kind`,
          { connectionId: connection.id },
        ),
      );
      continue;
    }
    if (
      found.libraryRef !== connection.libraryRef ||
      found.kind !== connection.kind ||
      found.version !== connection.version ||
      found.semanticFamily !== connection.semanticFamily ||
      found.semanticKind !== connection.semanticKind
    ) {
      issues.push(
        issue(
          "CONNECTION_DEFINITION_MISMATCH",
          "Resolved connection definition must match the requested libraryRef, kind, version, semanticFamily and semanticKind exactly.",
          `/connections/${index}/kind`,
          { connectionId: connection.id },
        ),
      );
    }
  }
}

function resolveCoreConnectionDefinition(
  family: MermaidFamilyId,
  kind: string,
  version: number,
  expectedSemanticKind: string,
): ResolvedConnectionDefinitionLike | undefined {
  if (version !== 1) return undefined;
  const allowed = topLevelConnectionKindsForFamily(family);
  const semanticKinds = allowed[kind];
  if (semanticKinds === undefined || semanticKinds.length === 0)
    return undefined;
  if (!semanticKinds.includes(expectedSemanticKind)) return undefined;
  return {
    libraryRef: "core",
    kind,
    version,
    semanticFamily: family,
    semanticKind: expectedSemanticKind,
  };
}

export function validateGraphJsonV1(
  input: unknown,
  options: ValidationOptions = {},
): ValidationResult<GraphJsonV1> {
  const schemaValid = validateSchema(input);
  if (!schemaValid && !validateEnvelope(input)) {
    return { valid: false, issues: schemaIssues(validateEnvelope.errors) };
  }
  const schemaErrors = schemaValid ? [] : schemaIssues();
  const value = input as GraphJsonV1;
  const issues: ValidationIssue[] = [];
  try {
    copyFieldProvenance(value.metadata.fieldProvenance);
  } catch (error) {
    issues.push(
      issue(
        "FIELD_PROVENANCE_INVALID",
        error instanceof Error
          ? error.message
          : "Invalid per-field provenance.",
        "/metadata/fieldProvenance",
      ),
    );
  }
  checkLimits(value, options, issues);
  checkReferences(value, issues);
  issues.push(...flowchartStylesIssues(value));
  if (schemaValid) issues.push(...flowEdgeSemanticIssues(value));
  if (schemaValid) issues.push(...usecaseSemanticIssues(value));
  if (schemaValid) issues.push(...stateStylesIssues(value));
  if (schemaValid && value.metadata.diagramType === "state") {
    issues.push(
      ...stateSemanticScopeIssues(value).map((problem) =>
        issue(
          problem.code,
          problem.message,
          `/components/${value.components.findIndex((component) => component.id === problem.componentId)}`,
          { componentId: problem.componentId },
        ),
      ),
    );
  }
  if (options.registry)
    issues.push(...validateGraphReferences(value, options.registry));
  const familyIssues = validateFamilyContract(value, options.registry);
  issues.push(...familyIssues, ...schemaErrors);
  if (familyIssues.length === 0) {
    checkRuntimeDefinitions(value, options.registry, issues);
    if (options.registry) {
      issues.push(...validateComponentHierarchy(value, options.registry));
      issues.push(...validateConnections(value, options.registry));
    }
  }
  const visible =
    options.tolerateFamilyClosure === true
      ? issues.filter((issue) => !isFamilyClosureIssue(issue))
      : issues;
  if (visible.length > 0) return { valid: false, issues: visible };
  return { valid: true, value, issues: [] };
}

/**
 * 家族闭包类问题（根数量、familyContract 的 then 子句）在加载期不算致命：
 * 画布会用 `CANVAS_*_ROOT_COUNT_INVALID` 之类的模型错误码呈现。
 * 其余 schema/引用问题仍然致命。
 */
function isFamilyClosureIssue(issue: ValidationIssue): boolean {
  if (issue.code === "FAMILY_COMPONENT_COUNT") return true;
  if (issue.code !== "SCHEMA_VIOLATION") return false;
  const pointer = (issue as { jsonPointer?: string }).jsonPointer;
  return (
    (pointer === "/components" || pointer === "/") &&
    (/more than 1 items|fewer than 1 items/.test(issue.message) ||
      /must match "then" schema/.test(issue.message))
  );
}

export function validateGraphJsonV1Text(
  text: string,
  options: ValidationOptions = {},
): ValidationResult<GraphJsonV1> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    return {
      valid: false,
      issues: [
        issue(
          "JSON_SYNTAX_ERROR",
          error instanceof Error ? error.message : "Invalid JSON.",
          "/",
        ),
      ],
    };
  }
  return validateGraphJsonV1(parsed, options);
}

export function assertGraphJsonV1(
  input: unknown,
  options: ValidationOptions = {},
): asserts input is GraphJsonV1 {
  const result = validateGraphJsonV1(input, options);
  if (!result.valid) throw new GraphJsonValidationError(result.issues);
}
