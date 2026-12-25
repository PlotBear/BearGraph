import {
  type JsonObject,
  type GraphJsonV1,
} from "../domain/graph-json-v1/types.js";
import { hashText } from "../shared/hash.js";

export type TreemapObject = JsonObject & {
  readonly id: string;
  readonly type: "title" | "branch" | "nested-branch" | "leaf-value";
};

export interface TreemapEmissionRow {
  readonly objectId: string;
  readonly type: TreemapObject["type"];
  readonly line: number;
  readonly ordinal: number;
  readonly canonicalIndex: number;
  readonly parentOrdinal: number | null;
  readonly depth: number;
  readonly label: string;
  readonly value?: number;
}

export interface TreemapEmission {
  readonly family: "treemap";
  readonly graphHash: string;
  readonly sourceHash: string;
  readonly source: string;
  readonly rows: readonly TreemapEmissionRow[];
  readonly title: string;
}

/** The pinned NUMBER2 converter is parseFloat after comma removal. Emit only
 * round-tripping decimal digits, never exponents, separators or rounded values. */
export function treemapNumber(value: number): string {
  if (!Number.isFinite(value) || value < 0)
    throw new TypeError("MERMAID_TREEMAP_NUMBER_INVALID");
  const text = String(value);
  if (!/[eE]/.test(text)) return text;
  const [coefficient, e] = text.toLowerCase().split("e"),
    digits = coefficient!.replace(".", ""),
    point =
      (coefficient!.includes(".")
        ? coefficient!.indexOf(".")
        : coefficient!.length) + Number(e);
  return point <= 0
    ? "0." + "0".repeat(-point) + digits
    : point >= digits.length
      ? digits + "0".repeat(point - digits.length)
      : digits.slice(0, point) + "." + digits.slice(point);
}

export function treemapText(value: unknown): string {
  if (
    typeof value !== "string" ||
    !value.trim() ||
    value !== value.trim() ||
    /[\u0000-\u001f\u007f<>%&#"\\]/.test(value) ||
    /[^\S ]/.test(value)
  )
    throw new TypeError("MERMAID_TREEMAP_TEXT_UNREPRESENTABLE");
  return value;
}

/** Current canonical hierarchy and sibling order; no layout or sorting by value. */
export function assertOrdinaryTreemapGraph(graph: GraphJsonV1): {
  objects: readonly TreemapObject[];
  ordered: readonly {
    object: TreemapObject;
    depth: number;
    parentOrdinal: number | null;
    canonicalIndex: number;
  }[];
} {
  const root = graph.components[0];
  if (
    graph.metadata.diagramType !== "treemap" ||
    graph.components.length !== 1 ||
    graph.connections.length ||
    !root ||
    root.kind !== "mermaid.treemap" ||
    root.semanticFamily !== "treemap" ||
    root.semanticKind !== "treemap" ||
    root.placement.parentId !== null ||
    root.ports.length ||
    !Array.isArray(root.data.objects)
  )
    throw new TypeError("MERMAID_TREEMAP_STRUCTURE_INVALID");
  const objects = root.data.objects as readonly TreemapObject[],
    ids = new Map<string, TreemapObject>(),
    fields: Record<string, readonly string[]> = {
      title: ["text"],
      branch: ["label"],
      "nested-branch": ["label", "parentId"],
      "leaf-value": ["label", "value", "branchId"],
    };
  for (const row of objects) {
    if (
      !row ||
      typeof row !== "object" ||
      Array.isArray(row) ||
      typeof row.id !== "string" ||
      !row.id ||
      ids.has(row.id) ||
      !fields[row.type] ||
      Object.keys(row).some(
        (key) => !["id", "type", ...fields[row.type]!].includes(key),
      )
    )
      throw new TypeError("MERMAID_TREEMAP_OBJECT_INVALID");
    ids.set(row.id, row);
    treemapText(row.type === "title" ? row.text : row.label);
    if (
      row.type === "leaf-value" &&
      (typeof row.value !== "number" ||
        !Number.isFinite(row.value) ||
        row.value < 0)
    )
      throw new TypeError("MERMAID_TREEMAP_VALUE_INVALID");
  }
  const nodes = objects.filter((row) => row.type !== "title"),
    roots = nodes.filter((row) => row.type === "branch"),
    children = new Map<string, TreemapObject[]>();
  if (
    objects.filter((row) => row.type === "title").length > 1 ||
    !roots.length ||
    !nodes.some((row) => row.type === "leaf-value")
  )
    throw new TypeError("MERMAID_TREEMAP_STRUCTURE_INVALID");
  for (const row of nodes) {
    if (row.type === "branch") continue;
    const id = row.type === "leaf-value" ? row.branchId : row.parentId,
      parent = typeof id === "string" ? ids.get(id) : undefined;
    if (!parent || !["branch", "nested-branch"].includes(parent.type))
      throw new TypeError("MERMAID_TREEMAP_REFERENCE_INVALID");
    const owned = children.get(parent.id) ?? [];
    owned.push(row);
    children.set(parent.id, owned);
  }
  const ordered: {
      object: TreemapObject;
      depth: number;
      parentOrdinal: number | null;
      canonicalIndex: number;
    }[] = [],
    visited = new Set<string>(),
    active = new Set<string>();
  const visit = (
    object: TreemapObject,
    depth: number,
    parentOrdinal: number | null,
  ): void => {
    if (active.has(object.id) || visited.has(object.id))
      throw new TypeError("MERMAID_TREEMAP_HIERARCHY_INVALID");
    active.add(object.id);
    visited.add(object.id);
    const ordinal = ordered.length;
    ordered.push({
      object,
      depth,
      parentOrdinal,
      canonicalIndex: objects.indexOf(object),
    });
    const owned = children.get(object.id) ?? [];
    if (object.type !== "leaf-value" && !owned.length)
      throw new TypeError("MERMAID_TREEMAP_EMPTY_BRANCH");
    for (const child of owned) visit(child, depth + 1, ordinal);
    active.delete(object.id);
  };
  for (const root of roots) visit(root, 0, null);
  if (visited.size !== nodes.length)
    throw new TypeError("MERMAID_TREEMAP_HIERARCHY_INVALID");
  return { objects, ordered };
}

export class TreemapEmissionCollector {
  readonly rows: TreemapEmissionRow[] = [];
  private readonly graph: GraphJsonV1;
  constructor(graph: GraphJsonV1) {
    this.graph = graph;
  }
  add(row: TreemapEmissionRow): void {
    this.rows.push(Object.freeze({ ...row }));
  }
  finish(source: string, prefixLines: number): TreemapEmission {
    const { objects } = assertOrdinaryTreemapGraph(this.graph);
    if (
      this.rows.length !== objects.length ||
      new Set(this.rows.map((row) => row.objectId)).size !== objects.length
    )
      throw new TypeError("MERMAID_TREEMAP_EMISSION_INCOMPLETE");
    return Object.freeze({
      family: "treemap",
      graphHash: hashText(JSON.stringify(this.graph)),
      sourceHash: hashText(source),
      source,
      title: String(objects.find((row) => row.type === "title")?.text ?? ""),
      rows: Object.freeze(
        this.rows.map((row) =>
          Object.freeze({ ...row, line: row.line + prefixLines }),
        ),
      ),
    });
  }
}
