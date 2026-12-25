import {
  type GraphJsonV1,
  type ComponentV1,
  type JsonObject,
} from "./types.js";
import {
  type ComponentDefinitionRegistryLike,
  type ComponentDefinitionLike,
  type SemanticObjectRefLike,
} from "./hierarchy.js";
import { type ValidationIssue } from "./diagnostics.js";
import { type MermaidFamilyId } from "../mermaid-families.js";
import { semanticKindForExactComponentKind } from "../semantic-identity.js";

const FORBIDDEN_REFERENCE_IDS: ReadonlySet<string> = new Set([
  "__proto__",
  "constructor",
  "prototype",
]);

type ReferenceSource = "component" | "object";

interface ReferenceRule {
  /** Semantic kind of the source component or internal object row. */
  readonly sourceType: string;
  /** Exact data field carrying one or more stable target ids. */
  readonly field: string;
  /** Declared target internal/component object types. */
  readonly targetTypes: readonly string[];
  /** Whether the source field is an array of ids. */
  readonly many?: boolean;
  /** Enforce unique values for a many-valued field. */
  readonly unique?: boolean;
  /** The target must not be a placement descendant of the source component. */
  readonly siblingOnly?: boolean;
  /** Whether this rule reads direct component data or an internal object row. */
  readonly source: ReferenceSource;
  /** Internal rows may target the root object of their own component. */
  readonly allowSameComponentObject?: boolean;
}

const FLOWCHART_REFERENCES: readonly ReferenceRule[] = Object.freeze([
  Object.freeze({
    sourceType: "subgraph",
    field: "nodeIds",
    targetTypes: Object.freeze(["node"]),
    many: true,
    unique: true,
    siblingOnly: true,
    source: "component",
  }),
  Object.freeze({
    sourceType: "click-link",
    field: "nodeId",
    targetTypes: Object.freeze(["node"]),
    source: "object",
  }),
]);

const CLASS_REFERENCES: readonly ReferenceRule[] = Object.freeze([
  ...(["attribute", "method", "abstract-stereotype", "note"] as const).map(
    (sourceType) =>
      Object.freeze({
        sourceType,
        field: "classId",
        targetTypes: Object.freeze(["class"]),
        source: "object" as const,
        allowSameComponentObject: true,
      }),
  ),
]);

const REQUIREMENT_REFERENCES: readonly ReferenceRule[] = Object.freeze([
  Object.freeze({
    sourceType: "element",
    field: "requirementId",
    targetTypes: Object.freeze(["requirement"]),
    source: "component",
  }),
  Object.freeze({
    sourceType: "functional-requirement",
    field: "elementId",
    targetTypes: Object.freeze(["element"]),
    source: "component",
  }),
  Object.freeze({
    sourceType: "performance-requirement",
    field: "elementId",
    targetTypes: Object.freeze(["element"]),
    source: "component",
  }),
]);

const C4_REFERENCES: readonly ReferenceRule[] = Object.freeze([
  Object.freeze({
    sourceType: "enterprise-boundary",
    field: "systemIds",
    targetTypes: Object.freeze(["system", "system-db"]),
    many: true,
    unique: true,
    siblingOnly: true,
    source: "component",
  }),
  Object.freeze({
    sourceType: "style",
    field: "elementId",
    targetTypes: Object.freeze(["person", "system", "system-db"]),
    source: "object",
  }),
]);

/** Domain-owned graph-reference contract; registry schemas cannot widen it. */
const REFERENCES: ReadonlyMap<MermaidFamilyId, readonly ReferenceRule[]> =
  new Map([
    ["flowchart", FLOWCHART_REFERENCES],
    ["class", CLASS_REFERENCES],
    ["requirement", REQUIREMENT_REFERENCES],
    ["c4", C4_REFERENCES],
  ]);

interface ComponentRecord {
  readonly component: ComponentV1;
  readonly index: number;
  readonly definition: ComponentDefinitionLike;
  readonly semanticKind: string;
}

interface ObjectRecord {
  readonly component: ComponentRecord;
  readonly objectId: string;
  readonly objectType: string;
  readonly role: string;
  readonly objectIndex?: number;
  readonly raw?: JsonObject;
}

