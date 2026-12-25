import {
  type GraphJsonV1,
  type JsonObject,
} from "../domain/graph-json-v1/types.js";
import {
  packetSourceText,
  packetBitsPerRow,
  packetDisplayFragments,
} from "./packet-source-contract.js";
import { hashText } from "../shared/hash.js";

export type PacketObject = JsonObject & {
  readonly id: string;
  readonly type: string;
};

export interface PacketEmissionRow {
  readonly objectId: string;
  readonly type: "title" | "bit-field" | "multi-field-layout";
  readonly line: number;
  readonly ordinal: number;
  readonly text?: string;
  readonly start?: number;
  readonly end?: number;
  readonly fieldIds?: readonly string[];
}

export interface PacketEmission {
  readonly family: "packet";
  readonly componentId: string;
  readonly graphHash: string;
  readonly sourceHash: string;
  readonly source: string;
  readonly rows: readonly PacketEmissionRow[];
}

const fail = (message: string): never => {
  throw new TypeError("MERMAID_PACKET_GRAPH_UNREPRESENTABLE: " + message);
};

export function assertOrdinaryPacketGraph(
  graph: GraphJsonV1,
): readonly PacketObject[] {
  const root = graph.components[0];
  if (
    graph.metadata.diagramType !== "packet" ||
    graph.components.length !== 1 ||
    graph.connections.length ||
    !root ||
    root.kind !== "mermaid.packet" ||
    root.semanticFamily !== "packet" ||
    root.semanticKind !== "packet" ||
    root.placement.parentId !== null ||
    root.ports.length ||
    !Array.isArray(root.data.objects)
  )
    return fail("one canonical packet root required");
  const objects = root.data.objects as readonly PacketObject[],
    ids = new Set<string>(),
    fields: PacketObject[] = [];
  let titles = 0,
    previousEnd = -1;
  for (const object of objects) {
    if (
      !object ||
      typeof object !== "object" ||
      Array.isArray(object) ||
      typeof object.id !== "string" ||
      !object.id ||
      ids.has(object.id)
    )
      return fail("unique object IDs required");
    ids.add(object.id);
    if (object.type === "title") {
      if (++titles > 1) return fail("one title");
      packetSourceText(object.text);
    } else if (object.type === "bit-field") {
      packetSourceText(object.name);
      if (
        typeof object.start !== "number" ||
        typeof object.end !== "number" ||
        !Number.isSafeInteger(object.start) ||
        !Number.isSafeInteger(object.end) ||
        object.start !== previousEnd + 1 ||
        object.end < object.start
      )
        return fail(
          "declaration order must already be contiguous; never sort it",
        );
      previousEnd = object.end;
      fields.push(object);
    } else if (object.type !== "multi-field-layout")
      return fail("unknown packet object type");
  }
  if (!fields.length) return fail("bit fields required");
  const bits = packetBitsPerRow(graph.metadata.mermaidConfig?.value.packet);
  const rows = packetDisplayFragments(
    fields.map((f) => ({
      start: f.start as number,
      end: f.end as number,
      label: f.name as string,
    })),
    bits,
  );
  const rowIds = rows.map((row) =>
    row.map((part) => fields[part.fieldOrdinal]!.id),
  );
  for (const object of objects.filter((v) => v.type === "multi-field-layout")) {
    const names = object.fieldIds;
    if (
      !Array.isArray(names) ||
      names.length < 1 ||
      names.some((id) => typeof id !== "string") ||
      new Set(names).size !== names.length ||
      !rowIds.some((ids) => JSON.stringify(ids) === JSON.stringify(names))
    )
      return fail(
        "layout alias must preserve one actual official row membership/order",
      );
  }
  return objects;
}

export class PacketEmissionCollector {
  readonly rows: PacketEmissionRow[] = [];
  private readonly graph: GraphJsonV1;
  constructor(graph: GraphJsonV1) {
    this.graph = graph;
  }
  add(row: PacketEmissionRow): void {
    this.rows.push(
      Object.freeze({
        ...row,
        ...(row.fieldIds ? { fieldIds: Object.freeze([...row.fieldIds]) } : {}),
      }),
    );
  }
  finish(source: string, prefixLines: number): PacketEmission {
    const objects = assertOrdinaryPacketGraph(this.graph),
      root = this.graph.components[0]!;
    if (
      this.rows.length !== objects.length ||
      new Set(this.rows.map((row) => row.objectId)).size !== objects.length ||
      objects.some(
        (object) =>
          !this.rows.some(
            (row) => row.objectId === object.id && row.type === object.type,
          ),
      )
    )
      return fail("complete sole-emitter identity required");
    return Object.freeze({
      family: "packet",
      componentId: root.id,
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
