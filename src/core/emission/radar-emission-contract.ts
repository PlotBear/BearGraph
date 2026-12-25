import {
  type GraphJsonV1,
  type JsonObject,
} from "../domain/graph-json-v1/types.js";
import { hashText } from "../shared/hash.js";

export type RadarGraticule = "circle" | "polygon";

export type RadarObject = JsonObject & {
  readonly id: string;
  readonly type: string;
};

export interface RadarEmissionRow {
  readonly objectId: string;
  readonly type:
    "title" | "axis" | "curve" | "multiple-curves" | "graticule" | "max";
  readonly line: number;
  readonly ordinal: number;
  readonly name?: string;
  readonly sourceName?: string;
  readonly values?: readonly number[];
  readonly max?: number;
  readonly axisId?: string;
  readonly curveIds?: readonly string[];
  readonly graticule?: RadarGraticule;
}

export interface RadarEmission {
  readonly family: "radar";
  readonly graphHash: string;
  readonly sourceHash: string;
  readonly source: string;
  readonly rows: readonly RadarEmissionRow[];
  readonly maximum: number;
  readonly graticule: RadarGraticule;
}

/** The pinned NUMBER grammar accepts decimals, not JS exponent notation. */
export function radarNumber(value: number): string {
  if (!Number.isFinite(value) || value < 0)
    throw new TypeError("MERMAID_RADAR_NUMBER_INVALID");
  const text = String(value);
  if (!/[eE]/.test(text)) return text;
  const [coefficient, e] = text.toLowerCase().split("e"),
    digits = coefficient!.replace(".", ""),
    point =
      (coefficient!.includes(".")
        ? coefficient!.indexOf(".")
        : coefficient!.length) + Number(e);
  return point <= 0
    ? "0." + "0".repeat(-point) + digits
    : point >= digits.length
      ? digits + "0".repeat(point - digits.length)
      : digits.slice(0, point) + "." + digits.slice(point);
}

