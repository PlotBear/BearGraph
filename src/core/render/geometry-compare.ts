import {
  type VectorPart,
  type VectorGeometry,
  type Point,
} from "../model/v1/vector-geometry.js";

export type GeometryCategory =
  "componentBounds" | "textBox" | "port" | "connectionEndpoint";

export interface GeometrySnapshot {
  readonly kind: GeometryCategory;
  readonly values: readonly number[];
}

export interface GeometryDiffIssue {
  readonly code: "MISSING_LEFT" | "MISSING_RIGHT" | "GEOMETRY_MISMATCH";
  readonly category: GeometryCategory;
  readonly key: string;
  readonly delta?: number;
  readonly left?: GeometrySnapshot;
  readonly right?: GeometrySnapshot;
}

export interface GeometryDiff {
  readonly equal: boolean;
  readonly tolerance: number;
  readonly compared: number;
  readonly maxDelta: number;
  readonly issues: readonly GeometryDiffIssue[];
}

interface ComparedPart {
  readonly category: GeometryCategory;
  readonly key: string;
  readonly values: readonly number[];
}

/** Values read from actual SVG/HTML DOM, independent of the input VectorPart graph. */
export interface DomGeometrySnapshot {
  readonly category: GeometryCategory;
  readonly key: string;
  readonly values: readonly number[];
}

export interface DomGeometryDiff {
  readonly equal: boolean;
  readonly tolerance: number;
  readonly compared: number;
  readonly maxDelta: number;
  readonly issues: readonly GeometryDiffIssue[];
}

function domNumber(element: Element, name: string): number {
  const raw = element.getAttribute(name);
  if (raw === null || raw.trim() === "")
    throw new Error(
      `INVALID_DOM_GEOMETRY: missing ${name} on ${element.tagName}`,
    );
  const value = Number(raw);
  if (!Number.isFinite(value))
    throw new Error(
      `INVALID_DOM_GEOMETRY: non-finite ${name} on ${element.tagName}`,
    );
  return value;
}

function ownerId(group: Element, attribute: string): string {
  const value = group.getAttribute(attribute);
  if (!value) throw new Error(`INVALID_DOM_GEOMETRY: missing ${attribute}`);
  return value;
}

function one(root: ParentNode, selector: string, context: string): Element {
  const element = root.querySelector(selector);
  if (!element) throw new Error(`INVALID_DOM_GEOMETRY: missing ${context}`);
  return element;
}

/**
 * Reads critical boxes/endpoints from rendered DOM. The only inputs are DOM
 * elements and their attributes; VectorParts are never accepted here.
 */
export function extractCriticalDomGeometry(
  root: ParentNode,
): readonly DomGeometrySnapshot[] {
  const entries: DomGeometrySnapshot[] = [];
  for (const group of root.querySelectorAll(
    '[data-graphjson-component-id][data-graphjson-role="component.bounds"]',
  )) {
    const componentId = ownerId(group, "data-graphjson-component-id");
    const rect = one(
      group,
      'rect[data-graphjson-geometry="bounds"]',
      `bounds rect for ${componentId}`,
    );
    entries.push({
      category: "componentBounds",
      key: `component:${componentId}:bounds`,
      values: [
        domNumber(rect, "x"),
        domNumber(rect, "y"),
        domNumber(rect, "width"),
        domNumber(rect, "height"),
      ],
    });
  }
  for (const group of root.querySelectorAll(
    '[data-graphjson-component-id][data-graphjson-role="component.text"]',
  )) {
    const componentId = ownerId(group, "data-graphjson-component-id");
    const box = one(
      group,
      'rect[data-graphjson-role="text-box"]',
      `text box for ${componentId}`,
    );
    entries.push({
      category: "textBox",
      key: `component:${componentId}:text`,
      values: [
        domNumber(box, "x"),
        domNumber(box, "y"),
        domNumber(box, "width"),
        domNumber(box, "height"),
      ],
    });
  }
  for (const group of root.querySelectorAll(
    '[data-graphjson-component-id][data-graphjson-role="port.marker"]',
  )) {
    const componentId = ownerId(group, "data-graphjson-component-id");
    const portId = ownerId(group, "data-graphjson-port-id");
    const circle = one(
      group,
      "circle",
      `port circle for ${componentId}/${portId}`,
    );
    entries.push({
      category: "port",
      key: `port:${componentId}:${portId}`,
      values: [domNumber(circle, "cx"), domNumber(circle, "cy")],
    });
  }
  for (const group of root.querySelectorAll(
    '[data-graphjson-role="connection.route"]',
  )) {
    const connectionId = ownerId(group, "data-graphjson-connection-id");
    const line = one(group, "polyline,path", `route for ${connectionId}`);
    // Our path serializer emits absolute M/L/C/A commands. Read their actual
    // endpoints, including in DOM hosts without SVGGeometryElement methods.
    const path = line.tagName.toLowerCase() === "path";
    const d = (line.getAttribute("d") ?? "").trim();
    const tokens = path
      ? d.split(/(?=[MLCA])/).map((segment, index) => {
          const command = segment[0]!,
            values = segment
              .slice(1)
              .trim()
              .split(/[\s,]+/)
              .map(Number);
          const count = { M: 2, L: 2, C: 6, A: 7 }[command];
          if (
            (index === 0 ? command !== "M" : command === "M") ||
            !count ||
            values.length !== count ||
            values.some((value) => !Number.isFinite(value))
          ) {
            throw new Error(
              `INVALID_DOM_GEOMETRY: invalid open absolute route path for ${connectionId}`,
            );
          }
          return values.slice(-2).join(",");
        })
      : (line.getAttribute("points") ?? "").trim().split(/\s+/).filter(Boolean);
    const points = tokens.map((token) => {
      const [x, y] = token.split(",").map(Number);
      if (!Number.isFinite(x) || !Number.isFinite(y))
        throw new Error(
          `INVALID_DOM_GEOMETRY: invalid route point for ${connectionId}`,
        );
      return [x!, y!] as const;
    });
    if (points.length < 2)
      throw new Error(
        `INVALID_DOM_GEOMETRY: route ${connectionId} requires two endpoints`,
      );
    entries.push({
      category: "connectionEndpoint",
      key: `connection:${connectionId}:endpoints`,
      values: [
        points[0]![0],
        points[0]![1],
        points[points.length - 1]![0],
        points[points.length - 1]![1],
      ],
    });
  }
  return Object.freeze(entries);
}

