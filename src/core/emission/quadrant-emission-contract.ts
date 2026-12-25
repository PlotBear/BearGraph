import {
  type GraphJsonV1,
  type JsonObject,
} from "../domain/graph-json-v1/types.js";
import { hashText } from "../shared/hash.js";

export type QuadrantObject = JsonObject & {
  readonly id: string;
  readonly type: string;
};

export interface QuadrantEmissionRow {
  readonly objectId: string;
  readonly type: "title" | "axis" | "quadrant" | "point";
  readonly line: number;
  readonly ordinal: number;
  readonly captions: readonly string[];
  readonly orientation?: "x" | "y";
  readonly slot?: number;
  readonly x?: number;
  readonly y?: number;
}

export interface QuadrantEmission {
  readonly family: "quadrant";
  readonly graphHash: string;
  readonly sourceHash: string;
  readonly source: string;
  readonly rows: readonly QuadrantEmissionRow[];
}

export function quadrantAxisCaptions(name: string): readonly string[] {
  if (typeof name !== "string" || !name.trim() || /[\r\n]/.test(name))
    throw new TypeError("MERMAID_QUADRANT_AXIS_INVALID");
  const values = name.split(/\s*(?:--+>|→)\s*/);
  if (values.length > 2 || values.some((value) => !value.trim()))
    throw new TypeError("MERMAID_QUADRANT_AXIS_INVALID");
  return values.map((value) => value.trim());
}

/** The pinned grammar accepts decimal coordinates, never JS exponent syntax. */
export function quadrantCoordinate(value: number): string {
  const text = String(value);
  if (!/[eE]/.test(text)) return text;
  const [coefficient, exponentText] = text.toLowerCase().split("e"),
    exponent = Number(exponentText),
    digits = coefficient!.replace(".", ""),
    point =
      (coefficient!.indexOf(".") < 0
        ? coefficient!.length
        : coefficient!.indexOf(".")) + exponent;
  return point <= 0
    ? "0." + "0".repeat(-point) + digits
    : point >= digits.length
      ? digits + "0".repeat(point - digits.length)
      : digits.slice(0, point) + "." + digits.slice(point);
}

/** Preserve all existing business fields. Nonunit axes and axisId have no
 * faithful official source counterpart; refusal is preferable to coercion. */
export function assertOrdinaryQuadrantGraph(
  graph: GraphJsonV1,
): readonly QuadrantObject[] {
  const root = graph.components[0];
  if (
    graph.metadata.diagramType !== "quadrant" ||
    graph.components.length !== 1 ||
    graph.connections.length ||
    !root ||
    root.kind !== "mermaid.quadrant" ||
    root.semanticFamily !== "quadrant" ||
    root.semanticKind !== "quadrant" ||
    root.placement.parentId !== null ||
    root.ports.length ||
    !Array.isArray(root.data.objects)
  )
    throw new TypeError("MERMAID_QUADRANT_STRUCTURE_INVALID");
  const ids = new Set<string>(),
    axes = new Set<string>(),
    slots = new Set<string>();
  let titles = 0,
    points = 0;
  for (const raw of root.data.objects) {
    if (
      !raw ||
      typeof raw !== "object" ||
      Array.isArray(raw) ||
      typeof raw.id !== "string" ||
      !raw.id ||
      ids.has(raw.id)
    )
      throw new TypeError("MERMAID_QUADRANT_OBJECT_INVALID");
    ids.add(raw.id);
    const type = raw.type;
    if (type === "title") {
      if (++titles > 1 || typeof raw.text !== "string" || !raw.text.trim())
        throw new TypeError("MERMAID_QUADRANT_TITLE_INVALID");
    } else if (type === "axis") {
      if (
        (raw.orientation !== "x" && raw.orientation !== "y") ||
        axes.has(String(raw.orientation)) ||
        typeof raw.name !== "string"
      )
        throw new TypeError("MERMAID_QUADRANT_AXIS_INVALID");
      axes.add(String(raw.orientation));
      quadrantAxisCaptions(raw.name);
      if (raw.minimum !== 0 || raw.maximum !== 1)
        throw new TypeError("MERMAID_QUADRANT_AXIS_RANGE_UNREPRESENTABLE");
    } else if (type === "quadrant") {
      if (
        typeof raw.name !== "string" ||
        !raw.name.trim() ||
        !["top-right", "top-left", "bottom-left", "bottom-right"].includes(
          String(raw.position),
        ) ||
        slots.has(String(raw.position))
      )
        throw new TypeError("MERMAID_QUADRANT_CAPTION_INVALID");
      slots.add(String(raw.position));
    } else if (type === "point") {
      points++;
      if (
        typeof raw.label !== "string" ||
        !raw.label.trim() ||
        typeof raw.x !== "number" ||
        !Number.isFinite(raw.x) ||
        raw.x < 0 ||
        raw.x > 1 ||
        typeof raw.y !== "number" ||
        !Number.isFinite(raw.y) ||
        raw.y < 0 ||
        raw.y > 1
      )
        throw new TypeError("MERMAID_QUADRANT_POINT_INVALID");
      if (Object.hasOwn(raw, "axisId"))
        throw new TypeError("MERMAID_QUADRANT_AXIS_REFERENCE_UNREPRESENTABLE");
    } else throw new TypeError("MERMAID_QUADRANT_OBJECT_UNSUPPORTED");
  }
  if (!points) throw new TypeError("MERMAID_QUADRANT_POINTS_REQUIRED");
  return root.data.objects as readonly QuadrantObject[];
}

export class QuadrantEmissionCollector {
  readonly rows: QuadrantEmissionRow[] = [];
  private readonly graph: GraphJsonV1;
  constructor(graph: GraphJsonV1) {
    this.graph = graph;
  }
  add(row: QuadrantEmissionRow): void {
    this.rows.push(
      Object.freeze({ ...row, captions: Object.freeze([...row.captions]) }),
    );
  }
  finish(source: string, prefixLines: number): QuadrantEmission {
    return Object.freeze({
      family: "quadrant",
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
