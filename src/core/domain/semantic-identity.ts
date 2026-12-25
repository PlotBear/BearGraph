import {
  type MermaidFamilyId,
  editModelForFamily,
} from "./mermaid-families.js";

type KindByShape = Readonly<Record<string, string>>;

type ComponentKindRegistry = Readonly<
  Partial<Record<MermaidFamilyId, KindByShape>>
>;

/**
 * Explicit N-family shape aliases. A shape name is only a compatibility input
 * at hydration/import boundaries; it must map to an exact family-scoped kind.
 */
const N_KIND_BY_SHAPE: Readonly<Partial<Record<MermaidFamilyId, KindByShape>>> =
  Object.freeze({
    flowchart: Object.freeze({
      rect: "node",
      round: "node",
      stadium: "node",
      diamond: "node",
      ellipse: "node",
      text: "node",
      start: "node",
      end: "node",
      circle: "node",
      "double-circle": "node",
      asymmetric: "node",
      parallelogram: "node",
      "parallelogram-alt": "node",
      trapezoid: "node",
      "trapezoid-alt": "node",
      hexagon: "node",
      cylinder: "node",
      "horizontal-cylinder": "node",
      document: "node",
      "external-data": "node",
      subprocess: "node",
      "off-page-reference": "node",
      folder: "node",
      person: "node",
      actor: "node",
      network: "node",
      cloud: "node",
      triangle: "node",
      "flipped-triangle": "node",
      "notched-rectangle": "node",
      "notched-pentagon": "node",
      "tagged-document": "node",
      "lined-rectangle": "node",
      "filled-circle": "node",
      callout: "node",
      icon: "node",
      image: "node",
      fork: "node",
      hourglass: "node",
      bolt: "node",
      "sl-rect": "node",
      "cross-circ": "node",
      delay: "node",
      "curv-trap": "node",
      "bow-rect": "node",
      "lin-cyl": "node",
      bucket: "node",
      "lin-doc": "node",
      flag: "node",
      docs: "node",
      "st-rect": "node",
      browser: "node",
      console: "node",
      brace: "node",
      "brace-r": "node",
      braces: "node",
      bang: "node",
      datastore: "node",
      "div-rect": "node",
      "win-pane": "node",
      "tag-rect": "node",
      "image-placeholder": "node",
      "swimlane-horizontal": "node",
      "swimlane-vertical": "node",
      "marketing-mix": "node",
      "product-lifecycle": "node",
      matrix: "node",
      custom: "node",
    }),
    class: Object.freeze({
      class: "class",
      text: "interface",
      rect: "note",
      document: "note",
      note: "note",
    }),
    state: Object.freeze({
      stadium: "terminator",
      start: "terminator",
      end: "terminator",
      ellipse: "state",
      round: "state",
      rect: "state",
      diamond: "choice",
      fork: "fork",
    }),
    er: Object.freeze({ entity: "entity", rect: "entity" }),
    requirement: Object.freeze({
      document: "requirement",
      rect: "element",
      round: "functional-requirement",
      hexagon: "performance-requirement",
    }),
    usecase: Object.freeze({
      actor: "actor",
      ellipse: "usecase",
      rect: "system-boundary",
    }),
    c4: Object.freeze({
      person: "person",
      actor: "person",
      cylinder: "system-db",
      round: "system",
      rect: "enterprise-boundary",
      box: "system",
      rounded: "system",
      database: "system-db",
      db: "system-db",
      queue: "system",
      pipe: "system",
      component: "system",
    }),
  });

/**
 * Explicit C-family shape aliases for structured internals. C roots are
 * represented by the family kind itself; only these known shapes may produce
 * a narrower internal kind.
 */
const ROOT_SHAPES: ReadonlySet<string> = new Set(["custom", "rect"]);

/**
 * Exact component-kind aliases used by the production graph projection. The
 * canonical `<family>` component maps to the family's default N kind (or the
 * family itself for C/D roots). No component-kind suffix is ever guessed.
 */