export function compareCriticalDomGeometry(
  left: readonly DomGeometrySnapshot[],
  right: readonly DomGeometrySnapshot[],
  tolerance: number,
): DomGeometryDiff {
  if (
    typeof tolerance !== "number" ||
    !Number.isFinite(tolerance) ||
    tolerance < 0
  )
    throw new Error(
      "INVALID_GEOMETRY_TOLERANCE: tolerance must be a finite non-negative number",
    );
  const leftMap = new Map(left.map((entry) => [entry.key, entry]));
  const rightMap = new Map(right.map((entry) => [entry.key, entry]));
  const keys = [...new Set([...leftMap.keys(), ...rightMap.keys()])].sort();
  const issues: GeometryDiffIssue[] = [];
  let maxDelta = 0;
  for (const key of keys) {
    const a = leftMap.get(key);
    const b = rightMap.get(key);
    if (!a) {
      issues.push({ code: "MISSING_LEFT", category: b!.category, key });
      continue;
    }
    if (!b) {
      issues.push({ code: "MISSING_RIGHT", category: a.category, key });
      continue;
    }
    const difference = delta(a.values, b.values);
    maxDelta = Math.max(maxDelta, Number.isFinite(difference) ? difference : 0);
    if (difference > tolerance)
      issues.push({
        code: "GEOMETRY_MISMATCH",
        category: a.category,
        key,
        delta: difference,
        left: { kind: a.category, values: a.values },
        right: { kind: b.category, values: b.values },
      });
  }
  return Object.freeze({
    equal: issues.length === 0,
    tolerance,
    compared: keys.length,
    maxDelta,
    issues: Object.freeze(issues),
  });
}

function invalid(message: string): never {
  throw new Error(`INVALID_GEOMETRY_TOLERANCE: ${message}`);
}

function snapshot(part: VectorPart): ComparedPart | undefined {
  if (part.portId !== undefined) {
    const geometry = part.geometry;
    if (geometry.kind !== "ellipse") {
      throw new Error(
        `INVALID_CRITICAL_GEOMETRY: port ${part.componentId}/${part.portId} requires ellipse geometry`,
      );
    }
    return {
      category: "port",
      key: `port:${part.componentId}:${part.portId}`,
      values: [geometry.cx, geometry.cy],
    };
  }
  if (part.role === "connection.route") {
    const geometry = part.geometry;
    const points =
      geometry.kind === "polyline"
        ? geometry.points
        : geometry.kind === "path" &&
            geometry.open &&
            geometry.commands[0]?.kind === "move" &&
            !geometry.commands
              .slice(1)
              .some(
                (command) =>
                  command.kind === "move" || command.kind === "close",
              )
          ? geometry.commands.filter((command) => command.kind !== "close")
          : [];
    if (points.length < 2)
      throw new Error(
        `INVALID_CRITICAL_GEOMETRY: connection ${part.componentId} requires an open route with two endpoints`,
      );
    const start = points[0]!;
    const end = points.at(-1)!;
    return {
      category: "connectionEndpoint",
      key: `connection:${part.componentId}:endpoints`,
      values: [start.x, start.y, end.x, end.y],
    };
  }
  if (part.role === "component.bounds") {
    const geometry = part.geometry;
    if (geometry.kind !== "rect") {
      throw new Error(
        `INVALID_CRITICAL_GEOMETRY: component ${part.componentId} bounds require rect geometry`,
      );
    }
    return {
      category: "componentBounds",
      key: `component:${part.componentId}:bounds`,
      values: [geometry.x, geometry.y, geometry.width, geometry.height],
    };
  }
  if (part.role === "component.text") {
    const geometry = part.geometry;
    if (geometry.kind !== "text") {
      throw new Error(
        `INVALID_CRITICAL_GEOMETRY: component ${part.componentId} text requires text geometry`,
      );
    }
    return {
      category: "textBox",
      key: `component:${part.componentId}:text`,
      values: [geometry.x, geometry.y, geometry.width, geometry.height],
    };
  }
  return undefined;
}

