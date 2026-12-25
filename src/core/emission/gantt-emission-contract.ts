import { type GraphJsonV1 } from "../domain/graph-json-v1/types.js";
import { hashText } from "../shared/hash.js";

export interface GanttEmissionSection {
  readonly objectId: string;
  readonly title: string;
  /** An empty default queue has no section statement. */
  readonly line: number | null;
}

export interface GanttEmissionTask {
  readonly objectId: string;
  readonly kind: "task" | "milestone";
  readonly nativeId: string;
  readonly label: string;
  readonly line: number;
  readonly sourceIndex: number;
  readonly sectionId: string;
  readonly sectionTitle: string;
  readonly start: string;
  readonly duration: string;
  readonly predecessorIds: readonly string[];
  readonly status: string;
  readonly critical: boolean;
}

export interface GanttEmissionDependency {
  readonly objectId: string;
  readonly taskId: string;
  readonly dependsOnTaskId: string;
  /** The relation is consumed on the task row, not a drawn dependency arrow. */
  readonly line: number;
}

export interface GanttEmissionCritical {
  readonly objectId: string;
  readonly taskId: string;
  readonly line: number;
}

export interface GanttEmission {
  readonly version: 1;
  readonly family: "gantt";
  readonly componentId: string;
  readonly graphHash: string;
  readonly source: string;
  readonly sourceHash: string;
  readonly title?: { readonly text: string; readonly line: number };
  readonly dateFormat: {
    readonly objectId?: string;
    readonly pattern: string;
    readonly line: number;
  };
  readonly excludes: readonly {
    readonly objectId: string;
    readonly rule: string;
    readonly line: number;
  }[];
  readonly sections: readonly GanttEmissionSection[];
  /** Actual sole-emitter traversal; generated task IDs are never label IDs. */
  readonly tasks: readonly GanttEmissionTask[];
  readonly dependencies: readonly GanttEmissionDependency[];
  readonly criticalTasks: readonly GanttEmissionCritical[];
}

// Immutable source provenance only. Serialized copies never become authority;
// mounted native geometry still requires its live original source-session seal.
const issued = new WeakMap<GanttEmission, string>();

function fail(code: string, detail: string): never {
  throw new Error(`GANTT_EMISSION_${code}: ${detail}`);
}

/** Called only by the existing Gantt emitter after nativeFieldView. It records
 * effective writes and contains no source-generation or native-layout path. */
export class GanttEmissionCollector {
  private readonly graph: string;
  private readonly componentId: string;
  private readonly expected = new Map<string, string>();
  private readonly recorded = new Set<string>();
  private begun = false;
  private finished = false;
  private titleRow?: { text: string; line: number };
  private formatRow?: { objectId?: string; pattern: string; line: number };
  private readonly excludes: {
    objectId: string;
    rule: string;
    line: number;
  }[] = [];
  private readonly sections: GanttEmissionSection[] = [];
  private readonly tasks: GanttEmissionTask[] = [];
  private readonly dependencies: GanttEmissionDependency[] = [];
  private readonly criticalTasks: GanttEmissionCritical[] = [];
  private readonly nativeIds = new Set<string>();