interface TargetIdentity {
  readonly component: ComponentRecord;
  readonly objectType: string;
  readonly objectId?: string;
}

interface ReferenceSourceValue {
  readonly rule: ReferenceRule;
  readonly sourceComponent: ComponentRecord;
  readonly sourceObject?: ObjectRecord;
  readonly targetId: string;
  readonly jsonPointer: string;
}

interface ReferenceDiagnosticContext {
  readonly componentId: string;
  readonly objectId?: string;
}

function issue(
  code: string,
  message: string,
  jsonPointer: string,
  context: ReferenceDiagnosticContext,
): ValidationIssue {
  return {
    code,
    severity: "error",
    message,
    jsonPointer,
    componentId: context.componentId,
    ...(context.objectId === undefined ? {} : { objectId: context.objectId }),
  };
}

function pointerToken(value: string): string {
  return value.replaceAll("~", "~0").replaceAll("/", "~1");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function asJsonObject(value: unknown): JsonObject | undefined {
  return isRecord(value) ? (value as JsonObject) : undefined;
}

function indexedObjects(record: ComponentRecord): {
  readonly records: readonly ObjectRecord[];
  readonly rowsByIndex: ReadonlyMap<number, ObjectRecord>;
} {
  const refs: readonly SemanticObjectRefLike[] = (() => {
    try {
      return (
        record.definition.dataSchema.listObjects?.(record.component.data, {
          componentId: record.component.id,
        }) ?? []
      );
    } catch {
      return [];
    }
  })();
  const data = asJsonObject(record.component.data);
  const rawRows = data && Array.isArray(data.objects) ? data.objects : [];
  const rowsByIndex = new Map<number, ObjectRecord>();
  const records: ObjectRecord[] = [];
  for (const ref of refs) {
    if (ref.objectId.length === 0 || ref.objectType.length === 0) continue;
    const rawIndex = rawRows.findIndex(
      (candidate, index) =>
        !rowsByIndex.has(index) &&
        isRecord(candidate) &&
        candidate.id === ref.objectId &&
        candidate.type === ref.objectType,
    );
    const raw = rawIndex >= 0 ? asJsonObject(rawRows[rawIndex]) : undefined;
    const row: ObjectRecord = {
      component: record,
      objectId: ref.objectId,
      objectType: ref.objectType,
      role: ref.role,
      ...(rawIndex >= 0 ? { objectIndex: rawIndex } : {}),
      ...(raw === undefined ? {} : { raw }),
    };
    records.push(row);
    if (rawIndex >= 0) rowsByIndex.set(rawIndex, row);
  }
  return { records, rowsByIndex };
}

function directValue(data: unknown, field: string): unknown {
  const record = asJsonObject(data);
  return record === undefined ? undefined : record[field];
}

function referenceValues(
  source: ComponentRecord,
  rule: ReferenceRule,
): readonly ReferenceSourceValue[] {
  if (rule.source !== "component") return [];
  const value = directValue(source.component.data, rule.field);
  const values = rule.many && Array.isArray(value) ? value : [value];
  return values.flatMap((candidate, index) =>
    typeof candidate === "string"
      ? [
          {
            rule,
            sourceComponent: source,
            targetId: candidate,
            jsonPointer:
              "/components/" +
              source.index +
              "/data/" +
              pointerToken(rule.field) +
              (rule.many ? "/" + index : ""),
          },
        ]
      : [],
  );
}

function objectReferenceValues(
  object: ObjectRecord,
  rule: ReferenceRule,
): readonly ReferenceSourceValue[] {
  if (
    rule.source !== "object" ||
    object.raw === undefined ||
    object.objectIndex === undefined
  )
    return [];
  const value = object.raw[rule.field];
  const values = rule.many && Array.isArray(value) ? value : [value];
  return values.flatMap((candidate, index) =>
    typeof candidate === "string"
      ? [
          {
            rule,
            sourceComponent: object.component,
            sourceObject: object,
            targetId: candidate,
            jsonPointer:
              "/components/" +
              object.component.index +
              "/data/objects/" +
              object.objectIndex +
              "/" +
              pointerToken(rule.field) +
              (rule.many ? "/" + index : ""),
          },
        ]
      : [],
  );
}

function targetIdentity(
  component: ComponentRecord,
  object?: ObjectRecord,
): TargetIdentity {
  return object === undefined
    ? { component, objectType: component.semanticKind }
    : { component, objectType: object.objectType, objectId: object.objectId };
}

function componentAncestors(
  component: ComponentV1,
  byId: ReadonlyMap<string, ComponentRecord>,
): ReadonlySet<string> {
  const result = new Set<string>();
  let current: ComponentV1 | undefined = component;
  while (current && !result.has(current.id)) {
    result.add(current.id);
    current =
      current.placement.parentId === null
        ? undefined
        : byId.get(current.placement.parentId)?.component;
  }
  return result;
}

function sameTarget(left: TargetIdentity, right: TargetIdentity): boolean {
  return (
    left.component.component.id === right.component.component.id &&
    left.objectId === right.objectId &&
    left.objectType === right.objectType
  );
}

function reportCycles(
  doc: GraphJsonV1,
  records: ReadonlyMap<string, ComponentRecord>,
  edges: ReadonlyMap<string, ReadonlySet<string>>,
  issues: ValidationIssue[],
): void {
  const state = new Map<string, 0 | 1 | 2>();
  const reported = new Set<string>();
  const stack: string[] = [];
  const visit = (id: string): void => {
    state.set(id, 1);
    stack.push(id);
    for (const target of edges.get(id) ?? []) {
      const next = state.get(target) ?? 0;
      if (next === 0) {
        visit(target);
        continue;
      }
      if (next !== 1 || reported.has(target)) continue;
      const cycleStart = stack.indexOf(target);
      const cycle =
        cycleStart >= 0 ? [...stack.slice(cycleStart), target] : [target];
      const identity = [...cycle].sort().join("\u0000");
      if (reported.has(identity)) continue;
      reported.add(identity);
      const component = records.get(target);
      if (component === undefined) continue;
      issues.push(
        issue(
          "REFERENCE_CYCLE",
          "Sibling references contain a cycle: " + cycle.join(" -> ") + ".",
          "/components/" + component.index + "/data",
          { componentId: component.component.id },
        ),
      );
    }
    stack.pop();
    state.set(id, 2);
  };
  for (const component of doc.components) {
    if ((state.get(component.id) ?? 0) === 0) visit(component.id);
  }
}

/**
 * Performs the graph-level sibling-reference pass after family and registry
 * identity validation. Only stable ids are resolved; no input is repaired.
 */
export function validateGraphReferences(
  doc: GraphJsonV1,
  registry: ComponentDefinitionRegistryLike | undefined,
): readonly ValidationIssue[] {
  const family = doc.metadata.diagramType;
  const rules = REFERENCES.get(family);
  if (registry === undefined || rules === undefined || rules.length === 0)
    return Object.freeze([]);

  const componentRecords = new Map<string, ComponentRecord>();
  const ambiguousComponentIds = new Set<string>();
  const stableComponentIds = new Set<string>();
  doc.components.forEach((component, index) => {
    if (stableComponentIds.has(component.id))
      ambiguousComponentIds.add(component.id);
    else stableComponentIds.add(component.id);
    // Foreign-family components still participate in identity resolution so a
    // cross-family target fails with REFERENCE_FAMILY_MISMATCH rather than
    // silently degrading into REFERENCE_NOT_FOUND.
    let resolved: ComponentDefinitionLike | undefined;
    try {
      resolved = registry.resolve({
        libraryRef: component.libraryRef,
        kind: component.kind,
        version: component.version,
      });
    } catch {
      resolved = undefined;
    }
    if (resolved === undefined) return;
    const semanticKind = semanticKindForExactComponentKind(
      component.semanticFamily,
      component.kind,
    );
    if (semanticKind === undefined) return;
    const record: ComponentRecord = {
      component,
      index,
      definition: resolved,
      semanticKind,
    };
    if (componentRecords.has(component.id))
      ambiguousComponentIds.add(component.id);
    else componentRecords.set(component.id, record);
  });

  const records = [...componentRecords.values()];
  if (records.length === 0) return Object.freeze([]);
  const indexed = records.map((record) => ({
    record,
    ...indexedObjects(record),
  }));
  const objectIndex = new Map<string, TargetIdentity[]>();
  const directIndex = new Map<string, TargetIdentity[]>();
  for (const entry of indexed) {
    const directTarget = targetIdentity(entry.record);
    const direct = directIndex.get(entry.record.component.id) ?? [];
    if (!direct.some((candidate) => sameTarget(candidate, directTarget)))
      direct.push(directTarget);
    directIndex.set(entry.record.component.id, direct);
    for (const object of entry.records) {
      const target = targetIdentity(entry.record, object);
      const candidates = objectIndex.get(object.objectId) ?? [];
      if (!candidates.some((candidate) => sameTarget(candidate, target)))
        candidates.push(target);
      objectIndex.set(object.objectId, candidates);
    }
  }

  const issues: ValidationIssue[] = [];
  const seenValues = new Map<string, Set<string>>();
  const edges = new Map<string, Set<string>>();

  const sources: ReferenceSourceValue[] = [];
  for (const entry of indexed) {
    for (const rule of rules) {
      if (
        rule.source === "component" &&
        entry.record.semanticKind === rule.sourceType
      ) {
        sources.push(...referenceValues(entry.record, rule));
      }
      if (rule.source === "object") {
        for (const object of entry.records) {
          if (object.objectType === rule.sourceType)
            sources.push(...objectReferenceValues(object, rule));
        }
      }
    }
  }

  for (const source of sources) {
    const context: ReferenceDiagnosticContext = {
      componentId: source.sourceComponent.component.id,
      ...(source.sourceObject === undefined
        ? {}
        : { objectId: source.sourceObject.objectId }),
    };
    const { rule, targetId, jsonPointer } = source;
    if (FORBIDDEN_REFERENCE_IDS.has(targetId)) {
      issues.push(
        issue(
          "REFERENCE_ID_FORBIDDEN",
          'Reference id "' +
            targetId +
            '" is a forbidden prototype-pollution key.',
          jsonPointer,
          context,
        ),
      );
      continue;
    }
    if (rule.many && rule.unique) {
      const key =
        source.sourceComponent.component.id +
        "\u0000" +
        (source.sourceObject?.objectId ?? "<component>") +
        "\u0000" +
        rule.field;
      const seen = seenValues.get(key) ?? new Set<string>();
      if (seen.has(targetId)) {
        issues.push(
          issue(
            "REFERENCE_DUPLICATE",
            'Reference id "' +
              targetId +
              '" is duplicated in "' +
              rule.field +
              '".',
            jsonPointer,
            context,
          ),
        );
        continue;
      }
      seen.add(targetId);
      seenValues.set(key, seen);
    }

    const objectCandidates = objectIndex.get(targetId) ?? [];
    const directCandidates = directIndex.get(targetId) ?? [];
    const uniqueCandidates = (
      candidates: readonly TargetIdentity[],
    ): readonly TargetIdentity[] =>
      candidates.filter(
        (candidate, index, all) =>
          all.findIndex((other) => sameTarget(candidate, other)) === index,
      );

    // Candidate preference is part of the reference contract, not a repair
    // step. A component-level field denotes a component before an internal
    // object with the same id. An object-level field denotes its own semantic
    // root before a sibling component or another internal object.
    const localRootCandidates =
      source.sourceObject === undefined
        ? []
        : uniqueCandidates(objectCandidates).filter(
            (candidate) =>
              candidate.component.component.id ===
                source.sourceComponent.component.id &&
              candidate.objectId !== undefined &&
              candidate.objectType === candidate.component.semanticKind,
          );
    const siblingCandidates = uniqueCandidates(directCandidates);
    const preferredCandidates =
      rule.source === "component"
        ? siblingCandidates
        : localRootCandidates.length > 0
          ? localRootCandidates
          : siblingCandidates.length > 0
            ? siblingCandidates
            : uniqueCandidates(objectCandidates);
    const allCandidates =
      preferredCandidates.length > 0
        ? preferredCandidates
        : uniqueCandidates([...objectCandidates, ...directCandidates]);
    if (allCandidates.length === 0) {
      const foreign = doc.components.find(
        (candidate) =>
          candidate.id === targetId && candidate.semanticFamily !== family,
      );
      if (foreign !== undefined) {
        issues.push(
          issue(
            "REFERENCE_FAMILY_MISMATCH",
            'Reference id "' +
              targetId +
              '" names a component in another diagram family.',
            jsonPointer,
            context,
          ),
        );
      } else {
        issues.push(
          issue(
            "REFERENCE_NOT_FOUND",
            'Reference id "' +
              targetId +
              '" does not resolve to a sibling component or object.',
            jsonPointer,
            context,
          ),
        );
      }
      continue;
    }
    if (allCandidates.length > 1 || ambiguousComponentIds.has(targetId)) {
      issues.push(
        issue(
          "REFERENCE_AMBIGUOUS",
          'Reference id "' +
            targetId +
            '" resolves to more than one target identity.',
          jsonPointer,
          context,
        ),
      );
      continue;
    }

    const target = allCandidates[0]!;
    const sameComponent =
      target.component.component.id === source.sourceComponent.component.id;
    const sameSourceObject =
      source.sourceObject !== undefined &&
      target.objectId === source.sourceObject.objectId;
    const ownRootObject =
      sameComponent &&
      source.sourceObject !== undefined &&
      target.objectId !== undefined &&
      target.objectId !== source.sourceObject.objectId &&
      target.objectType === target.component.semanticKind;
    if (
      sameComponent &&
      (sameSourceObject ||
        (target.objectId === undefined && !rule.allowSameComponentObject))
    ) {
      issues.push(
        issue(
          "REFERENCE_SELF_REFERENCE",
          'Reference id "' + targetId + '" resolves to its source identity.',
          jsonPointer,
          context,
        ),
      );
      continue;
    }
    if (
      sameComponent &&
      target.objectId !== undefined &&
      !rule.allowSameComponentObject &&
      !ownRootObject
    ) {
      issues.push(
        issue(
          "REFERENCE_SELF_REFERENCE",
          'Reference id "' +
            targetId +
            '" resolves inside its source component.',
          jsonPointer,
          context,
        ),
      );
      continue;
    }
    if (target.component.component.semanticFamily !== family) {
      issues.push(
        issue(
          "REFERENCE_FAMILY_MISMATCH",
          'Reference id "' +
            targetId +
            '" resolves outside diagram type "' +
            family +
            '".',
          jsonPointer,
          context,
        ),
      );
      continue;
    }
    if (
      target.component.definition.semanticFamily !== family ||
      target.component.definition.kind !== target.component.component.kind ||
      target.component.definition.version !== target.component.component.version
    ) {
      issues.push(
        issue(
          "REFERENCE_TYPE_MISMATCH",
          'Reference id "' +
            targetId +
            '" resolves to a component without an exact registered identity.',
          jsonPointer,
          context,
        ),
      );
      continue;
    }
    if (!rule.targetTypes.includes(target.objectType)) {
      issues.push(
        issue(
          "REFERENCE_TYPE_MISMATCH",
          'Reference id "' +
            targetId +
            '" has type "' +
            target.objectType +
            '"; expected one of "' +
            rule.targetTypes.join('", "') +
            '".',
          jsonPointer,
          context,
        ),
      );
      continue;
    }

    if (rule.siblingOnly) {
      const targetAncestors = componentAncestors(
        target.component.component,
        componentRecords,
      );
      if (targetAncestors.has(source.sourceComponent.component.id)) {
        issues.push(
          issue(
            "REFERENCE_DESCENDANT_NOT_ALLOWED",
            'Reference id "' +
              targetId +
              '" targets a placement descendant of source component "' +
              source.sourceComponent.component.id +
              '".',
            jsonPointer,
            context,
          ),
        );
        continue;
      }
    }

    // A member referencing the root object of its own semantic component is a
    // containment edge, not a sibling relationship that can form a cycle.
    if (!sameComponent) {
      const sourceId = source.sourceComponent.component.id;
      const targets = edges.get(sourceId) ?? new Set<string>();
      targets.add(target.component.component.id);
      edges.set(sourceId, targets);
    }
  }

  reportCycles(doc, componentRecords, edges, issues);
  return Object.freeze(issues);
}
