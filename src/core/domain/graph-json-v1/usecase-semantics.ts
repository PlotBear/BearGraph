import {
  type GraphJsonV1,
  type JsonObject,
  type ComponentStyleV1,
  type UsecasePaintV1,
  type UsecaseStylesV1,
} from "./types.js";
import { type ValidationIssue } from "./diagnostics.js";
import { usecaseActorLabelEntities } from "../usecase-actor.js";

export const USECASE_RELATION_DATA_FIELDS = [
  "label",
  "labelType",
  "labelEntities",
  "relationshipType",
  "lineType",
  "startMarker",
  "endMarker",
  "minlen",
  "sourceId",
  "animate",
  "animation",
  "labelDistance",
  "labelOffset",
  "canvasPortGeometry",
] as const;

// Contacts describe positions on existing role ports, not new relations.
function validContacts(value: unknown) {
  const record = (v: unknown): v is Record<string, unknown> =>
    !!v && typeof v === "object" && !Array.isArray(v);
  const fraction = (v: unknown) => typeof v === "number" && v >= 0 && v <= 1;
  return record(value) && Object.keys(value).length > 0 &&
    Object.entries(value).every(([end, hint]) =>
      (end === "source" || end === "target") &&
      record(hint) && Object.keys(hint).length === 4 &&
      typeof hint.portId === "string" && hint.portId.length > 0 &&
      hint.magnet === hint.side && typeof hint.side === "string" &&
      ["left", "right", "top", "bottom"].includes(hint.side) &&
      record(hint.contact) && Object.keys(hint.contact).length === 2 &&
      fraction(hint.contact.u) && fraction(hint.contact.v));
}

export const USECASE_AUTHOR_PAINT_FIELDS = [
  "fill",
  "stroke",
  "strokeWidth",
  "textColor",
  "fillOpacity",
  "strokeOpacity",
  "strokeDasharray",
] as const;

export function usecasePaint(style: ComponentStyleV1): UsecasePaintV1 {
  return Object.fromEntries(
    USECASE_AUTHOR_PAINT_FIELDS.filter((key) => style[key] !== undefined).map(
      (key) => [key, style[key]],
    ),
  );
}

export function resolveUsecasePaint(
  table: UsecaseStylesV1,
  scope: "component" | "connection",
  id: string,
): UsecasePaintV1 | undefined {
  const binding =
    scope === "component"
      ? table.nodes.find((entry) => entry.componentId === id)
      : table.connections.find((entry) => entry.connectionId === id);
  if (!binding) return undefined;
  const definitions = new Map(
    table.classes.map((entry) => [entry.name, entry.paint]),
  );
  return Object.assign(
    {},
    definitions.get("default"),
    ...binding.classes.map((name) => definitions.get(name)),
    binding.inline,
  );
}