/** Ordinary text only. Current data outside this reviewed grammar fails closed. */
export function radarText(value: unknown, title = false): string {
  if (
    typeof value !== "string" ||
    !value.trim() ||
    value !== value.trim() ||
    /[\u0000-\u001f<>%&#"\\]/.test(value) ||
    /[^\S ]/.test(value) ||
    (title && / {2,}/.test(value))
  )
    throw new TypeError("MERMAID_RADAR_TEXT_UNREPRESENTABLE");
  return value;
}

export function assertOrdinaryRadarGraph(
  graph: GraphJsonV1,
): readonly RadarObject[] {
  const root = graph.components[0];
  if (
    graph.metadata.diagramType !== "radar" ||
    graph.components.length !== 1 ||
    graph.connections.length ||
    !root ||
    root.kind !== "mermaid.radar" ||
    root.semanticFamily !== "radar" ||
    root.semanticKind !== "radar" ||
    root.placement.parentId !== null ||
    root.ports.length ||
    !Array.isArray(root.data.objects)
  )
    throw new TypeError("MERMAID_RADAR_STRUCTURE_INVALID");
  const objects = root.data.objects as readonly RadarObject[],
    ids = new Set<string>(),
    fields: Record<string, readonly string[]> = {
      title: ["text"],
      axis: ["name", "max"],
      curve: ["name", "values"],
      "multiple-curves": ["curveIds"],
      graticule: ["value"],
      max: ["axisId", "value"],
    };
  for (const row of objects) {
    if (
      !row ||
      typeof row !== "object" ||
      Array.isArray(row) ||
      typeof row.id !== "string" ||
      !row.id ||
      ids.has(row.id) ||
      !fields[row.type] ||
      Object.keys(row).some(
        (key) => !["id", "type", ...fields[row.type]!].includes(key),
      )
    )
      throw new TypeError("MERMAID_RADAR_OBJECT_INVALID");
    ids.add(row.id);
    if (
      row.type === "graticule" &&
      row.value !== "circle" &&
      row.value !== "polygon"
    )
      throw new TypeError("MERMAID_RADAR_GRATICULE_INVALID");
    if (row.type === "title") radarText(row.text, true);
    if (row.type === "axis" || row.type === "curve") radarText(row.name);
    if (
      row.type === "axis" &&
      (typeof row.max !== "number" || !Number.isFinite(row.max) || row.max <= 0)
    )
      throw new TypeError("MERMAID_RADAR_AXIS_MAX_INVALID");
    if (
      row.type === "curve" &&
      (!Array.isArray(row.values) ||
        row.values.some(
          (value) =>
            typeof value !== "number" || !Number.isFinite(value) || value < 0,
        ))
    )
      throw new TypeError("MERMAID_RADAR_CURVE_INVALID");
  }
  const axes = objects.filter((row) => row.type === "axis"),
    curves = objects.filter((row) => row.type === "curve"),
    maxima = objects.filter((row) => row.type === "max"),
    groups = objects.filter((row) => row.type === "multiple-curves");
  if (
    axes.length < 3 ||
    !curves.length ||
    objects.filter((row) => row.type === "title").length > 1 ||
    groups.length > 1 ||
    objects.filter((row) => row.type === "graticule").length > 1
  )
    throw new TypeError("MERMAID_RADAR_STRUCTURE_INVALID");
  const axisIds = new Set(axes.map((row) => row.id)),
    used = new Set<string>();
  for (const row of maxima) {
    if (
      typeof row.axisId !== "string" ||
      !axisIds.has(row.axisId) ||
      used.has(row.axisId) ||
      typeof row.value !== "number" ||
      !Number.isFinite(row.value) ||
      row.value <= 0
    )
      throw new TypeError("MERMAID_RADAR_MAX_REFERENCE_INVALID");
    used.add(row.axisId);
  }
  const effective = axes.map((axis) =>
      Number(maxima.find((row) => row.axisId === axis.id)?.value ?? axis.max),
    ),
    maximum = effective[0]!;
  // One official global bound cannot represent differing axis bounds. Reject
  // shadowed mirror values too: no current business max is silently discarded.
  if (
    effective.some((value) => value !== maximum) ||
    axes.some((axis) => axis.max !== maximum) ||
    maxima.some((row) => row.value !== maximum)
  )
    throw new TypeError("MERMAID_RADAR_NONUNIFORM_MAX_UNREPRESENTABLE");
  for (const curve of curves)
    if (
      (curve.values as unknown[]).length !== axes.length ||
      (curve.values as number[]).some((value) => value > maximum)
    )
      throw new TypeError("MERMAID_RADAR_CARDINALITY_OR_DOMAIN_INVALID");
  const curveIds = curves.map((row) => row.id);
  for (const group of groups)
    if (
      !Array.isArray(group.curveIds) ||
      JSON.stringify(group.curveIds) !== JSON.stringify(curveIds)
    )
      throw new TypeError("MERMAID_RADAR_GROUP_ORDER_UNREPRESENTABLE");
  return objects;
}

export class RadarEmissionCollector {
  readonly rows: RadarEmissionRow[] = [];
  private readonly graph: GraphJsonV1;
  constructor(graph: GraphJsonV1) {
    this.graph = graph;
  }
  add(row: RadarEmissionRow): void {
    this.rows.push(
      Object.freeze({
        ...row,
        ...(row.values ? { values: Object.freeze([...row.values]) } : {}),
        ...(row.curveIds ? { curveIds: Object.freeze([...row.curveIds]) } : {}),
      }),
    );
  }
  finish(source: string, prefixLines: number): RadarEmission {
    const objects = assertOrdinaryRadarGraph(this.graph),
      maximum = Number(objects.find((row) => row.type === "axis")!.max),
      graticule = (objects.find((row) => row.type === "graticule")?.value ??
        "circle") as RadarGraticule;
    return Object.freeze({
      family: "radar",
      graphHash: hashText(JSON.stringify(this.graph)),
      sourceHash: hashText(source),
      source,
      maximum,
      graticule,
      rows: Object.freeze(
        this.rows.map((row) =>
          Object.freeze({ ...row, line: row.line + prefixLines }),
        ),
      ),
    });
  }
}
