import {
  type GraphJsonV1,
  type JsonObject,
} from "../domain/graph-json-v1/types.js";

/** Preserves every retained value. Unsupported source extensions fail before draw. */
export function assertSwimlanesOrdinaryContract(
  graph: GraphJsonV1,
): JsonObject[] {
  if (
    graph.metadata.diagramType !== "swimlanes" ||
    graph.components.length !== 1 ||
    graph.connections.length ||
    graph.components[0]?.kind !== "mermaid.swimlanes"
  )
    throw Error("SWIMLANES_STRUCTURE_INVALID");
  const raw = graph.components[0]!.data.objects;
  if (!Array.isArray(raw)) throw Error("SWIMLANES_OBJECTS_INVALID");
  const objects = raw as JsonObject[],
    byId = new Map(objects.map((o) => [o.id, o]));
  if (byId.size !== objects.length) throw Error("SWIMLANES_ID_INVALID");
  const seen = new Set<string>(),
    lanes = objects.filter((o) => o.type === "lane"),
    orientations = new Set(lanes.map((o) => o.orientation));
  if (orientations.size > 1)
    throw Error("SWIMLANES_ORIENTATION_RETAINED_UNSUPPORTED");
  const text = (v: unknown) =>
    typeof v === "string" && !/[\r\n<>`]|\$\$|&\w+;/.test(v);
  for (const o of objects) {
    if (
      typeof o.id !== "string" ||
      !o.id ||
      !["lane", "node", "standalone-node", "edge"].includes(String(o.type))
    )
      throw Error("SWIMLANES_OBJECT_INVALID");
    const allowed =
      o.type === "lane"
        ? ["id", "type", "orientation", "title", "nodeIds"]
        : o.type === "node"
          ? ["id", "type", "label", "laneId", "shape"]
          : o.type === "edge"
            ? [
                "id",
                "type",
                "sourceId",
                "targetId",
                "label",
                "sourcePort",
                "targetPort",
              ]
            : ["id", "type", "label", "shape"];
    if (Object.keys(o).some((k) => !allowed.includes(k)))
      throw Error("SWIMLANES_EXTENSION_RETAINED_UNSUPPORTED");
    if (o.type === "lane") {
      if (
        !["horizontal", "vertical"].includes(String(o.orientation)) ||
        !text(o.title) ||
        !Array.isArray(o.nodeIds)
      )
        throw Error("SWIMLANES_LANE_INVALID");
      const members = o.nodeIds.length
        ? o.nodeIds
        : objects
            .filter((n) => n.type === "node" && n.laneId === o.id)
            .map((n) => n.id);
      for (const id of members) {
        const node = byId.get(id);
        if (
          typeof id !== "string" ||
          seen.has(id) ||
          node?.type !== "node" ||
          node.laneId !== o.id
        )
          throw Error("SWIMLANES_MEMBERSHIP_INVALID");
        seen.add(id);
      }
    } else if (o.type === "edge") {
      if (
        !["node", "standalone-node"].includes(
          String(byId.get(o.sourceId)?.type),
        ) ||
        !["node", "standalone-node"].includes(
          String(byId.get(o.targetId)?.type),
        ) ||
        (o.label !== undefined && !text(o.label)) ||
        [o.sourcePort, o.targetPort].some(
          (port) =>
            port !== undefined &&
            !["left", "right", "top", "bottom"].includes(String(port)),
        )
      )
        throw Error("SWIMLANES_ENDPOINT_INVALID");
    } else if (
      !text(o.label) ||
      (o.type === "standalone-node" &&
        o.shape !== undefined &&
        !["rect", "diamond", "parallelogram", "hexagon"].includes(
          String(o.shape),
        )) ||
      (o.type === "node" &&
        (!["rect", "diamond", "parallelogram", "hexagon"].includes(
          String(o.shape),
        ) ||
          byId.get(o.laneId)?.type !== "lane"))
    )
      throw Error("SWIMLANES_NODE_RETAINED_UNSUPPORTED");
  }
  if (objects.some((o) => o.type === "node" && !seen.has(String(o.id))))
    throw Error("SWIMLANES_UNASSIGNED_NODE");
  return objects;
}