export function usecaseRelation(data: JsonObject, note = false) {
  const type = data.relationshipType ?? (note ? "note" : "association");
  const line =
    data.lineType ??
    (note || type === "include" || type === "extend" ? "dotted" : "solid");
  const start = data.startMarker ?? "none",
    end =
      data.endMarker ??
      (note ? "none" : type === "generalization" ? "extension" : "arrow_point");
  const minlen = data.minlen ?? 1;
  if (
    typeof type !== "string" ||
    !(note
      ? type === "note"
      : ["association", "include", "extend", "generalization"].includes(
          type,
        )) ||
    typeof line !== "string" ||
    typeof start !== "string" ||
    typeof end !== "string" ||
    typeof minlen !== "number" ||
    !Number.isSafeInteger(minlen) ||
    minlen < 1 ||
    minlen > 10000 ||
    (data.animate !== undefined && typeof data.animate !== "boolean") ||
    (data.animation !== undefined &&
      (typeof data.animation !== "string" ||
        !["fast", "slow"].includes(data.animation))) ||
    (data.animation !== undefined && data.animate === false) ||
    (data.canvasPortGeometry !== undefined &&
      (note || !validContacts(data.canvasPortGeometry))) ||
    (data.sourceId !== undefined &&
      (typeof data.sourceId !== "string" ||
        !/^[\p{L}\p{N}_-]+$/u.test(data.sourceId))) ||
    Object.keys(data).some(
      (key) =>
        !(USECASE_RELATION_DATA_FIELDS as readonly string[]).includes(key),
    )
  )
    throw new TypeError("USECASE_RELATION_DATA_INVALID");
  if (type === "association") {
    const markers = ["none", "arrow_point", "arrow_circle", "arrow_cross"];
    if (
      line !== "solid" ||
      !markers.includes(start) ||
      !markers.includes(end) ||
      (start !== "none" && end !== "none") ||
      (minlen !== 1 &&
        (start === "arrow_circle" ||
          start === "arrow_cross" ||
          end === "arrow_circle" ||
          end === "arrow_cross"))
    )
      throw new TypeError("USECASE_RELATION_VISUAL_INVALID");
  } else if (
    line !== (type === "generalization" ? "solid" : "dotted") ||
    start !== "none" ||
    end !==
      (type === "note"
        ? "none"
        : type === "generalization"
          ? "extension"
          : "arrow_point") ||
    minlen !== 1
  )
    throw new TypeError("USECASE_RELATION_VISUAL_INVALID");
  if (
    note &&
    (data.animate === true ||
      data.animation !== undefined ||
      data.sourceId !== undefined ||
      data.label !== undefined)
  )
    throw new TypeError("USECASE_NOTE_RELATION_INVALID");
  if (
    (type === "include" || type === "extend") &&
    data.label !== undefined &&
    data.label !== type
  )
    throw new TypeError("USECASE_RELATION_LABEL_INVALID");
  if (type === "generalization" && data.label !== undefined)
    throw new TypeError("USECASE_RELATION_LABEL_INVALID");
  if (
    (data.label !== undefined && typeof data.label !== "string") ||
    (data.labelType !== undefined &&
      (typeof data.labelType !== "string" ||
        !["text", "markdown"].includes(data.labelType)))
  )
    throw new TypeError("USECASE_RELATION_LABEL_INVALID");
  usecaseActorLabelEntities(data);
  return {
    type: String(type),
    line: line as "solid" | "dotted",
    start: String(start),
    end: String(end),
    minlen,
    animate: data.animate === true || data.animation !== undefined,
    animation: data.animation as "fast" | "slow" | undefined,
    sourceId: data.sourceId as string | undefined,
  };
}

/** Source declarations are relationships, not a certificate of rendered ink.
 * Runtime scene identity and paint are still measured from the current draw. */
