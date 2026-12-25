import { type GraphJsonV1 } from "./types.js";

export type SankeyNodeKind = "source" | "target" | "shared-node";

export interface SankeyContentNode {
  readonly objectId: string;
  readonly kind: SankeyNodeKind;
  readonly label: string;
  /** Original membership/order in the canonical business object array. */
  readonly arrayIndex: number;
}

export interface SankeyContentValue {
  readonly objectId: string;
  readonly sourceId: string;
  readonly targetId: string;
  readonly value: number;
  readonly arrayIndex: number;
}

export interface SankeyContent {
  readonly componentId: string;
  readonly nodes: readonly SankeyContentNode[];
  /** Canonical value-object traversal order. No synthetic order field. */
  readonly values: readonly SankeyContentValue[];
}

const record = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);

function invalid(code: string): never {
  throw new TypeError(`SANKEY_CONTENT_${code}`);
}

/** Read-only business resolver, with no source generation or native geometry.
 * Node/value IDs and values are current canonical facts, never reconstructed
 * from labels, render coordinates, previous imports or saved Mermaid text. */
export function resolveSankeyContent(graph: GraphJsonV1): SankeyContent {
  if (graph.metadata.diagramType !== "sankey") invalid("FAMILY_INVALID");
  const root = graph.components[0];
  if (
    graph.components.length !== 1 ||
    !root ||
    !root.id ||
    root.kind !== "mermaid.sankey" ||
    root.semanticFamily !== "sankey" ||
    root.semanticKind !== "sankey" ||
    root.placement.parentId !== null ||
    root.ports.length ||
    graph.connections.length ||
    !Array.isArray(root.data.objects)
  )
    invalid("STRUCTURE_INVALID");
  const nodes: SankeyContentNode[] = [],
    values: SankeyContentValue[] = [];
  const ids = new Set<string>(),
    labels = new Set<string>();
  root.data.objects.forEach((raw, arrayIndex) => {
    if (
      !record(raw) ||
      typeof raw.id !== "string" ||
      !raw.id ||
      ids.has(raw.id)
    )
      invalid("IDENTITY_INVALID");
    ids.add(raw.id);
    if (
      raw.type === "source" ||
      raw.type === "target" ||
      raw.type === "shared-node"
    ) {
      if (
        Object.keys(raw).some(
          (key) => !["id", "type", "label"].includes(key),
        ) ||
        typeof raw.label !== "string" ||
        !raw.label
      )
        invalid("NODE_INVALID");
      // The official DB identifies nodes by their label. Merging two canonical
      // IDs would discard business identity, so that graph is not source-safe.
      if (labels.has(raw.label)) invalid("LABEL_COLLISION");
      labels.add(raw.label);
      nodes.push(
        Object.freeze({
          objectId: raw.id,
          kind: raw.type,
          label: raw.label,
          arrayIndex,
        }),
      );
    } else if (raw.type === "value") {
      if (
        Object.keys(raw).some(
          (key) =>
            !["id", "type", "sourceId", "targetId", "value"].includes(key),
        ) ||
        typeof raw.sourceId !== "string" ||
        typeof raw.targetId !== "string" ||
        typeof raw.value !== "number" ||
        !Number.isFinite(raw.value) ||
        raw.value < 0
      )
        invalid("VALUE_INVALID");
      values.push(
        Object.freeze({
          objectId: raw.id,
          sourceId: raw.sourceId,
          targetId: raw.targetId,
          value: raw.value,
          arrayIndex,
        }),
      );
    } else invalid("TYPE_UNKNOWN");
  });
  if (!nodes.length || !values.length) invalid("EMPTY");
  const byId = new Map(nodes.map((node) => [node.objectId, node]));
  const incoming = new Map(nodes.map((node) => [node.objectId, 0])),
    outgoing = new Map(nodes.map((node) => [node.objectId, new Set<string>()]));
  const usedAsSource = new Set<string>(),
    usedAsTarget = new Set<string>();
  for (const value of values) {
    const source = byId.get(value.sourceId),
      target = byId.get(value.targetId);
    if (
      !source ||
      !target ||
      source.kind === "target" ||
      target.kind === "source" ||
      source === target
    )
      invalid("REFERENCE_INVALID");
    usedAsSource.add(source.objectId);
    usedAsTarget.add(target.objectId);
    // Parallel records remain separate business values; topological degree
    // counts unique successor edges only.
    const successors = outgoing.get(source.objectId)!;
    if (!successors.has(target.objectId)) {
      successors.add(target.objectId);
      incoming.set(target.objectId, incoming.get(target.objectId)! + 1);
    }
  }
  for (const node of nodes) {
    if (
      (node.kind === "source" &&
        (!usedAsSource.has(node.objectId) ||
          usedAsTarget.has(node.objectId))) ||
      (node.kind === "target" &&
        (!usedAsTarget.has(node.objectId) ||
          usedAsSource.has(node.objectId))) ||
      (node.kind === "shared-node" &&
        (!usedAsSource.has(node.objectId) || !usedAsTarget.has(node.objectId)))
    )
      invalid("ROLE_INVALID");
  }
  const ready = nodes
    .filter((node) => incoming.get(node.objectId) === 0)
    .map((node) => node.objectId);
  for (let index = 0; index < ready.length; index++)
    for (const target of outgoing.get(ready[index]!)!) {
      const count = incoming.get(target)! - 1;
      incoming.set(target, count);
      if (count === 0) ready.push(target);
    }
  if (ready.length !== nodes.length) invalid("CYCLE");
  return Object.freeze({
    componentId: root.id,
    nodes: Object.freeze(nodes),
    values: Object.freeze(values),
  });
}
