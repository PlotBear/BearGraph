/**
 * The canonical, dependency-free catalogue of the 33 official Mermaid
 * diagram families. A persisted GraphJson document must name exactly one of
 * these values in `metadata.diagramType`.
 *
 * N = node/edge editing, C = composite semantic root, D = data-driven root.
 */
export type MermaidEditModel = "N" | "C" | "D";

/** The runtime capability shape behind each edit model. */
export type MermaidCanvasMode = "node-edge" | "composite" | "data";

export interface MermaidFamilyDefinition {
  readonly number: number;
  readonly id: MermaidFamilyId;
  readonly label: string;
  readonly editModel: MermaidEditModel;
  readonly canvasMode: MermaidCanvasMode;
}

export const MERMAID_FAMILY_IDS = [
  "flowchart",
  "swimlanes",
  "sequence",
  "class",
  "state",
  "er",
  "journey",
  "gantt",
  "pie",
  "quadrant",
  "requirement",
  "usecase",
  "gitgraph",
  "c4",
  "mindmap",
  "timeline",
  "zenuml",
  "sankey",
  "xychart",
  "block",
  "packet",
  "kanban",
  "architecture",
  "radar",
  "eventmodeling",
  "treemap",
  "venn",
  "ishikawa",
  "wardley",
  "cynefin",
  "treeview",
  "agentflow",
  "railroad",
] as const;

export type MermaidFamilyId = (typeof MERMAID_FAMILY_IDS)[number];

const CANVAS_MODE: Readonly<Record<MermaidEditModel, MermaidCanvasMode>> =
  Object.freeze({
    N: "node-edge",
    C: "composite",
    D: "data",
  });

function family(
  number: number,
  id: MermaidFamilyId,
  label: string,
  editModel: MermaidEditModel,
): MermaidFamilyDefinition {
  return Object.freeze({
    number,
    id,
    label,
    editModel,
    canvasMode: CANVAS_MODE[editModel],
  });
}

/** Stable order mirrors the official Mermaid diagram catalogue. */
export const MERMAID_FAMILIES: readonly MermaidFamilyDefinition[] =
  Object.freeze([
    family(1, "flowchart", "Flowchart", "N"),
    family(2, "swimlanes", "Swimlanes", "C"),
    family(3, "sequence", "Sequence", "C"),
    family(4, "class", "Class", "N"),
    family(5, "state", "State", "N"),
    family(6, "er", "ER", "N"),
    family(7, "journey", "User Journey", "C"),
    family(8, "gantt", "Gantt", "C"),
    family(9, "pie", "Pie", "D"),
    family(10, "quadrant", "Quadrant", "D"),
    family(11, "requirement", "Requirement", "N"),
    family(12, "usecase", "Use Case", "N"),
    family(13, "gitgraph", "GitGraph", "D"),
    family(14, "c4", "C4", "N"),
    family(15, "mindmap", "Mindmap", "C"),
    family(16, "timeline", "Timeline", "C"),
    family(17, "zenuml", "ZenUML", "C"),
    family(18, "sankey", "Sankey", "D"),
    family(19, "xychart", "XY Chart", "D"),
    family(20, "block", "Block", "C"),
    family(21, "packet", "Packet", "D"),
    family(22, "kanban", "Kanban", "C"),
    family(23, "architecture", "Architecture", "C"),
    family(24, "radar", "Radar", "D"),
    family(25, "eventmodeling", "Event Modeling", "C"),
    family(26, "treemap", "Treemap", "D"),
    family(27, "venn", "Venn", "D"),
    family(28, "ishikawa", "Ishikawa", "C"),
    family(29, "wardley", "Wardley", "C"),
    family(30, "cynefin", "Cynefin", "C"),
    family(31, "treeview", "TreeView", "C"),
    family(32, "agentflow", "Agentflow", "C"),
    family(33, "railroad", "Railroad", "D"),
  ]);

const FAMILY_BY_ID = new Map<string, MermaidFamilyDefinition>(
  MERMAID_FAMILIES.map((item) => [item.id, item]),
);

const FAMILY_ID_SET = new Set<string>(MERMAID_FAMILY_IDS);

export function isMermaidFamilyId(value: unknown): value is MermaidFamilyId {
  return typeof value === "string" && FAMILY_ID_SET.has(value);
}

export function getMermaidFamily(id: MermaidFamilyId): MermaidFamilyDefinition {
  const item = FAMILY_BY_ID.get(id);
  if (!item) throw new Error(`UNKNOWN_MERMAID_FAMILY:${id}`);
  return item;
}

export function editModelForFamily(id: MermaidFamilyId): MermaidEditModel {
  return getMermaidFamily(id).editModel;
}
