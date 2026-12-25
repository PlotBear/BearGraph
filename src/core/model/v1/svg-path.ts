import type { PathCommand, PathGeometry, Point } from "./vector-geometry.js";

/**
 * SVG syntax boundary for closed path leaves, not an SVG/semantic importer.
 * Keeps arcs and subpaths; expands relative, shorthand and quadratic commands
 * into the existing canonical contract. Never closes an open path implicitly.
 */
export function normalizeClosedSvgPath(
  data: string,
  fillRule: "nonzero" | "evenodd" = "nonzero",
): PathGeometry {
  return normalizeSvgPath(data, fillRule, true);
}

/** Open/closed syntax normalization, without adding a synthetic close. */
export function normalizeSvgPath(
  data: string,
  fillRule: "nonzero" | "evenodd" = "nonzero",
  requireClosed = false,
): PathGeometry {
  const fail = (message: string): never => {
    throw new Error(`INVALID_SVG_PATH: ${message} at ${offset}`);
  };
  let offset = 0,
    afterValue = false;
  if (
    typeof data !== "string" ||
    data.length > 1_000_000 ||
    !["nonzero", "evenodd"].includes(fillRule)
  )
    fail("Invalid path input");
  const commands: PathCommand[] = [];
  let cursor: Point = { x: 0, y: 0 },
    start: Point | undefined;
  let cubic: Point | undefined,
    quadratic: Point | undefined,
    closed = true;
  let command: string | undefined;
  const space = () => {
    while (/[\t\n\r ]/.test(data[offset] ?? "") && offset < data.length)
      offset++;
  };
  const value = (flag = false): number => {
    space();
    if (data[offset] === ",") {
      if (!afterValue) fail("Unexpected comma");
      offset++;
      space();
    }
    let result: number;
    if (flag) {
      if (data[offset] !== "0" && data[offset] !== "1")
        fail("Arc flag must be 0 or 1");
      result = Number(data[offset++]);
    } else {
      const match = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/.exec(
        data.slice(offset),
      );
      if (!match) fail("Expected number");
      result = Number(match![0]);
      offset += match![0].length;
      if (!Number.isFinite(result)) fail("Non-finite number");
    }
    afterValue = true;
    return result;
  };
  const append = (item: PathCommand) => {
    if (
      Object.values(item).some(
        (v) => typeof v === "number" && !Number.isFinite(v),
      )
    )
      fail("Coordinate overflow");
    if (commands.length >= 100_000) fail("Too many commands");
    commands.push(Object.freeze(item));
  };
  while (true) {
    space();
    if (offset === data.length) break;
    if (/[a-zA-Z]/.test(data[offset]!)) {
      command = data[offset++];
      afterValue = false;
      if (!"MmLlHhVvCcSsQqTtAaZz".includes(command))
        fail("Unsupported command");
    } else if (!command) fail("Expected command");
    const upper = command!.toUpperCase(),
      relative = command !== upper;
    if (!commands.length && upper !== "M") fail("Path must start with moveto");
    if (upper === "Z") {
      if (!start) fail("Close without subpath");
      append({ kind: "close" });
      cursor = start!;
      closed = true;
      cubic = quadratic = undefined;
      command = undefined;
      continue;
    }
    // All coordinates in a command are relative to its initial current point.
    const origin = cursor;
    const point = (): Point => ({
      x: value() + (relative ? origin.x : 0),
      y: value() + (relative ? origin.y : 0),
    });
    const priorCubic = cubic,
      priorQuadratic = quadratic;
    cubic = quadratic = undefined;
    if (upper === "M") {
      if (requireClosed && !closed)
        throw new Error(
          "UNSUPPORTED_OPEN_SVG_PATH: every subpath must close explicitly",
        );
      cursor = point();
      start = cursor;
      closed = false;
      append({ kind: "move", ...cursor });
      command = relative ? "l" : "L";
      continue;
    }
    closed = false;
    if (upper === "L") {
      cursor = point();
      append({ kind: "line", ...cursor });
    } else if (upper === "H" || upper === "V") {
      const n = value();
      cursor =
        upper === "H"
          ? { x: n + (relative ? origin.x : 0), y: origin.y }
          : { x: origin.x, y: n + (relative ? origin.y : 0) };
      append({ kind: "line", ...cursor });
    } else if (upper === "C" || upper === "S") {
      const control1 =
        upper === "C"
          ? point()
          : priorCubic
            ? { x: 2 * origin.x - priorCubic.x, y: 2 * origin.y - priorCubic.y }
            : origin;
      cubic = point();
      cursor = point();
      append({
        kind: "cubic",
        x1: control1.x,
        y1: control1.y,
        x2: cubic.x,
        y2: cubic.y,
        ...cursor,
      });
    } else if (upper === "Q" || upper === "T") {
      quadratic =
        upper === "Q"
          ? point()
          : priorQuadratic
            ? {
                x: 2 * origin.x - priorQuadratic.x,
                y: 2 * origin.y - priorQuadratic.y,
              }
            : origin;
      cursor = point();
      append({
        kind: "cubic",
        x1: origin.x + (2 / 3) * (quadratic.x - origin.x),
        y1: origin.y + (2 / 3) * (quadratic.y - origin.y),
        x2: cursor.x + (2 / 3) * (quadratic.x - cursor.x),
        y2: cursor.y + (2 / 3) * (quadratic.y - cursor.y),
        ...cursor,
      });
    } else if (upper === "A") {
      const rx = value(),
        ry = value(),
        rotation = value(),
        largeArc = !!value(true),
        sweep = !!value(true);
      if (rx < 0 || ry < 0) fail("Negative arc radius");
      cursor = point();
      append({ kind: "arc", rx, ry, rotation, largeArc, sweep, ...cursor });
    }
  }
  if (!commands.length) fail("Empty path");
  if (requireClosed && !closed)
    throw new Error(
      "UNSUPPORTED_OPEN_SVG_PATH: every subpath must close explicitly",
    );
  return Object.freeze({
    kind: "path",
    commands: Object.freeze(commands),
    fillRule,
    ...(!closed ? { open: true as const } : {}),
  });
}
