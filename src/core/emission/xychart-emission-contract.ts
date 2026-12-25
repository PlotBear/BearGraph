import {
  type GraphJsonV1,
  type JsonObject,
} from "../domain/graph-json-v1/types.js";
import { hashText } from "../shared/hash.js";

export type XYChartObject = JsonObject & {
  readonly id: string;
  readonly type: string;
};

export interface XYChartEmissionRow {
  readonly objectId: string;
  readonly type:
    "title" | "axis" | "x-axis" | "y-axis" | "bar" | "line" | "named-line";
  readonly line: number;
  readonly ordinal: number;
  readonly text?: string;
  readonly categories?: readonly string[];
  readonly values?: readonly number[];
  readonly minimum?: number;
  readonly maximum?: number;
}

export interface XYChartEmission {
  readonly family: "xychart";
  readonly graphHash: string;
  readonly sourceHash: string;
  readonly source: string;
  readonly rows: readonly XYChartEmissionRow[];
}

/** Decimal source grammar cannot accept JS exponent notation. */
export function xyChartNumber(value: number): string {
  if (!Number.isFinite(value))
    throw new TypeError("MERMAID_XYCHART_NUMBER_INVALID");
  const sign = value < 0 ? "-" : "",
    text = String(Math.abs(value));
  if (!/[eE]/.test(text)) return sign + text;
  const [coefficient, e] = text.toLowerCase().split("e"),
    digits = coefficient!.replace(".", ""),
    point =
      (coefficient!.includes(".")
        ? coefficient!.indexOf(".")
        : coefficient!.length) + Number(e);
  return (
    sign +
    (point <= 0
      ? "0." + "0".repeat(-point) + digits
      : point >= digits.length
        ? digits + "0".repeat(point - digits.length)
        : digits.slice(0, point) + "." + digits.slice(point))
  );
}

export function assertOrdinaryXYChartGraph(
  graph: GraphJsonV1,
): readonly XYChartObject[] {
  const root = graph.components[0];
  if (
    graph.metadata.diagramType !== "xychart" ||
    graph.components.length !== 1 ||
    graph.connections.length ||
    !root ||
    root.kind !== "mermaid.xychart" ||
    root.semanticFamily !== "xychart" ||
    root.semanticKind !== "xychart" ||
    root.placement.parentId !== null ||
    root.ports.length ||
    !Array.isArray(root.data.objects)
  )
    throw new TypeError("MERMAID_XYCHART_STRUCTURE_INVALID");
  const ids = new Set<string>(),
    counts: Record<string, number> = {},
    objects = root.data.objects as readonly XYChartObject[];
  const string = (v: unknown, empty = false) =>
    typeof v === "string" && (empty || !!v.trim()) && !/[\r\n]/.test(v);
  for (const raw of objects) {
    if (
      !raw ||
      typeof raw !== "object" ||
      Array.isArray(raw) ||
      typeof raw.id !== "string" ||
      !raw.id ||
      ids.has(raw.id)
    )
      throw new TypeError("MERMAID_XYCHART_OBJECT_INVALID");
    ids.add(raw.id);
    counts[raw.type] = (counts[raw.type] ?? 0) + 1;
    if (
      ![
        "title",
        "axis",
        "x-axis",
        "y-axis",
        "bar",
        "line",
        "named-line",
      ].includes(raw.type)
    )
      throw new TypeError("MERMAID_XYCHART_OBJECT_UNSUPPORTED");
    if (
      (raw.type === "title" && !string(raw.text)) ||
      (["axis", "named-line"].includes(raw.type) && !string(raw.name)) ||
      (raw.type === "y-axis" && !string(raw.title, true)) ||
      (raw.type === "x-axis" && raw.title !== undefined && !string(raw.title))
    )
      throw new TypeError("MERMAID_XYCHART_TEXT_INVALID");
    if (
      ["axis", "y-axis"].includes(raw.type) &&
      (typeof raw.minimum !== "number" ||
        typeof raw.maximum !== "number" ||
        !Number.isFinite(raw.minimum) ||
        !Number.isFinite(raw.maximum) ||
        raw.minimum >= raw.maximum)
    )
      throw new TypeError("MERMAID_XYCHART_RANGE_INVALID");
    if (
      ["bar", "line", "named-line"].includes(raw.type) &&
      (!Array.isArray(raw.values) ||
        !raw.values.length ||
        raw.values.some((v) => typeof v !== "number" || !Number.isFinite(v)))
    )
      throw new TypeError("MERMAID_XYCHART_SERIES_INVALID");
    if (
      ["x-axis", "line"].includes(raw.type) &&
      (!Array.isArray(raw.categories) ||
        !raw.categories.length ||
        raw.categories.some((v) => !string(v)))
    )
      throw new TypeError("MERMAID_XYCHART_CATEGORIES_INVALID");
    if (Object.hasOwn(raw, "label"))
      throw new TypeError(
        "MERMAID_XYCHART_EDITOR_SERIES_LABEL_UNREPRESENTABLE",
      );
  }
  for (const type of ["title", "axis", "x-axis", "y-axis"])
    if ((counts[type] ?? 0) > 1)
      throw new TypeError("MERMAID_XYCHART_DUPLICATE_SLOT");
  const x = objects.find((v) => v.type === "x-axis"),
    y = objects.find((v) => v.type === "y-axis"),
    alias = objects.find((v) => v.type === "axis"),
    series = objects.filter((v) =>
      ["bar", "line", "named-line"].includes(v.type),
    );
  if (!x || (!y && !alias) || !series.length)
    throw new TypeError("MERMAID_XYCHART_CATEGORICAL_AXES_REQUIRED");
  if (
    y &&
    alias &&
    (y.minimum !== alias.minimum ||
      y.maximum !== alias.maximum ||
      y.title !== alias.name)
  )
    throw new TypeError("MERMAID_XYCHART_AXIS_MIRROR_INVALID");
  for (const row of series)
    if (
      (row.values as unknown[]).length !== (x.categories as unknown[]).length ||
      (row.type === "line" &&
        JSON.stringify(row.categories) !== JSON.stringify(x.categories))
    )
      throw new TypeError("MERMAID_XYCHART_CARDINALITY_INVALID");
  return objects;
}

export class XYChartEmissionCollector {
  readonly rows: XYChartEmissionRow[] = [];
  private readonly graph: GraphJsonV1;
  constructor(graph: GraphJsonV1) {
    this.graph = graph;
  }
  add(row: XYChartEmissionRow): void {
    this.rows.push(
      Object.freeze({
        ...row,
        ...(row.values ? { values: Object.freeze([...row.values]) } : {}),
        ...(row.categories
          ? { categories: Object.freeze([...row.categories]) }
          : {}),
      }),
    );
  }
  finish(source: string, prefixLines: number): XYChartEmission {
    return Object.freeze({
      family: "xychart",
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
