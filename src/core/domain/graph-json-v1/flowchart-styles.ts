import {
  type FlowchartStylesV1,
  type FlowchartPaintV1,
  type GraphJsonV1,
  type ComponentStyleV1,
} from "./types.js";
import { type ValidationIssue } from "./diagnostics.js";

export const FLOWCHART_PAINT_FIELDS = [
  "fill",
  "stroke",
  "strokeWidth",
  "textColor",
  "fillOpacity",
  "strokeOpacity",
  "strokeDasharray",
] as const;

/** Extract explicit declarations only; no ambient theme or browser CSS. */
export function flowchartPaint(style: ComponentStyleV1): FlowchartPaintV1 {
  return Object.fromEntries(
    FLOWCHART_PAINT_FIELDS.filter((key) => style[key] !== undefined).map(
      (key) => [key, style[key]],
    ),
  );
}

export function resolveFlowchartPaint(
  table: FlowchartStylesV1,
  componentId: string,
  inheritDefault = true,
): FlowchartPaintV1 | undefined {
  const node = table.nodes.find((entry) => entry.componentId === componentId);
  if (!node) return undefined;
  const classes = new Map(
    table.classes.map((entry) => [entry.name, entry.paint]),
  );
  return Object.assign(
    {},
    inheritDefault ? classes.get("default") : undefined,
    inheritDefault ? classes.get("node") : undefined,
    ...node.classes.map((name) => classes.get(name)),
    node.inline,
  );
}

/** Run after schema validation. A resolved declaration value is not a computed
 * SVG ink value; retain both the source relationship and the ordinary style. */
export function flowchartStylesIssues(graph: GraphJsonV1): ValidationIssue[] {
  const table = graph.metadata.flowchartStyles;
  if (!table) return [];
  const issues: ValidationIssue[] = [];
  const add = (message: string, path: string) =>
    issues.push({
      code: "FLOWCHART_AUTHOR_STYLES_INVALID",
      severity: "error",
      message,
      jsonPointer: "/metadata/flowchartStyles" + path,
    });
  if (graph.metadata.diagramType !== "flowchart") {
    add("Flowchart author declarations cannot belong to another family.", "");
    return issues;
  }
  const names = new Set<string>(),
    owners = new Set<string>(),
    components = new Map(graph.components.map((c) => [c.id, c]));
  table.classes.forEach((entry, i) => {
    if (names.has(entry.name))
      add(
        "Class definition names must be unique; declaration order is explicit.",
        "/classes/" + i + "/name",
      );
    names.add(entry.name);
  });
  table.nodes.forEach((entry, i) => {
    if (owners.has(entry.componentId))
      add(
        "A component has more than one author declaration binding.",
        "/nodes/" + i + "/componentId",
      );
    owners.add(entry.componentId);
    const component = components.get(entry.componentId);
    if (!component)
      add(
        "Author declaration binding refers to a missing component.",
        "/nodes/" + i + "/componentId",
      );
    else if (
      JSON.stringify(flowchartPaint(component.style)) !==
      JSON.stringify(
        flowchartPaint(
          resolveFlowchartPaint(
            table,
            component.id,
            component.kind !== "flowchart.subgraph",
          )!,
        ),
      )
    ) {
      add(
        "Component paint no longer matches its explicit class/inline declarations.",
        "/nodes/" + i,
      );
    }
  });
  const edgeOwners = new Set<string>(),
    connections = new Map(graph.connections.map((edge) => [edge.id, edge]));
  table.connections?.forEach((entry, i) => {
    const path = "/connections/" + i + "/connectionId";
    if (edgeOwners.has(entry.connectionId))
      add("A connection has more than one author declaration binding.", path);
    edgeOwners.add(entry.connectionId);
    const edge = connections.get(entry.connectionId);
    if (!edge)
      add("Author declaration binding refers to a missing connection.", path);
    else if (
      edge.semanticFamily !== "flowchart" ||
      edge.semanticKind !== "edge" ||
      !["connection.flow", "flowchart.edge"].includes(edge.kind)
    ) {
      add("Author declaration binding must refer to a Flowchart edge.", path);
    }
  });
  return issues;
}

const INLINE_COLOR_FIELDS = ["fill", "stroke", "textColor"] as const;

const tableRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);

const exactKeys = (
  value: unknown,
  required: readonly string[],
  optional: readonly string[] = [],
): value is Record<string, unknown> =>
  tableRecord(value) &&
  required.every((key) => Object.hasOwn(value, key)) &&
  Object.keys(value).every(
    (key) => required.includes(key) || optional.includes(key),
  );

const tableClassName = (value: unknown): value is string =>
  typeof value === "string" &&
  value.length > 0 &&
  value.length <= 256 &&
  /^[\p{L}\p{N}_-]+$/u.test(value) &&
  ![
    "end",
    "graph",
    "flowchart",
    "class",
    "classDef",
    "subgraph",
    "style",
    "click",
    "linkStyle",
    "direction",
    "accTitle",
    "accDescr",
    "interpolate",
  ].includes(value);

function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (
    !a ||
    !b ||
    typeof a !== "object" ||
    typeof b !== "object" ||
    Array.isArray(a) !== Array.isArray(b)
  )
    return false;
  const aa = a as Record<string, unknown>,
    bb = b as Record<string, unknown>;
  return (
    Object.keys(aa).length === Object.keys(bb).length &&
    Object.keys(aa).every(
      (key) => Object.hasOwn(bb, key) && sameValue(aa[key], bb[key]),
    )
  );
}

