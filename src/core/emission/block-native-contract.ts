import {
  type GraphJsonV1,
  type JsonObject,
} from "../domain/graph-json-v1/types.js";

/** Fail closed without mutating retained author values. No geometry participates. */
export function assertBlockOrdinaryContract(graph: GraphJsonV1): void {
  if (
    graph.metadata.diagramType !== "block" ||
    graph.components.length !== 1 ||
    graph.connections.length
  )
    throw Error("BLOCK_NATIVE_STRUCTURE_INVALID");
  const root = graph.components[0]!,
    objects = root.data.objects;
  if (root.kind !== "mermaid.block" || !Array.isArray(objects))
    throw Error("BLOCK_NATIVE_STRUCTURE_INVALID");
  const rows = objects as JsonObject[],
    byId = new Map(rows.map((row) => [row.id, row]));
  if (
    byId.size !== rows.length ||
    rows.some(
      (row) =>
        typeof row.id !== "string" ||
        !row.id ||
        !["block", "composite-group", "spacer", "columns", "edge"].includes(
          String(row.type),
        ),
    )
  )
    throw Error("BLOCK_NATIVE_OBJECT_INVALID");
  if (rows.filter((row) => row.type === "columns").length > 1)
    throw Error("BLOCK_NATIVE_COLUMNS_INVALID");
  const count = (value: unknown) =>
    Number.isSafeInteger(value) && ((value as number) > 0 || value === -1);
  for (const row of rows) {
    if (row.unsupported !== undefined)
      throw Error("BLOCK_NATIVE_ADVANCED_VALUE_RETAINED_UNSUPPORTED");
    if (
      row.styles !== undefined &&
      (!["block", "composite-group"].includes(String(row.type)) ||
        !Array.isArray(row.styles) ||
        row.styles.some(
          (value) =>
            typeof value !== "string" ||
            !/^\s*(?:fill|stroke|color)\s*:\s*(?:#[\da-f]{3,8}|[a-z]+)\s*$/i.test(
              value,
            ),
        ))
    )
      throw Error("BLOCK_NATIVE_AUTHOR_STYLE_UNSUPPORTED");
    if (
      (row.type === "columns" && !count(row.count)) ||
      (row.type === "composite-group" &&
        row.columns !== undefined &&
        !count(row.columns)) ||
      (row.type === "block" &&
        row.columns !== undefined &&
        (!Number.isSafeInteger(row.columns) || (row.columns as number) < 1)) ||
      (row.type === "spacer" &&
        (!Number.isSafeInteger(row.columns) || (row.columns as number) < 1))
    )
      throw Error("BLOCK_NATIVE_COLUMNS_INVALID");
    if (row.type === "edge") {
      if (
        !["block", "composite-group"].includes(
          String(byId.get(row.sourceId)?.type),
        ) ||
        !["block", "composite-group"].includes(
          String(byId.get(row.targetId)?.type),
        )
      )
        throw Error("BLOCK_NATIVE_EDGE_REFERENCE_INVALID");
    } else if (row.parentId !== undefined) {
      const seen = new Set<unknown>([row.id]);
      let parent: unknown = row.parentId;
      while (parent !== undefined) {
        if (seen.has(parent)) throw Error("BLOCK_NATIVE_PARENT_CYCLE");
        seen.add(parent);
        const owner = byId.get(parent as string);
        if (owner?.type !== "composite-group")
          throw Error("BLOCK_NATIVE_PARENT_INVALID");
        parent = owner.parentId;
      }
    }
  }
}