const COMPONENT_KIND_BY_FAMILY: ComponentKindRegistry = Object.freeze({
  flowchart: Object.freeze({
    "mermaid.flowchart": "node",
    "flowchart.node": "node",
    "flowchart.subgraph": "subgraph",
    "flowchart.edge": "edge",
    "flowchart.class-style": "class-style",
    "flowchart.click-link": "click-link",
    "flow.process": "node",
    "flow.container": "node",
    "flow.step": "node",
    "flow.node": "node",
    "flow.subgraph": "subgraph",
    "flow.edge": "edge",
    "flow.class-style": "class-style",
    "flow.click-link": "click-link",
  }),
  swimlanes: Object.freeze({ "mermaid.swimlanes": "swimlanes" }),
  sequence: Object.freeze({ "mermaid.sequence": "sequence" }),
  class: Object.freeze({
    "mermaid.class": "class",
    "class.class": "class",
    "class.namespace": "namespace",
    "class.interface": "interface",
    "class.attribute": "attribute",
    "class.method": "method",
    "class.inheritance": "inheritance",
    "class.composition": "composition",
    "class.aggregation": "aggregation",
    "class.association": "association",
    "class.dependency": "dependency",
    "class.realization": "realization",
    "class.abstract-stereotype": "abstract-stereotype",
    "class.note": "note",
  }),
  state: Object.freeze({
    "mermaid.state": "state",
    "state.state": "state",
    "state.transition": "transition",
    "state.composite-state": "composite-state",
    "state.choice": "choice",
    "state.terminator": "terminator",
    "state.parallel-region": "parallel-region",
    "state.fork": "fork",
    "state.join": "join",
    "state.note": "note",
  }),
  er: Object.freeze({
    "mermaid.er": "entity",
    "er.entity": "entity",
    "er.relationship": "relationship",
    "er.attribute": "attribute",
    "er.key-constraint": "key-constraint",
  }),
  journey: Object.freeze({ "mermaid.journey": "journey" }),
  gantt: Object.freeze({ "mermaid.gantt": "gantt" }),
  pie: Object.freeze({ "mermaid.pie": "pie", "chart.pie": "pie" }),
  quadrant: Object.freeze({
    "mermaid.quadrant": "quadrant",
    "chart.quadrant": "quadrant",
  }),
  requirement: Object.freeze({
    "mermaid.requirement": "requirement",
    "requirement.requirement": "requirement",
    "requirement.element": "element",
    "requirement.relation": "relation",
    "requirement.functional-requirement": "functional-requirement",
    "requirement.performance-requirement": "performance-requirement",
    "requirement.interface-requirement": "interface-requirement",
    "requirement.physical-requirement": "physical-requirement",
    "requirement.design-constraint": "design-constraint",
  }),
  usecase: Object.freeze({
    "mermaid.usecase": "usecase",
    "usecase.actor": "actor",
    "usecase.usecase": "usecase",
    "usecase.system-boundary": "system-boundary",
    "usecase.edge": "edge",
    "usecase.standalone-boundary": "standalone-boundary",
    "usecase.note": "note",
    "usecase.json": "json",
  }),
  gitgraph: Object.freeze({
    "mermaid.gitgraph": "gitgraph",
    "git.gitgraph": "gitgraph",
  }),
  c4: Object.freeze({
    "mermaid.c4": "system",
    "c4.c4": "system",
    "c4.person": "person",
    "c4.system": "system",
    "c4.relation": "relation",
    "c4.enterprise-boundary": "enterprise-boundary",
    "c4.system-db": "system-db",
    "c4.style": "style",
  }),
  mindmap: Object.freeze({ "mermaid.mindmap": "mindmap" }),
  timeline: Object.freeze({ "mermaid.timeline": "timeline" }),
  zenuml: Object.freeze({ "mermaid.zenuml": "zenuml" }),
  sankey: Object.freeze({ "mermaid.sankey": "sankey" }),
  xychart: Object.freeze({
    "mermaid.xychart": "xychart",
    "chart.xy": "xychart",
  }),
  block: Object.freeze({ "mermaid.block": "block" }),
  packet: Object.freeze({ "mermaid.packet": "packet" }),
  kanban: Object.freeze({ "mermaid.kanban": "kanban" }),
  architecture: Object.freeze({ "mermaid.architecture": "architecture" }),
  radar: Object.freeze({ "mermaid.radar": "radar" }),
  eventmodeling: Object.freeze({ "mermaid.eventmodeling": "eventmodeling" }),
  treemap: Object.freeze({ "mermaid.treemap": "treemap" }),
  venn: Object.freeze({ "mermaid.venn": "venn" }),
  ishikawa: Object.freeze({ "mermaid.ishikawa": "ishikawa" }),
  wardley: Object.freeze({ "mermaid.wardley": "wardley" }),
  cynefin: Object.freeze({ "mermaid.cynefin": "cynefin" }),
  treeview: Object.freeze({ "mermaid.treeview": "treeview" }),
  agentflow: Object.freeze({ "mermaid.agentflow": "agentflow" }),
  railroad: Object.freeze({ "mermaid.railroad": "railroad" }),
});

