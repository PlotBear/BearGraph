import { type GraphJsonV1 } from "../domain/graph-json-v1/types.js";
import { type MermaidIdentityCollector } from "./emission-identity.js";

type Row = Readonly<Record<string, unknown>>;

const fail = (reason: string): never => {
  throw new TypeError("JOURNEY_EMISSION_UNSUPPORTED: " + reason);
};

const text = (value: unknown): string => {
  if (
    typeof value !== "string" ||
    !value.length ||
    value.trim() !== value ||
    /[:#;\r\n<>`\u0000-\u001f]|&\w+;/.test(value)
  )
    return fail("Ordinary exact unescaped single-line text required.");
  return value;
};

export const journeyOrdered = (rows: readonly Row[]): Row[] => {
  const orders = new Set<number>();
  return [...rows]
    .sort((a, b) => Number(a.order) - Number(b.order))
    .map((row) => {
      if (
        typeof row.order !== "number" ||
        !Number.isSafeInteger(row.order) ||
        row.order < 0 ||
        orders.has(row.order)
      )
        return fail("Protected queue order is missing or ambiguous.");
      orders.add(row.order);
      return row;
    });
};

/** Called only by EMITTERS.journey in the existing sole source writer. */
export function emitJourneySource(
  graph: GraphJsonV1,
  root: GraphJsonV1["components"][number] | undefined,
  identity?: MermaidIdentityCollector,
): string[] {
  if (
    !root ||
    graph.components.length !== 1 ||
    graph.connections.length ||
    root.kind !== "mermaid.journey" ||
    root.semanticFamily !== "journey" ||
    root.semanticKind !== "journey" ||
    root.ports.length ||
    !Array.isArray(root.data.objects)
  )
    return fail("One canonical C Journey root required.");
  const objects = root.data.objects as readonly Row[],
    ids = new Set<string>();
  for (const object of objects) {
    if (
      !object ||
      typeof object.id !== "string" ||
      !object.id ||
      ids.has(object.id) ||
      !["section", "actor", "task", "score"].includes(String(object.type))
    )
      return fail("Unknown or duplicate object.");
    ids.add(object.id);
  }
  const sections = journeyOrdered(
    objects.filter((row) => row.type === "section"),
  );
  const actors = journeyOrdered(objects.filter((row) => row.type === "actor"));
  const names = new Map(
    actors.map((actor) => [String(actor.id), text(actor.label)]),
  );
  if (
    new Set(names.values()).size !== actors.length ||
    [...names.values()].some((value) => value.includes(","))
  )
    return fail("Actor labels must be distinct ordinary names.");
  if (
    new Set(sections.map((section) => text(section.title))).size !==
    sections.length
  )
    return fail("Duplicate section titles need explicit occurrence semantics.");
  const nativeActors = [...actors].sort((a, b) =>
    String(a.label) < String(b.label)
      ? -1
      : String(a.label) > String(b.label)
        ? 1
        : 0,
  );
  const nativeActorIndex = new Map(
    nativeActors.map((actor, index) => [actor.id, index]),
  );
  const lines = ["journey"],
    tracedActors = new Set<string>(),
    tracedTasks = new Set<string>(),
    tracedScores = new Set<string>();
  identity?.component(root.id, { kind: "journey-diagram" }, 1);
  if (graph.metadata.title)
    lines.push("    title " + text(graph.metadata.title));
  const trace = (
    id: unknown,
    locator: Parameters<MermaidIdentityCollector["object"]>[2],
  ) => identity?.object(root.id, String(id), locator, lines.length);
  let index = 0;
  for (const [sectionIndex, section] of sections.entries()) {
    lines.push("    section " + text(section.title));
    trace(section.id, { kind: "journey-section", index: sectionIndex });
    const tasks = journeyOrdered(
      objects.filter(
        (row) => row.type === "task" && row.sectionId === section.id,
      ),
    );
    for (const task of tasks) {
      if (
        typeof task.score !== "number" ||
        !Number.isFinite(task.score) ||
        task.score < 0 ||
        task.score > 5 ||
        !Array.isArray(task.actorIds) ||
        !task.actorIds.length ||
        new Set(task.actorIds).size !== task.actorIds.length ||
        task.actorIds.some((id) => !names.has(String(id))) ||
        !task.actorIds.includes(task.actorId)
      )
        return fail("Task score or actor membership invalid.");
      const people = task.actorIds.map((id) => names.get(String(id))!);
      lines.push(
        `      ${text(task.label)}: ${task.score}: ${people.join(", ")}`,
      );
      trace(task.id, { kind: "journey-task", index });
      tracedTasks.add(String(task.id));
      for (const actorId of task.actorIds)
        if (!tracedActors.has(String(actorId))) {
          trace(actorId, {
            kind: "journey-actor",
            index: nativeActorIndex.get(actorId)!,
          });
          tracedActors.add(String(actorId));
        }
      for (const score of objects.filter(
        (row) => row.type === "score" && row.taskId === task.id,
      )) {
        if (score.value !== task.score)
          return fail(
            "Score aliases must agree with the current task business score.",
          );
        trace(score.id, { kind: "journey-score", index });
        tracedScores.add(String(score.id));
      }
      index++;
    }
  }
  if (
    tracedTasks.size !== objects.filter((row) => row.type === "task").length ||
    tracedActors.size !== actors.length ||
    tracedScores.size !== objects.filter((row) => row.type === "score").length
  )
    return fail(
      "Orphan task, unused actor or score lacks an actual official statement.",
    );
  return lines;
}
