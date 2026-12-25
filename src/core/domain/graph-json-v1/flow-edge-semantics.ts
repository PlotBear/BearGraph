import { type GraphJsonV1, type JsonObject } from "./types.js";
import { type ValidationIssue } from "./diagnostics.js";

/** Authored Flow edge attributes. Derived routes and animation clocks never
 * enter this protocol. Optional fields stay absent for older saved diagrams. */
export interface FlowEdgeSemantics {
  readonly sourceId?: string;
  readonly minlen: number;
  readonly labelType: "text" | "markdown";
  readonly curve?: string;
  readonly animate?: boolean;
  readonly animation?: "fast" | "slow";
}

export function flowEdgeSemantics(data: JsonObject): FlowEdgeSemantics {
  if (
    (data.sourceId !== undefined &&
      (typeof data.sourceId !== "string" ||
        !/^[\p{L}\p{N}_-]+$/u.test(data.sourceId))) ||
    (data.minlen !== undefined &&
      (typeof data.minlen !== "number" ||
        !Number.isInteger(data.minlen) ||
        data.minlen < 1 ||
        data.minlen > 10)) ||
    (data.labelType !== undefined &&
      data.labelType !== "text" &&
      data.labelType !== "markdown") ||
    (data.curve !== undefined &&
      (typeof data.curve !== "string" ||
        !/^[A-Za-z][\w-]*$/.test(data.curve))) ||
    (data.animate !== undefined && typeof data.animate !== "boolean") ||
    (data.animation !== undefined &&
      data.animation !== "fast" &&
      data.animation !== "slow")
  ) {
    throw new TypeError("FLOW_EDGE_ATTRIBUTES_INVALID");
  }
  return {
    sourceId: data.sourceId as string | undefined,
    minlen: (data.minlen as number | undefined) ?? 1,
    labelType: (data.labelType as "text" | "markdown" | undefined) ?? "text",
    curve: data.curve as string | undefined,
    animate: data.animate as boolean | undefined,
    animation: data.animation as "fast" | "slow" | undefined,
  };
}

export function flowEdgeSemanticIssues(graph: GraphJsonV1): ValidationIssue[] {
  if (graph.metadata.diagramType !== "flowchart") return [];
  const issues: ValidationIssue[] = [],
    ids = new Set<string>();
  for (const [index, connection] of graph.connections.entries()) {
    try {
      const edge = flowEdgeSemantics(connection.data);
      if (edge.sourceId !== undefined) {
        if (ids.has(edge.sourceId))
          throw new TypeError("FLOW_EDGE_SOURCE_ID_DUPLICATE");
        ids.add(edge.sourceId);
      }
    } catch (error) {
      issues.push({
        code: "FLOW_EDGE_ATTRIBUTES_INVALID",
        severity: "error",
        message: error instanceof Error ? error.message : String(error),
        jsonPointer: `/connections/${index}/data`,
      });
    }
  }
  return issues;
}
