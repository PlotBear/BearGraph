import { resolveMindmapShape } from "../../domain/mindmap-shapes.js";
import type { LayoutBounds } from "./layout-snapshot.js";
import type { PathCommand, VectorGeometry } from "./vector-geometry.js";
import { normalizeClosedSvgPath } from "./svg-path.js";
import { includeArcSweep } from "./svg-arc-extrema.js";

/** Native formulas adapted from Mermaid 12.2.0 bang/cloud/defaultMindmapNode
 * (MIT, licenses/Mermaid.txt). Fits contours to product-owned bounds;
 * exact official text-driven dimensions, themes and layout are separate work.
 */
export function buildMindmapShapeGeometry(
  value: unknown,
  box: LayoutBounds,
  nominal = { width: box.width, height: box.height },
) {
  const shape = resolveMindmapShape(value),
    { x, y, width: w, height: h } = box;
  if (
    ![x, y, w, h, nominal.width, nominal.height].every(Number.isFinite) ||
    Math.min(w, h, nominal.width, nominal.height) <= 0
  )
    throw new Error("INVALID_MINDMAP_SHAPE: finite positive bounds required");
  const details: VectorGeometry[] = [];
  let body: VectorGeometry,
    labelBox = {
      x: x + w * 0.08,
      y: y + h * 0.2,
      width: w * 0.84,
      height: h * 0.6,
    };
  if (shape === "circle") {
    const r = Math.min(w, h) / 2,
      cx = x + w / 2,
      cy = y + h / 2,
      half = r / Math.SQRT2;
    body = { kind: "ellipse", cx, cy, rx: r, ry: r };
    labelBox = {
      x: cx - half,
      y: cy - half,
      width: 2 * half,
      height: 2 * half,
    };
  } else if (shape === "hexagon") {
    const m = Math.min(h / 4, w / 4);
    body = {
      kind: "polygon",
      points: [
        [m, 0],
        [w - m, 0],
        [w, h / 2],
        [w - m, h],
        [m, h],
        [0, h / 2],
      ].map(([px, py]) => ({ x: x + px!, y: y + py! })),
    };
    labelBox = { ...labelBox, x: x + m + 4, width: Math.max(1, w - 2 * m - 8) };
  } else if (shape === "cloud" || shape === "bang") {
    const raw = mindmapArcPath(shape, nominal.width, nominal.height),
      points: { x: number; y: number }[] = [];
    const include = (x: unknown, y: unknown) => {
      if (typeof x === "number" && typeof y === "number") points.push({ x, y });
    };
    let cursor: { x: number; y: number } | null = null;
    for (const c of raw.commands) {
      if ("x" in c) {
        include(c.x, c.y);
        if (c.kind === "arc") includeArcSweep(cursor, { ...c }, include);
        cursor = { x: c.x, y: c.y };
      }
    }
    const minX = Math.min(...points.map((p) => p.x)),
      maxX = Math.max(...points.map((p) => p.x)),
      minY = Math.min(...points.map((p) => p.y)),
      maxY = Math.max(...points.map((p) => p.y));
    // Uniform scaling preserves rotated ellipse arcs (the official cloud has
    // a one-degree mixed-radius arc); independent rx/ry scaling would not.
    const s = Math.min(w / (maxX - minX), h / (maxY - minY)),
      ox = x + (w - (maxX - minX) * s) / 2,
      oy = y + (h - (maxY - minY) * s) / 2;
    body = {
      kind: "path",
      commands: raw.commands.map((c): PathCommand => {
        if (c.kind === "close") return c;
        if (c.kind === "arc")
          return {
            ...c,
            x: ox + (c.x - minX) * s,
            y: oy + (c.y - minY) * s,
            rx: c.rx * s,
            ry: c.ry * s,
          };
        if (c.kind === "cubic")
          throw new Error(
            "INVALID_MINDMAP_SHAPE: unexpected cubic in arc contour",
          );
        return { ...c, x: ox + (c.x - minX) * s, y: oy + (c.y - minY) * s };
      }),
    };
    labelBox = {
      x: x + w * 0.2,
      y: y + h * 0.3,
      width: w * 0.6,
      height: h * 0.4,
    };
  } else {
    const radius = shape === "rect" ? 0 : Math.min(5, w / 2, h / 2);
    body = { kind: "rect", ...box, rx: radius, ry: radius };
    if (shape === "default")
      details.push({
        kind: "polyline",
        points: [
          { x, y: y + h },
          { x: x + w, y: y + h },
        ],
      });
  }
  return { body, details, labelBox };
}

/** Official arc topology; uppercase normalization preserves the native arcs. */
function mindmapArcPath(shape: "cloud" | "bang", w: number, h: number) {
  const r = 0.15 * w;
  return normalizeClosedSvgPath(
    shape === "cloud"
      ? `M0 0
    a${r},${r} 0 0,1 ${w * 0.25},${-w * 0.1}
    a${w * 0.35},${w * 0.35} 1 0,1 ${w * 0.4},${-w * 0.1}
    a${w * 0.25},${w * 0.25} 1 0,1 ${w * 0.35},${w * 0.2}
    a${r},${r} 1 0,1 ${w * 0.15},${h * 0.35}
    a${w * 0.2},${w * 0.2} 1 0,1 ${-w * 0.15},${h * 0.65}
    a${w * 0.25},${r} 1 0,1 ${-w * 0.25},${w * 0.15}
    a${w * 0.35},${w * 0.35} 1 0,1 ${-w * 0.5},0
    a${r},${r} 1 0,1 ${-w * 0.25},${-w * 0.15}
    a${r},${r} 1 0,1 ${-w * 0.1},${-h * 0.35}
    a${w * 0.2},${w * 0.2} 1 0,1 ${w * 0.1},${-h * 0.65} H0 V0 Z`
      : `M0 0 a${r},${r} 1 0,0 ${w * 0.25},${-h * 0.1}
    a${r},${r} 1 0,0 ${w * 0.25},0 a${r},${r} 1 0,0 ${w * 0.25},0 a${r},${r} 1 0,0 ${w * 0.25},${h * 0.1}
    a${r},${r} 1 0,0 ${w * 0.15},${h * 0.33} a${r * 0.8},${r * 0.8} 1 0,0 0,${h * 0.34} a${r},${r} 1 0,0 ${-w * 0.15},${h * 0.33}
    a${r},${r} 1 0,0 ${-w * 0.25},${h * 0.15} a${r},${r} 1 0,0 ${-w * 0.25},0 a${r},${r} 1 0,0 ${-w * 0.25},0 a${r},${r} 1 0,0 ${-w * 0.25},${-h * 0.15}
    a${r},${r} 1 0,0 ${-w * 0.1},${-h * 0.33} a${r * 0.8},${r * 0.8} 1 0,0 0,${-h * 0.34} a${r},${r} 1 0,0 ${w * 0.1},${-h * 0.33} H0 V0 Z`,
  );
}
