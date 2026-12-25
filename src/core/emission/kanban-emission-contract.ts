import {
  type GraphJsonV1,
  type JsonObject,
} from "../domain/graph-json-v1/types.js";
import { kanbanSourceText, kanbanPriority } from "./kanban-source-contract.js";
import { hashText } from "../shared/hash.js";

export type KanbanObject = JsonObject & {
  readonly id: string;
  readonly type: string;
  readonly order: number;
};

export interface KanbanEmissionRow {
  readonly objectId: string;
  readonly type:
    | "column"
    | "card"
    | "metadata-assignee"
    | "metadata-priority"
    | "metadata-ticket";
  readonly alias: string;
  readonly line: number;
  readonly ordinal: number;
  readonly ownerId?: string;
  readonly text: string;
}

export interface KanbanEmission {
  readonly family: "kanban";
  readonly componentId: string;
  readonly graphHash: string;
  readonly sourceHash: string;
  readonly source: string;
  readonly rows: readonly KanbanEmissionRow[];
}

const fail = (message: string): never => {
  throw new TypeError("MERMAID_KANBAN_GRAPH_UNREPRESENTABLE: " + message);
};

export function orderedKanbanObjects(
  objects: readonly KanbanObject[],
): readonly KanbanObject[] {
  if (
    objects.some((v) => !Number.isSafeInteger(v.order) || v.order < 0) ||
    new Set(objects.map((v) => v.order)).size !== objects.length
  )
    return fail(
      "unique safe declaration order required within each column/card/metadata scope",
    );
  return [...objects].sort((a, b) => a.order - b.order);
}

export function assertOrdinaryKanbanGraph(
  graph: GraphJsonV1,
): readonly KanbanObject[] {
  const root = graph.components[0];
  if (
    graph.metadata.diagramType !== "kanban" ||
    graph.components.length !== 1 ||
    graph.connections.length ||
    !root ||
    root.kind !== "mermaid.kanban" ||
    root.semanticFamily !== "kanban" ||
    root.semanticKind !== "kanban" ||
    root.placement.parentId !== null ||
    root.ports.length ||
    !Array.isArray(root.data.objects)
  )
    return fail("one canonical Kanban root required");
  const objects = root.data.objects as readonly KanbanObject[],
    ids = new Set<string>(),
    columns = new Set<string>(),
    cards = new Set<string>();
  for (const object of objects) {
    if (
      !object ||
      typeof object !== "object" ||
      Array.isArray(object) ||
      typeof object.id !== "string" ||
      !object.id ||
      ids.has(object.id)
    )
      return fail("unique original IDs required");
    ids.add(object.id);
    if (object.type === "column") {
      columns.add(object.id);
      kanbanSourceText(object.title);
    } else if (object.type === "card") {
      cards.add(object.id);
      kanbanSourceText(object.title);
      if (object.description !== undefined)
        return fail(
          "editor-only description has no official Kanban field; keep stored content unchanged",
        );
    } else if (object.type === "metadata-assignee")
      kanbanSourceText(object.value);
    else if (object.type === "metadata-ticket") kanbanSourceText(object.ticket);
    else if (object.type === "metadata-priority") kanbanPriority(object.level);
    else return fail("unknown canonical object type");
    if (!Number.isSafeInteger(object.order) || object.order < 0)
      return fail("safe business order required");
  }
  if (!columns.size) return fail("at least one column required");
  orderedKanbanObjects(objects.filter((v) => v.type === "column"));
  for (const id of columns)
    orderedKanbanObjects(
      objects.filter((v) => v.type === "card" && v.columnId === id),
    );
  for (const object of objects) {
    if (
      object.type === "card" &&
      (typeof object.columnId !== "string" || !columns.has(object.columnId))
    )
      return fail("original column reference required");
    if (
      object.type.startsWith("metadata-") &&
      (typeof object.cardId !== "string" || !cards.has(object.cardId))
    )
      return fail("original card reference required");
  }
  for (const id of cards)
    for (const type of [
      "metadata-assignee",
      "metadata-priority",
      "metadata-ticket",
    ]) {
      const rows = objects.filter((v) => v.type === type && v.cardId === id);
      if (rows.length > 1)
        return fail(
          "official metadata has one slot per kind; never silently combine/drop values",
        );
    }
  const config = graph.metadata.mermaidConfig?.value;
  if (config?.look === "handDrawn")
    return fail("ordinary official look required");
  // ticketBaseUrl is lossless author configuration. A native renderer's link
  // capability must not reject ordinary import, provenance or sole emission.
  return objects;
}

export class KanbanEmissionCollector {
  readonly rows: KanbanEmissionRow[] = [];
  private readonly graph: GraphJsonV1;
  constructor(graph: GraphJsonV1) {
    this.graph = graph;
  }
  add(row: KanbanEmissionRow): void {
    this.rows.push(Object.freeze({ ...row }));
  }
  finish(source: string, prefixLines: number): KanbanEmission {
    const objects = assertOrdinaryKanbanGraph(this.graph),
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
      family: "kanban",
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
