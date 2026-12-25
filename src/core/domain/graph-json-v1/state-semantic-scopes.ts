import { type GraphJsonV1 } from "./types.js";

export interface StateSemanticScopeIssue {
  readonly code: string;
  readonly componentId: string;
  readonly message: string;
}

/** Cross-component State constraints; the field schema alone cannot check note owners. */
export function stateSemanticScopeIssues(
  graph: Pick<GraphJsonV1, "components" | "connections">,
): readonly StateSemanticScopeIssue[] {
  const issues: StateSemanticScopeIssue[] = [];
  const add = (componentId: string, code: string, message: string) =>
    issues.push({ code, componentId, message });
  const nodes = new Map(graph.components.map((node) => [node.id, node]));
  const noteOwners = new Set<string>();
  for (const node of graph.components) {
    if (!node.kind.startsWith("state.")) continue;
    const parent =
      node.placement.parentId === null
        ? undefined
        : nodes.get(node.placement.parentId);
    if (
      node.placement.parentId !== null &&
      !["state.composite-state", "state.parallel-region"].includes(
        parent?.kind ?? "",
      )
    )
      add(
        node.id,
        "STATE_PARENT_INVALID",
        "State children require a composite or region owner.",
      );
    if (
      node.kind === "state.parallel-region" &&
      parent?.kind !== "state.composite-state"
    )
      add(
        node.id,
        "STATE_REGION_OWNER",
        "A parallel region belongs directly to a composite State.",
      );
    if (node.kind === "state.composite-state") {
      const children = graph.components.filter(
        (child) => child.placement.parentId === node.id,
      );
      const regions = children.filter(
        (child) => child.kind === "state.parallel-region",
      );
      if (
        regions.length &&
        (regions.length < 2 || regions.length !== children.length)
      )
        add(
          node.id,
          "STATE_REGION_MEMBERSHIP",
          "A parallel composite contains at least two regions and no unassigned children.",
        );
    }
    if (node.kind === "state.note") {
      const targetId = node.data.targetId,
        target = typeof targetId === "string" ? nodes.get(targetId) : undefined;
      if (
        !target ||
        !target.kind.startsWith("state.") ||
        ["state.note", "state.parallel-region", "state.terminator"].includes(
          target.kind,
        ) ||
        target.placement.parentId !== node.placement.parentId
      )
        add(
          node.id,
          "STATE_NOTE_OWNER",
          "A note references one named State in the same scope.",
        );
      if (typeof targetId === "string") {
        if (noteOwners.has(targetId))
          add(
            node.id,
            "STATE_NOTE_DUPLICATE",
            "The pinned official State grammar retains one note per owner.",
          );
        noteOwners.add(targetId);
      }
    }
    if (
      ["state.note", "state.parallel-region"].includes(node.kind) &&
      graph.connections.some(
        (edge) =>
          edge.source.componentId === node.id ||
          edge.target.componentId === node.id,
      )
    )
      add(
        node.id,
        "STATE_NONCONNECTABLE_ENDPOINT",
        "Annotations and region scopes are not transition endpoints.",
      );
    const seen = new Set([node.id]);
    let current = parent;
    while (current) {
      if (seen.has(current.id)) {
        add(node.id, "STATE_PARENT_CYCLE", "State hierarchy contains a cycle.");
        break;
      }
      seen.add(current.id);
      current =
        current.placement.parentId === null
          ? undefined
          : nodes.get(current.placement.parentId);
    }
  }
  return issues;
}
