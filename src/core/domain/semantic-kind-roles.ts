import { type MermaidFamilyId } from "./mermaid-families.js";

/**
 * Semantic roles are the single policy shared by node insertion, structured
 * object editing, projection and export. A kind's role is independent from
 * whether the kind happens to exist in a particular Mermaid family. Component
 * and structured-object contexts distinguish a diagram root from a same-name
 * internal object (block); neither becomes an insertable top-level shape.
 */
export type SemanticKindRole =
  | "semantic-root"
  | "insertable-shape"
  | "connector"
  | "internal-object"
  | "annotation"
  | "style";

export type SemanticKindContext = "component" | "object";

type RoleEntry = Readonly<
  Partial<Record<SemanticKindContext, SemanticKindRole>>
>;

type RoleMap = Readonly<Record<string, RoleEntry>>;

function frozenRoles(value: RoleMap): RoleMap {
  return Object.freeze(value);
}

function roles(
  roots: readonly string[],
  insertable: readonly string[],
  connectors: readonly string[],
  internal: readonly string[],
  annotations: readonly string[] = [],
  styles: readonly string[] = [],
): RoleMap {
  const entries: Record<string, RoleEntry> = {};
  for (const [kind, role] of [
    ...roots.map((kind) => [kind, "semantic-root"] as const),
    ...insertable.map((kind) => [kind, "insertable-shape"] as const),
    ...connectors.map((kind) => [kind, "connector"] as const),
    ...internal.map((kind) => [kind, "internal-object"] as const),
    ...annotations.map((kind) => [kind, "annotation"] as const),
    ...styles.map((kind) => [kind, "style"] as const),
  ]) {
    const previous = entries[kind];
    entries[kind] = Object.freeze({
      component: previous?.component ?? role,
      ...(role === "semantic-root" ? {} : { object: role }),
    });
  }
  return frozenRoles(entries);
}

/**
 * The table is intentionally explicit. It is the only role catalogue in the
 * product; consumers must not infer roles from component-kind suffixes or from
 * arbitrary `data.objectType` strings.
 */