function normalizeComponentKind(componentKind: string): string | undefined {
  const normalized = componentKind.trim().toLowerCase();
  return normalized.length === 0 ? undefined : normalized;
}

/** Map an exact, family-scoped component kind to the editor-facing kind. */
export function inferMermaidSemanticKindFromComponentKind(
  family: MermaidFamilyId,
  componentKind: string,
): string | undefined {
  const normalized = normalizeComponentKind(componentKind);
  if (normalized === undefined) return undefined;
  return semanticKindForExactComponentKind(family, normalized);
}

/** Exact protocol aliases; persistence never trims, case-folds or guesses namespaces. */
export function componentKindAliasesForFamily(
  family: MermaidFamilyId,
): Readonly<Record<string, string>> {
  return COMPONENT_KIND_BY_FAMILY[family] ?? Object.freeze({});
}

export function semanticKindForExactComponentKind(
  family: MermaidFamilyId,
  kind: string,
): string | undefined {
  const aliases = componentKindAliasesForFamily(family);
  return Object.prototype.hasOwnProperty.call(aliases, kind)
    ? aliases[kind]
    : undefined;
}

/**
 * Returns the canonical persisted component kind for a family/semantic-kind
 * pair. N families use their exact family-scoped insertable/shape identity;
 * C and D families always use their single `mermaid.<family>` semantic root.
 * This helper never guesses a kind from a namespace string.
 */
export function canonicalComponentKindForFamily(
  family: MermaidFamilyId,
  semanticKind: string,
): string | undefined {
  const aliases = componentKindAliasesForFamily(family);
  if (editModelForFamily(family) !== "N") {
    return semanticKind === family &&
      Object.prototype.hasOwnProperty.call(aliases, "mermaid." + family)
      ? "mermaid." + family
      : undefined;
  }
  const exact = family + "." + semanticKind;
  return aliases[exact] === semanticKind ? exact : undefined;
}

export function isSemanticShapeForFamily(
  family: MermaidFamilyId,
  shape: string,
): boolean {
  if (editModelForFamily(family) !== "N") return ROOT_SHAPES.has(shape);
  return Object.prototype.hasOwnProperty.call(
    N_KIND_BY_SHAPE[family] ?? {},
    shape,
  );
}

/** Canonical visual shape tokens accepted for a persisted semantic kind. */
export function semanticShapesForFamilyKind(
  family: MermaidFamilyId,
  semanticKind: string,
): readonly string[] {
  if (editModelForFamily(family) !== "N") return Object.freeze([]);
  // C4 UpdateElementStyle changes drawing independently from the authored
  // Person/System/Container/Component identity retained in c4Type.
  if (family === "c4") return Object.freeze(Object.keys(N_KIND_BY_SHAPE.c4!));
  const sharedRectKinds: Readonly<Record<string, readonly string[]>> = {
    requirement: [
      "requirement",
      "element",
      "functional-requirement",
      "performance-requirement",
      "interface-requirement",
      "physical-requirement",
      "design-constraint",
    ],
    state: ["composite-state", "parallel-region", "fork", "join", "note"],
    class: ["note"],
    usecase: ["note", "json"],
  };
  const shapes = N_KIND_BY_SHAPE[family] ?? {};
  const matching = Object.keys(shapes).filter(
    (shape) => shapes[shape] === semanticKind,
  );
  return Object.freeze(
    sharedRectKinds[family]?.includes(semanticKind)
      ? [...new Set(["rect", ...matching])]
      : matching,
  );
}
