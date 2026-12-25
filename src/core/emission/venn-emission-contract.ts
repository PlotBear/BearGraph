import {
  type GraphJsonV1,
  type JsonObject,
} from "../domain/graph-json-v1/types.js";
import { hashText } from "../shared/hash.js";

export type VennObject = JsonObject & {
  readonly id: string;
  readonly type: string;
};

export interface VennEmissionRow {
  readonly objectId: string;
  readonly type:
    | "title"
    | "set"
    | "union"
    | "pairwise-union"
    | "higher-arity-union"
    | "text"
    | "style";
  readonly line: number;
  readonly ordinal: number;
  readonly captions: readonly string[];
  readonly sets: readonly string[];
}

export interface VennEmission {
  readonly family: "venn";
  readonly graphHash: string;
  readonly sourceHash: string;
  readonly source: string;
  readonly rows: readonly VennEmissionRow[];
}

export const vennSetSourceId = (row: VennObject): string =>
  String(row.sourceId ?? row.label);

export const isVennSubset = (row: VennObject): boolean =>
  ["set", "union", "pairwise-union", "higher-arity-union"].includes(row.type);

export function vennOrdinaryText(value: unknown, blank = false): string {
  if (
    typeof value !== "string" ||
    (!blank && !value.trim()) ||
    /["\r\n\u0000-\u001f]/.test(value)
  )
    throw new TypeError("MERMAID_VENN_TEXT_INVALID");
  return value;
}

/** TITLE consumes the rest of the line up to # or ;. Unlike STRING identifiers
 * and bracket labels, its quotes are literal content in the official DB. */
export function vennTitleText(value: unknown): string {
  if (
    typeof value !== "string" ||
    !value.trim() ||
    value !== value.trim() ||
    /[\u0000-\u001f\u007f#;]/.test(value)
  )
    throw new TypeError("MERMAID_VENN_TITLE_INVALID");
  return value;
}

/** Complete Venn data transport, including source identity, sizes and styles. */
export function assertOrdinaryVennGraph(
  graph: GraphJsonV1,
): readonly VennObject[] {
  const root = graph.components[0];
  if (
    graph.metadata.diagramType !== "venn" ||
    graph.components.length !== 1 ||
    graph.connections.length ||
    !root ||
    root.kind !== "mermaid.venn" ||
    root.semanticFamily !== "venn" ||
    root.semanticKind !== "venn" ||
    root.placement.parentId !== null ||
    root.ports.length ||
    !Array.isArray(root.data.objects)
  )
    throw new TypeError("MERMAID_VENN_STRUCTURE_INVALID");
  const objects = root.data.objects as readonly VennObject[],
    ids = new Set<string>(),
    sets = new Map<string, string>();
  let titles = 0;
  const strings = (value: unknown): value is string[] =>
    Array.isArray(value) &&
    value.length > 0 &&
    value.every((item) => typeof item === "string");
  for (const row of objects) {
    if (
      !row ||
      typeof row !== "object" ||
      Array.isArray(row) ||
      typeof row.id !== "string" ||
      !row.id ||
      ids.has(row.id)
    )
      throw new TypeError("MERMAID_VENN_OBJECT_INVALID");
    ids.add(row.id);
    if (row.type === "title") {
      if (++titles > 1) throw new TypeError("MERMAID_VENN_TITLE_DUPLICATE");
      vennTitleText(row.text);
    } else if (row.type === "set") {
      vennOrdinaryText(row.label);
      sets.set(row.id, vennOrdinaryText(vennSetSourceId(row)));
    } else if (row.type === "text") {
      vennOrdinaryText(row.sourceId);
      if (row.label !== undefined) vennOrdinaryText(row.label, true);
      if (!strings(row.sets))
        throw new TypeError("MERMAID_VENN_TEXT_MEMBERSHIP_INVALID");
      row.sets.forEach((value) => vennOrdinaryText(value));
    } else if (row.type === "style") {
      if (
        !strings(row.targets) ||
        !strings(row.keys) ||
        !strings(row.values) ||
        row.keys.length !== row.values.length
      )
        throw new TypeError("MERMAID_VENN_STYLE_INVALID");
      row.targets.forEach((value) => vennOrdinaryText(value));
      if (row.keys.some((key) => !/^[A-Za-z_][\w-]*$/.test(key)))
        throw new TypeError("MERMAID_VENN_STYLE_KEY_INVALID");
      row.values.forEach((value) => vennOrdinaryText(value, true));
    } else if (!isVennSubset(row))
      throw new TypeError("MERMAID_VENN_OBJECT_UNSUPPORTED");
    if (
      isVennSubset(row) &&
      row.size !== undefined &&
      (typeof row.size !== "number" ||
        !Number.isFinite(row.size) ||
        row.size < 0)
    )
      throw new TypeError("MERMAID_VENN_SIZE_INVALID");
  }
  if (!sets.size) throw new TypeError("MERMAID_VENN_SETS_REQUIRED");
  for (const row of objects.filter((row) =>
    ["union", "pairwise-union", "higher-arity-union"].includes(row.type),
  )) {
    const refs = row.setIds;
    if (
      !Array.isArray(refs) ||
      refs.length < 2 ||
      refs.some((id) => typeof id !== "string" || !sets.has(id)) ||
      (row.type === "pairwise-union" && refs.length !== 2) ||
      (row.type === "higher-arity-union" && refs.length < 3)
    )
      throw new TypeError("MERMAID_VENN_MEMBERSHIP_INVALID");
    vennOrdinaryText(row.label, true);
  }
  return objects;
}

export class VennEmissionCollector {
  readonly rows: VennEmissionRow[] = [];
  private readonly graph: GraphJsonV1;
  constructor(graph: GraphJsonV1) {
    this.graph = graph;
  }
  add(row: VennEmissionRow): void {
    this.rows.push(
      Object.freeze({
        ...row,
        sets: Object.freeze([...row.sets]),
        captions: Object.freeze([...row.captions]),
      }),
    );
  }
  finish(source: string, prefixLines: number): VennEmission {
    return Object.freeze({
      family: "venn",
      graphHash: hashText(JSON.stringify(this.graph)),
      sourceHash: hashText(source),
      source,
      rows: Object.freeze(
        this.rows.map((row) =>
          Object.freeze({ ...row, line: row.line + prefixLines }),
        ),
      ),
    });
  }
}