  constructor(graph: GraphJsonV1) {
    if (graph.metadata.diagramType !== "gantt")
      fail("FAMILY_INVALID", "Expected Gantt.");
    const root = graph.components[0];
    if (
      graph.components.length !== 1 ||
      !root?.id ||
      root.placement?.parentId != null ||
      graph.connections.length ||
      !Array.isArray(root.data.objects)
    ) {
      fail(
        "GRAPH_INVALID",
        "Expected one Gantt root, semantic objects and no connections.",
      );
    }
    this.componentId = root.id;
    this.graph = JSON.stringify(graph);
    const types = new Set([
      "section",
      "task",
      "date-format",
      "dependency",
      "milestone",
      "critical-task",
      "exclude",
    ]);
    let formats = 0;
    for (const row of root.data.objects) {
      if (
        !row ||
        typeof row !== "object" ||
        Array.isArray(row) ||
        typeof row.id !== "string" ||
        !row.id ||
        typeof row.type !== "string" ||
        !types.has(row.type) ||
        this.expected.has(row.id)
      )
        fail(
          "GRAPH_INVALID",
          "Unknown, mixed, missing or duplicate Gantt business identity.",
        );
      this.expected.set(row.id, row.type);
      if (row.type === "date-format" && ++formats > 1)
        fail(
          "GRAPH_INVALID",
          "More than one date-format object would be lost by emission.",
        );
    }
  }
  begin(componentId: string): void {
    if (this.begun || this.finished || componentId !== this.componentId)
      fail("TRAVERSAL", "Expected one effective Gantt root.");
    this.begun = true;
  }
  private line(line: number): void {
    if (!this.begun || this.finished || !Number.isSafeInteger(line) || line < 1)
      fail("TRAVERSAL", "Invalid effective source position.");
  }
  private record(kind: string, objectId: string, line: number | null): void {
    this.line(line ?? 1);
    if (this.expected.get(objectId) !== kind || this.recorded.has(objectId))
      fail("TRAVERSAL", "Unexpected or repeated business-object write.");
    this.recorded.add(objectId);
  }
  title(text: string, line: number): void {
    this.line(line);
    if (this.titleRow) fail("TRAVERSAL", "Title already recorded.");
    this.titleRow = { text, line };
  }
  dateFormat(
    objectId: string | undefined,
    pattern: string,
    line: number,
  ): void {
    this.line(line);
    if (this.formatRow) fail("TRAVERSAL", "Date format already recorded.");
    if (objectId !== undefined) this.record("date-format", objectId, line);
    this.formatRow = {
      ...(objectId === undefined ? {} : { objectId }),
      pattern,
      line,
    };
  }
  exclude(objectId: string, rule: string, line: number): void {
    this.record("exclude", objectId, line);
    this.excludes.push({ objectId, rule, line });
  }
  section(objectId: string, title: string, line: number | null): void {
    if ((title === "") !== (line === null))
      fail("TRAVERSAL", "Only the default queue has no section statement.");
    this.record("section", objectId, line);
    this.sections.push({ objectId, title, line });
  }
  task(
    row: Omit<GanttEmissionTask, "sourceIndex" | "sectionId" | "sectionTitle">,
  ): void {
    this.record(row.kind, row.objectId, row.line);
    const section = this.sections.at(-1);
    if (
      !section ||
      !/^t[1-9]\d*$/.test(row.nativeId) ||
      this.nativeIds.has(row.nativeId)
    )
      fail(
        "TRAVERSAL",
        "A task has no effective section or a unique generated ID.",
      );
    this.nativeIds.add(row.nativeId);
    this.tasks.push({
      ...row,
      sourceIndex: this.tasks.length,
      sectionId: section.objectId,
      sectionTitle: section.title,
      predecessorIds: [...row.predecessorIds],
    });
  }
  dependency(
    objectId: string,
    taskId: string,
    dependsOnTaskId: string,
    line: number,
  ): void {
    this.record("dependency", objectId, line);
    this.dependencies.push({ objectId, taskId, dependsOnTaskId, line });
  }
  critical(objectId: string, taskId: string, line: number): void {
    this.record("critical-task", objectId, line);
    this.criticalTasks.push({ objectId, taskId, line });
  }
  finish(source: string, prefixLines: number): GanttEmission {
    if (
      !this.begun ||
      this.finished ||
      !this.formatRow ||
      this.recorded.size !== this.expected.size ||
      !Number.isSafeInteger(prefixLines) ||
      prefixLines < 0
    ) {
      fail(
        "TRAVERSAL",
        "Emission must cover all seven supported business-object types without loss.",
      );
    }
    const taskById = new Map(this.tasks.map((task) => [task.objectId, task]));
    for (const task of this.tasks)
      for (const predecessor of task.predecessorIds)
        if (!taskById.has(predecessor))
          fail("TRAVERSAL", "Unknown effective predecessor.");
    for (const relation of this.dependencies) {
      const owner = taskById.get(relation.taskId);
      if (
        !owner ||
        !owner.predecessorIds.includes(relation.dependsOnTaskId) ||
        owner.line !== relation.line
      )
        fail(
          "TRAVERSAL",
          "Dependency was not consumed by its actual owner row.",
        );
    }
    for (const marker of this.criticalTasks) {
      const owner = taskById.get(marker.taskId);
      if (!owner?.critical || owner.line !== marker.line)
        fail(
          "TRAVERSAL",
          "Critical marker was not consumed by its actual owner row.",
        );
    }
    this.finished = true;
    const shift = <T extends { readonly line: number }>(row: T): Readonly<T> =>
      Object.freeze({ ...row, line: row.line + prefixLines });
    const emission: GanttEmission = Object.freeze({
      version: 1,
      family: "gantt",
      componentId: this.componentId,
      graphHash: hashText(this.graph),
      source,
      sourceHash: hashText(source),
      ...(this.titleRow ? { title: shift(this.titleRow) } : {}),
      dateFormat: shift(this.formatRow),
      excludes: Object.freeze(this.excludes.map(shift)),
      sections: Object.freeze(
        this.sections.map((section) =>
          Object.freeze({
            ...section,
            line: section.line === null ? null : section.line + prefixLines,
          }),
        ),
      ),
      tasks: Object.freeze(
        this.tasks.map((task) =>
          Object.freeze({
            ...shift(task),
            predecessorIds: Object.freeze([...task.predecessorIds]),
          }),
        ),
      ),
      dependencies: Object.freeze(this.dependencies.map(shift)),
      criticalTasks: Object.freeze(this.criticalTasks.map(shift)),
    });
    issued.set(emission, this.graph);
    return emission;
  }
}