const FAMILY_KIND_ROLES: Readonly<Record<MermaidFamilyId, RoleMap>> =
  Object.freeze({
    flowchart: roles(
      [],
      ["node", "subgraph"],
      ["edge"],
      [],
      ["click-link"],
      ["class-style"],
    ),
    swimlanes: roles(
      ["swimlanes"],
      [],
      ["edge"],
      ["lane", "node", "standalone-node"],
    ),
    sequence: roles(
      ["sequence"],
      [],
      ["message"],
      ["participant", "actor", "activation", "note", "loop", "alt"],
    ),
    class: roles(
      [],
      ["class", "namespace", "interface", "note"],
      [
        "inheritance",
        "composition",
        "aggregation",
        "association",
        "dependency",
        "realization",
      ],
      ["attribute", "method"],
      ["abstract-stereotype"],
    ),
    state: roles(
      [],
      [
        "state",
        "composite-state",
        "parallel-region",
        "choice",
        "fork",
        "join",
        "note",
        "terminator",
      ],
      ["transition"],
      [],
    ),
    er: roles(
      [],
      ["entity"],
      ["relationship"],
      ["attribute"],
      ["key-constraint"],
    ),
    journey: roles(["journey"], [], [], ["section", "actor", "task", "score"]),
    gantt: roles(
      ["gantt"],
      [],
      ["dependency"],
      ["section", "task", "date-format", "milestone", "critical-task"],
      ["exclude"],
    ),
    pie: roles(["pie"], [], [], ["title", "slice", "show-data"]),
    quadrant: roles(["quadrant"], [], [], ["title", "axis", "point"]),
    requirement: roles(
      [],
      [
        "requirement",
        "element",
        "functional-requirement",
        "performance-requirement",
        "interface-requirement",
        "physical-requirement",
        "design-constraint",
      ],
      ["relation"],
      [],
    ),
    usecase: roles(
      [],
      [
        "actor",
        "usecase",
        "note",
        "json",
        "system-boundary",
        "standalone-boundary",
      ],
      ["edge"],
      [],
    ),
    gitgraph: roles(
      ["gitgraph"],
      [],
      [],
      [
        "commit",
        "branch",
        "merge",
        "commit-id",
        "tag",
        "checkout",
        "options",
        "highlight",
      ],
    ),
    c4: roles(
      [],
      ["person", "system", "enterprise-boundary", "system-db"],
      ["relation"],
      [],
      [],
      ["style"],
    ),
    mindmap: roles(["mindmap"], [], [], ["root", "branch", "leaf"]),
    timeline: roles(
      ["timeline"],
      [],
      [],
      ["title", "section", "period", "event", "anchor"],
    ),
    zenuml: roles(
      ["zenuml"],
      [],
      ["message", "sync-call"],
      ["participant", "alias", "nested-block", "conditional", "return"],
    ),
    sankey: roles(
      ["sankey"],
      [],
      [],
      ["source", "target", "value", "shared-node"],
    ),
    xychart: roles(
      ["xychart"],
      [],
      [],
      ["title", "axis", "bar", "line", "named-line", "x-axis", "y-axis"],
    ),
    block: roles(
      ["block"],
      [],
      ["edge"],
      ["block", "columns", "composite-group", "spacer"],
    ),
    packet: roles(
      ["packet"],
      [],
      [],
      ["title", "bit-field", "multi-field-layout"],
    ),
    kanban: roles(
      ["kanban"],
      [],
      [],
      ["column", "card"],
      ["metadata-assignee", "metadata-priority", "metadata-ticket"],
    ),
    architecture: roles(
      ["architecture"],
      [],
      ["edge", "directed-edge"],
      ["group", "service", "database-service", "junction", "alignment"],
    ),
    radar: roles(
      ["radar"],
      [],
      [],
      ["title", "axis", "curve", "multiple-curves", "graticule", "max"],
    ),
    eventmodeling: roles(
      ["eventmodeling"],
      [],
      [],
      [
        "time-frame",
        "ui",
        "command",
        "event",
        "read-model",
        "inline-data",
        "data-entity",
      ],
    ),
    treemap: roles(
      ["treemap"],
      [],
      [],
      ["title", "branch", "nested-branch", "leaf-value"],
    ),
    venn: roles(
      ["venn"],
      [],
      [],
      [
        "title",
        "set",
        "union",
        "pairwise-union",
        "higher-arity-union",
        "text",
        "style",
      ],
    ),
    ishikawa: roles(
      ["ishikawa"],
      [],
      [],
      ["problem", "cause-group", "cause", "nested-cause-group"],
    ),
    wardley: roles(
      ["wardley"],
      [],
      ["dependency"],
      [
        "anchor",
        "component",
        "note",
        "pipeline",
        "map-size",
        "evolution-axis",
        "annotations-box",
      ],
      ["evolution", "annotation", "accelerator", "deaccelerator"],
    ),
    cynefin: roles(["cynefin"], [], ["transition"], ["domain", "item"]),
    treeview: roles(
      ["treeview"],
      [],
      [],
      ["directory", "file", "box-drawing-tree"],
    ),
    agentflow: roles(
      ["agentflow"],
      [],
      ["edge", "reference-edge", "failure-edge", "nested-edge"],
      [
        "flow-container",
        "task-node",
        "typed-shapes",
        "action-node",
        "connector",
      ],
      [],
      ["class-definition", "edge-defaults"],
    ),
    railroad: roles(
      ["railroad"],
      [],
      [],
      [
        "grammar-rule",
        "terminal",
        "non-terminal",
        "choice",
        "repetition",
        "grouping",
      ],
    ),
  });

/** Exact role lookup; unknown family/kind pairs fail closed with `undefined`. */
export function semanticKindRoleForFamily(
  family: MermaidFamilyId,
  kind: string | undefined,
  context: SemanticKindContext = "component",
): SemanticKindRole | undefined {
  if (kind === undefined) return undefined;
  const familyRoles = FAMILY_KIND_ROLES[family];
  return Object.prototype.hasOwnProperty.call(familyRoles, kind)
    ? familyRoles[kind]?.[context]
    : undefined;
}

/** Connectors always remain edges/relations, never independently placed nodes. */
export function isSemanticConnectorKind(
  family: MermaidFamilyId,
  kind: string | undefined,
): boolean {
  return semanticKindRoleForFamily(family, kind) === "connector";
}

/** All registered connector kinds for one family, in catalogue order. */
export function semanticConnectorKindsForFamily(
  family: MermaidFamilyId,
): readonly string[] {
  return Object.freeze(
    Object.entries(FAMILY_KIND_ROLES[family])
      .filter(([, roles]) => roles.component === "connector")
      .map(([kind]) => kind),
  );
}
