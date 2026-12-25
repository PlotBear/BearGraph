import { type GraphJsonV1 } from "../domain/graph-json-v1/types.js";
import { hashText } from "../shared/hash.js";

export interface TimelineEmissionEvent {
  readonly objectId: string;
  readonly label: string;
  /** One-based source line including config frontmatter. */
  readonly line: number;
}

export interface TimelineEmissionTask extends TimelineEmissionEvent {
  readonly section: string;
  readonly sectionId?: string;
  readonly events: readonly TimelineEmissionEvent[];
}

export interface TimelineEmissionSection {
  readonly objectId: string;
  readonly title: string;
  readonly line: number;
}

export interface TimelineEmission {
  readonly version: 1;
  readonly family: "timeline";
  readonly componentId: string;
  readonly graphHash: string;
  readonly source: string;
  readonly sourceHash: string;
  readonly direction: "LR" | "TD";
  readonly title?: {
    readonly objectId: string;
    readonly text: string;
    readonly line: number;
  };
  readonly sections: readonly TimelineEmissionSection[];
  /** Actual source task order, including the hidden default queue. */
  readonly tasks: readonly TimelineEmissionTask[];
}

// This is pure immutable emission provenance, not a cached native-DOM validity
// certificate. Each consumer must still check the actual graph/revision and
// all native owner/font/resource seals at its asynchronous boundaries.
const emissions = new WeakMap<TimelineEmission, string>();

function fail(code: string, text: string): never {
  throw new Error(`${code}: ${text}`);
}

/** Called only by the Timeline branch of to-mermaid.ts, after nativeFieldView.
 * Records the real write order/line positions; contains no source generator. */
export class TimelineEmissionCollector {
  private readonly graph: string;
  private readonly componentId: string;
  private readonly expected = new Map<string, string>();
  private readonly recorded = new Set<string>();
  private direction?: "LR" | "TD";
  private titleRow?: { objectId: string; text: string; line: number };
  private readonly sections: TimelineEmissionSection[] = [];
  private readonly tasks: (Omit<TimelineEmissionTask, "events"> & {
    events: TimelineEmissionEvent[];
  })[] = [];
  private currentSection?: TimelineEmissionSection;
  private finished = false;

  constructor(graph: GraphJsonV1) {
    if (graph.metadata.diagramType !== "timeline")
      fail("TIMELINE_EMISSION_FAMILY_INVALID", "Expected Timeline.");
    const root = graph.components[0];
    if (
      graph.components.length !== 1 ||
      !root ||
      !root.id ||
      root.placement?.parentId != null ||
      graph.connections.length !== 0 ||
      !Array.isArray(root.data.objects)
    ) {
      fail(
        "TIMELINE_EMISSION_GRAPH_INVALID",
        "Timeline requires one root, semantic objects and no connections.",
      );
    }
    this.componentId = root.id;
    this.graph = JSON.stringify(graph);
    for (const row of root.data.objects) {
      if (
        !row ||
        typeof row !== "object" ||
        Array.isArray(row) ||
        typeof row.id !== "string" ||
        !row.id ||
        typeof row.type !== "string" ||
        this.expected.has(row.id)
      ) {
        fail(
          "TIMELINE_EMISSION_GRAPH_INVALID",
          "Timeline object identities must be unique records.",
        );
      }
      this.expected.set(row.id, row.type);
    }
  }

  begin(componentId: string, direction: "LR" | "TD"): void {
    if (this.direction || this.finished || componentId !== this.componentId)
      fail(
        "TIMELINE_EMISSION_TRAVERSAL",
        "Expected exactly one effective Timeline root.",
      );
    this.direction = direction;
  }
  private record(kind: string, objectId: string, line: number): void {
    if (
      !this.direction ||
      this.finished ||
      this.expected.get(objectId) !== kind ||
      this.recorded.has(objectId) ||
      !Number.isInteger(line) ||
      line < 1
    ) {
      fail(
        "TIMELINE_EMISSION_TRAVERSAL",
        "Unexpected, repeated or invalid Timeline write.",
      );
    }
    this.recorded.add(objectId);
  }
  title(objectId: string, text: string, line: number): void {
    this.record("title", objectId, line);
    if (this.titleRow)
      fail("TIMELINE_EMISSION_TRAVERSAL", "A title was already emitted.");
    this.titleRow = { objectId, text, line };
  }
  section(objectId: string, title: string, line: number): void {
    this.record("section", objectId, line);
    const row = { objectId, title, line };
    this.sections.push(row);
    this.currentSection = row;
  }
  task(objectId: string, label: string, line: number): void {
    this.record("period", objectId, line);
    const section = this.currentSection;
    this.tasks.push({
      objectId,
      label,
      line,
      section: section?.title ?? "",
      ...(section ? { sectionId: section.objectId } : {}),
      events: [],
    });
  }
  event(objectId: string, label: string, line: number): void {
    this.record("event", objectId, line);
    const task = this.tasks.at(-1);
    if (!task || this.currentSection?.objectId !== task.sectionId)
      fail(
        "TIMELINE_EMISSION_TRAVERSAL",
        "An event has no current emitted period.",
      );
    task.events.push({ objectId, label, line });
  }
  finish(source: string, prefixLines: number): TimelineEmission {
    if (
      !this.direction ||
      this.finished ||
      this.recorded.size !== this.expected.size
    )
      fail(
        "TIMELINE_EMISSION_TRAVERSAL",
        "Emission does not cover every Timeline business object exactly once.",
      );
    this.finished = true;
    const shifted = <T extends { readonly line: number }>(
      row: T,
    ): Readonly<T> => Object.freeze({ ...row, line: row.line + prefixLines });
    const emission: TimelineEmission = Object.freeze({
      version: 1,
      family: "timeline",
      componentId: this.componentId,
      graphHash: hashText(this.graph),
      source,
      sourceHash: hashText(source),
      direction: this.direction,
      ...(this.titleRow ? { title: shifted(this.titleRow) } : {}),
      sections: Object.freeze(this.sections.map(shifted)),
      tasks: Object.freeze(
        this.tasks.map((task) =>
          Object.freeze({
            ...shifted(task),
            events: Object.freeze(task.events.map(shifted)),
          }),
        ),
      ),
    });
    emissions.set(emission, this.graph);
    return emission;
  }
}