export function usecaseSemanticIssues(graph: GraphJsonV1): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const add = (message: string, jsonPointer: string) =>
    issues.push({
      code: "USECASE_SEMANTICS_INVALID",
      severity: "error",
      message,
      jsonPointer,
    });
  const table = graph.metadata.usecaseStyles;
  if (graph.metadata.diagramType !== "usecase") {
    if (table)
      add(
        "Usecase declarations require a Usecase document.",
        "/metadata/usecaseStyles",
      );
    return issues;
  }
  graph.components.forEach((component, index) => {
    const data = component.data;
    if (component.semanticKind === "usecase") {
      if (
        (data.useCaseShape !== undefined &&
          (typeof data.useCaseShape !== "string" ||
            !["ellipse", "rect"].includes(data.useCaseShape))) ||
        (data.business !== undefined && typeof data.business !== "boolean") ||
        (data.useCaseShape === "rect" && data.business === true) ||
        (data.stereotype !== undefined &&
          (typeof data.stereotype !== "string" || !data.stereotype))
      )
        add(
          "Official use case shape, business or stereotype metadata is invalid.",
          `/components/${index}/data`,
        );
    }
    if (["usecase", "note"].includes(component.semanticKind)) {
      if (
        data.labelType !== undefined &&
        (typeof data.labelType !== "string" ||
          !["text", "markdown"].includes(data.labelType))
      )
        add(
          "Label type must be text or markdown.",
          `/components/${index}/data/labelType`,
        );
      try {
        usecaseActorLabelEntities(data);
      } catch {
        add(
          "Literal entity offsets must match the current Markdown label.",
          `/components/${index}/data/labelEntities`,
        );
      }
    }
  });
  graph.connections.forEach((connection, index) => {
    const note = graph.components.some(
      (component) =>
        component.id === connection.source.componentId &&
        component.semanticKind === "note",
    );
    try {
      usecaseRelation(connection.data, note);
      const contacts = connection.data.canvasPortGeometry as
        Partial<Record<"source" | "target", { portId: string }>> | undefined;
      for (const end of ["source", "target"] as const) {
        if (contacts?.[end] && contacts[end].portId !== connection[end].portId)
          add("Contact must match its role port.", `/connections/${index}/data/canvasPortGeometry/${end}`);
      }
    } catch (error) {
      add(
        error instanceof Error ? error.message : "Invalid relation.",
        `/connections/${index}/data`,
      );
    }
  });
  if (!table) return issues;
  if (
    table.nodes.length !== graph.components.length ||
    table.connections.length !== graph.connections.length
  )
    add(
      "Author bindings must cover current component and relation membership, including implicit default membership.",
      "/metadata/usecaseStyles",
    );
  const names = new Set<string>(),
    owners = new Set<string>();
  table.classes.forEach((entry, index) => {
    if (names.has(entry.name))
      add(
        "Class names must be unique in declaration order.",
        `/metadata/usecaseStyles/classes/${index}`,
      );
    names.add(entry.name);
  });
  const same = (a: unknown, b: unknown) =>
    JSON.stringify(a) === JSON.stringify(b);
  table.nodes.forEach((entry, index) => {
    if (owners.has("n:" + entry.componentId))
      add(
        "A node has duplicate author bindings.",
        `/metadata/usecaseStyles/nodes/${index}`,
      );
    owners.add("n:" + entry.componentId);
    const node = graph.components.find(
      (component) => component.id === entry.componentId,
    );
    if (
      node?.semanticKind === "note" &&
      (entry.classes.length || Object.keys(entry.inline).length)
    )
      add(
        "Official note declarations have no independent class or style assignment.",
        `/metadata/usecaseStyles/nodes/${index}`,
      );
    if (
      !node ||
      !same(
        usecasePaint(node.style),
        usecasePaint(
          resolveUsecasePaint(table, "component", entry.componentId)!,
        ),
      )
    )
      add(
        "Node author binding must match its explicit canonical paint.",
        `/metadata/usecaseStyles/nodes/${index}`,
      );
  });
  table.connections.forEach((entry, index) => {
    if (owners.has("e:" + entry.connectionId))
      add(
        "An edge has duplicate author bindings.",
        `/metadata/usecaseStyles/connections/${index}`,
      );
    owners.add("e:" + entry.connectionId);
    const edge = graph.connections.find(
        (connection) => connection.id === entry.connectionId,
      ),
      paint = resolveUsecasePaint(table, "connection", entry.connectionId)!;
    if (
      edge &&
      graph.components.some(
        (component) =>
          component.id === edge.source.componentId &&
          component.semanticKind === "note",
      ) &&
      (entry.classes.length || Object.keys(entry.inline).length)
    )
      add(
        "Implicit note connectors have no independent author binding.",
        `/metadata/usecaseStyles/connections/${index}`,
      );
    if (
      !edge ||
      Object.keys(paint).some(
        (key) => !["stroke", "strokeWidth"].includes(key),
      ) ||
      !same(usecasePaint(edge.style), usecasePaint(paint))
    )
      add(
        "Edge author binding must match supported canonical line paint.",
        `/metadata/usecaseStyles/connections/${index}`,
      );
  });
  return issues;
}