function tablePaint(value: unknown): boolean {
  return (
    tableRecord(value) &&
    Object.entries(value).every(([key, item]) => {
      if (
        !FLOWCHART_PAINT_FIELDS.includes(
          key as (typeof FLOWCHART_PAINT_FIELDS)[number],
        )
      )
        return false;
      if ((INLINE_COLOR_FIELDS as readonly string[]).includes(key))
        return typeof item === "string";
      if (key === "strokeDasharray")
        return (
          Array.isArray(item) &&
          item.length <= 256 &&
          item.every(
            (n) => typeof n === "number" && Number.isFinite(n) && n >= 0,
          )
        );
      return (
        typeof item === "number" &&
        Number.isFinite(item) &&
        item >= 0 &&
        (key === "strokeWidth" || item <= 1)
      );
    })
  );
}

function styleTable(value: unknown): value is FlowchartStylesV1 {
  const keys = (
    entry: unknown,
    required: readonly string[],
    optional: string,
  ) =>
    tableRecord(entry) &&
    required.every((key) => Object.hasOwn(entry, key)) &&
    Object.keys(entry).every(
      (key) => required.includes(key) || key === optional,
    );
  const typography = (entry: unknown) =>
    tableRecord(entry) &&
    Object.keys(entry).length > 0 &&
    Object.entries(entry).every(([key, v]) => {
      if (key === "fontFamily")
        return (
          typeof v === "string" &&
          v.length <= 1024 &&
          /^[A-Za-z0-9_ -]+$/.test(v)
        );
      if (key === "fontSizePt")
        return typeof v === "number" && Number.isFinite(v) && v >= 0;
      if (key === "fontWeight")
        return (
          v === "bolder" ||
          v === "lighter" ||
          (typeof v === "number" && Number.isFinite(v) && v >= 1 && v <= 1000)
        );
      return (
        key === "fontStyle" &&
        ["normal", "italic", "oblique"].includes(String(v))
      );
    });
  return (
    exactKeys(
      value,
      ["version", "classes", "nodes"],
      ["edgeDefaults", "connections"],
    ) &&
    value.version === 1 &&
    Array.isArray(value.classes) &&
    value.classes.every(
      (entry) =>
        keys(entry, ["name", "paint"], "typography") &&
        tableClassName(entry.name) &&
        tablePaint(entry.paint) &&
        (Object.keys(entry.paint as object).length > 0 ||
          entry.typography !== undefined) &&
        (entry.typography === undefined || typography(entry.typography)),
    ) &&
    Array.isArray(value.nodes) &&
    value.nodes.every(
      (entry) =>
        keys(entry, ["componentId", "classes", "inline"], "inlineTypography") &&
        typeof entry.componentId === "string" &&
        entry.componentId.length > 0 &&
        Array.isArray(entry.classes) &&
        entry.classes.every(tableClassName) &&
        tablePaint(entry.inline) &&
        (entry.inlineTypography === undefined ||
          typography(entry.inlineTypography)),
    ) &&
    (!Object.hasOwn(value, "edgeDefaults") ||
      (exactKeys(value.edgeDefaults, ["paint"]) &&
        tablePaint(value.edgeDefaults.paint))) &&
    (!Object.hasOwn(value, "connections") ||
      (Array.isArray(value.connections) &&
        value.connections.length <= 10000 &&
        value.connections.every(
          (entry) =>
            exactKeys(entry, ["connectionId", "classes"], ["linkStyle"]) &&
            typeof entry.connectionId === "string" &&
            entry.connectionId.length > 0 &&
            entry.connectionId.length <= 256 &&
            Array.isArray(entry.classes) &&
            entry.classes.length <= 10000 &&
            entry.classes.every(tableClassName) &&
            (!Object.hasOwn(entry, "linkStyle") || tablePaint(entry.linkStyle)),
        )))
  );
}

/** The existing Inspector only overlays ordinary inline colors. This narrow
 * relation is NOT permission to reset class definitions, binding membership,
 * declaration order, new/retired owners, edge declarations or any other paint.
 * Equal tables pass as a shape check; native provenance must still be supplied
 * independently.
 */
export function isFlowchartInlineColorEdit(
  before: unknown,
  after: unknown,
): boolean {
  if (
    !styleTable(before) ||
    !styleTable(after) ||
    !sameValue(before.classes, after.classes) ||
    before.nodes.length !== after.nodes.length ||
    !sameValue(before.edgeDefaults, after.edgeDefaults) ||
    !sameValue(before.connections, after.connections)
  )
    return false;
  const withoutColors = (paint: FlowchartPaintV1) =>
    Object.fromEntries(
      Object.entries(paint).filter(
        ([key]) => !(INLINE_COLOR_FIELDS as readonly string[]).includes(key),
      ),
    );
  return before.nodes.every((node, index) => {
    const next = after.nodes[index]!;
    return (
      node.componentId === next.componentId &&
      sameValue(node.classes, next.classes) &&
      sameValue(node.inlineTypography, next.inlineTypography) &&
      sameValue(withoutColors(node.inline), withoutColors(next.inline))
    );
  });
}