function criticalParts(
  parts: readonly VectorPart[],
): ReadonlyMap<string, ComparedPart> {
  const map = new Map<string, ComparedPart>();
  for (const part of parts) {
    const candidate = snapshot(part);
    if (!candidate) continue;
    if (map.has(candidate.key))
      throw new Error(
        `INVALID_CRITICAL_GEOMETRY: duplicate key ${candidate.key}`,
      );
    map.set(candidate.key, candidate);
  }
  return map;
}

function delta(left: readonly number[], right: readonly number[]): number {
  let maximum = 0;
  for (let index = 0; index < Math.max(left.length, right.length); index += 1) {
    const a = left[index];
    const b = right[index];
    if (a === undefined || b === undefined) return Number.POSITIVE_INFINITY;
    maximum = Math.max(maximum, Math.abs(a - b));
  }
  return maximum;
}

function isDomGeometrySnapshot(value: unknown): value is DomGeometrySnapshot {
  if (value === null || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.category === "string" &&
    typeof record.key === "string" &&
    Array.isArray(record.values)
  );
}

/**
 * Compares critical geometry from either canonical VectorParts or already
 * extracted DOM snapshots. Accepting both keeps browser-vs-Node acceptance on
 * one comparison contract instead of two divergent implementations.
 */
export function compareCriticalGeometry(
  left: readonly VectorPart[] | readonly DomGeometrySnapshot[],
  right: readonly VectorPart[] | readonly DomGeometrySnapshot[],
  tolerance: number,
): GeometryDiff {
  if (left.every(isDomGeometrySnapshot) && right.every(isDomGeometrySnapshot)) {
    return compareCriticalDomGeometry(left, right, tolerance);
  }
  if (
    typeof tolerance !== "number" ||
    !Number.isFinite(tolerance) ||
    tolerance < 0
  ) {
    invalid("tolerance must be a finite non-negative number");
  }
  const leftParts = criticalParts(left as readonly VectorPart[]);
  const rightParts = criticalParts(right as readonly VectorPart[]);
  const keys = [...new Set([...leftParts.keys(), ...rightParts.keys()])].sort();
  const issues: GeometryDiffIssue[] = [];
  let maxDelta = 0;
  for (const key of keys) {
    const a = leftParts.get(key);
    const b = rightParts.get(key);
    if (!a) {
      issues.push({ code: "MISSING_LEFT", category: b!.category, key });
      continue;
    }
    if (!b) {
      issues.push({ code: "MISSING_RIGHT", category: a.category, key });
      continue;
    }
    const difference = delta(a.values, b.values);
    maxDelta = Math.max(maxDelta, Number.isFinite(difference) ? difference : 0);
    if (difference > tolerance) {
      issues.push({
        code: "GEOMETRY_MISMATCH",
        category: a.category,
        key,
        delta: difference,
        left: { kind: a.category, values: a.values },
        right: { kind: b.category, values: b.values },
      });
    }
  }
  return Object.freeze({
    equal: issues.length === 0,
    tolerance,
    compared: keys.length,
    maxDelta,
    issues: Object.freeze(issues),
  });
}

export function geometryBounds(
  part: VectorPart,
): { x: number; y: number; width: number; height: number } | undefined {
  return boundsForGeometry(part.geometry);
}

function pointsBounds(
  points: readonly Point[],
): { x: number; y: number; width: number; height: number } | undefined {
  if (points.length === 0) return undefined;
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

export function boundsForGeometry(
  geometry: VectorGeometry,
): { x: number; y: number; width: number; height: number } | undefined {
  switch (geometry.kind) {
    case "rect":
    case "text":
    case "image":
      return {
        x: geometry.x,
        y: geometry.y,
        width: geometry.width,
        height: geometry.height,
      };
    case "ellipse":
      return {
        x: geometry.cx - geometry.rx,
        y: geometry.cy - geometry.ry,
        width: geometry.rx * 2,
        height: geometry.ry * 2,
      };
    case "polyline":
    case "polygon":
      return pointsBounds(geometry.points);
    case "arc":
      return {
        x: geometry.cx - geometry.rx,
        y: geometry.cy - geometry.ry,
        width: geometry.rx * 2,
        height: geometry.ry * 2,
      };
    case "cubic-bezier":
      return pointsBounds([
        geometry.start,
        geometry.control1,
        geometry.control2,
        geometry.end,
      ]);
    case "path": {
      const points = geometry.commands.flatMap((command) =>
        command.kind === "close"
          ? []
          : command.kind === "cubic"
            ? [
                command,
                { x: command.x1, y: command.y1 },
                { x: command.x2, y: command.y2 },
              ]
            : [{ x: command.x, y: command.y }],
      );
      return pointsBounds(points);
    }
    case "group":
      return undefined;
  }
}
