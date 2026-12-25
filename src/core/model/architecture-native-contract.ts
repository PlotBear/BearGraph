import {
  type GraphJsonV1,
  type JsonObject,
} from "../domain/graph-json-v1/types.js";
import { architectureEdgeSemantics } from "./architecture-edge-semantics.js";

export function assertArchitectureOrdinaryContract(
  graph: GraphJsonV1,
): readonly JsonObject[] {
  if (
    graph.metadata.diagramType !== "architecture" ||
    graph.components.length !== 1 ||
    graph.connections.length
  )
    throw Error("ARCHITECTURE_NATIVE_STRUCTURE_INVALID");
  const root = graph.components[0]!,
    objects = root.data.objects;
  if (
    root.kind !== "mermaid.architecture" ||
    root.semanticFamily !== "architecture" ||
    root.semanticKind !== "architecture" ||
    root.placement.parentId !== null ||
    root.ports.length ||
    !Array.isArray(objects) ||
    !objects.length
  )
    throw Error("ARCHITECTURE_NATIVE_STRUCTURE_INVALID");
  return assertArchitectureObjects(objects as JsonObject[]);
}

/** Shared by the canvas command writer, the inspector and native rendering. */
export function assertArchitectureObjects(
  rows: readonly JsonObject[],
): readonly JsonObject[] {
  const byId = new Map(rows.map((row) => [row.id, row]));
  const targetsBySource = new Map<string, Set<string>>();
  if (byId.size !== rows.length)
    throw Error("ARCHITECTURE_NATIVE_DUPLICATE_ID");
  const edgeFields = [
    "sourceId",
    "targetId",
    "label",
    "sourceSide",
    "targetSide",
    "sourceArrow",
    "targetArrow",
    "sourceGroup",
    "targetGroup",
  ];
  const fields: Readonly<Record<string, readonly string[]>> = {
    group: ["label", "icon", "groupId"],
    service: ["label", "serviceKind", "icon", "iconText", "groupId"],
    "database-service": ["label", "groupId"],
    junction: ["groupId"],
    edge: edgeFields,
    "directed-edge": [...edgeFields, "direction"],
    alignment: ["direction", "memberIds", "order"],
  };
  const alignmentOrders = new Set<number>();
  for (const row of rows) {
    const allowed = fields[String(row.type)];
    if (
      typeof row.id !== "string" ||
      !row.id ||
      !allowed ||
      Object.keys(row).some((key) => !["id", "type", ...allowed].includes(key))
    )
      throw Error("ARCHITECTURE_NATIVE_OBJECT_UNCLASSIFIED");
    if (
      ["group", "service", "database-service"].includes(String(row.type)) &&
      (typeof row.label !== "string" ||
        /[\r\n\[\]<>`*]|\$\$|&\w+;/.test(row.label))
    )
      throw Error("ARCHITECTURE_NATIVE_LABEL_UNSUPPORTED");
    if (
      (row.icon !== undefined &&
        (typeof row.icon !== "string" || !/^[-\w:]+$/.test(row.icon))) ||
      (row.type === "service" &&
        row.serviceKind !== undefined &&
        !["cloud", "server", "database", "disk", "internet"].includes(
          String(row.serviceKind),
        )) ||
      (row.iconText !== undefined &&
        (typeof row.iconText !== "string" || /[\r\n]/.test(row.iconText))) ||
      (row.icon !== undefined && row.iconText !== undefined)
    )
      throw Error("ARCHITECTURE_NATIVE_ICON_UNSUPPORTED");
    if (row.groupId !== undefined && byId.get(row.groupId)?.type !== "group")
      throw Error("ARCHITECTURE_NATIVE_PARENT_INVALID");
    if (row.type === "group") {
      const seen = new Set<string>([row.id]);
      let parent: unknown = row.groupId;
      while (parent !== undefined) {
        if (typeof parent !== "string")
          throw Error("ARCHITECTURE_NATIVE_PARENT_INVALID");
        if (seen.has(parent)) throw Error("ARCHITECTURE_NATIVE_PARENT_CYCLE");
        seen.add(parent);
        parent = byId.get(parent)?.groupId;
      }
    }
    if (row.type === "alignment") {
      const members = row.memberIds,
        order = row.order;
      if (
        !["row", "column"].includes(String(row.direction)) ||
        !Array.isArray(members) ||
        members.length < 2 ||
        new Set(members).size !== members.length ||
        members.some(
          (id) =>
            typeof id !== "string" ||
            !["service", "database-service", "junction"].includes(
              String(byId.get(id)?.type),
            ),
        ) ||
        typeof order !== "number" ||
        !Number.isSafeInteger(order) ||
        order < 0 ||
        alignmentOrders.has(order)
      )
        throw Error("ARCHITECTURE_NATIVE_ALIGNMENT_INVALID");
      alignmentOrders.add(order);
    }
    if (["edge", "directed-edge"].includes(String(row.type))) {
      if (
        row.sourceId === row.targetId ||
        !["service", "database-service", "junction"].includes(
          String(byId.get(row.sourceId)?.type),
        ) ||
        !["service", "database-service", "junction"].includes(
          String(byId.get(row.targetId)?.type),
        )
      )
        throw Error("ARCHITECTURE_NATIVE_RELATION_INVALID");
      if (
        (row.label !== undefined &&
          (typeof row.label !== "string" || /[\r\n\[\]]/.test(row.label))) ||
        (row.type === "directed-edge" &&
          row.direction !== undefined &&
          !["left", "right", "top", "bottom"].includes(String(row.direction)))
      )
        throw Error("ARCHITECTURE_NATIVE_RELATION_UNREPRESENTABLE");
      for (const field of [
        "sourceArrow",
        "targetArrow",
        "sourceGroup",
        "targetGroup",
      ])
        if (row[field] !== undefined && typeof row[field] !== "boolean")
          throw Error("ARCHITECTURE_NATIVE_RELATION_UNREPRESENTABLE");
      const edge = architectureEdgeSemantics(row);
      if (
        (edge.lhsGroup || edge.rhsGroup) &&
        byId.get(row.sourceId)?.groupId !== undefined &&
        byId.get(row.sourceId)?.groupId === byId.get(row.targetId)?.groupId
      )
        throw Error("ARCHITECTURE_NATIVE_RELATION_GROUP_INVALID");
      const source = String(row.sourceId),
        target = String(row.targetId);
      const targets = targetsBySource.get(source) ?? new Set<string>();
      if (targets.has(target))
        throw Error("ARCHITECTURE_NATIVE_PARALLEL_RELATION_UNSUPPORTED");
      targets.add(target);
      targetsBySource.set(source, targets);
    }
  }
  return rows;
}
