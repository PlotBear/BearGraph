import { type GraphJsonV1 } from "../domain/graph-json-v1/types.js";
import { hashText } from "../shared/hash.js";
import {
  type RailroadOrdinaryObject,
  type RailroadOrdinarySlot,
  readRailroadOrdinaryObjects,
} from "../domain/graph-json-v1/railroad-ordinary.js";

export interface RailroadEmissionRow {
  readonly objectId: string;
  readonly type: string;
  readonly line: number;
  readonly ordinal: number;
  readonly captions: readonly string[];
}

export interface RailroadEmission {
  readonly family: "railroad";
  readonly graphHash: string;
  readonly sourceHash: string;
  readonly source: string;
  readonly rows: readonly RailroadEmissionRow[];
}

export function assertOrdinaryRailroadGraph(graph: GraphJsonV1): {
  readonly objects: readonly RailroadOrdinaryObject[];
  readonly slots: readonly RailroadOrdinarySlot[];
} {
  const root = graph.components[0];
  if (
    graph.metadata.diagramType !== "railroad" ||
    graph.components.length !== 1 ||
    graph.connections.length ||
    !root ||
    root.kind !== "mermaid.railroad" ||
    root.semanticFamily !== "railroad" ||
    root.semanticKind !== "railroad" ||
    root.placement.parentId !== null ||
    root.ports.length
  )
    throw new TypeError("MERMAID_RAILROAD_STRUCTURE_INVALID");
  return readRailroadOrdinaryObjects(root.data.objects);
}

export class RailroadEmissionCollector {
  readonly rows: RailroadEmissionRow[] = [];
  private readonly graph: GraphJsonV1;
  constructor(graph: GraphJsonV1) {
    this.graph = graph;
  }
  add(row: RailroadEmissionRow): void {
    this.rows.push(
      Object.freeze({ ...row, captions: Object.freeze([...row.captions]) }),
    );
  }
  finish(source: string, prefixLines: number): RailroadEmission {
    return Object.freeze({
      family: "railroad",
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
